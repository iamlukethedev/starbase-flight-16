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
  pad(ground, m)
  industry(ground, m)
  serviceArea(ground, m)
  const arms = tower(ground, m)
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
  const updateEffects = effects(scene, tex, m, booster, ship, uniforms, vol, compact)
  let w, h
  function resize() {
    w = innerWidth
    h = innerHeight
    renderer.setPixelRatio(
      (import.meta.env.DEV && window.filmScale) ||
        Math.min(
          devicePixelRatio,
          matchMedia('(pointer:coarse)').matches ? 1.42 : 1.75,
          Math.sqrt(3900000 / (w * h)),
        ),
    )
    renderer.setSize(w, h, false)
    cam.aspect = w / h
    cam.updateProjectionMatrix()
  }
  resize()
  addEventListener('resize', resize)
  const dir = V(),
    aim = V(),
    offset = V()
  const beam = V(),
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
  let lastT = -8,
    lastView = -1,
    lastMenu = false
  function draw(game, menu, view, clock) {
    const s = game.telemetry(),
      { t, alt, remaining: r } = s
    let orb = smooth(3000, 45000, alt)
    sunAt(t, beam)
    const noon = smooth(136, 152, t),
      space = smooth(9000, 60000, alt)
    uniforms.alt.value = alt
    uniforms.day.value = 0.21 * smooth(104, 158, t)
    uniforms.clock.value = clock
    uniforms.age.value = t < 34 ? t + 3 : 0
    uniforms.soot.value = smooth(0, 6, t)
    uniforms.cloudShift.value = s.ship ? 5200 : 0
    uniforms.cloudQuiet.value = s.ship ? 0.13 : 0.195
    scene.environmentIntensity = lerp(1.02, 0.62, space)
    hemi.intensity = lerp(0.16, 0.05, space)
    sun.intensity = lerp(4.45, 5.4, space)
    sun.color.copy(warm).lerp(white, Math.max(noon * 0.7, space))
    sun.castShadow = true
    oldPad.visible = alt < 4800
    arms(s, s.abort || 0)
    // Structures are close, so a light blue haze is enough for them.
    scene.fog.color.setRGB(0.36, 0.47, 0.6)
    scene.fog.density = lerp(0.00019, 0, smooth(200, 3000, alt))
    let high = Math.max(0, alt - 4000)
    ground.position.y = -high
    ground.visible = alt < 12000
    uniforms.drop.value = high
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
    terrain.position.y = plants.position.y = -high
    terrain.visible = alt < 17000
    plants.visible = alt < 2600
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
    lastView = view.id
    lastMenu = menu
    return s
  }
  return { draw, renderer, scene, cam, uniforms, vol }
}
