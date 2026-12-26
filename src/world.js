import * as T from 'three'
import { landscape, reflections, scrub } from './coast'
import { skyModel, sunAt } from './atmosphere'
import { backdrop } from './earth'
import { effects } from './effects'
import { volumes } from './steam'
import { pipeline } from './post'
import {
  serviceArea,
  finishes,
  industry,
  vehicle,
  tower,
  pad,
  materials,
  mesh,
  group,
  cyl,
  box,
} from './models'
import { clamp, lerp, smooth, sample, approachX } from './mission'
import { direct, trim as hullTrim } from './director'
import { hullArt, crown, finRig, noseArt, leeSteel, mast, finMirror, fallGlint, flapEdges } from './closeups'
import { shots } from './broadcast'
import { wall, puffsAt, bankAt, downrange, sunPath, read } from './shots'
import { broadcastSite } from './pad2'
import { bursts } from './bursts'
import { column } from './column'
const pi = Math.PI
export const V = (...args) => new T.Vector3(...args)
export function init(canvas, ready) {
  const manager = new T.LoadingManager(ready),
    loader = new T.TextureLoader(manager)
  const progress = document.querySelector('progress')
  manager.onProgress = (_, loaded, total) => {
    progress.value = loaded / total
  }
  manager.onError = (path) => console.error('Could not load asset', path)
  const tex = (name, repeat = 1, srgb = false) => {
    const t = loader.load('/' + name + '.jpg')
    t.wrapS = t.wrapT = T.RepeatWrapping
    t.repeat.setScalar(repeat)
    t.anisotropy = 4
    if (srgb) t.colorSpace = T.SRGBColorSpace
    return t
  }
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    powerPreference: 'high-performance',
  })
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(42, 1, 0.4, 300000)
  const compact = matchMedia('(pointer:coarse)').matches
  const air = skyModel(renderer)
  const ground = group(scene),
    m = materials()
  finishes(m, tex)
  const vol = volumes(manager, compact)
  vol.uniforms.skyView.value = air.view.texture
  const post = pipeline(renderer, vol)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  const sun = new T.DirectionalLight(0xffdeb3, 3)
  scene.add(sun, sun.target)
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(compact ? 2048 : 4096)
  sun.shadow.normalBias = 0.14
  sun.shadow.bias = -0.00016
  const hemi = new T.HemisphereLight(0xb9d4ff, 0xb9a68a, 0.3)
  scene.add(hemi)
  const small = compact || renderer.capabilities.maxTextureSize < 8192
  const earth = tex('earth', 1, true),
    cloud = tex(small ? 'clouds-sm' : 'clouds'),
    noise = tex('noise')
  noise.wrapS = noise.wrapT = T.MirroredRepeatWrapping
  const siteMap = loader.load('/site.png')
  siteMap.anisotropy = 4
  const fineMap = tex('ground')
  fineMap.wrapS = fineMap.wrapT = T.ClampToEdgeWrapping
  fineMap.anisotropy = 12
  const boca = tex('boca')
  boca.wrapS = boca.wrapT = T.ClampToEdgeWrapping
  boca.anisotropy = 8
  const shoreTex = new T.DataTexture(new Float32Array(512), 512, 1, T.RedFormat, T.FloatType)
  new T.FileLoader(manager).setResponseType('json').load('/shore.json', (rows) => {
    shoreTex.image.data.set(rows)
    shoreTex.needsUpdate = true
  })
  const uniforms = {
    relief: { value: loader.load('/relief.png') },
    deltaMap: { value: tex(small ? 'delta-sm' : 'delta') },
    boca: { value: boca },
    shoreTex: { value: shoreTex },
    fineMap: { value: fineMap },
    siteMap: { value: siteMap },
    earth: { value: earth },
    cloud: { value: cloud },
    noiseTex: { value: noise },
    field: { value: vol.field },
    skyView: { value: air.view.texture },
    sun: air.sun,
    alt: { value: 0 },
    clock: { value: 0 },
    age: { value: 0 },
    soot: { value: 0 },
    day: { value: 0 },
    drop: { value: 0 },
    around: { value: new T.Vector2() },
    cloudShift: { value: 0 },
    cloudQuiet: { value: 0 },
    show: { value: 0 },
    sunSpot: { value: V() },
    rising: { value: 0 },
    halo: { value: 0 },
    edge: { value: 0 },
    seaTone: { value: V(1, 1, 1) },
    landTone: { value: new T.Vector4(1, 1, 1, 1) },
    wall: { value: Array.from({ length: 9 }, () => V()) },
    wallOn: { value: new T.Vector4(0, -1000, 0, 0) },
    frame: { value: new T.Vector2(1, 1) },
    puff: { value: Array.from({ length: 6 }, () => new T.Vector4()) },
    skyTone: { value: V(1, 1, 1) },
    skyLean: { value: new T.Vector4(1, 0, 0, 1) },
    shadowTex: { value: null },
    shadowView: { value: sun.shadow.matrix },
    shadowOn: { value: 0 },
    shadowTexel: { value: 1 / sun.shadow.mapSize.x },
  }
  const skybox = backdrop(scene, uniforms, compact)
  scene.fog = new T.FogExp2(0x9fb4cc, 0.0002)
  const terrain = landscape(scene, uniforms, compact)
  const plants = scrub(scene, uniforms, compact)
  const reflect = reflections(renderer, scene, [skybox, terrain, plants], uniforms)
  const classic = group(ground)
  pad(classic, m)
  industry(classic, m)
  serviceArea(classic, m)
  const arms = tower(classic, m)
  const site = broadcastSite(ground, m)
  const oldPad = group(ground, 242, 0, -257)
  oldPad.rotation.y = 0.5
  const armOne = tower(oldPad, m)
  armOne(sample(66))
  pad(oldPad, m)
  for (let i = 0; i < 8; i++) {
    cyl(oldPad, m.white, 36 + (i % 4) * 8, 8, 24 + Math.floor(i / 4) * 9, 3.8, 16, 3.8, 16)
  }
  const booster = vehicle(scene, m),
    ship = vehicle(scene, m, true)
  const art = hullArt(ship.hull),
    plate = noseArt(ship.hull),
    hoop = crown(booster.p, m),
    rig = finRig(scene),
    mirror = finMirror(rig),
    glint = fallGlint(booster.p),
    gleams = flapEdges(ship),
    antenna = mast(scene),
    trim = leeSteel(ship.hull),
    burst = bursts(scene, vol.field),
    pillar = column(scene, vol.field)
  renderer.localClippingEnabled = true
  ship.p.traverse((o) => {
    if (o.isMesh && o.material.isMeshStandardMaterial) o.material.clippingPlanes = [hullTrim]
  })
  const updateEffects = effects(scene, tex, m, booster, ship, uniforms, vol, compact)
  let w, h
  // The programme is a 16:9 picture, and its split screens are two half-size ones.
  let mode = 'full'
  const panels = document.createElement('canvas'),
    pen = panels.getContext('2d')
  panels.className = 'panels'
  panels.hidden = true
  canvas.after(panels)
  function resize() {
    w = innerWidth
    h = innerHeight
    if (mode !== 'full' && w / h > 1.2) {
      w = Math.min(innerWidth, Math.round((innerHeight * 16) / 9))
      h = Math.min(innerHeight, Math.round((innerWidth * 9) / 16))
    }
    for (const c of [canvas, panels])
      Object.assign(c.style, {
        width: w + 'px',
        height: h + 'px',
        left: (innerWidth - w) / 2 + 'px',
        top: (innerHeight - h) / 2 + 'px',
      })
    panels.hidden = mode !== 'split'
    renderer.setPixelRatio(
      (import.meta.env.DEV && window.filmScale) ||
        Math.min(
          devicePixelRatio,
          matchMedia('(pointer:coarse)').matches ? 1.42 : 1.75,
          Math.sqrt(3900000 / (w * h)),
        ),
    )
    if (mode === 'split') {
      panels.width = Math.round(w * Math.min(2, devicePixelRatio))
      panels.height = Math.round(h * Math.min(2, devicePixelRatio))
      // Each panel is drawn a little large and scaled down, which stands in for the temporal filter.
      renderer.setPixelRatio(renderer.getPixelRatio() * 0.72)
      h = Math.round((w * 9) / 16)
    }
    renderer.setSize(w, h, false)
    cam.aspect = w / h
    cam.updateProjectionMatrix()
  }
  resize()
  addEventListener('resize', resize)
  const dir = V(),
    aim = V(),
    offset = V()
  const up = V(0, 1, 0),
    beam = V(),
    warm = new T.Color(1, 0.91, 0.8),
    white = new T.Color(1, 0.955, 0.9)
  // The camera reads the same elevation map as the terrain, so it never dips below a dune.
  let relief = null
  function groundAt(x, z) {
    const image = uniforms.relief.value.image
    if (!relief && image?.width) {
      const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
      c.canvas.width = image.width
      c.canvas.height = image.height
      c.drawImage(image, 0, 0)
      relief = c.getImageData(0, 0, image.width, image.height)
    }
    if (!relief) return 0
    const u = (0.4 * x - 0.9165 * z) / 20480 + 0.5,
      v = 0.5 - (-0.9165 * x - 0.4 * z) / 20480
    const i = clamp(Math.round(u * relief.width), 0, relief.width - 1),
      j = clamp(Math.round(v * relief.height), 0, relief.height - 1)
    return (relief.data[(j * relief.width + i) * 4] / 255) * 25.5
  }
  // Paints the sky the programme's own cameras recorded, and matches the haze to it.
  function backdropFor(s, shot) {
    const on = shot.kind === 'tele' || shot.paint ? 1 : 0
    uniforms.wallOn.value.set(on, bankAt(s.v), on, shot.kind === 'perch' ? 1 : 0)
    renderer.getDrawingBufferSize(uniforms.frame.value)
    uniforms.edge.value = shot.look[3]
    uniforms.rising.value = s.v < 190 ? 1 : 0
    hoop.sleeve.visible = shot.id === 'ring'
    uniforms.tide.value = s.v > 480 ? 1 : 0
    uniforms.known.value = shot.kind === 'fins' ? 0 : 1
    // Steam stands all round the caught booster, so its metal mirrors pale haze and not zenith blue.
    scene.environmentRotation.x = shot.id === 'ring' ? 1.25 : 0
    uniforms.laid.value = shot.id === 'ring' ? 1 : 0
    if (shot.id === 'ring') {
      sun.intensity *= 0.8
      scene.environmentIntensity *= 0.72
    }
    if (shot.id === 'fins' && s.v > 300) {
      sun.intensity *= 0.35
      hemi.intensity *= 0.5
      scene.environmentIntensity *= 0.45
    }
    if (shot.id === 'drone') {
      // Once the lens reaches the horizon the frosted stack stands against the light.
      const u = smooth(28.5, 32.5, s.v)
      sun.intensity *= 1 - 0.62 * u
      scene.environmentIntensity *= 1 - 0.5 * u
      hemi.intensity *= 1 - 0.35 * u
    }
    if (!on) return
    if (shot.kind === 'perch' && s.v < 412) uniforms.sunSpot.value.set(...read(sunPath, s.v))
    else uniforms.sunSpot.value.z = 0
    if (shot.id === 'arms') {
      sun.intensity *= 0.3
      hemi.intensity *= 0.55
      scene.environmentIntensity *= 0.45
    }
    const next = shots[s.index + 1]?.from ?? 1e9
    wall(s.v, shot.look, uniforms.wall.value, next - 0.02)
    puffsAt(s.v, uniforms.puff.value)
    if (shot.kind !== 'tele') return
    const c = uniforms.wall.value[4]
    scene.fog.color.setRGB(c.x, c.y, c.z)
    // Exponential-squared fog that reaches `veil` at the staged distance.
    scene.fog.density = Math.sqrt(-Math.log(1 - shot.veil)) / 1800
    sun.intensity *= shot.dim
    hemi.intensity *= shot.dim
    scene.environmentIntensity *= shot.dim
    // Low sun rakes the falling booster; almost no blue skylight reaches the lens.
    if (shot.keys === 'fallTele') {
      sun.intensity *= 2.1
      scene.environmentIntensity *= 0.3
      hemi.intensity *= 0.8
      scene.environmentIntensity *= 0.35
    }
    if (shot.keys === 'shipTele') hemi.intensity *= 3
  }
  let lastShot = -1,
    lastT = -8,
    lastView = -1,
    lastMenu = false
  function draw(game, menu, view, clock) {
    const s = game.telemetry(),
      parts = s.cast?.parts,
      next = parts ? 'split' : s.cast ? 'cast' : 'full'
    if (next !== mode) {
      mode = next
      resize()
    }
    if (!parts) return paint(game, menu, view, clock, s)
    pen.fillStyle = '#000'
    pen.fillRect(0, 0, panels.width, panels.height)
    pen.imageSmoothingQuality = 'high'
    const pw = panels.width / 2,
      ph = (pw * 9) / 16
    parts.forEach((part, i) => {
      paint(game, menu, view, clock, { ...s, cast: part, index: 100 + s.index * 2 + i })
      pen.drawImage(canvas, i * pw, (panels.height - ph) / 2, pw, ph)
    })
    return s
  }
  function paint(game, menu, view, clock, s) {
    // The onboard view of entry was recorded far above the altitude on the gauge.
    if (s.cast?.kind === 'shipaft') s = { ...s, alt: 115000, shipAlt: 115000 }
    const { t, alt, remaining: r } = s
    let orb = smooth(3000, 45000, alt)
    sunAt(t, beam)
    // The perch sits a little west of the real one; turn the light with it.
    if (s.cast?.kind === 'perch') beam.applyAxisAngle(up, -0.14)
    const noon = smooth(136, 152, t),
      space = smooth(9000, 60000, alt)
    uniforms.alt.value = alt
    uniforms.day.value = s.cast
      ? s.v < 390
        ? read(downrange, s.v)[0] / 40000
        : s.cast.kind === 'shipaft'
          ? 0.0045
          : 0
      : 0.21 * smooth(104, 158, t)
    uniforms.clock.value = clock
    uniforms.age.value = t < 34 ? t + 3 : 0
    uniforms.soot.value = smooth(0, 6, t)
    uniforms.show.value = s.cast ? 1 : 0
    uniforms.skyTone.value.fromArray(s.cast?.sky ?? [1, 1, 1])
    uniforms.skyLean.value.fromArray(s.cast?.lean ?? [1, 0, 0, 1])
    uniforms.halo.value =
      s.cast?.id === 'fins' ? (s.v > 300 ? 0.35 : 1) : s.cast?.kind === 'shipaft' ? 0.8 : 0
    uniforms.landTone.value.fromArray(
      typeof s.cast?.land === 'function' ? s.cast.land(s.v) : (s.cast?.land ?? [1, 1, 1, 1]),
    )
    uniforms.cloudShift.value = s.ship ? 5200 : 0
    uniforms.cloudQuiet.value = s.cast && !s.ship ? 1 : s.ship ? 0.13 : 0.195
    scene.environmentIntensity = lerp(1.02, 0.62, space)
    hemi.intensity = lerp(0.16, 0.05, space)
    sun.intensity = lerp(4.45, 5.4, space)
    sun.color.copy(warm).lerp(white, Math.max(noon * 0.7, space))
    sun.castShadow = true
    oldPad.visible = alt < 4800 && !s.cast
    classic.visible = !s.cast
    site.group.visible = !!s.cast && alt < 9000
    if (s.cast) site.update(s)
    else arms(s, s.abort || 0)
    // Structures are close, so a light blue haze is enough for them.
    scene.fog.color.setRGB(0.36, 0.47, 0.6)
    scene.fog.density = lerp(0.00019, 0, smooth(200, 3000, alt))
    let high = Math.max(0, alt - 4000)
    ground.position.y = -high
    const bare = s.cast?.kind === 'tele'
    ground.visible = alt < 12000 && !bare
    uniforms.drop.value = high
    const close = s.cast?.kind === 'aft' || s.cast?.kind === 'shipaft'
    art.group.visible = art.cover.visible = close
    plate.visible = s.cast?.id === 'nose' || s.cast?.id === 'drone'
    hoop.visible = !!s.cast
    antenna.visible = s.cast?.id === 'ground'
    trim.visible = s.ship && s.cast?.keys === 'shipTele'
    art.glare.emissiveIntensity = lerp(0.35, 0.95, smooth(60, 96, s.v ?? 0))
    uniforms.seaTone.value.set(...(s.cast?.sea ?? [1, 1, 1]))
    // Two grid fins stand beside the ring camera and none in front of it.
    booster.fins.forEach((f, i) => {
      const ring = s.cast?.id === 'ring'
      f.rotation.y = ring ? -1.822 + [-1.62, 1.62, 0][i] : (i * 2 * pi) / 3 + 0.25
      f.visible = !((ring || s.cast?.id === 'nose') && i === 2) && s.cast?.keys !== 'fallTele'
    })
    rig.visible = s.cast?.kind === 'fins'
    mirror.now.value = s.v ?? 0
    mirror.calm.value = s.v > 300 ? 1 : 0
    glint.rotation.y = booster.sunny ?? 0
    glint.visible = s.cast?.keys === 'fallTele'
    for (const o of gleams) o.visible = !!s.ship && s.cast?.keys === 'shipTele'
    booster.cap.visible = !s.cast
    ship.pins.visible = !s.cast
    const sep = smooth(37, 44, t)
    const v = s.ship ? ship : booster
    booster.p.visible = !s.ship
    ship.p.visible = t < 45 || s.ship
    const lock = s.settle || 0
    const guide = smooth(s.ship ? 178 : 78, s.ship ? 181 : 81, t)
    const x = s.x ?? approachX(s) + game.x
    v.p.position.set(x, alt - high + (s.dynamic ? 0 : game.dy), game.z * (1 - lock))
    const controlled = game.bank * 0.11 * (1 - lock)
    v.p.rotation.set(game.pitch * 0.11 * (1 - lock), 0, ((-s.tilt * pi) / 180) * (1 - guide) - controlled)
    if (!s.ship) {
      dir.set(Math.sin((65 * pi) / 180), Math.cos((65 * pi) / 180), 0)
      ship.p.position
        .copy(booster.p.position)
        .addScaledVector(t < 37 ? V(0, 1, 0).applyQuaternion(v.p.quaternion) : dir, 71 + sep * 260)
      ship.p.rotation.copy(booster.p.rotation)
      if (t >= 37) ship.p.rotation.z = (-65 * pi) / 180
    }
    // Tiles face the flow and the arms' open side on return; ascent shows a three-quarter view.
    ship.hull.rotation.y = s.ship ? pi / 2 : 0.62
    ship.wear.value = smooth(147, 156, t)
    ship.painted.value = s.cast ? 1 : 0
    ship.chill.value = !s.cast
      ? 0
      : s.v > 24.2 && s.v < 43.3
        ? 1
        : s.v > 561.8
          ? -1
          : s.cast.keys === 'shipTele'
            ? -2
            : 0
    ship.flapSkin.color.setHex(
      s.cast && s.v < 43.3 ? 0x6d706d : s.cast?.keys === 'shipTele' ? 0x6a6a70 : 0x272a2d,
    )
    hoop.frosted.visible = !!s.cast && s.v > 24.2 && s.v < 43.3
    booster.wear.value = s.cast ? smooth(70, 34, s.v) : 0
    for (const { s: side, hinge, fore } of ship.flaps) {
      const angle = smooth(140, 160, t) * smooth(182, 174, t)
      hinge.rotation.y =
        -side * (angle * (fore ? 0.48 : 0.31) + game.pitch * 0.076 + game.bank * side * 0.054)
    }
    let height = s.ship ? 27 : lerp(62, 35, sep)
    aim.set(0, height, 0).applyQuaternion(v.p.quaternion).add(v.p.position)
    aim.x -= clamp(game.x, -12, 12) * 0.67 * (1 - lock)
    aim.z -= clamp(game.z, -12, 12) * 0.67 * (1 - lock)
    aim.y -= clamp(game.dy, -10, 10) * 0.67 * (1 - lock)
    let yaw = lerp(-0.34, 0.38, smooth(2, 31, t)) + 0.96 * smooth(7, 16, t) * smooth(31, 18, t),
      el = lerp(-0.22, 0.34, smooth(1, 22, t)) + 0.46 * smooth(8, 14, t) * smooth(29, 17, t),
      distance =
        lerp(229, 206, smooth(1, 29, t)) +
        95 * smooth(-3, 1.5, t) * smooth(11, 5, t) +
        130 * smooth(17, 22, t) * smooth(35, 30, t)
    let fov = 43,
      shift = 0
    if (t >= 37) distance = lerp(206, 145, sep) + Math.sin(sep * pi) * 67
    if (s.ship) {
      distance = 118
      yaw = -0.42
      el = 0.31
    }
    if (s.ship) yaw -= 1.25 * smooth(160, 171, t) * smooth(184, 176, t)
    const approach = smooth(s.ship ? 175 : 78, s.ship ? 185 : 88, t)
    yaw = lerp(yaw, -0.45, approach)
    el = lerp(el, 0.035, approach)
    distance += approach * 9
    aim.x += approach * 10
    const catchView = smooth(8, -3, s.end - t)
    if (!menu && view.id === 0) {
      el += catchView * 0.31
      yaw -= catchView * 0.63
      aim.y += catchView * (s.ship ? 4 : 5)
      distance -= catchView * (s.ship ? 25 : 33)
    }
    if (menu) {
      aim.set(0, 79, 0)
      yaw = -0.34
      el = -0.126
      distance = 247
      shift = w / h < 0.92 ? 0.042 : 0.185
    } else if (view.id === 1) {
      yaw = 0.11
      el = 0.05
      distance = s.ship ? 92 : lerp(192, 125, sep)
    } else if (view.id === 2) {
      yaw = -0.51
      el = -0.7
      distance = s.ship ? 88 : 140
    }
    if (w / h < 1)
      distance *=
        lerp(1, menu ? 1.97 : 1.65, clamp(1 - w / h)) *
        (menu ? 1 : 1 + 0.38 * smooth(20, 70, Math.abs(s.tilt)))
    distance *= view.zoom
    yaw += view.yaw
    el = clamp(el + view.el, -1.48, 1.48)
    offset.setFromSphericalCoords(distance, pi / 2 - el, yaw)
    cam.position.copy(aim).add(offset)
    if (alt < 1500)
      cam.position.y = Math.max(
        2.2 +
          groundAt(cam.position.x, cam.position.z) *
            smooth(70, 200, Math.hypot(cam.position.x, cam.position.z)),
        cam.position.y,
      )
    const shake =
      smooth(-2, 0.15, t) * smooth(10, 1, t) * 0.32 + smooth(12, 5, r) * smooth(-0.55, 1, r) * 0.044
    aim.y += shake * (Math.sin(47 * clock) + 0.4 * Math.sin(71 * clock + 1))
    aim.x += shake * Math.sin(39 * clock + 2)
    if (view.id === 3 && !menu) {
      const stage = t < 37 ? ship : v
      let near = t < 37 ? 32 : s.ship ? 36 : 61
      const camX = -8 + view.yaw * 6,
        // Stay inside the open arms until the stack clears them.
        camZ = 13 - 8.5 * smooth(10, 5, t) + view.zoom * 6
      cam.position.set(camX, near, camZ).applyQuaternion(stage.p.quaternion).add(stage.p.position)
      aim
        .set(0, near - 31 + view.el * 8, 3)
        .applyQuaternion(stage.p.quaternion)
        .add(stage.p.position)
      cam.up.set(0, 1, 0).applyQuaternion(stage.p.quaternion)
      fov = 66
    } else cam.up.set(0, 1, 0)
    cam.lookAt(aim)
    cam.fov = fov
    cam.setViewOffset(w, h, -shift * w, menu && w / h < 0.92 ? h * 0.146 : 0, w, h)
    if (import.meta.env.DEV && view.baseline) {
      // Exact first-pass lens and camera for the review comparison.
      cam.position
        .copy(aim)
        .add(
          offset.setFromSphericalCoords(
            238 * (w / h < 1 ? lerp(1, 1.65, clamp(1 - w / h)) : 1),
            pi / 2 + 0.24,
            -0.34,
          ),
        )
      cam.lookAt(aim)
      cam.setViewOffset(w, h, -(w / h < 0.92 ? 0.17 : 0.185) * w, 0, w, h)
    }
    if (s.cast) {
      cam.near = 0.4
      direct({ s, game, cam, booster, ship, high, view, shot: s.cast })
      backdropFor(s, s.cast, high)
      if (s.cast.kind === 'perch') {
        // Everything at the catch is seen against the light.
        scene.environmentIntensity *= 0.5
        hemi.intensity *= 0.5
        sun.intensity *= 0.22
      }
      antenna.position.copy(cam.position)
      antenna.quaternion.copy(cam.quaternion)
      rig.position.copy(cam.position)
      rig.quaternion.copy(cam.quaternion)
    } else {
      uniforms.wallOn.value.set(0, -1000, 0, 0)
      // Free flight must not inherit anything the last broadcast shot switched on.
      for (const name of ['edge', 'rising', 'tide', 'laid']) uniforms[name].value = 0
      uniforms.known.value = 1
      if (cam.near !== 0.4) {
        cam.near = 0.4
        cam.updateProjectionMatrix()
      }
    }
    skybox.position.copy(cam.position)
    cam.getWorldDirection(dir)
    uniforms.around.value.set(cam.position.x + dir.x * 130, cam.position.z + dir.z * 130)
    // One shadow map covers the whole site near the ground and follows the vehicle above it.
    const follow = alt > 700
    sun.target.position.set(
      follow ? v.p.position.x : 0,
      follow ? v.p.position.y + 35 : 80,
      follow ? v.p.position.z : 0,
    )
    if (sun.userData.follow !== follow) {
      // Near the ground the map holds both pads; in flight it closes in on the vehicle.
      sun.userData.follow = follow
      const box = follow
        ? { left: -110, right: 110, top: 110, bottom: -110 }
        : { left: -330, right: 430, top: 300, bottom: -190 }
      Object.assign(sun.shadow.camera, box, { near: 5, far: 1700 })
      sun.shadow.camera.updateProjectionMatrix()
    }
    sun.position.copy(sun.target.position).addScaledVector(beam, 850)
    uniforms.shadowTex.value = sun.shadow.map?.texture ?? null
    uniforms.shadowOn.value = sun.shadow.map ? smooth(690, 420, alt) : 0
    air.update(scene, alt, beam, Math.abs(t - lastT) > 1)
    vol.uniforms.sun.value.copy(beam)
    updateEffects(s, clock, cam, game.trim)
    burst(s, renderer)
    pillar(s, renderer)
    if (s.v > 217.6 && s.v < 222.66) booster.p.visible = false
    terrain.position.y = plants.position.y = -high
    terrain.visible = alt < 17000 && !bare
    plants.visible = alt < 2600 && !bare && s.cast?.id !== 'nose'
    reflect(cam, high)
    // Seen from the low camera the catch steam parts to either side of the tower.
    vol.turn = view.id === 2 ? 2.62 : 1.05
    post(
      scene,
      cam,
      v.p,
      s.ship ? 54 : t < 37 ? 125 : 71,
      lastMenu !== menu ||
        Math.abs(t - lastT) > 1 ||
        (s.index ?? -1) !== lastShot ||
        lastView !== view.id ||
        (lastT <= 100 && t > 100) ||
        t < lastT ||
        (view.id === 3 && lastT < 37 && t >= 37),
      view.blur,
      s,
      high,
      beam,
      clock,
      alt,
      uniforms.day.value,
    )
    lastT = t
    lastShot = s.index ?? -1
    lastView = view.id
    lastMenu = menu
    return s
  }
  return { draw, renderer, scene, cam, uniforms, vol }
}
