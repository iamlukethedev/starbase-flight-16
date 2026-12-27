import * as T from 'three'
import { box, bar, cyl, group, mesh, batch } from './models'
import { longFlaps } from './longlens'

// Surfaces and fittings that only the programme's close cameras ever see.
const random = (seed) => () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}
function canvas(w, h) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c.getContext('2d')
}
const texture = (g, srgb) => {
  const t = new T.CanvasTexture(g.canvas)
  t.anisotropy = 16
  if (srgb) t.colorSpace = T.SRGBColorSpace
  return t
}
// The ship's skin in front of the aft-looking camera. The canvas runs from tail (left) to
// nose (right) and from tiles (bottom) to steel (top), at 100 pixels per metre.
const LOW = 14,
  TOP = 41,
  FROM = -188,
  TO = -30,
  R = 4.53
export function hullArt(root) {
  const px = 150,
    w = (TOP - LOW) * px,
    arc = ((TO - FROM) / 180) * Math.PI * R,
    h = Math.round(arc * px)
  const g = canvas(w, h),
    f = canvas(w, h)
  const rnd = random(77)
  const X = (y) => (y - LOW) * px,
    A = (deg) => h - ((deg - FROM) / 180) * Math.PI * R * px
  // f holds roughness in green and metalness in blue.
  const both = (color, rough, metal, draw) => {
    g.fillStyle = g.strokeStyle = color
    draw(g)
    f.fillStyle = f.strokeStyle = `rgb(0,${Math.round(rough * 255)},${Math.round(metal * 255)})`
    draw(f)
  }
  both('#a9adb0', 0.36, 0.86, (c) => c.fillRect(0, 0, w, h))
  // Brushed steel mirrors sea, sky and flats as long bands down the hull.
  const sheen = g.createLinearGradient(0, 0, 0, A(-90))
  for (const [at, tone] of [
    [0, '#ced6dc'],
    [0.22, '#8c99a8'],
    [0.4, '#d6dbdd'],
    [0.52, '#788494'],
    [0.7, '#b4bac0'],
    [0.86, '#727c88'],
    [1, '#989a94'],
  ])
    sheen.addColorStop(at, tone)
  g.fillStyle = sheen
  g.fillRect(0, 0, w, A(-90))
  for (let i = 0; i < 1300; i++) {
    const y = rnd() * A(-90)
    g.fillStyle = `rgba(${rnd() > 0.5 ? '235,244,240' : '16,24,26'},${0.03 + rnd() * rnd() * 0.16})`
    g.fillRect(rnd() * w, y, 60 + rnd() * 500, 1 + rnd() * 5)
  }
  // Brush marks run round the barrel.
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(${rnd() > 0.5 ? '240,246,252' : '14,20,32'},${0.04 + rnd() * rnd() * 0.22})`
    g.fillRect(rnd() * w, rnd() * A(-90) - 200, 1 + rnd() ** 3 * 14, 60 + rnd() * 420)
  }
  const edge = A(-90),
    corner = X(32.7)
  both('#04060f', 0.95, 0, (c) => {
    c.fillRect(0, edge, w, h - edge)
    c.beginPath()
    // Corner and rake measured from the footage through the solved camera.
    c.moveTo(corner - 260, edge)
    c.lineTo(2877, edge + 36)
    c.lineTo(2953, 539)
    c.lineTo(3010, 500)
    c.lineTo(3060, 0)
    c.lineTo(w, 0)
    c.lineTo(w, h)
    c.closePath()
    c.fill()
  })
  // Sheets of slightly different tone, then seams that are broken and mostly lost in the dark.
  for (let i = 0; i < 170; i++) {
    const x = rnd() * corner,
      y = edge + 36 + Math.floor(rnd() * 16) * 50
    g.fillStyle = `rgba(${rnd() > 0.35 ? '84,94,122' : '0,0,0'},${0.05 + rnd() * rnd() * 0.3})`
    g.fillRect(x, y, 30 + rnd() * 110, 50 + Math.floor(rnd() * 3) * 50)
  }
  g.lineWidth = 1.8
  const joint = (x0, y0, x1, y1, light) => {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 90)
    for (let i = 0; i < n; i++) {
      const u = i / n,
        v = (i + 0.55 + rnd() * 0.45) / n,
        off = (rnd() - 0.5) * 3
      for (const [shift, tone] of [
        [0, 'rgba(0,0,0,.8)'],
        [1.6, `rgba(146,156,184,${light * rnd() * 1.6})`],
      ]) {
        g.strokeStyle = tone
        g.beginPath()
        g.moveTo(x0 + (x1 - x0) * u + off + shift, y0 + (y1 - y0) * u + off + shift)
        g.lineTo(x0 + (x1 - x0) * v + off + shift, y0 + (y1 - y0) * v + off + shift)
        g.stroke()
      }
    }
  }
  for (let i = 0; i < 46; i++) {
    const x = X(LOW + i * 0.6) + (rnd() - 0.5) * 30
    joint(x, x > corner ? 0 : edge, x + (rnd() - 0.5) * 12, h, i % 4 ? 0.24 : 0.5)
  }
  for (let i = 0; i < 16; i++) {
    const y = edge + 36 + i * 50 + (rnd() - 0.5) * 24
    joint(0, y, corner - 30 - rnd() * rnd() * 700, y, 0.12 + rnd() * 0.34)
  }
  // Short weld beads and clips along those joints.
  for (let i = 0; i < 520; i++) {
    g.fillStyle = `rgba(${rnd() > 0.4 ? '150,164,200' : '0,0,0'},${0.1 + rnd() * 0.35})`
    g.fillRect(rnd() * corner, edge + 36 + Math.floor(rnd() * 16) * 50 - 2, 2 + rnd() * 16, 2)
  }
  // Grime, pale dust, scuffs and nicks collected on the climb.
  for (let i = 0; i < 1100; i++) {
    g.fillStyle = `rgba(${rnd() > 0.45 ? '104,112,136' : '0,0,0'},${rnd() * rnd() * 0.22})`
    g.beginPath()
    g.ellipse(rnd() * w, edge + rnd() * (h - edge), 2 + rnd() * 44, 2 + rnd() * 22, rnd() * 3, 0, 7)
    g.fill()
  }
  for (let i = 0; i < 700; i++) {
    g.fillStyle = `rgba(150,158,180,${rnd() * rnd() * 0.2})`
    g.fillRect(rnd() * w, edge + rnd() * (h - edge), 1 + rnd() * 2, 6 + rnd() * 50)
  }
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * w,
      y = edge + rnd() * (h - edge)
    g.fillStyle = g.strokeStyle = `rgba(190,202,228,${0.08 + rnd() ** 3 * 0.6})`
    if (i % 7) g.fillRect(x, y, 1 + rnd() * 2, 1 + rnd() * 2)
    else {
      g.lineWidth = 1
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + (rnd() - 0.5) * 26, y + (rnd() - 0.5) * 12)
      g.stroke()
    }
  }
  // Hexagonal tiles, each outlined by its own fine joint, ending in a ragged edge.
  const s = 9,
    dx = s * 1.5,
    dy = s * Math.sqrt(3),
    border = [
      [0, 3112],
      [635, 3116],
      [774, 3120],
      [802, 3088],
      [835, 3049],
      [871, 3042],
      [941, 3026],
      [999, 2988],
      [1200, 2950],
      [1874, 2930],
    ],
    start = (y) => {
      const i = Math.max(
        1,
        border.findIndex(([v]) => v >= y),
      )
      const [a, p] = border[i - 1],
        [b, q] = border[i]
      return p + ((q - p) * (y - a)) / (b - a)
    }
  const hexagon = (x, y, r) => {
    g.beginPath()
    for (let k = 0; k < 6; k++)
      g.lineTo(x + r * Math.cos((k * Math.PI) / 3), y + r * Math.sin((k * Math.PI) / 3))
    g.closePath()
  }
  for (let i = 0; i < w / dx; i++)
    for (let j = 0; j < h / dy + 1; j++) {
      const x = i * dx,
        y = j * dy + (i % 2 ? dy / 2 : 0)
      const from = start(Math.min(h, Math.max(0, y)))
      if (x < from) continue
      const ragged = x < from + 14 + 11 * Math.sin(y * 0.011),
        v = 7 + rnd() * 11 + (rnd() > 0.93 ? 10 : 0)
      g.fillStyle = `rgb(${v},${v + 3},${v + 12})`
      hexagon(x, y, s)
      g.fill()
      // Each gap is packed by hand: most are all but lost in the dark, a few shine.
      g.lineWidth = ragged ? 0.95 : 0.65
      for (let k = 0; k < 6; k++) {
        const p = (k * Math.PI) / 3,
          q = p + Math.PI / 3
        g.strokeStyle = `rgba(176,192,222,${ragged ? 0.45 + rnd() * 0.5 : 0.1 + rnd() ** 2 * 0.36})`
        g.beginPath()
        g.moveTo(x + s * Math.cos(p), y + s * Math.sin(p))
        g.lineTo(x + s * Math.cos(q), y + s * Math.sin(q))
        g.stroke()
      }
    }
  // Larger tiles make the lit wedge low down: pale metal, each one thinly edged.
  const wedge = [
    [3124, 992],
    [3104, 926],
    [3052, 890],
    [2990, 968],
    [2996, 1106],
    [3108, 1110],
  ]
  const inside = (x, y) =>
    wedge.reduce((odd, [ax, ay], i) => {
      const [bx, by] = wedge[(i + 1) % wedge.length]
      return ay > y !== by > y && x < ax + ((bx - ax) * (y - ay)) / (by - ay) ? !odd : odd
    }, false)
  const big = 15
  const plate = (x, y, fill, line) => {
    hexagon(x, y, big)
    g.fillStyle = fill
    g.fill()
    g.lineWidth = 0.75
    g.strokeStyle = `rgba(214,226,244,${line})`
    g.stroke()
  }
  for (let i = 128; i < 144; i++)
    for (let j = 30; j < 46; j++) {
      const x = i * big * 1.5,
        y = (j + (i % 2) / 2) * big * Math.sqrt(3)
      if (inside(x, y) && x > start(y) - 6)
        plate(x, y, `rgba(108,124,160,${0.04 + rnd() * rnd() * 0.36})`, 0.6 + rnd() * 0.35)
    }
  for (const [x, y] of [
    [3158, 962],
    [3190, 1040],
    [3135, 1150],
  ])
    plate(x, y, 'rgba(4,7,18,.9)', 0.65)
  // Pins, chips and short bright dashes catch the sun all over the tiles.
  const specks = []
  for (let i = 0; i < 5600; i++) {
    const y = rnd() * h,
      x = start(y) + 4 + rnd() * (w - start(y))
    g.fillStyle = `rgba(228,237,255,${0.15 + rnd() ** 2 * 0.8})`
    g.beginPath()
    const r = rnd() > 0.94 ? 2.6 : 0.8 + rnd() * 0.9
    g.arc(x, y, r, 0, 7)
    g.fill()
    if (i % 2 === 0) specks.push([x, y, r * 0.9, i % 48 === 0 ? 7 + rnd() * 16 : 0])
    if (i % 24 === 0) {
      g.lineWidth = 1.4
      g.strokeStyle = `rgba(226,236,252,${0.25 + rnd() * 0.5})`
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + 6 + rnd() * 16, y - 4 + rnd() * 4)
      g.stroke()
    }
  }
  // White band across the tiles.
  both('#d9d9d2', 0.85, 0, (c) => c.fillRect(X(31.95), edge + 14, 17, 520))
  g.fillStyle = 'rgba(60,60,58,.45)'
  for (let i = 0; i < 87; i++) g.fillRect(X(31.95), edge + 14 + i * 6, 17, 1.4)
  // Rivet rows, stiffeners and tail number on the steel.
  g.fillStyle = 'rgba(24,28,33,.8)'
  for (const y of [26.2, 22.4, 18.6]) for (let i = 0; i < 46; i++) g.fillRect(X(y), edge + 90 - i * 15, 12, 5)
  for (const y of [32.1, 30.8, 28.5, 27.2, 24.9, 23.6, 21.1, 19.8]) {
    g.fillStyle = 'rgba(30,34,40,.55)'
    g.fillRect(X(y), 0, 2.5, edge)
    g.fillStyle = 'rgba(255,255,255,.5)'
    g.fillRect(X(y) + 3, 0, 2, edge)
    for (let at = 6; at < edge; at += 13) {
      g.fillStyle = 'rgba(40,46,50,.7)'
      g.fillRect(X(y) + 9, at, 3, 3)
      g.fillStyle = 'rgba(245,250,248,.7)'
      g.fillRect(X(y) + 12, at, 2, 2)
    }
  }
  // Rivets along the foot of the steel, and a column of raised clips.
  for (let x = 0; x < corner - 270; x += 14) {
    g.fillStyle = 'rgba(30,36,40,.75)'
    g.fillRect(x, edge - 10, 3, 3)
    g.fillStyle = 'rgba(245,250,246,.8)'
    g.fillRect(x + 3, edge - 10, 2, 2)
  }
  for (let at = 4; at < edge + 90; at += 17) {
    g.fillStyle = 'rgba(12,14,20,.8)'
    g.fillRect(X(29.75) - 4, edge + 90 - at + 5, 26, 6)
    g.fillStyle = 'rgba(214,222,224,.85)'
    g.fillRect(X(29.75) - 4, edge + 90 - at, 24, 6)
  }
  for (let i = 0; i < 400; i++) {
    g.fillStyle = `rgba(25,30,34,${rnd() * 0.5})`
    g.fillRect(rnd() * corner, rnd() * edge, 1.5 + rnd() * 3, 1.5 + rnd() * 3)
  }
  // Stencilled load table ahead of the tail number.
  g.fillStyle = 'rgba(20,24,30,.85)'
  for (let i = 0; i < 24; i++) g.fillRect(X(31.22) + i * 8, edge - 70, 3, 40 - (i % 5) * 3)
  g.fillRect(X(31.22), edge - 80, 190, 3)
  // The canvas runs tail to nose, so on the hull its x axis is seen from behind.
  g.save()
  g.translate(X(31.1), edge - 30)
  g.scale(-1, 1)
  g.fillStyle = '#0c0f18'
  g.font = '700 118px Arial, Helvetica, sans-serif'
  g.fillText('S43', 0, 0)
  g.restore()
  // A round access hatch: shadowed on one side, lit on the other, ringed by fasteners.
  const hatch = (from, to, a, b, width, tone, dx = 0) => {
    g.lineWidth = width
    g.strokeStyle = tone
    g.beginPath()
    g.ellipse(2660 + dx, 600, a, b, 0, from, to)
    g.stroke()
  }
  hatch(0, 7, 136, 56, 3, 'rgba(60,68,76,.7)')
  hatch(0, 7, 108, 42, 9, 'rgba(14,18,28,.9)')
  hatch(0.3, 3.4, 116, 47, 7, 'rgba(240,246,242,.85)', 4)
  hatch(3.3, 6.2, 98, 36, 4, 'rgba(232,240,236,.75)')
  g.fillStyle = 'rgba(30,36,44,.85)'
  for (let i = 0; i < 40; i++)
    g.fillRect(2660 + 126 * Math.cos(i / 6.37), 600 + 51 * Math.sin(i / 6.37), 3, 3)
  // Two paired ports.
  for (const [y, off] of [
    [LOW + 3074 / px, 72],
    [LOW + 2877 / px, 224],
    [LOW + 2573 / px, 265],
  ])
    for (const k of [-1, 1]) {
      g.lineWidth = 1.5
      g.fillStyle = '#000004'
      g.strokeStyle = 'rgba(150,164,196,.45)'
      g.beginPath()
      g.ellipse(X(y) + k * 8, edge + off, 6, 9, 0, 0, 7)
      g.fill()
      g.stroke()
    }
  // Direct sun burns out the steel toward the tail and flares off one patch of tiles.
  const e = canvas(w >> 1, h >> 1)
  e.scale(0.5, 0.5)
  e.fillStyle = '#000'
  e.fillRect(0, 0, w, h)
  e.fillStyle = 'rgb(7,10,21)'
  e.fillRect(0, edge, w, h - edge)
  const flare = e.createLinearGradient(0, 0, corner, 0)
  flare.addColorStop(0, '#fff')
  flare.addColorStop(0.42, '#d8dce2')
  flare.addColorStop(0.72, '#3a3d42')
  flare.addColorStop(1, '#000')
  e.fillStyle = flare
  e.fillRect(0, 0, corner, edge)
  for (let i = 0; i < 240; i++) {
    e.fillStyle = `rgba(0,0,0,${rnd() * 0.16})`
    e.fillRect(rnd() * corner, rnd() * edge, 40 + rnd() * 300, 1 + rnd() * 6)
  }
  // The sky lifts the whole steel band, most along its upper edge, with one hard highlight.
  e.globalCompositeOperation = 'lighter'
  const lift = e.createLinearGradient(0, 0, 0, edge)
  lift.addColorStop(0, 'rgb(196,212,232)')
  lift.addColorStop(0.3, 'rgb(128,148,176)')
  lift.addColorStop(0.62, 'rgb(62,80,112)')
  lift.addColorStop(1, 'rgb(30,44,72)')
  e.fillStyle = lift
  e.beginPath()
  e.moveTo(0, 0)
  e.lineTo(3060, 0)
  e.lineTo(2953, 539)
  e.lineTo(2877, edge)
  e.lineTo(0, edge)
  e.fill()
  e.save()
  e.clip()
  for (let i = 0; i < 520; i++) {
    e.fillStyle = `rgba(180,198,222,${rnd() * rnd() * 0.3})`
    e.fillRect(rnd() * corner, rnd() * edge - 150, 1 + rnd() ** 3 * 18, 50 + rnd() * 380)
  }
  e.restore()
  for (let i = 0; i < 260; i++) {
    e.fillStyle = `rgba(46,56,86,${rnd() * rnd() * 0.4})`
    e.beginPath()
    e.ellipse(rnd() * X(32), edge + rnd() * (h - edge), 6 + rnd() * 60, 3 + rnd() * 26, rnd() * 3, 0, 7)
    e.fill()
  }
  // Some glint whatever light falls on them.
  e.fillStyle = e.strokeStyle = 'rgba(196,212,244,.55)'
  e.lineWidth = 2
  for (const [x, y, r, dash] of specks) {
    e.beginPath()
    if (dash) {
      e.moveTo(x, y)
      e.lineTo(x + dash, y - dash * 0.25)
      e.stroke()
    } else {
      e.arc(x, y, r, 0, 7)
      e.fill()
    }
  }
  // Fine joints and print must survive the added light.
  e.globalCompositeOperation = 'multiply'
  e.globalAlpha = 0.6
  e.drawImage(g.canvas, 0, 0, w, edge, 0, 0, w, edge)
  // The panels' own seams, tones and scuffs show a little through the black.
  e.globalCompositeOperation = 'lighter'
  e.globalAlpha = 0.28
  e.drawImage(g.canvas, 0, edge, X(32), h - edge, 0, edge, X(32), h - edge)
  e.globalAlpha = 1
  e.globalCompositeOperation = 'lighter'
  for (const [at, k, tall] of [
    [0.42, 0.4, 24],
    [0.42, 0.85, 7],
    [0.74, 0.3, 9],
  ]) {
    const q = e.createLinearGradient(1600, 0, 3000, 0)
    q.addColorStop(0, `rgba(255,244,208,0)`)
    q.addColorStop(0.65, `rgba(255,244,208,${k})`)
    q.addColorStop(1, `rgba(255,244,208,0)`)
    e.fillStyle = q
    e.fillRect(1600, at * edge - tall / 2, 1400, tall)
  }
  e.globalCompositeOperation = 'source-over'
  const spot = (x, y, a, b, turn, strength) => {
    e.save()
    e.translate(x * w, y * h)
    e.rotate(turn)
    e.scale(a, b)
    const q = e.createRadialGradient(0, 0, 0, 0, 0, 1)
    q.addColorStop(0, `rgba(255,255,255,${strength})`)
    q.addColorStop(0.45, `rgba(225,232,245,${strength * 0.55})`)
    q.addColorStop(1, 'rgba(0,0,0,0)')
    e.fillStyle = q
    e.fillRect(-1, -1, 2, 2)
    e.restore()
  }
  spot(0.752, 0.515, 110, 80, 0, 0.09)
  spot(3042 / w, 966 / h, 68, 5, -0.3, 1)
  spot(0.9, 0.3, 300, 80, -0.3, 0.07)
  const geo = new T.CylinderGeometry(
    R,
    R,
    TOP - LOW,
    80,
    1,
    true,
    (FROM * Math.PI) / 180,
    ((TO - FROM) * Math.PI) / 180,
  )
  // u runs with the angle and v with height; the canvas has them the other way round.
  const uv = geo.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i))
  const rough = texture(f)
  const o = mesh(
    root,
    geo,
    new T.MeshStandardMaterial({
      map: texture(g, true),
      roughnessMap: rough,
      metalnessMap: rough,
      roughness: 1,
      metalness: 1,
      emissive: 0xffffff,
      emissiveMap: texture(e, true),
      emissiveIntensity: 0.9,
    }),
    0,
    (LOW + TOP) / 2,
    0,
  )
  o.castShadow = false
  boosterBelow(root, o)
  // Raceway cover riding over the shoulder of the hull.
  const a = (-46 * Math.PI) / 180
  const cover = group(root, 4.55 * Math.sin(a), 0, 4.55 * Math.cos(a))
  cover.rotation.y = a
  const steel = new T.MeshStandardMaterial({
      color: 0xc6cccd,
      metalness: 0.75,
      roughness: 0.32,
    }),
    shade = new T.MeshStandardMaterial({
      color: 0x11141a,
      metalness: 0.4,
      roughness: 0.6,
    })
  mesh(cover, new T.CapsuleGeometry(0.2, 8, 6, 16), steel, 0, 26.6, -0.05)
  for (let i = 0; i < 26; i++) box(cover, steel, 0, 4 + i * 0.9, 0.1, 0.5, 0.3, 0.34)
  // Clips, unions and a pipe run crowd both sides of the fairing.
  for (let i = 0; i < 74; i++) {
    const y = 4 + i * 0.37
    box(
      cover,
      i % 3 ? steel : shade,
      (i % 2 ? 0.3 : -0.3) + rnd() * 0.06,
      y,
      0.05,
      0.12,
      0.08 + rnd() * 0.12,
      0.14,
    )
  }
  mesh(cover, new T.CylinderGeometry(0.035, 0.035, 28, 6), steel, -0.42, 17, 0.06)
  // The white lamp that caps the fairing toward the nose.
  const lamp = new T.MeshBasicMaterial({ color: new T.Color(1.1, 1.14, 1.1) })
  box(cover, steel, 0, 30.95, 0.02, 0.46, 0.7, 0.34)
  mesh(cover, new T.SphereGeometry(0.095, 12, 8), lamp, 0, 31.25, 0.19)
  batch(cover)
  cover.traverse((o) => (o.castShadow = false))
  o.userData.fittings = [
    [steel, 0x1c2a48],
    [shade, 0x05070d],
    [lamp, 0x223458],
  ].map(([mat, dusk]) => [mat, mat.color.clone(), new T.Color(dusk)])
  return { group: o, cover, glare: o.material }
}
// The director leaves the stacked booster out of the shots along the ship's own skin, so this
// stand-in carries the stack on down to its engines: hoops, interstage and two grid fins.
// The canvas maps as the hull art does: tail to nose, tiles below and steel above.
function entryArt() {
  const g = canvas(1024, 512),
    rnd = random(41)
  const edge = 512 * ((-90 - FROM) / (TO - FROM)),
    split = 512 - edge
  const near = g.createLinearGradient(0, 0, 1024, 0)
  near.addColorStop(0.25, 'rgba(62,88,142,0)')
  near.addColorStop(0.75, 'rgb(62,88,142)')
  for (let y = split; y < 512;) {
    const tall = 6 + rnd() * 11
    for (let x = rnd() * 60; x < 1024;) {
      const long = 24 + rnd() * 90
      g.globalAlpha = rnd() * rnd() * 0.55
      g.fillStyle = near
      g.fillRect(x, y, long, tall)
      g.globalAlpha = 0.85
      g.fillStyle = '#000004'
      g.fillRect(x + long, y, 2.5, tall)
      x += long
    }
    g.fillRect(0, y, 1024, rnd() < 0.2 ? 3.5 : 1.5)
    g.globalAlpha = 0.3
    g.fillStyle = near
    g.fillRect(0, y + 3, 1024, 1)
    y += tall
  }
  g.globalAlpha = 1
  for (let i = 0; i < 90; i++) {
    const x = rnd() * 1024,
      y = rnd() * split,
      r = 8 + rnd() * 34
    const q = g.createRadialGradient(x, y, 0, x, y, r)
    q.addColorStop(0, `rgba(0,0,10,${0.2 + rnd() * 0.45})`)
    q.addColorStop(1, 'rgba(0,0,10,0)')
    g.fillStyle = q
    g.fillRect(x - r, y - r, 2 * r, 2 * r)
  }
  g.fillStyle = 'rgba(132,160,212,.34)'
  for (const at of [0.13, 0.37, 0.64, 0.93])
    for (let x = 520; x < 1024; x += 7) g.fillRect(x, at * split, 1, 1)
  for (let x = 540; x < 1024; x += 110) for (let y = 8; y < split; y += 7) g.fillRect(x, y, 1, 2)
  return g
}

function boosterBelow(root, hull) {
  const g = canvas(1024, 2048),
    rnd = random(23)
  // u runs round the barrel: sunlit steel on the raceway side, shadow toward the tiles.
  const round = g.createLinearGradient(0, 0, 1024, 0)
  for (const [at, tone] of [
    [0, '#dfe6ec'],
    [0.2, '#f4f6f4'],
    [0.34, '#b9c4d2'],
    [0.5, '#39425a'],
    [0.64, '#222a40'],
    [0.76, '#8794aa'],
    [1, '#dfe6ec'],
  ])
    round.addColorStop(at, tone)
  g.fillStyle = round
  g.fillRect(0, 0, 1024, 2048)
  const Y = (y) => (-y / 71) * 2048
  for (let y = -6; y > -70; y -= 3.6) {
    g.fillStyle = 'rgba(30,36,50,.72)'
    g.fillRect(0, Y(y), 1024, 17)
    g.fillStyle = 'rgba(255,255,255,.45)'
    g.fillRect(0, Y(y) + 17, 1024, 8)
  }
  for (let i = 0; i < 160; i++) {
    g.fillStyle = `rgba(${rnd() > 0.5 ? '255,255,255' : '24,30,44'},${rnd() * 0.3})`
    g.fillRect(rnd() * 1024, rnd() * 2048, 2 + rnd() * 9, 20 + rnd() * 150)
  }
  // Open interstage struts, then the hoop that carries the fins.
  g.fillStyle = '#10141f'
  g.fillRect(0, Y(-0.3), 1024, Y(-3.4) - Y(-0.3))
  g.strokeStyle = '#b7bec8'
  g.lineWidth = 8
  for (let x = 0; x < 1024; x += 56) {
    g.beginPath()
    g.moveTo(x, Y(-0.3))
    g.lineTo(x + 28, Y(-3.4))
    g.lineTo(x + 56, Y(-0.3))
    g.stroke()
  }
  for (const [y, t] of [
    [-3.4, 1],
    [-9, 0.5],
    [-41, 0.7],
    [-66, 1.2],
  ]) {
    g.fillStyle = '#1b202e'
    g.fillRect(0, Y(y), 1024, Y(y - t) - Y(y))
  }
  const skin = new T.MeshBasicMaterial({
    map: texture(g, true),
    color: 0xd8dce0,
  })
  const hold = group(hull, 0, -(LOW + TOP) / 2, 0)
  const barrel = mesh(hold, new T.CylinderGeometry(4.5, 4.5, 71, 48, 1, true, -1.2), skin, 0, -34.1, 0)
  barrel.scale.y = 70.9 / 71
  const n = canvas(128, 128)
  n.strokeStyle = '#1c2230'
  n.lineWidth = 3
  for (let i = -128; i < 256; i += 16) {
    n.beginPath()
    n.moveTo(i, 0)
    n.lineTo(i + 128, 128)
    n.moveTo(i, 128)
    n.lineTo(i + 128, 0)
    n.stroke()
  }
  n.lineWidth = 10
  n.strokeRect(0, 0, 128, 128)
  const lattice = new T.MeshBasicMaterial({
    map: texture(n, true),
    alphaTest: 0.3,
    side: T.DoubleSide,
  })
  for (const at of [-2.3, 0.85]) {
    const fin = group(hold, 0, -4.6, 0)
    fin.rotation.y = at
    mesh(fin, new T.PlaneGeometry(2.6, 2.2).rotateX(-Math.PI / 2), lattice, 0, 0, 5.6)
    box(fin, new T.MeshBasicMaterial({ color: 0x141926 }), 0, 0, 4.7, 1.2, 0.9, 0.9)
  }
  // Weld hoops, dashes and a stringer break up the burnt-out skirt of the ship itself.
  const line = new T.MeshBasicMaterial({ color: 0x59636f })
  const hoop = new T.CylinderGeometry(4.54, 4.54, 0.22, 64, 1, true, -1.45, 2.3)
  for (const y of [2.2, 4.6, 7.6, 10.8]) mesh(hold, hoop, line, 0, y, 0)
  for (let i = 0; i < 40; i++) {
    const a = -1.4 + i * 0.056
    box(hold, line, 4.54 * Math.sin(a), 13.2, 4.54 * Math.cos(a), 0.1, 0.9, 0.05, 0, a)
  }
  for (const a of [-0.55, 0.35])
    box(hold, line, 4.55 * Math.sin(a), 7.5, 4.55 * Math.cos(a), 0.12, 13, 0.05, 0, a)
  batch(hold)
  // The one warm streak the sun still draws during entry.
  const streak = mesh(
    hull,
    new T.CylinderGeometry(R + 0.012, R + 0.012, 9, 3, 1, true, (-63 * Math.PI) / 180, 0.012),
    new T.MeshBasicMaterial({ color: new T.Color(0.9, 0.62, 0.34) }),
    0,
    4,
    0,
  )
  streak.visible = false
  // Low blue light picks out tile rows along the belly and rivet rows on the steel.
  const weather = mesh(
    hull,
    hull.geometry.clone().scale(1.0012, 1, 1.0012),
    new T.MeshBasicMaterial({
      map: texture(entryArt(), true),
      transparent: true,
      depthWrite: false,
    }),
  )
  weather.visible = weather.castShadow = false
  hold.traverse((o) => (o.castShadow = o.receiveShadow = false))
  // Shown only while the real booster sits hidden under the ship; it takes effect next frame.
  let booster
  const at = new T.Vector3()
  hull.onBeforeRender = () => {
    booster ??= root.parent?.parent?.children.find((c) => c.userData.booster)
    if (!booster) return
    at.setFromMatrixPosition(root.matrixWorld)
    // The aft camera sees the stack on the card in afttail.js instead.
    hold.visible = clock > 182 && !booster.visible && Math.abs(at.distanceTo(booster.position) - 71) < 1
    // Entry leaves the booster a hundred kilometres below. The low sun then hardly reaches
    // this side, and the steel mirrors nothing but deep blue sky.
    const entry = clock > 450
    hull.material.color.setRGB(...(entry ? [0.16, 0.24, 0.5] : [1, 1, 1]))
    hull.material.emissive.setRGB(...(entry ? [0.045, 0.08, 0.2] : [1, 1, 1]))
    streak.visible = weather.visible = entry
    for (const [mat, day, dusk] of hull.userData.fittings) mat.color.copy(entry ? dusk : day)
  }
}
// Hot-stage crown: V struts between two hoops around the forward dome.
export function crown(p, m) {
  const g = group(p)
  const steel = new T.MeshStandardMaterial({
      color: 0xc6c0b4,
      metalness: 0.9,
      roughness: 0.32,
    }),
    dull = new T.MeshStandardMaterial({
      color: 0x3a3937,
      metalness: 0.5,
      roughness: 0.6,
    })
  const N = 26,
    lower = 66.9,
    upper = 71
  mesh(g, new T.CylinderGeometry(4.54, 4.54, 0.3, 96, 1, true), steel, 0, upper, 0)
  const inner = steel.clone()
  inner.side = T.DoubleSide
  mesh(g, new T.CylinderGeometry(4.42, 4.42, 0.3, 96, 1, true), inner, 0, upper, 0)
  mesh(g, new T.RingGeometry(4.42, 4.54, 96).rotateX(-Math.PI / 2), steel, 0, upper + 0.15, 0)
  // One strut shape, drawn out to a long point at the foot, shared by every leg.
  const leg = new T.LatheGeometry(
    [
      [0.08, -0.5],
      [0.45, -0.42],
      [1, -0.28],
      [1, 0.32],
      [0.4, 0.43],
      [0.35, 0.5],
    ].map(([x, y]) => new T.Vector2(x, y)),
    10,
  )
  const from = new T.Vector3(),
    to = new T.Vector3()
  const strut = (a, b) => {
    from.set(4.6 * Math.sin(a), lower, 4.6 * Math.cos(a))
    to.set(4.48 * Math.sin(b), upper - 0.12, 4.48 * Math.cos(b))
    const o = mesh(g, leg, steel, (from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2)
    o.scale.set(0.105, from.distanceTo(to), 0.105)
    o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), to.sub(from).normalize())
  }
  for (let i = 0; i < N; i++) {
    const a = (i * 2 * Math.PI) / N,
      d = (2 * Math.PI) / N
    strut(a - 0.011, a - d * 0.45)
    strut(a + 0.011, a + d * 0.45)
  }
  // A few small fittings, unevenly spaced.
  for (const [a, y] of [
    [0.4, lower - 0.35],
    [1.45, lower - 0.55],
    [2.55, lower - 0.3],
    [3.5, lower - 0.5],
    [4.65, lower - 0.4],
    [5.6, lower - 0.6],
  ])
    box(g, dull, 4.6 * Math.sin(a), y, 4.6 * Math.cos(a), 0.24, 0.3, 0.1, 0, a)
  for (const a of [0.73, 2.42, 3.87, 5.32])
    box(g, dull, 4.56 * Math.sin(a), upper + 0.16, 4.56 * Math.cos(a), 0.22, 0.24, 0.12, 0, a)
  batch(g)
  // Heat-stained bronze dome, painted as it is seen from above.
  const c = canvas(1024, 1024),
    rnd = random(31)
  const disc = (x, y, r, inside, edge) => {
    const q = c.createRadialGradient(x, y, 0, x, y, r)
    q.addColorStop(0, inside)
    q.addColorStop(0.82, inside)
    q.addColorStop(1, edge)
    c.fillStyle = q
    c.beginPath()
    c.arc(x, y, r, 0, 7)
    c.fill()
  }
  c.fillStyle = '#a78b66'
  c.fillRect(0, 0, 1024, 1024)
  for (let i = 0; i < 170; i++) {
    const tint = ['58,40,30,.3', '176,128,78,.26', '96,104,124,.2', '214,186,140,.2', '34,27,24,.34'][i % 5]
    disc(rnd() * 1024, rnd() * 1024, 25 + rnd() * 110, `rgba(${tint})`, 'rgba(0,0,0,0)')
  }
  // Perforated shield: rings of small holes.
  c.fillStyle = 'rgba(26,18,12,.8)'
  for (let r = 150; r < 500; r += 17)
    for (let k = 0, n = Math.round(r / 3); k < n; k++) {
      const t = (k / n) * Math.PI * 2 + r
      c.beginPath()
      c.arc(512 + r * Math.cos(t), 512 + r * Math.sin(t), 3.3, 0, 7)
      c.fill()
    }
  // Overlapping scorched patches round the crown.
  c.lineWidth = 3
  const patch = (x, y, r, tone) => {
    disc(x, y, r, tone, 'rgba(30,20,14,.55)')
    c.strokeStyle = 'rgba(196,170,130,.55)'
    for (const k of [1, 0.62]) {
      c.beginPath()
      c.arc(x, y, r * k, 0, 7)
      c.stroke()
    }
  }
  for (let i = 0; i < 6; i++) {
    const t = (i / 6) * Math.PI * 2 + 0.3
    patch(
      512 + 250 * Math.cos(t),
      512 + 250 * Math.sin(t),
      112,
      i % 2 ? 'rgba(62,46,36,.6)' : 'rgba(104,100,104,.45)',
    )
  }
  patch(512, 512, 150, 'rgba(74,58,46,.62)')
  c.strokeStyle = 'rgba(30,22,16,.7)'
  for (let i = 0; i < 24; i++) {
    const t = (i / 24) * Math.PI * 2
    c.beginPath()
    c.moveTo(512 + 165 * Math.cos(t), 512 + 165 * Math.sin(t))
    c.lineTo(512 + 512 * Math.cos(t), 512 + 512 * Math.sin(t))
    c.stroke()
  }
  const skin = new T.MeshStandardMaterial({
    map: texture(c, true),
    metalness: 0.62,
    roughness: 0.42,
    envMapIntensity: 1.9,
  })
  const shell = new T.SphereGeometry(4.5, 96, 32, 0, Math.PI * 2, 0, Math.PI / 2)
  const at = shell.attributes.position,
    uv = shell.attributes.uv
  for (let i = 0; i < at.count; i++) uv.setXY(i, 0.5 + at.getX(i) / 9, 0.5 - at.getZ(i) / 9)
  const dome = mesh(g, shell, skin, 0, 66.95, 0)
  dome.scale.y = 0.73
  // Streaked steel band under the struts, just proud of the hull's own fittings.
  const w = canvas(1024, 64)
  w.fillStyle = '#9d9483'
  w.fillRect(0, 0, 1024, 64)
  for (let i = 0; i < 260; i++) {
    w.fillStyle = i % 2 ? `rgba(48,42,34,${0.08 + rnd() * 0.3})` : `rgba(206,198,180,${0.08 + rnd() * 0.25})`
    w.fillRect(rnd() * 1024, rnd() * 30 - 8, 1 + rnd() * 7, 30 + rnd() * 60)
  }
  mesh(
    g,
    new T.CylinderGeometry(4.585, 4.585, 1.4, 96, 1, true),
    new T.MeshStandardMaterial({ map: texture(w, true), metalness: 0.45, roughness: 0.5 }),
    0,
    66.74,
    0,
  )
  // Entry and landing leave the barrel sooty, streaked below every strut.
  const b = canvas(2048, 1024)
  const soot = b.createLinearGradient(0, 0, 0, 1024)
  soot.addColorStop(0, '#8d8778')
  soot.addColorStop(0.1, '#6a655b')
  soot.addColorStop(0.5, '#4d4a45')
  soot.addColorStop(1, '#413f3c')
  b.fillStyle = soot
  b.fillRect(0, 0, 2048, 1024)
  const smear = (x, y, w, h, tone, k) => {
    b.save()
    b.translate(x, y)
    b.scale(w, h)
    const q = b.createRadialGradient(0, 0, 0, 0, 0, 1)
    q.addColorStop(0, `rgba(${tone},${k})`)
    q.addColorStop(1, `rgba(${tone},0)`)
    b.fillStyle = q
    b.fillRect(-1, -1, 2, 2)
    b.restore()
  }
  for (let i = 0; i < 90; i++)
    smear(
      rnd() * 2048,
      rnd() * 1024,
      40 + rnd() * 160,
      90 + rnd() * 300,
      i % 3 ? '26,24,23' : '168,158,138',
      0.12 + rnd() * 0.24,
    )
  for (let i = 0; i < 36; i++)
    smear((i * 1024) / 18 + rnd() * 30, 150, 13 + rnd() * 14, 160 + rnd() * 260, '18,17,17', 0.75)
  for (let i = 0; i < 260; i++)
    smear(
      rnd() * 2048,
      rnd() * 900,
      1.5 + rnd() * 4,
      40 + rnd() * 190,
      i % 2 ? '14,13,13' : '190,182,166',
      0.1 + rnd() * 0.26,
    )
  for (const y of [70, 330, 610, 880]) {
    b.fillStyle = 'rgba(16,15,15,.5)'
    b.fillRect(0, y, 2048, 2)
  }
  // Vapour and frost close the gap between the stages until the climb blows them clear.
  g.frosted = mesh(
    g,
    new T.CylinderGeometry(4.62, 4.62, 9.5, 64, 1, true),
    new T.MeshStandardMaterial({
      color: 0xb4bfce,
      metalness: 0,
      roughness: 0.9,
    }),
    0,
    67.6,
    0,
  )
  g.sleeve = mesh(
    g,
    new T.CylinderGeometry(4.61, 4.61, 24, 96, 1, true),
    new T.MeshStandardMaterial({
      map: texture(b, true),
      metalness: 0.8,
      roughness: 0.36,
    }),
    0,
    54.1,
    0,
  )
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true
  })
  return g
}
// Walkways, the rail pad, cable trays and lamp masts on top of the programme's catch arms.
export function dressArm(arm, kit, side) {
  const { steel, dark, grating, worn, wood } = kit
  const at = (mat, x, y, q, a, b, c, rz) => box(arm, mat, x, y, side * q, a, b, c, rz)
  // Segmented rail pad along the inner chord.
  for (let i = 0; i < 44; i++)
    at(wood, -5 - i * 0.56, 0.1 + (((i * 7) % 5) - 2) * 0.012, -0.55, 0.5, 0.14, 0.62)
  at(dark, -15, -0.02, -0.55, 30, 0.12, 0.8)
  at(dark, -15, 0.12, -0.08, 29.6, 0.22, 0.24)
  // Open grating walkway, cable tray and hoses on the outer half.
  for (let i = 0; i < 76; i++) at(grating, -1 - i * 0.38, 0, 0.9, 0.09, 0.08, 1.5)
  for (const q of [0.15, 0.9, 1.65]) at(grating, -15, 0, q, 29, 0.09, 0.09)
  for (const [q, h] of [
    [1.82, 0.16],
    [2.06, 0.11],
    [2.26, 0.09],
  ])
    at(dark, -15, 0.12, q, 29.5, h, h)
  for (let i = 0; i < 15; i++) {
    const x = -1.4 - i * 2
    at(worn, x, 0.12, 2.05, 0.18, 0.26, 0.75)
    at(dark, x, -0.55, 2.3, 0.14, 0.14, 1.9)
    at(steel, x, -1.5, 2.3, 0.12, 2.6, 0.12, i % 2 ? 0.45 : -0.45)
  }
  // Outer ladder frame with its posts.
  for (const [y, q] of [
    [-0.55, 3.2],
    [0.3, 3.2],
    [0.95, 3.2],
  ])
    at(dark, -15, y, q, 29, 0.09, 0.09)
  for (let i = 0; i < 25; i++) at(dark, -1 - i * 1.17, 0.2, 3.2, 0.08, 1.55, 0.08)
  // Cabinets and valve blocks.
  for (let i = 0; i < 9; i++)
    at(i % 3 ? dark : worn, -3 - i * 3.1, 0.3, 1.45 - (i % 2) * 0.9, 0.8 + (i % 3) * 0.25, 0.45, 0.5)
  // Two slim lamp masts.
  for (const x of [-10, -29]) {
    at(steel, x, 1.4, 3.3, 0.1, 2.9, 0.1)
    for (let i = 0; i < 3; i++) {
      at(dark, x, 1.9 + i * 0.4, 3.3, 0.07, 0.06, 0.7)
      for (const q of [2.98, 3.62]) at(dark, x, 1.9 + i * 0.4, q, 0.2, 0.17, 0.16)
    }
  }
  // Dense bracing under the walkway.
  for (let i = 0; i < 20; i++) {
    const x = -1 - i * 1.45
    bar(arm, dark, x, -0.5, side * 1.4, x - 1.45, -1.9, side * 3.1, 0.17)
    bar(arm, steel, x, -1.9, side * 3.1, x - 1.45, -0.5, side * 1.4, 0.13)
    at(dark, x, -1.2, 2.25, 0.16, 0.16, 1.9)
  }
  for (const q of [1.45, 3.1]) at(dark, -15, q < 2 ? -0.5 : -1.9, q, 29, 0.26, 0.26)
}
// Plumbing in front of the grid-fin camera, painted where the lens sees it (1280 by 720):
// rounded dark feed lines, gold-lit fairings and the polished transport saddle.
export function finRig(root) {
  const g = group(root),
    k = 360 / Math.tan((37.5 * Math.PI) / 180),
    Z = 3,
    W = 340,
    S = 3,
    c = canvas(W * S, 720 * S),
    rnd = random(41)
  c.scale(S, S)
  c.lineCap = c.lineJoin = 'round'
  const trace = (points) => {
    c.beginPath()
    for (const p of points) c.lineTo(...p)
  }
  const fill = (points, paint) => {
    trace(points)
    c.closePath()
    c.fillStyle = paint
    c.fill()
  }
  const stroke = (points, width, paint) => {
    trace(points)
    c.lineWidth = width
    c.strokeStyle = paint
    c.stroke()
  }
  const shade = (x0, y0, x1, y1, stops) => {
    const q = c.createLinearGradient(x0, y0, x1, y1)
    stops.forEach(([at, tone]) => q.addColorStop(at, tone))
    return q
  }
  // A tapered tube, shaded across its width.
  const tube = (x0, y0, r0, x1, y1, r1, stops) => {
    const r = (r0 + r1) / 2,
      x = (x0 + x1) / 2
    fill(
      [
        [x0 - r0, y0],
        [x0 + r0, y0],
        [x1 + r1, y1],
        [x1 - r1, y1],
      ],
      shade(x - r, 0, x + r, 0, stops),
    )
  }
  const iron = [
    [0, '#05070e'],
    [0.28, '#111a2e'],
    [0.44, '#66758f'],
    [0.56, '#1a2338'],
    [0.86, '#04060c'],
    [1, '#33558c'],
  ]
  // Housing behind the outer line, then the two long runs down the hull.
  fill(
    [
      [204, -5],
      [266, -5],
      [280, 150],
      [296, 345],
      [276, 300],
      [232, 215],
      [218, 90],
    ],
    shade(204, 0, 300, 0, [
      [0, 'rgba(8,12,26,.94)'],
      [0.6, 'rgba(3,5,12,.98)'],
      [1, 'rgba(10,18,36,.98)'],
    ]),
  )
  tube(84, -5, 17, 100, 346, 4, [
    [0, 'rgba(6,10,22,.9)'],
    [0.5, 'rgba(46,62,94,.92)'],
    [1, 'rgba(4,8,18,.9)'],
  ])
  tube(290, -5, 31, 294, 346, 6, iron)
  tube(226, 70, 7, 282, 346, 2.5, [
    [0, '#0a1020'],
    [0.5, '#8494ad'],
    [1, '#0a1020'],
  ])
  // Collars on the outer line, unevenly spaced and each caught differently by the light.
  for (const [y, lit] of [
    [128, 0.5],
    [142, 0.25],
    [236, 0.6],
    [266, 0.3],
    [306, 0.45],
    [322, 0.7],
    [336, 0.3],
  ]) {
    const u = y / 346,
      x = 290 + 4 * u,
      r = 31 - 25 * u + 1.5
    stroke(
      [
        [x - r, y - 2],
        [x, y + r * 0.22],
        [x + r, y - 4],
      ],
      4.5 - 2.5 * u,
      '#02040a',
    )
    stroke(
      [
        [x - r * 0.7, y + r * 0.1 - 3],
        [x, y + r * 0.22 - 3],
      ],
      1.2,
      `rgba(172,190,220,${lit})`,
    )
  }
  // Gold foil fairings where the low sun reaches under the housing.
  const gold = (points, x, y, r, k) => {
    fill(points, '#0b0c12')
    c.save()
    trace(points)
    c.clip()
    const q = c.createRadialGradient(x, y, 0, x, y, r)
    q.addColorStop(0, `rgba(222,214,188,${k * 0.8})`)
    q.addColorStop(0.35, `rgba(132,114,84,${k * 0.8})`)
    q.addColorStop(1, 'rgba(40,30,18,0)')
    c.fillStyle = q
    c.fillRect(x - r, y - r, r * 2, r * 2)
    for (let i = 0; i < 26; i++) {
      c.fillStyle = `rgba(${rnd() > 0.5 ? '255,236,190' : '10,10,14'},${rnd() * 0.3})`
      c.fillRect(x - r + rnd() * r * 2, y - r + rnd() * r * 2, 1 + rnd() * 9, 1 + rnd() * 3)
    }
    c.restore()
  }
  gold(
    [
      [207, 157],
      [236, 164],
      [252, 170],
      [281, 153],
      [284, 176],
      [252, 196],
      [234, 190],
      [210, 184],
    ],
    240,
    170,
    40,
    1,
  )
  gold(
    [
      [241, 246],
      [260, 254],
      [288, 244],
      [289, 262],
      [266, 274],
      [245, 266],
    ],
    258,
    258,
    30,
    0.95,
  )
  gold(
    [
      [260, 283],
      [292, 279],
      [290, 294],
      [266, 298],
    ],
    274,
    287,
    20,
    0.7,
  )
  stroke(
    [
      [281, 148],
      [285, 158],
    ],
    3,
    '#e8efff',
  )
  // Both edges of the saddle bow inward; `u` runs from the left tip over a shoulder to the right tip.
  const bez = (p, t) => {
    const k = 1 - t
    return [0, 1].map(
      (i) => k * k * k * p[0][i] + 3 * k * k * t * p[1][i] + 3 * k * t * t * p[2][i] + t * t * t * p[3][i],
    )
  }
  const sides = [
    [
      [
        [94, 357],
        [118, 340],
        [138, 302],
        [146, 256],
      ],
      [
        [146, 256],
        [176, 292],
        [236, 318],
        [292, 355],
      ],
    ],
    [
      [
        [94, 357],
        [114, 376],
        [130, 414],
        [138, 462],
      ],
      [
        [138, 462],
        [178, 430],
        [236, 398],
        [292, 355],
      ],
    ],
  ]
  const rail = (side, u) => bez(sides[side][u < 0.38 ? 0 : 1], u < 0.38 ? u / 0.38 : (u - 0.38) / 0.62)
  const edge = (side) => Array.from({ length: 41 }, (_, i) => rail(side, i / 40))
  const cone = [...edge(0), ...edge(1).reverse()]
  // Crumpled mirror steel: cloud and black sky, creased along the bow of the dish.
  const grid = (x, y) => {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
    return n - Math.floor(n)
  }
  const noise = (x, y) => {
    const i = Math.floor(x),
      j = Math.floor(y),
      u = (x - i) * (x - i) * (3 - 2 * (x - i)),
      v = (y - j) * (y - j) * (3 - 2 * (y - j)),
      a = grid(i, j) + (grid(i + 1, j) - grid(i, j)) * u,
      b = grid(i, j + 1) + (grid(i + 1, j + 1) - grid(i, j + 1)) * u
    return a + (b - a) * v
  }
  const dish = canvas(440, 440),
    pixels = dish.createImageData(440, 440),
    ramp = [
      [0, 16, 27, 52],
      [0.32, 52, 76, 118],
      [0.55, 98, 129, 178],
      [0.76, 146, 176, 220],
      [1, 232, 242, 255],
    ]
  for (let j = 0; j < 440; j++)
    for (let i = 0; i < 440; i++) {
      const x = 90 + i / 2,
        y = 248 + j / 2,
        bow = x - (y - 358) * (y - 358) * 0.0045 * Math.min(1, (290 - x) / 120),
        warp = noise(x * 0.045, y * 0.045) * 2.4,
        fold = 1 - Math.abs(noise(bow * 0.085 + warp, y * 0.022 + warp) * 2 - 1),
        crease = 1 - Math.abs(noise(bow * 0.21 + warp * 2, y * 0.085) * 2 - 1)
      let t =
        0.55 +
        (noise(bow * 0.033 + 5, y * 0.012) - 0.5) * 0.8 +
        (noise(x * 0.12, y * 0.022 + warp) - 0.5) * 0.17 +
        (noise(x * 0.34, y * 0.09 + warp) - 0.5) * 0.18 +
        fold ** 6 * 0.07 +
        crease ** 9 * 0.13 * noise(x * 0.04 + 9, y * 0.04) +
        (grid(i, j) - 0.5) * 0.17
      t = Math.max(0, Math.min(1, t))
      let k = 1
      while (ramp[k][0] < t) k++
      const [a, b] = [ramp[k - 1], ramp[k]],
        f = (t - a[0]) / (b[0] - a[0])
      pixels.data.set([1, 2, 3].map((n) => a[n] + (b[n] - a[n]) * f).concat(255), (j * 440 + i) * 4)
    }
  dish.putImageData(pixels, 0, 0)
  c.save()
  trace(cone)
  c.clip()
  c.drawImage(dish.canvas, 90, 248, 220, 220)
  // The dish falls into shadow at its shoulders and along the lee of each rail.
  fill(
    cone,
    shade(96, 250, 180, 350, [
      [0, 'rgba(8,14,34,.4)'],
      [1, 'rgba(8,14,34,0)'],
    ]),
  )
  for (const side of [0, 1]) stroke(edge(side), 15, 'rgba(8,14,34,.34)')
  c.restore()
  // Heavy curved straps across the dish, their lips catching light only here and there.
  const strap = (p, width, lip) => {
    const at = (t, dx) => [bez(p, t)[0] + dx, bez(p, t)[1]]
    stroke(
      Array.from({ length: 25 }, (_, i) => at(i / 24, 0)),
      width,
      '#060a16',
    )
    for (let i = 0; i < 24; i++) {
      const k = grid(i, width)
      if (k > 0.3)
        stroke([at(i / 24, width * 0.6), at((i + 1) / 24, width * 0.6)], 0.6 + k, `${lip}${k * 0.7})`)
    }
  }
  strap(
    [
      [149, 268],
      [170, 318],
      [171, 390],
      [144, 452],
    ],
    7.5,
    'rgba(196,172,126,',
  )
  strap(
    [
      [205, 296],
      [244, 326],
      [247, 392],
      [208, 424],
    ],
    5.5,
    'rgba(198,216,248,',
  )
  strap(
    [
      [132, 318],
      [117, 342],
      [118, 376],
      [129, 402],
    ],
    3.5,
    'rgba(140,166,214,',
  )
  // The rim: a dark rail carrying a bright broken edge and rows of polished tie-down knobs.
  const bead = (x, y, r, k) => {
    const q = c.createRadialGradient(x, y, 0, x, y, r)
    q.addColorStop(0, `rgba(238,246,255,${k})`)
    q.addColorStop(0.45, `rgba(170,198,240,${k * 0.6})`)
    q.addColorStop(1, 'rgba(120,150,210,0)')
    c.fillStyle = q
    c.fillRect(x - r, y - r, r * 2, r * 2)
  }
  for (const side of [0, 1]) {
    const up = side ? 1 : -1
    stroke(edge(side), 5, '#070c1a')
    for (let i = 0; i < 40; i++)
      if (grid(i, side) > 0.35)
        stroke(
          [rail(side, i / 40), rail(side, (i + 1) / 40)].map(([x, y]) => [x, y - up * 2.4]),
          1,
          `rgba(196,216,250,${grid(i, side + 3) * 0.85})`,
        )
    for (let i = 0; i < 30; i++) {
      const [x, y] = rail(side, 0.03 + i * 0.032)
      bead(x + up * 0.4, y + up * 2.5, 2.2 + grid(i, 7) * 1.6, 0.35 + grid(i, side + 5) * 0.65)
    }
    // Cross-shaped hinge pins stand proud of the rim, larger at the shoulder.
    for (const [u, r] of [
      [0.36, 9],
      [0.46, 8],
      [0.55, 6.5],
      [0.62, 5.5],
      [0.68, 5],
      [0.74, 4.4],
      [0.8, 3.8],
      [0.85, 3.2],
      [0.9, 2.6],
    ]) {
      const [x, y] = rail(side, u),
        n = y + up * (r + 3)
      stroke(
        [
          [x - r, n - r * 0.2],
          [x + r, n + r * 0.2],
        ],
        r * 0.62,
        '#03060f',
      )
      stroke(
        [
          [x, n - r],
          [x + r * 0.15, n + r],
        ],
        r * 0.6,
        '#03060f',
      )
      bead(x - r * 0.2, n - r * 0.3, r * 0.75, 0.95)
    }
    for (const [x, y] of side
      ? [
          [131, 476],
          [168, 470],
        ]
      : [
          [163, 243],
          [194, 252],
        ]) {
      stroke(
        [
          [x - 7, y],
          [x + 7, y + 2],
        ],
        5,
        '#03060f',
      )
      stroke(
        [
          [x, y - 8],
          [x + 1, y + 9],
        ],
        4.5,
        '#03060f',
      )
      bead(x - 1.5, y - 3, 6, 0.9)
    }
  }
  // The small black brackets and the drain line below.
  fill(
    [
      [286, 372],
      [300, 376],
      [316, 402],
      [288, 408],
    ],
    '#060912',
  )
  stroke(
    [
      [288, 407],
      [315, 401],
    ],
    1,
    'rgba(170,196,240,.7)',
  )
  stroke(
    [
      [206, 478],
      [207, 545],
      [206, 640],
    ],
    1.6,
    'rgba(3,6,16,.8)',
  )
  const calm = { value: 0 }
  const map = texture(c, true)
  const paint = new T.MeshBasicMaterial({
    map,
    transparent: true,
    depthTest: false,
    fog: false,
  })
  paint.onBeforeCompile = (s) => {
    s.uniforms.calm = calm
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float calm;')
      .replace(
        '#include <map_fragment>',
        '#include <map_fragment>\nfloat glint=smoothstep(.55,.92,dot(diffuseColor.rgb,vec3(.3,.59,.11)));diffuseColor.rgb*=mix(vec3(1.),mix(vec3(.13,.165,.25),vec3(.56,.62,.74),glint),calm);',
      )
  }
  const sheet = new T.Mesh(new T.PlaneGeometry((W / k) * Z, (720 / k) * Z), paint)
  sheet.position.set(((W / 2 - 640) / k) * Z, 0, -Z)
  sheet.renderOrder = 20
  sheet.frustumCulled = false
  g.add(sheet)
  g.userData.calm = calm
  return g
}

// The ship's leeward steel as the tower-head camera sees it, just under the black nose.
export function noseArt(root) {
  const w = 2048,
    h = 2048,
    c = canvas(w, h),
    rnd = random(5)
  const low = 24,
    high = 45.4
  const Y = (y) => h - ((y - low) / (high - low)) * h
  c.fillStyle = '#75736f'
  c.fillRect(0, 0, w, h)
  // Rolled plate catches the light in soft vertical bands.
  for (const [x, r, v] of [
    [0.5, 0.2, 0.5],
    [0.36, 0.07, 0.3],
    [0.64, 0.09, 0.34],
    [0.2, 0.06, 0.16],
    [0.82, 0.06, 0.18],
  ]) {
    const q = c.createLinearGradient((x - r) * w, 0, (x + r) * w, 0)
    q.addColorStop(0, 'rgba(225,222,215,0)')
    q.addColorStop(0.5, `rgba(225,222,215,${v})`)
    q.addColorStop(1, 'rgba(225,222,215,0)')
    c.fillStyle = q
    c.fillRect(0, 0, w, h)
  }
  for (let i = 0; i < 2600; i++) {
    c.fillStyle = `rgba(${rnd() > 0.45 ? '240,238,232' : '20,20,22'},${rnd() * 0.09})`
    c.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 7, 60 + rnd() * 420)
  }
  for (let y = 25; y < 46; y += 1.82) {
    c.fillStyle = 'rgba(25,25,27,.5)'
    c.fillRect(0, Y(y), w, 4)
    c.fillStyle = 'rgba(250,248,240,.22)'
    c.fillRect(0, Y(y) + 4, w, 4)
  }
  for (let i = 0; i < 90; i++) {
    c.fillStyle = 'rgba(20,20,22,.7)'
    if (i % 3) c.fillRect(((i + 0.5) / 90) * w, Y(35.2), 6, 14)
  }
  // Vent hatches and lift points.
  for (const [x, y, a, b] of [
    [0.27, 40.6, 58, 60],
    [0.36, 40.4, 58, 60],
    [0.67, 40.6, 58, 60],
    [0.76, 40.7, 58, 60],
    [0.31, 36.4, 40, 22],
    [0.7, 36.4, 40, 22],
  ]) {
    c.fillStyle = '#121315'
    c.fillRect(x * w, Y(y), a, b)
    c.strokeStyle = 'rgba(220,216,208,.45)'
    c.lineWidth = 4
    c.strokeRect(x * w, Y(y), a, b)
  }
  const points = []
  for (let i = 0; i <= 24; i++) {
    const y = low + ((high - low) * i) / 24,
      f = Math.max(0, (y - 40.5) / 13.5)
    points.push(new T.Vector2(4.5 * Math.pow(1 - f * f, 0.6) + 0.035, y))
  }
  const o = mesh(
    root,
    new T.LatheGeometry(points, 72, -Math.PI * 0.49, Math.PI * 0.98),
    new T.MeshStandardMaterial({
      map: texture(c, true),
      metalness: 0.35,
      roughness: 0.5,
    }),
  )
  o.castShadow = false
  return o
}

// The booster's own steel fills the left of the grid-fin camera and mirrors the Earth.
export function finMirror(root) {
  const k = 360 / Math.tan((37.5 * Math.PI) / 180),
    z = 3
  const edge = [
    [-60, 322],
    [120, 306],
    [250, 299],
    [350, 292],
    [450, 284],
    [560, 262],
    [660, 244],
    [790, 226],
  ]
  const points = [],
    index = []
  edge.forEach(([y, x], i) => {
    points.push(((-120 - 640) / k) * z, ((360 - y) / k) * z, -z, ((x - 640) / k) * z, ((360 - y) / k) * z, -z)
    if (i) index.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1)
  })
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geo.setIndex(index)
  // The programme clock reaches this module only here, so the landing-burn dress hangs off it.
  const now = {
      set value(v) {
        this.t = clock = v
        const fade = v >= 395.56 && v < 458.5 ? 1 : 0,
          worn = v >= 381.15 && (v < 395.56 || fade === 1)
        // Hand the hull back before anything else takes it over.
        if (burn && !worn) wear(false)
        if (far) shrink((v >= 181 && v < 222.66) || (v >= 249.63 && v < 309.53), v >= 68 && v < 92)
        if (burn && worn) wear(true)
        if (weathered) weathered.visible = v >= 572.12 && v < 605.45
        if (dusk) {
          burn.visible = v >= 381.15 && v < 395.56
          dusk.visible = fade > 0
          for (const m of dusk.userData.paints) m.opacity = fade
          // Behind the last steam the steel is a warm grey, no longer dusky blue.
          const [paint, side] = dusk.userData.paints
          if (v >= 451.28 && v < 458.5) {
            paint.color.setRGB(1.2, 0.93, 0.76)
            side.color.setRGB(0.04, 0.037, 0.033)
          } else {
            paint.color.setHex(0xdadfe6)
            side.color.setHex(0x283036)
          }
        }
        if (climb) climb.visible = v >= 64.97 && v < 92
        // The long lens on the flip sees the sun full on the ship's flank.
        if (flown) flown.value = v >= 538.79 && v < 561.84 ? 1 : 0
      },
      get value() {
        return this.t
      },
      t: 0,
    },
    calm = root.userData.calm
  const o = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      side: T.DoubleSide,
      depthTest: false,
      uniforms: { now, calm },
      vertexShader: `varying vec2 px;void main(){px=vec2(position.x,-position.y)*${(k / z).toFixed(4)}+vec2(640.,360.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 px;uniform float now,calm;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
float band(float x,float at,float w){float d=(x-at)/w;return exp(-d*d);}
void main(){
 float right=mix(322.,226.,clamp((px.y+60.)/850.,0.,1.));
 float x=px.x,y=px.y,u=clamp(x/right,-.4,1.);
 // A curved mirror squeezes the picture towards both edges and draws it out lengthways.
 vec2 q=vec2(asin(clamp(u*1.7-.85,-.99,.99))*3.2+y*.0016,y*.0042+now*.012);
 float n=noise(q*vec2(1.6,1.))*.45+noise(q*vec2(4.,2.6)+7.)*.28+noise(q*vec2(11.,6.)+3.)*.17+noise(q*vec2(30.,12.))*.10;
 float fine=noise(vec2(x*.22+noise(px*.02)*3.,y*.018));
 float cloud=smoothstep(.40,.72,n+.1*(fine-.5));
 // Dark polished steel: black at the far side of the barrel, sky and cloud nearer the edge.
 vec3 c=mix(vec3(.006,.016,.055),vec3(.030,.065,.17),smoothstep(.05,.45,u));
 c=mix(c,vec3(.17,.26,.47),cloud*(.3+.7*smoothstep(.2,.8,u))*(1.-.7*smoothstep(470.,640.,y)));
 c+=vec3(.05,.075,.13)*band(x,48.+.04*y,16.)+vec3(.10,.14,.24)*band(x,158.+.05*y,9.)*(.4+n);
 c+=vec3(.16,.22,.34)*band(x,188.-.01*y,3.5)*smoothstep(.3,.7,noise(vec2(y*.02,3.)));
 // The feed lines and the saddle mirror themselves as soft dark shapes.
 float down=smoothstep(350.,240.,y);
 float lane=max(band(x,104.+.1*y,13.)*down,band(x,82.+.06*y,5.)*smoothstep(390.,200.,y));
 lane=max(lane,band(x,150.-.1*(y-600.),10.)*smoothstep(470.,620.,y)*.7);
 lane=max(lane,max(band(x,14.+.012*y,7.),smoothstep(14.,0.,x))*.9);
 // The saddle's knob rows mirror themselves along a bowed arc beside it.
 float bowed=x-(52.+.0052*(y-356.)*(y-356.));
 lane=max(lane,band(bowed,0.,4.)*smoothstep(1.,.4,abs(y-356.)/104.)*(.35+.6*smoothstep(.3,.8,noise(vec2(y*.16,2.)))));
 lane=max(lane,band(x,207.,1.1)*.8*smoothstep(200.,330.,y));
 c=mix(c,vec3(.004,.008,.028),lane);
 c=mix(c,vec3(.13,.19,.33),smoothstep(34.,6.,bowed)*smoothstep(-8.,4.,bowed)*step(abs(y-356.),104.)*.35);
 c+=vec3(.42,.30,.13)*band(x,104.+.1*y,9.)*(band(y,172.,9.)+band(y,262.,7.))*.55;
 // Rivet rows running down and across the plates.
 vec2 along=vec2(x-108.-.72*(y-125.),mod(y,13.)-6.5);
 float dots=smoothstep(2.6,1.2,length(along))*step(122.,y)*step(y,232.);
 dots=max(dots,smoothstep(2.2,1.,length(vec2(x-216.+.02*y,mod(y,21.)-10.)))*step(y,230.));
 c=mix(c,vec3(.006,.012,.04),dots*.85);
 c=mix(c,vec3(.006,.014,.052)*(.55+.9*n)*(.6+.6*smoothstep(0.,.8,u)),calm);
 // A bright lip at the very edge of the barrel.
 c+=vec3(.20,.34,.66)*smoothstep(10.,1.,abs(x-right+5.))*.35*(1.-calm);
 // Grey-navy metal rather than pure blue.
 c=mix(c,vec3(dot(c,vec3(.3,.59,.11))),.3*(1.-calm));
 // Weld seams across and down the barrel, each a dark line with a lit lip.
 float barrel=smoothstep(3.,-14.,x-right);
 float across=0.;
 for(int i=0;i<6;i++){
  float at=float(i)*137.+22.+(x-150.)*.34+.0006*(x-150.)*(x-150.);
  across+=band(y,at,1.2)-.65*band(y,at+2.4,1.1);
 }
 float runs=band(x,62.+.075*y,.8)+band(x,246.-.085*y,.9)*step(330.,y)-.6*band(x,64.2+.075*y,.8);
 c*=1.-(across+runs)*.42*barrel;
 // Grime and grain fixed to the steel, then sharp blue-white glints gathered in patches.
 c*=.8+.4*noise(px*vec2(.09,.035)+19.);
 c*=.86+.28*noise(px*.55);
 float cluster=smoothstep(.48,.8,noise(px*vec2(.04,.022)+31.));
 // Smooth flecks, not single cells, so that they do not pop as the camera shakes.
 float glint=smoothstep(.74,.93,noise(px*vec2(.52,.31)+67.)+.06*cluster)*cluster;
 c+=vec3(.36,.54,.90)*glint*(.25+.75*smoothstep(.05,.9,u))*(1.-.8*calm)*barrel;
 c*=(.9+.18*fine);
 // Black sky lies in the upper barrel; the low plates catch the cloud deck.
 c*=1.-.45*band(x,196.-.02*y,38.)*smoothstep(300.,120.,y);
 c*=1.+.6*smoothstep(330.,450.,y)*smoothstep(120.,10.,x)*(1.-calm);
 c+=vec3(.004,.011,.022)*calm*smoothstep(150.,20.,x);
 c+=vec3(.010,.022,.050)*calm*smoothstep(.45,.85,noise(px*vec2(.07,.012)+3.))*noise(px*.45)*barrel;
 gl_FragColor=vec4(c,1.);
}`,
    }),
  )
  o.renderOrder = 19
  o.frustumCulled = false
  o.castShadow = o.receiveShadow = false
  root.add(o)
  root.children.unshift(root.children.pop())
  return { now, calm }
}

// Sun raking the falling booster. Through this much air the steel is a navy-grey that sinks
// into the sky, with one long soft highlight and a pale scorched patch behind the engines.
// The booster under the long lens at the landing burn: dark mirror steel with one hot line,
// a sooted boot with ragged bells, scorched white patches and a raceway of separate cells.
// Puts the painted skin on, and rests the booster's own hull meshes under it.
const resting = []
function wear(on) {
  burn.visible = on
  if (on && !resting.length)
    for (const o of burn.parent.children)
      if (o.isMesh && o.visible) {
        o.visible = false
        resting.push(o)
      }
  if (!on) for (const o of resting.splice(0)) o.visible = true
}
// Three hundred kilometres of long lens leave the booster a soft, pale skittle over a faint
// reddish wake. It is drawn flat, along the hull's own axis, and the hull rests meanwhile.
const tucked = []
let far
// `early` draws it at no size, so that its program is ready before the cut that first shows it.
function shrink(on, early) {
  far.visible = on || early
  far.scale.setScalar(on ? 1 : 0)
  if (on) {
    for (const o of far.parent.children)
      if (o !== far && o.visible) {
        o.visible = false
        if (!tucked.includes(o)) tucked.push(o)
      }
  } else for (const o of tucked.splice(0)) o.visible = true
}
function farDress(root) {
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthTest: false,
    side: T.DoubleSide,
    depthWrite: false,
    vertexShader: `varying vec2 at;void main(){
 vec4 a=projectionMatrix*modelViewMatrix*vec4(0.,0.,0.,1.),b=projectionMatrix*modelViewMatrix*vec4(0.,71.,0.,1.);
 vec2 half_=vec2(projectionMatrix[1][1]/projectionMatrix[0][0]*360.,360.);
 vec2 tail=a.xy/a.w*half_,axis=b.xy/b.w*half_-tail;
 float len=max(length(axis),1.);
 at=vec2(position.x*2.,position.y+.5)*vec2(1.,3.1)-vec2(0.,2.);
 vec2 p=tail+axis*at.y+vec2(-axis.y,axis.x)/len*at.x*len*.34;
 gl_Position=vec4(p/half_,0.,1.);
}`,
    fragmentShader: `varying vec2 at;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
void main(){
 // across in thirds of the length, t from the tail at 0 to the nose at 1
 float x=abs(at.x)*.34,t=at.y;
 float half_=mix(.102,.064,smoothstep(.26,.36,t));
 half_=mix(half_,.088,smoothstep(.74,.86,t));
 float body=smoothstep(half_+.038,half_-.03,x)*smoothstep(-.03,.05,t)*smoothstep(1.04,.96,t);
 float grain=noise(vec2(at.x*9.,t*17.));
 float wake=smoothstep(.18+.3*max(0.,-t),0.,x)*smoothstep(.06,-.08,t)*smoothstep(-2.,-.5,t);
 float knob=smoothstep(.06,.0,length(vec2(at.x*.34-.04,t-.97)));
 vec3 c=mix(vec3(.132,.130,.160),vec3(.175,.172,.212),grain*.3+.4*smoothstep(.5,0.,t));
 c=mix(c,vec3(.34,.36,.48),knob);
 float alpha=body*(.72+.12*grain);
 alpha=max(alpha,knob);
 gl_FragColor=vec4(mix(vec3(.13,.045,.075),c,step(wake*.085,alpha)),max(alpha,wake*.085));
}`,
  })
  far = mesh(root, new T.PlaneGeometry(1, 1), mat)
  far.visible = false
  far.frustumCulled = false
  far.renderOrder = 5
}
// Coming down the last kilometre the booster is dull, dusky steel against the bright sky,
// warmed along its foot by the engines.
let dusk
function duskDress(root) {
  dusk = group(root)
  dusk.visible = false
  const c = canvas(1024, 1024),
    rnd = random(57),
    Y = (y) => (1 - y / 66.8) * 1024,
    round = c.createLinearGradient(256, 0, 768, 0)
  for (const [at, tone] of [
    [0, '#1d2125'],
    [0.18, '#30363a'],
    [0.42, '#3f4545'],
    [0.62, '#363b3c'],
    [0.8, '#22262b'],
    [0.87, '#8a9aac'],
    [0.91, '#262a30'],
    [1, '#1b1e23'],
  ])
    round.addColorStop(at, tone)
  c.fillStyle = round
  c.fillRect(0, 0, 1024, 1024)
  // The lower barrel is a little darker, with a faint glow rising from the bells.
  for (const [from, to, a, b] of [
    [34, 0, 'rgba(18,24,28,0)', 'rgba(18,24,28,.3)'],
    [15, 3.5, 'rgba(118,112,92,0)', 'rgba(118,112,92,.1)'],
  ]) {
    const q = c.createLinearGradient(0, Y(from), 0, Y(to))
    q.addColorStop(0, a)
    q.addColorStop(1, b)
    c.fillStyle = q
    c.fillRect(0, Y(from), 1024, Y(to) - Y(from))
  }
  for (let i = 0; i < 260; i++) {
    c.fillStyle = `rgba(${rnd() > 0.5 ? '120,128,132' : '8,10,14'},${rnd() * 0.12})`
    c.fillRect(rnd() * 1024, rnd() * 1024, 2 + rnd() * 6, 20 + rnd() * 120)
  }
  for (let y = 5; y < 68; y += 3.66) {
    c.fillStyle = 'rgba(8,10,14,.22)'
    c.fillRect(0, Y(y), 1024, 2)
  }
  c.fillStyle = '#0b0b0d'
  c.fillRect(0, Y(3.4), 1024, 1024)
  c.fillStyle = 'rgba(160,130,100,.45)'
  c.fillRect(0, Y(3.4), 1024, 4)
  const paint = new T.MeshBasicMaterial({ map: texture(c, true), color: 0xdadfe6, transparent: true }),
    side = new T.MeshBasicMaterial({ color: 0x283036, transparent: true })
  const skin = mesh(dusk, new T.CylinderGeometry(4.6, 4.6, 66.8, 72, 1, true, -Math.PI), paint, 0, 33.4, 0)
  // The aft chines swell the lower third.
  const chines = group(dusk)
  for (const s of [-1, 1]) box(chines, side, 4.6 * s, 17.5, 0, 1.6, 27, 1.4)
  dusk.traverse((o) => (o.castShadow = o.receiveShadow = false))
  const eye = new T.Vector3()
  skin.onBeforeRender = (renderer, scene, camera) => {
    dusk.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld))
    const a = Math.atan2(eye.x, eye.z)
    skin.rotation.y = chines.rotation.y = a
    skin.updateMatrixWorld()
    chines.updateMatrixWorld()
  }
  dusk.userData.paints = [paint, side]
}
// Home from orbit the ship is dark and weathered, with one cool light down its flank.
let weathered
function weatherDress(ship) {
  const c = canvas(1024, 1024),
    rnd = random(83)
  c.fillStyle = 'rgba(14,16,20,.8)'
  c.fillRect(0, 0, 1024, 1024)
  for (let i = 0; i < 700; i++) {
    c.fillStyle = `rgba(${rnd() > 0.6 ? '150,156,166' : '4,5,8'},${rnd() * 0.22})`
    c.fillRect(rnd() * 1024, rnd() * 1024, 2 + rnd() * 9, 8 + rnd() * rnd() * 120)
  }
  for (let y = 40; y < 1024; y += 36) {
    c.fillStyle = 'rgba(2,3,6,.3)'
    c.fillRect(0, y, 1024, 2)
  }
  for (const [x, w, k] of [
    [390, 90, 0.34],
    [405, 22, 0.5],
    [690, 40, 0.16],
  ]) {
    const q = c.createLinearGradient(x - w, 0, x + w, 0)
    q.addColorStop(0, 'rgba(150,172,205,0)')
    q.addColorStop(0.5, `rgba(150,172,205,${k})`)
    q.addColorStop(1, 'rgba(150,172,205,0)')
    c.fillStyle = q
    c.fillRect(x - w, 0, w * 2, 1024)
  }
  // The same outline as the hull, a hair outside it.
  const profile = [new T.Vector2(4.6, 1.5), new T.Vector2(4.6, 40)]
  for (let i = 1; i <= 24; i++) {
    const f = Math.sin((i / 24) * Math.PI * 0.5)
    profile.push(new T.Vector2(4.6 * Math.max(0, 1 - f * f) ** 0.6, 40.5 + 13.6 * f))
  }
  weathered = mesh(
    ship.hull,
    new T.LatheGeometry(profile, 72, -Math.PI),
    new T.MeshBasicMaterial({ map: texture(c, true), transparent: true }),
  )
  weathered.visible = false
  const eye = new T.Vector3()
  weathered.onBeforeRender = (renderer, scene, camera) => {
    ship.hull.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld))
    weathered.rotation.y = Math.atan2(eye.x, eye.z)
    weathered.updateMatrixWorld()
  }
}
let burn,
  climb,
  flown,
  clock = 0
// From the ground the climbing booster is little more than 33 pale dots and one lit edge.
function climbDress(root) {
  climb = group(root)
  climb.visible = false
  const flat = (r, g, b) => new T.MeshBasicMaterial({ color: new T.Color(r, g, b) })
  const down = (mat, r, x, y, z) =>
    mesh(climb, new T.CircleGeometry(r, 16).rotateX(Math.PI / 2), mat, x, y, z)
  const bay = down(flat(0.006, 0.007, 0.012), 4.6, 0, -0.2, 0),
    gold = flat(0.95, 0.82, 0.5)
  for (const [n, R] of [
    [3, 0.9],
    [10, 2.2],
    [20, 3.9],
  ])
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n
      down(gold, 0.42, R * Math.sin(a), -0.3, R * Math.cos(a))
    }
  const edge = group(climb)
  box(edge, flat(0.36, 0.4, 0.5), 0, 34, 4.6, 0.3, 34, 0.1)
  const eye = new T.Vector3()
  bay.onBeforeRender = (renderer, scene, camera) => {
    climb.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld))
    edge.rotation.y = Math.atan2(eye.x, eye.z) + 1.15
    edge.updateMatrixWorld()
  }
  climb.traverse((o) => (o.castShadow = o.receiveShadow = false))
}

function burnDress(root) {
  burn = group(root)
  burn.visible = false
  const c = canvas(1024, 2048),
    rnd = random(29),
    Y = (y) => (1 - y / 69.6) * 2048,
    U = (a) => 512 + (a / (Math.PI * 2)) * 1024
  // Bands round the barrel: warm brown mirror, grey flats and the sun's one broad reflection.
  const round = c.createLinearGradient(U(-Math.PI / 2), 0, U(Math.PI / 2), 0)
  for (const [at, tone] of [
    [0, '#15130f'],
    [0.14, '#2d2823'],
    [0.3, '#4c463c'],
    [0.42, '#27252a'],
    [0.56, '#423d35'],
    [0.635, '#827966'],
    [0.685, '#fbf3dc'],
    [0.705, '#cfc4aa'],
    [0.76, '#5c5448'],
    [0.86, '#2a2724'],
    [1, '#48423a'],
  ])
    round.addColorStop(at, tone)
  c.fillStyle = round
  c.fillRect(0, 0, 1024, 2048)
  for (let y = 1.8; y < 69; y += 1.22) {
    c.fillStyle = 'rgba(0,0,0,.24)'
    c.fillRect(0, Y(y), 1024, 3)
    c.fillStyle = 'rgba(255,244,222,.09)'
    c.fillRect(0, Y(y) + 4, 1024, 3)
  }
  for (let i = 0; i < 700; i++) {
    c.strokeStyle = rnd() < 0.55 ? `rgba(255,250,232,${rnd() * 0.3})` : `rgba(14,8,2,${rnd() * 0.4})`
    c.lineWidth = 0.7 + rnd() * 2
    const x = rnd() * 1024,
      y = rnd() * 2048,
      l = 8 + rnd() * 50
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x + l, y + l * (rnd() - 0.5) * 0.7)
    c.stroke()
  }
  // A pale frost stands on the steel ahead of the engines, thickest on the lit side.
  for (let i = 0; i < 90; i++) {
    const x = 560 + (rnd() - 0.5) * 620,
      y = Y(5 + rnd() * rnd() * 5),
      r = 22 + rnd() * 50
    const q = c.createRadialGradient(x, y, 0, x, y, r)
    q.addColorStop(0, 'rgba(188,178,156,.42)')
    q.addColorStop(1, 'rgba(196,186,164,0)')
    c.fillStyle = q
    c.fillRect(x - r, y - r, r * 2, r * 2)
  }
  // Scorched white just ahead of the boot, then the boot itself, black with soot.
  for (let i = 0; i < 260; i++) {
    c.fillStyle = `rgba(226,222,208,${rnd() * rnd() * 0.75})`
    c.beginPath()
    c.ellipse(rnd() * 1024, Y(4.6 + rnd() * rnd() * 3.4), 2 + rnd() * 9, 2 + rnd() * 14, rnd() * 3, 0, 7)
    c.fill()
  }
  c.fillStyle = '#07070b'
  c.fillRect(0, Y(4.3), 1024, 2048)
  // Two worn hoops still catch the light round the sooted boot.
  for (const [y, k] of [
    [3.55, 0.55],
    [2.35, 0.3],
  ])
    for (let x = 0; x < 1024; x += 9) {
      c.fillStyle = `rgba(170,156,132,${k * (0.4 + rnd() * 0.6)})`
      c.fillRect(x, Y(y), 7, 7)
    }
  for (let x = 0; x < 1024; x += 17) {
    c.fillRect(x, Y(4.3) - rnd() * 16, 11, 18)
    c.fillStyle = 'rgba(150,140,126,.35)'
    c.fillRect(x + 3, Y(3.1 + rnd() * 0.5), 7, 9)
    c.fillStyle = '#07070b'
  }
  const flat = (color) => new T.MeshBasicMaterial({ color })
  const skin = mesh(
    burn,
    new T.CylinderGeometry(4.57, 4.57, 69.6, 96, 1, true, -Math.PI),
    new T.MeshBasicMaterial({ map: texture(c, true) }),
    0,
    34.8,
    0,
  )
  const black = flat(0x07070a),
    soot = flat(0x121117),
    gold = flat(new T.Color(1.05, 0.86, 0.5)),
    cell = flat(0x4c463b),
    lip = flat(0x716a5a),
    dark = flat(0x1c1915)
  // Thirty-six ragged bell lips round the rim.
  for (let i = 0; i < 36; i++) {
    const a = (i * Math.PI) / 18
    cyl(burn, i % 3 ? black : soot, 4.45 * Math.sin(a), 0.85, 4.45 * Math.cos(a), 0.34, 1.7, 0.52, 10)
  }
  // The bay: a black plate, thirteen lit throats in pale gold, the outer ring cold.
  const disc = (mat, r, x, y, z) => {
    const m = mesh(burn, new T.CircleGeometry(r, 20).rotateX(Math.PI / 2), mat, x, y, z)
    return m
  }
  disc(black, 4.5, 0, -0.04, 0)
  // The lit throats, apart so that they can go out.
  const lit = group(burn)
  for (const [n, R, r, mat] of [
    [3, 0.78, 0.5, soot],
    [10, 2.05, 0.5, soot],
    [20, 3.54, 0.5, soot],
  ])
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n
      disc(mat, r, R * Math.sin(a), -0.07, R * Math.cos(a))
      if (n < 20)
        mesh(
          lit,
          new T.CircleGeometry(r, 20).rotateX(Math.PI / 2),
          gold,
          R * Math.sin(a),
          -0.09,
          R * Math.cos(a),
        )
    }
  batch(burn)
  // Raceway of cells along the upper flank and a long dark one below, both kept in view.
  const trim = group(burn)
  for (let y = 4.6; y < 46; y += 2.05) {
    box(trim, lip, 0, y, 4.98, 1.9, 1.75, 0.12)
    box(trim, cell, 0, y, 5.06, 1.55, 1.45, 0.12)
  }
  box(trim, dark, 0, 24.5, 4.78, 2.05, 41, 0.4)
  const low = group(burn)
  box(low, dark, 0, 26, 4.86, 1.5, 44, 0.6)
  box(low, cell, 0.78, 26, 5.14, 0.14, 44, 0.08)
  batch(trim)
  batch(low)
  burn.traverse((o) => (o.castShadow = o.receiveShadow = false))
  // Turn the paint to face the lens, so the hot line stays on the upper flank.
  const eye = new T.Vector3()
  skin.onBeforeRender = (renderer, scene, camera) => {
    // Thirteen light for the start of the landing burn, then three carry the booster to the arms.
    const count = clock < 382.5 ? 0 : clock < 391 ? 13 : 3
    lit.children.forEach((o, i) => (o.visible = i < count))
    burn.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld))
    const a = Math.atan2(eye.x, eye.z)
    skin.rotation.y = a
    trim.rotation.y = a + 0.95
    low.rotation.y = a - 0.7
    for (const o of [skin, trim, low]) o.updateMatrixWorld()
  }
}

export function fallGlint(root) {
  burnDress(root)
  climbDress(root)
  farDress(root)
  duskDress(root)
  const g = group(root),
    rnd = random(77),
    W = 1024,
    H = 1024,
    foot = 1.5,
    head = 69.6,
    c = canvas(W, H)
  // u runs round the barrel with the sunlit line in the middle, v from the skirt to the crown.
  const U = (a) => (a / (Math.PI * 2) + 0.5) * W,
    Y = (y) => H - ((y - foot) / (head - foot)) * H
  const round = c.createLinearGradient(0, 0, W, 0)
  for (const [a, tone] of [
    [-3.14, '#1a1d2a'],
    [-1.6, '#1c1f2d'],
    [-0.75, '#383a46'],
    [-0.2, '#282b39'],
    [0.45, '#343744'],
    [1.0, '#343643'],
    [1.5, '#212433'],
    [2.0, '#303240'],
    [2.6, '#1b1e2c'],
    [3.14, '#1a1d2a'],
  ])
    round.addColorStop(a / (Math.PI * 2) + 0.5, tone)
  c.fillStyle = round
  c.fillRect(0, 0, W, H)
  // A soft glint: full along the middle of its run, gone at both ends.
  const streak = (a, half, from, to, tone, k) => {
    for (let i = 0; i < 24; i++) {
      const y0 = from + ((to - from) * i) / 24,
        fade = Math.sin((Math.PI * (i + 0.5)) / 24) ** 0.6
      const q = c.createLinearGradient(U(a - half), 0, U(a + half), 0)
      q.addColorStop(0, `rgba(${tone},0)`)
      q.addColorStop(0.5, `rgba(${tone},${k * fade})`)
      q.addColorStop(1, `rgba(${tone},0)`)
      c.fillStyle = q
      c.fillRect(
        U(a - half),
        Y(y0 + (to - from) / 24),
        U(a + half) - U(a - half),
        Y(y0) - Y(y0 + (to - from) / 24) + 1,
      )
    }
  }
  streak(0.5, 0.34, 12, 68, '168,166,158', 0.55)
  streak(0.5, 0.07, 14, 66, '212,206,188', 0.75)
  streak(-0.15, 0.09, 22, 62, '150,150,154', 0.4)
  streak(1.45, 0.14, 8, 52, '122,126,140', 0.3)
  streak(-0.7, 0.04, 6, 66, '160,158,160', 0.45)
  for (let i = 0; i < 500; i++) {
    c.fillStyle = `rgba(${rnd() > 0.5 ? '190,188,184' : '8,10,20'},${rnd() * 0.09})`
    c.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 3, 20 + rnd() * 150)
  }
  for (const y of [15, 24, 33, 57, 63]) {
    c.fillStyle = 'rgba(160,162,176,.16)'
    c.fillRect(0, Y(y), W, 3)
  }
  // Scorched white behind the engines, broken by the edge of the raceway.
  for (const [a0, a1, top, k] of [
    [-0.25, 0.45, 15.5, 0.95],
    [0.45, 0.95, 13, 0.85],
    [0.95, 1.12, 8, 0.45],
  ]) {
    const q = c.createLinearGradient(0, Y(top), 0, Y(foot))
    q.addColorStop(0, `rgba(152,150,138,${k * 0.7})`)
    q.addColorStop(0.6, `rgba(168,166,154,${k})`)
    q.addColorStop(1, `rgba(140,138,128,${k})`)
    c.fillStyle = q
    c.fillRect(U(a0), Y(top), U(a1) - U(a0), Y(foot) - Y(top))
  }
  // Grime in soft blotches and short runs, heaviest round the scorched end.
  for (let i = 0; i < 700; i++) {
    const x = rnd() * W,
      y = Y(foot + rnd() * rnd() * (head - foot)),
      r = 4 + rnd() * rnd() * 34
    const q = c.createRadialGradient(x, y, 0, x, y, r)
    q.addColorStop(0, `rgba(${rnd() > 0.3 ? '20,18,22' : '150,140,122'},${0.07 + rnd() * 0.2})`)
    q.addColorStop(1, 'rgba(20,18,22,0)')
    c.fillStyle = q
    c.fillRect(x - r, y - r, r * 2, r * 2)
  }
  // The fine-toothed ring two thirds of the way up, and the bright lip of the skirt.
  c.fillStyle = 'rgba(16,18,30,.7)'
  c.fillRect(0, Y(47), W, Y(45.6) - Y(47))
  for (let x = 0; x < W; x += 13) {
    const lit = 0.25 + 0.6 * Math.max(0, Math.cos(((x / W) * 2 - 1) * Math.PI - 0.6))
    c.fillStyle = `rgba(176,172,160,${lit * 0.85})`
    c.fillRect(x, Y(49.4), 6, Y(47) - Y(49.4))
  }
  c.fillStyle = 'rgba(176,172,160,.5)'
  c.fillRect(U(-1.6), Y(2.3), U(1.4) - U(-1.6), Y(foot) - Y(2.3))
  for (let i = 0; i < 90; i++) {
    c.fillStyle = `rgba(200,198,190,${rnd() * 0.5})`
    c.fillRect(rnd() * W, Y(69 - rnd() * 3), 3 + rnd() * 9, 4 + rnd() * 9)
  }
  // Seen through kilometres of air, so nothing on it is quite sharp.
  const soft = canvas(W, H)
  soft.filter = 'blur(3px)'
  soft.drawImage(c.canvas, 0, 0)
  const skin = new T.MeshBasicMaterial({ map: texture(soft, true), fog: false })
  const shell = mesh(
    g,
    new T.CylinderGeometry(4.69, 4.69, head - foot, 96, 1, true, -Math.PI, Math.PI * 2),
    skin,
    0,
    (foot + head) / 2,
    0,
  )
  // The long chines ride over the shell; they are the same hazed steel, a shade darker.
  const chines = group(g)
  const hazed = new T.MeshBasicMaterial({ color: 0x232530, fog: false }),
    lit = new T.MeshBasicMaterial({ color: 0x2d303b, fog: false })
  for (let i = 0; i < 4; i++) {
    const b = (i * Math.PI) / 2 + 0.62
    box(chines, i % 2 ? hazed : lit, 4.66 * Math.sin(b), 22.8, 4.66 * Math.cos(b), 1.6, 40, 1.14, 0, b)
  }
  shell.onBeforeRender = () => (chines.rotation.y = -g.rotation.y)
  // The raised raceway cover along the top catches more light than the barrel.
  const cover = new T.MeshBasicMaterial({ color: 0x353743, fog: false })
  box(g, cover, 4.95 * Math.sin(-0.5), 17, 4.95 * Math.cos(-0.5), 2.1, 15, 0.7, 0, -0.5)
  // The engine bay sits in its own shadow; bells break the outline of the skirt.
  const soot = new T.MeshBasicMaterial({ color: 0x030408 }),
    warm = new T.MeshBasicMaterial({ color: 0x2a251d })
  cyl(g, soot, 0, -0.1, 0, 4.2, 0.3)
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2
    cyl(g, soot, Math.sin(a) * 4.05, 0.3, Math.cos(a) * 4.05, 0.7, 1.1, 0.62, 20)
  }
  for (let i = 0; i < 46; i++) {
    const a = rnd() * 6.283,
      r = 4.1 * Math.sqrt(rnd())
    box(
      g,
      i % 3 ? soot : warm,
      Math.sin(a) * r,
      -0.27,
      Math.cos(a) * r,
      0.1 + rnd() * 0.5,
      0.05,
      0.05 + rnd() * 0.12,
      0,
      a,
    )
  }
  batch(g)
  batch(chines)
  g.traverse((o) => (o.castShadow = o.receiveShadow = false))
  return g
}

// Dresses the ship for its landing shots and hands back what only the long lens is to see.
export function flapEdges(ship) {
  flown = ship.sunlit
  weatherDress(ship)
  return longFlaps(ship)
}
