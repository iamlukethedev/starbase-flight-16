import * as T from 'three'
// Work for shots that come minutes into the programme. It waits until the game is on screen, then
// runs one job at a time in idle moments. Whoever needs a result sooner calls the job itself.
const waiting = []
let open = false
// On the title screen jobs follow each other quickly: nobody minds a hitch there. Rehearsals for the
// programme's cuts are of no use to free flight, so they pause while it runs.
let gap = 120,
  held = false
export function tempo(menu, flying) {
  gap = menu ? 30 : 120
  held = flying
}
export function later(job) {
  let left = job
  const run = () => {
    if (!left) return
    const now = left
    left = null
    now()
  }
  waiting.push(run)
  if (open && waiting.length === 1) next()
  return run
}
function next() {
  const run = waiting.shift()
  if (!run) return
  const idle = window.requestIdleCallback ?? ((f) => setTimeout(f, 1))
  setTimeout(
    () =>
      idle(
        () => {
          run()
          next()
        },
        { timeout: 1500 },
      ),
    gap,
  )
}
export function startLater() {
  if (open) return
  open = true
  next()
}
// Compiles `o` as its shots will want it: for the same kind of target the scene is drawn into. Any
// difference there would have it compiled again at the cut.
export function warm(renderer, o, root) {
  const before = renderer.getRenderTarget(),
    trial = new T.WebGLRenderTarget(1, 1)
  renderer.setRenderTarget(trial)
  renderer.compile(o, new T.Camera(), root)
  renderer.setRenderTarget(before)
  trial.dispose()
}
// Compiles what stands in `parts` for a cut that is still to come, a few materials at a time, and then draws
// each once, as a single point: some drivers finish a shader only then. Programs differ with the number of
// `lamps` that burn in the shot and with clipping, so both are set up as they will be at the cut.
// Lists still being compiled: a draw now would wait behind all of them.
let compiling = 0
export function rehearse(renderer, root, lamps, parts, like, done) {
  let all, turn, off, primer, eye
  const lights = () => {
    const found = []
    let left = lamps
    root.traverse((l) => l.isLight && (!l.isPointLight || left-- > 0) && found.push(l))
    return found
  }
  // The programs, each with the first mesh that uses it: that one is drawn. Blending makes for another draw.
  const built = new Map(),
    cast = new Set(),
    pictures = new Set()
  compiling++
  const compile = (mesh) => {
    // The renderer counts clipping planes only while it draws, so it draws a speck with as many first.
    const planes = [mesh.material].flat()[0].clippingPlanes
    primer.material.clippingPlanes = planes?.length ? planes : null
    renderer.render(primer, eye)
    const stage = Object.create(root, { traverseVisible: { value: (f) => lights().forEach(f) } })
    renderer.compile({ traverse: (f) => f(mesh), traverseVisible: () => {} }, eye, stage)
    for (const m of [mesh.material].flat()) {
      for (const t of [...Object.values(m), ...Object.values(m.uniforms ?? {}).map((u) => u.value)].flat())
        if (t?.isTexture && !t.isRenderTargetTexture && !t.isDepthTexture && t.image) pictures.add(t)
    }
    const first = [mesh.material].flat()[0],
      one = renderer.properties.get(first).currentProgram,
      key = one && `${one.id}:${first.blending}:${first.transparent}`
    if (one && !built.has(key)) built.set(key, [one, mesh])
  }
  const draw = (mesh) => {
    const layers = new T.Layers(),
      // Stand-ins: what a mesh does to the rest of the scene when it is drawn must wait for its own shot.
      none = () => {},
      own = (value) => ({ value }),
      on = (o) =>
        Object.create(o, {
          visible: own(true),
          children: own([]),
          layers: own(layers),
          onBeforeRender: own(none),
          onAfterRender: own(none),
          modelViewMatrix: own(new T.Matrix4()),
          normalMatrix: own(new T.Matrix3()),
        }),
      stage = new T.Scene(),
      cull = mesh.frustumCulled,
      auto = renderer.shadowMap.autoUpdate
    stage.fog = root.fog ?? null
    stage.environment = root.environment ?? null
    stage.matrixWorldAutoUpdate = false
    stage.children = [...lights(), mesh].map(on)
    mesh.frustumCulled = false
    // Shadows have programs of their own: one mesh of each kind casts one. The next frame draws them all anew.
    const kind = `${mesh.isInstancedMesh}${[mesh.material].flat()[0].alphaTest > 0}`
    renderer.shadowMap.autoUpdate = auto && mesh.castShadow && !cast.has(kind)
    if (renderer.shadowMap.autoUpdate) cast.add(kind)
    renderer.render(stage, eye)
    renderer.shadowMap.autoUpdate = auto
    mesh.frustumCulled = cull
  }
  const begin = () => {
    const seen = new Set()
    all = []
    for (const part of parts())
      part.traverse((o) => {
        if (!o.isMesh) return
        const key = [o.material].flat().map((m) => m.id) + '|' + o.isInstancedMesh + o.receiveShadow
        if (!seen.has(key)) all.push(o)
        seen.add(key)
      })
    turn = 0
    // Unless told otherwise, the kind of target the scene is drawn into.
    off = like
    if (!off) {
      off = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType })
      off.samples = matchMedia('(pointer:coarse)').matches ? 0 : 4
      off.depthTexture = new T.DepthTexture(1, 1, T.UnsignedIntType)
    }
    eye = new T.Camera()
    primer = new T.Mesh(
      new T.PlaneGeometry(),
      new T.ShaderMaterial({ fragmentShader: 'void main(){gl_FragColor=vec4(0.);}' }),
    )
    primer.frustumCulled = false
  }
  const step = () => {
    if (held) return later(step)
    if (!all) begin()
    const drawing = turn >= all.length
    // Not all translated yet: asking for one now would hold everything up.
    if (drawing && (compiling || ![...built.values()].every(([p]) => p.isReady()))) return later(step)
    const before = renderer.getRenderTarget(),
      start = performance.now()
    renderer.setRenderTarget(off)
    // Its textures go up on turns of their own, ahead of the drawing.
    if (drawing && pictures.size) {
      for (const t of pictures) {
        renderer.initTexture(t)
        pictures.delete(t)
        if (performance.now() - start > 4) break
      }
    } else if (drawing) {
      for (const [key, [, mesh]] of built) {
        draw(mesh)
        built.delete(key)
        if (performance.now() - start > 4) break
      }
    } else {
      while (turn < all.length && performance.now() - start < 5) compile(all[turn++])
      if (turn === all.length) compiling--
    }
    renderer.setRenderTarget(before)
    if (!drawing || built.size || pictures.size) return later(step)
    off.dispose()
    primer.geometry.dispose()
    primer.material.dispose()
    done?.()
  }
  later(step)
}
