import * as T from 'three'
import { develop, exposure, random } from './hullview'
import { read } from './shots'
import { table } from './broadcast'
import { lerp, smooth } from './mission'
import { later } from './later'

// The ship as the long lens on the ground sees it: belly down, violet with distance. The
// whole skin is one painted sheet laid out by angle around the hull and metres behind the
// tip, so it turns with the ship. Colours are the ones seen in the picture.
const REACH = 270 / 57.29578
// Haze over the nose and the tail, how much of it dulls the bright strip, softness.
const air = table(
  '458.5 .5 .88 .2 2.2|475 .4 .8 .1 2|488 .34 .72 .1 1.6|494.6 .3 .6 .1 1|500 .2 .42 .2 .4|505 .08 .16 .2 .5|510 0 0 0 .4|540 0 0 0 .4',
)

function sheet() {
  const c = document.createElement('canvas').getContext('2d'),
    W = 1024,
    H = 2560
  c.canvas.width = W
  c.canvas.height = H
  const rnd = random(41)
  const ink = (r, g, b, a = 1) => `rgba(${r},${g},${b},${a})`
  // From here on x is metres around the barrel from the middle of the belly, y metres aft.
  const wide = REACH * 4.5
  c.scale(W / wide, H / 54)
  c.translate(wide / 2, 0)
  const deg = (a) => (a * 4.5) / 57.29578
  const base = c.createLinearGradient(0, 0, 0, 54)
  for (const [d, r, g, b] of [
    [0, 74, 80, 109],
    [1.6, 68, 74, 106],
    [3.2, 62, 69, 102],
    [4.4, 55, 62, 96],
    [14, 55, 61, 95],
    [21, 53, 59, 93],
    [30, 54, 60, 93],
    [40, 54, 61, 93],
    [54, 57, 63, 95],
  ])
    base.addColorStop(d / 54, ink(r, g, b))
  c.fillStyle = base
  c.fillRect(-wide / 2, 0, wide, 54)
  const dab = (x, y, a, b, tone, k) => {
    c.save()
    c.translate(x, y)
    c.scale(a, b)
    const q = c.createRadialGradient(0, 0, 0, 0, 0, 1)
    q.addColorStop(0, ink(...tone, k))
    q.addColorStop(0.5, ink(...tone, k * 0.5))
    q.addColorStop(1, ink(...tone, 0))
    c.fillStyle = q
    c.fillRect(-1, -1, 2, 2)
    c.restore()
  }
  // Large, very faint changes of tone.
  for (let i = 0; i < 70; i++)
    dab(
      (rnd() - 0.5) * 13,
      6 + rnd() * 48,
      1.2 + rnd() * 2.6,
      2 + rnd() * 5,
      rnd() > 0.5 ? [66, 71, 103] : [47, 54, 90],
      0.1 + rnd() * 0.14,
    )
  // Bare metal comes round the shoulders beside the nose cone.
  for (const s of [-1, 1]) {
    dab(s * deg(s > 0 ? 66 : 84), 2.4, 4.4, 3, [100, 104, 130], 0.95)
    dab(s * deg(s > 0 ? 70 : 86), 6.4, 3.6, 5, [94, 99, 127], 0.85)
    dab(s * deg(92), 9.5, 1.7, 5.5, [84, 89, 118], 0.6)
    for (let i = 0; i < 46; i++) {
      const d = 1 + rnd() * 6
      dab(
        s * deg(44 + rnd() * 56),
        d,
        0.15 + rnd() * 0.7,
        0.08 + rnd() * 0.26,
        rnd() > 0.4 ? [112, 116, 142] : [58, 64, 96],
        0.16 + rnd() * 0.36,
      )
    }
  }
  // Entry left feathered strokes that spread from a dark spot just behind the cone. They come
  // in tufts with bare gaps between them, long to the sides and reaching far aft.
  const stroke = (x, y, way, len, bend, w, k) => {
    const steps = 7
    for (let j = 0; j < steps; j++) {
      const u = j / (steps - 1),
        nx = x + (Math.sin(way) * len) / steps,
        ny = y + (Math.cos(way) * len) / steps
      c.strokeStyle = ink(136, 144, 174, k * Math.sin(Math.PI * (0.12 + 0.8 * u)))
      c.lineWidth = w * (1.15 - 0.75 * u)
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(nx, ny)
      c.stroke()
      x = nx
      y = ny
      way += bend / steps
    }
  }
  c.lineCap = 'round'
  const tuft = (a, r, light) => {
    const flat = Math.abs(Math.sin(a)),
      n = 4 + Math.floor(rnd() * 6),
      x = Math.sin(a) * r,
      y = 3.2 + Math.cos(a) * r * 1.07 + 0.035 * x * x
    // A pale bloom lies under every tuft.
    dab(
      x + Math.sin(a) * 0.5,
      y + Math.cos(a) * 0.5,
      0.5 + 0.5 * flat,
      0.85 - 0.45 * flat,
      [88, 95, 127],
      light * 0.34,
    )
    for (let i = 0; i < n; i++) {
      const off = (rnd() - 0.5) * (0.7 + r * 0.09),
        along = (rnd() - 0.5) * 0.9,
        way = a * 0.97 + off * 0.12 + (rnd() - 0.5) * 0.36,
        len = (0.5 + rnd() * 1.0) * (0.7 + 0.6 * flat),
        k = light * (0.25 + rnd() ** 2 * 1.5)
      const px = x + Math.cos(a) * off + Math.sin(a) * along,
        py = y - Math.sin(a) * off + Math.cos(a) * along,
        bend = Math.sin(a) * (rnd() * 0.5 - 0.12) + (rnd() - 0.5) * 0.35
      stroke(px, py, way, len, bend, 0.1 + rnd() * 0.07, k * 0.14)
      stroke(px, py, way, len, bend, 0.025 + rnd() * 0.03, k)
      // Loose barbs break away from the outer half.
      for (let j = 0; j < 2; j++)
        if (rnd() > 0.4) {
          const u = 0.3 + rnd() * 0.6
          stroke(
            px + Math.sin(way) * len * u,
            py + Math.cos(way) * len * u,
            way + (rnd() - 0.5) * 0.9,
            len * (0.2 + rnd() * 0.3),
            bend,
            0.035,
            k * 0.55,
          )
        }
    }
  }
  for (const s of [-1, 1]) {
    // Sideways, close under the cone: the brightest.
    for (let i = 0; i < (s > 0 ? 21 : 17); i++)
      tuft(s * (1.05 + rnd() * 0.6), 1.2 + rnd() * 3.4, 0.18 + rnd() * 0.36)
    // Obliquely, in loose tiers.
    for (const [r, k, n] of [
      [1.8, 0.24, 8],
      [3.2, 0.29, 11],
      [4.8, 0.27, 12],
      [7.4, 0.22, 9],
    ])
      for (let i = 0; i < n; i++)
        tuft(
          s * (0.1 + rnd() ** 1.25 * (r > 7 ? 0.42 : 0.8)),
          r + (rnd() - 0.5) * 1.3,
          k * (0.7 + rnd() * 0.6),
        )
  }
  for (const r of [1.3, 2.4, 3.4, 4.9, 5.6, 6.6, 9.4, 10.8]) tuft((rnd() - 0.5) * 0.16, r, 0.3 - r * 0.012)
  // Two rings where tanks meet the barrel, the forward one broad, pale and streaked lengthwise.
  for (const [d, w, k] of [
    [21.65, 0.7, 0.27],
    [31.4, 0.7, 0.1],
    [20.4, 1.2, 0.05],
  ])
    for (let i = 0; i < 150; i++) {
      const x = ((i + rnd()) / 150 - 0.5) * 19
      dab(
        x,
        d + (rnd() - 0.5) * 0.3,
        0.1 + rnd() * 0.3,
        w * (0.7 + rnd() * 0.5),
        [75, 81, 111],
        k * (0.3 + rnd() * 0.8) * (0.45 + 0.55 * Math.min(1, Math.abs(x) / 5)),
      )
    }
  // Runs of grime and paler wash along the flow on the aft barrel.
  for (let i = 0; i < 90; i++)
    dab(
      (rnd() - 0.5) * 16,
      25 + rnd() * 27,
      0.12 + rnd() * 0.5,
      0.4 + rnd() * 1.8,
      rnd() > 0.5 ? [70, 76, 108] : [45, 51, 84],
      0.1 + rnd() * 0.16,
    )
  // One lit fitting beside the strip.
  dab(-deg(52.7), 35.03, 0.17, 0.2, [196, 202, 218], 1)
  const map = new T.CanvasTexture(c.canvas)
  map.anisotropy = 8
  map.wrapS = T.ClampToEdgeWrapping
  return map
}

// The strip of bare steel between the tiles and the lee side, drawn flat as it was measured:
// `x` runs forward from the aft kink at 128 to the metre, `y` down the picture, 576 to a radius.
const FROM = 12,
  TO = 43,
  SIDE = [64, 134]
function steel() {
  const c = document.createElement('canvas').getContext('2d'),
    W = 2048,
    H = 400
  c.canvas.width = W
  c.canvas.height = H
  const rnd = random(77)
  const X = (x) => ((36.93 - (x - 355) / 128 - FROM) / (TO - FROM)) * W,
    A = (y) => 38.4 + Math.asin(Math.min(1, (700 - y) / 576)) * 57.29578,
    Y = (y) => ((A(y) - SIDE[0]) / (SIDE[1] - SIDE[0])) * H
  const tone = (n, k = 1) => `rgba(${n},${n + 2},${Math.round(n * 0.86 + 32)},${k})`
  const shape = (list, fill) => {
    c.fillStyle = fill
    c.beginPath()
    list.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](X(x), Y(y)))
    c.fill()
  }
  const patch = (x0, x1, y0, y1, fill) => {
    c.fillStyle = fill
    c.fillRect(X(x1), Y(y1), X(x0) - X(x1), Y(y0) - Y(y1))
  }
  const TILE = 'rgb(51,57,90)'
  c.fillStyle = TILE
  c.fillRect(0, 0, W, H)
  // The metal: a long wedge aft, a straight foot, a torn front.
  const metal = [
    [-300, 126],
    [-280, 132],
    [0, 247],
    [352, 416],
    [3300, 416],
    [3300, 392],
    [3255, 380],
    [3262, 345],
    [3290, 312],
    [3322, 296],
    [3318, 262],
    [3338, 206],
    [3400, 178],
    [3452, 158],
    [3490, 118],
  ].map(([x, y]) => [x, y])
  c.save()
  c.beginPath()
  metal.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](X(x), Y(y)))
  c.lineTo(X(3490), -5)
  c.lineTo(X(3490), H + 5)
  c.lineTo(X(-300), H + 5)
  c.clip()
  patch(-400, 3600, 0, 420, tone(110))
  // Three courses: a dull one at the foot, a polished one, and a grey one turning away.
  patch(-400, 3600, 222, 302, tone(139))
  patch(-400, 3600, 160, 222, tone(118))
  patch(-400, 3600, 0, 160, tone(100))
  patch(-400, 210, 0, 420, tone(158))
  // Every plate took the heat its own way.
  for (const [y0, y1, spread, least] of [
    [300, 420, 17, 24],
    [222, 302, 15, 22],
    [156, 222, 11, 40],
    [100, 158, 9, 60],
  ])
    for (let x = 220; x < 3320;) {
      const w = least + rnd() * rnd() * 110,
        n = (rnd() + rnd() - 1) * spread
      patch(x, x + w, y0, y1, n > 0 ? tone(168, (n / spread) * 0.42) : tone(72, (-n / spread) * 0.42))
      if (rnd() > 0.45) patch(x, x + 4 + rnd() * 5, y0, y1, tone(70, 0.25 + rnd() * 0.4))
      if (rnd() > 0.7) patch(x + w * 0.4, x + w * 0.4 + 5, y0, y1, tone(172, 0.3))
      x += w
    }
  // Plates that stand out, bright then dull.
  for (const [x0, x1, y0, y1, n, k] of [
    [170, 226, 218, 292, 176, 0.9],
    [590, 692, 162, 216, 150, 0.7],
    [945, 1062, 166, 218, 156, 0.75],
    [800, 862, 302, 416, 146, 0.8],
    [918, 1000, 334, 416, 148, 0.75],
    [1155, 1208, 368, 416, 168, 0.9],
    [1160, 1212, 310, 330, 166, 0.8],
    [1290, 1335, 300, 416, 132, 0.6],
    [1625, 1682, 300, 416, 142, 0.8],
    [1690, 1735, 236, 416, 92, 0.8],
    [1742, 1818, 236, 304, 176, 0.9],
    [1738, 1812, 336, 416, 148, 0.8],
    [1838, 1872, 228, 262, 160, 0.8],
    [1905, 1978, 304, 416, 146, 0.8],
    [2042, 2130, 326, 416, 134, 0.7],
    [2175, 2292, 220, 292, 174, 0.85],
    [2340, 2590, 306, 416, 132, 0.6],
    [2584, 2642, 226, 416, 164, 0.9],
    [2700, 2900, 268, 330, 88, 0.55],
    [2640, 2960, 330, 412, 82, 0.75],
    [2862, 2914, 176, 414, 150, 0.7],
    [2960, 3100, 262, 412, 96, 0.55],
    [3100, 3290, 300, 412, 124, 0.5],
    [3170, 3240, 250, 280, 160, 0.7],
    [3225, 3490, 118, 162, 168, 0.95],
    [3290, 3345, 150, 292, 166, 0.9],
  ])
    patch(x0, x1, y0, y1, tone(n, k))
  // Weld seams run right round.
  for (const x of [165, 232, 326, 434, 546, 641, 1012, 1032, 1148, 1690, 2590, 2682])
    patch(x, x + 5, 130, 416, tone(66, 0.55))
  for (const [x0, x1] of [
    [230, 1000],
    [1200, 1620],
    [2400, 3220],
  ])
    patch(x0, x1, 299, 303, tone(74, 0.6))
  // The darker hoop where the tanks meet.
  patch(2294, 2338, 100, 416, tone(84, 0.75))
  patch(2300, 2334, 328, 416, tone(52, 0.8))
  // Whatever pokes out over the lee side: dull boxes, a few with a lit edge.
  patch(200, 3240, 60, 128, tone(74, 0.75))
  for (const [x0, x1, k] of [
    [590, 700, 0.5],
    [1310, 1582, 1],
    [1810, 2072, 0.95],
    [2440, 2700, 0.7],
    [2870, 3050, 0.55],
  ])
    patch(x0, x1, 126, 138, tone(186, k))
  c.restore()
  // Openings and burnt spots, never quite square.
  const burnt = (x0, x1, y0, y1, k = 1) => {
    const n = 14,
      x = (x0 + x1) / 2,
      y = (y0 + y1) / 2
    c.fillStyle = `rgba(48,51,82,${k})`
    c.beginPath()
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283,
        r = 0.82 + rnd() * 0.34,
        q = (v) => Math.sign(v) * Math.abs(v) ** 0.55
      const px = X(x + q(Math.cos(a)) * r * (x1 - x0) * 0.5),
        py = Y(Math.min(415, y + q(Math.sin(a)) * r * (y1 - y0) * 0.5))
      c[i ? 'lineTo' : 'moveTo'](px, py)
    }
    c.fill()
  }
  c.filter = 'blur(1px)'
  for (const [x0, x1, y0, y1, k] of [
    [185, 201, 270, 292, 0.8],
    [360, 380, 326, 342, 0.6],
    [512, 550, 362, 404],
    [562, 616, 338, 404],
    [586, 606, 320, 342, 0.7],
    [748, 797, 344, 408],
    [862, 914, 312, 412],
    [944, 982, 320, 338, 0.85],
    [1042, 1078, 370, 404],
    [1128, 1152, 366, 408],
    [1214, 1236, 366, 408, 0.9],
    [1252, 1272, 366, 402, 0.8],
    [1338, 1358, 368, 408, 0.9],
    [1398, 1442, 338, 408],
    [1470, 1498, 334, 404, 0.85],
    [1512, 1558, 328, 408],
    [1572, 1620, 326, 414],
    [1760, 1810, 312, 334, 0.7],
    [1862, 1880, 394, 410, 0.8],
    [1978, 2002, 366, 414, 0.9],
    [2238, 2262, 378, 402, 0.85],
    [2510, 2524, 384, 402, 0.7],
    [2610, 2644, 302, 330],
    [2602, 2624, 338, 372, 0.8],
    [2640, 2740, 336, 412, 0.88],
    [2756, 2806, 320, 408],
    [2812, 2858, 326, 412],
    [2926, 2984, 326, 402],
    [3040, 3088, 264, 280, 0.4],
    [3046, 3066, 392, 412, 0.8],
    [3240, 3300, 322, 390, 0.9],
  ])
    burnt(x0, x1, y0, y1, k)
  for (const [x, y] of [
    [2952, 364],
    [2778, 352],
    [600, 352],
    [1484, 366],
  ])
    patch(x - 9, x + 9, y - 14, y + 12, tone(108, 0.7))
  // A ragged foot where the last tiles lap over the metal.
  for (let x = 380; x < 3290; x += 9 + rnd() * 22)
    if (rnd() > 0.6) patch(x, x + 5 + rnd() * 13, 412 - rnd() * 6, 424, 'rgba(56,61,92,.9)')
  c.filter = 'none'
  // Ahead of the tear: shadow under the flap, a rack of small parts and two glints.
  shape(
    [
      [3480, 128],
      [3560, 118],
      [3700, 150],
      [3790, 205],
      [3790, 270],
      [3690, 222],
      [3560, 180],
      [3440, 172],
    ],
    'rgba(43,48,82,.95)',
  )
  c.filter = 'blur(1.5px)'
  for (let i = 0; i < 46; i++) {
    const x = 3420 + rnd() * 140,
      y = 368 + rnd() * 104
    patch(x, x + 7 + rnd() * 14, y, y + 6 + rnd() * 16, rnd() > 0.45 ? tone(82, 0.6) : 'rgba(44,49,80,.7)')
  }
  patch(3548, 3556, 372, 466, tone(136, 0.9))
  patch(3300, 3420, 372, 440, 'rgba(47,52,86,.7)')
  c.filter = 'blur(1px)'
  patch(3685, 3715, 332, 344, tone(150, 0.95))
  c.filter = 'none'
  // Heat stains cross the plates; at this range nothing on them keeps a hard edge.
  for (let i = 0; i < 420; i++) {
    const x = rnd() * W,
      y = 40 + rnd() * 330,
      r = 6 + rnd() * rnd() * 46,
      q = c.createRadialGradient(x, y, 0, x, y, r)
    const ink = rnd() > 0.5 ? '58,62,96' : '176,176,184'
    q.addColorStop(0, `rgba(${ink},${0.08 + rnd() * 0.2})`)
    q.addColorStop(1, `rgba(${ink},0)`)
    c.fillStyle = q
    c.fillRect(x - r, y - r, r * 2, r * 2)
  }
  const soft = document.createElement('canvas').getContext('2d')
  soft.canvas.width = W
  soft.canvas.height = H
  soft.filter = 'blur(2.2px)'
  soft.drawImage(c.canvas, 0, 0)
  const map = new T.CanvasTexture(soft.canvas)
  map.anisotropy = 8
  return map
}

export function longLens() {
  const eye = new T.Vector3()
  const shared = exposure()
  const u = {
    ...shared,
    sheet: { value: null },
    steel: { value: null },
    // Sun on the flap's edge and off the loose sheet; the line on one side, the strip on the other.
    glint: { value: 0 },
    flare: { value: 0 },
    lined: { value: 1 },
    came: { value: 64 },
    air: { value: new T.Vector4() },
    // Which angle of the hull faces the lens, and how strongly the far rim lights up.
    turned: { value: new T.Vector2() },
    heaven: { value: Array.from({ length: 9 }, () => new T.Vector3()) },
    view: { value: new T.Vector2(1, 1) },
    // Which daylight look the skin wears: none, after the flip, or at the tower.
    look: { value: 0 },
    down: { value: 0 },
  }
  const ready = [later(() => (u.sheet.value = sheet())), later(() => (u.steel.value = steel()))]
  return {
    uniforms: u,
    // The sky behind the ship, the air between, and which way the hull is turned.
    set(s, uniforms, cam, hull) {
      const far = s.cast.keys === 'shipTele',
        lit = s.cast.id === 'flip' ? 1 : s.cast.id === 'ground' ? 2 : 0
      u.look.value = lit
      if (!far && !lit) return
      if (far) for (const job of ready) job()
      this.now = s.v
      if (far) this.fold(s.v)
      // (In the flip's shot: how pale the distance still leaves the ship.)
      u.glint.value = far ? smooth(519, 527, s.v) : smooth(551, 540, s.v)
      u.flare.value = far ? smooth(531, 536.5, s.v) : 0
      u.down.value = far ? smooth(500, 512, s.v) : 0
      u.lined.value = smooth(512, 510.6, s.v)
      u.came.value = lerp(100, 61, smooth(512.2, 517, s.v))
      shared.set(s)
      u.air.value.fromArray(read(air, s.v))
      u.heaven.value = uniforms.wall.value
      u.view.value = uniforms.frame.value
      hull.updateWorldMatrix(true, false)
      hull.worldToLocal(eye.copy(cam.position))
      u.turned.value.set(Math.atan2(-eye.x, -eye.z), far ? smooth(512, 518, s.v) : smooth(553.4, 556.6, s.v))
    },
    // Paints over whatever the material had worked out.
    body: `if(chill<-1.5)gl_FragColor=vec4(longSkin(vHull),1.);else if(look>.5)gl_FragColor=vec4(daySkin(vHull),1.);`,
    head: `${develop}
uniform sampler2D sheet,steel;uniform float glint,flare,lined,came;uniform vec4 air;uniform vec2 turned,view;uniform float look,down;uniform vec3 heaven[9];
vec3 skyBehind(){
 vec2 uv=gl_FragCoord.xy/view;uv.x=(uv.x-.5)*min(1.,view.x/view.y*.5625)+.5;uv.y=1.-uv.y;
 vec2 g=clamp((uv*vec2(1280.,720.)-30.)/vec2(1220.,540.),0.,1.)*2.;
 vec3 a=vec3((g.x-1.)*(g.x-2.)*.5,g.x*(2.-g.x),g.x*(g.x-1.)*.5),b=vec3((g.y-1.)*(g.y-2.)*.5,g.y*(2.-g.y),g.y*(g.y-1.)*.5);
 vec3 w=vec3(0.);
 for(int i=0;i<9;i++)w+=heaven[i]*a[i%3]*b[i/3];
 return max(w,vec3(0.));
}
float grain(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 vec4 h=fract(sin(vec4(0.,1.,57.,58.)+dot(i,vec2(1.,57.)))*4375.5);
 return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);
}
// Rows of hexagonal tiles, and how far the lens can still part them.
float tiles(vec2 p){
 vec2 g=p/.205,t=vec2(1.,1.73205);
 vec2 a=mod(g,t)-t*.5,b=mod(g+t*.5,t)-t*.5,q=abs(dot(a,a)<dot(b,b)?a:b);
 float e=max(q.x,dot(q,vec2(.5,.866))),w=length(fwidth(g));
 return (smoothstep(.30,.48,e)-.42)*smoothstep(.95,.3,w);
}
vec3 longSkin(vec3 at){
 float a=atan(-at.x,-at.z),d=54.-at.y,side=sin(a-turned.x);
 vec3 c=texture2D(sheet,vec2(a/${REACH.toFixed(5)}+.5,1.-d/54.),air.w).rgb;
 float off=abs(a)*57.29578;
 // Nose down the marks lie in shade.
 c=mix(c,vec3(.218,.243,.370),.42*lined*(1.-smoothstep(0.,.3,air.x))*smoothstep(17.,12.,d)*smoothstep(1.5,3.5,d));
 // Tiles resolve in patches beside the strip, less and less toward the belly.
 float n=grain(vec2(d*.42,a*2.+3.)),near=smoothstep(29.,48.,off)*smoothstep(63.,59.,off);
 near*=smoothstep(12.,16.,d)*(.28+1.1*smoothstep(.30,.62,n))*(1.-.8*smoothstep(17.5,18.5,d)*smoothstep(20.6,19.8,d));
 c+=vec3(.048,.049,.053)*(tiles(vec2(a*4.5,d))+.16)*near*turned.y;
 float hoop=smoothstep(.75,.55,abs(d-31.4));
 c+=vec3(.030)*hoop*smoothstep(44.,50.,off)*smoothstep(66.,62.,off)*(tiles(vec2(a*4.5,d)*1.6)+.35);
 // Low light along the lower rim, and the side turned away goes a shade darker.
 c+=vec3(.040,.046,.050)*smoothstep(.70,.86,side)*smoothstep(1.,.93,side)*turned.y*smoothstep(6.,14.,d);
 c-=vec3(.014,.012,.008)*smoothstep(-.7,-.97,side)*(1.-turned.y)*smoothstep(4.,9.,d);
 // A pale line runs along the root of the forward flap.
 c+=vec3(.075,.075,.055)*exp(-pow((off-72.-.9*(d-8.))/1.6,2.))*smoothstep(10.6,9.6,d)*smoothstep(1.5,4.,d)*turned.y;
 // One small highlight on the rounded tip, in a soft grey cap.
 vec2 tip=vec2(sin(a-.05)*(.3+.4*d),d-.16);
 c+=vec3(.42,.41,.37)*exp(-dot(tip,tip)/.016)+vec3(.17,.17,.13)*exp(-dot(tip,tip)/.13);
 // Farther out only the sunward shoulder of the nose stands out, as a pale patch.
 c+=vec3(.030,.030,.012)*smoothstep(0.,.4,air.x)+vec3(.15,.15,.11)*air.x*smoothstep(-.35,.55,side)*smoothstep(12.,3.,d);
 vec2 on=vec2((off-${SIDE[0]}.)/${SIDE[1] - SIDE[0]}.,(d-${FROM}.)/${TO - FROM}.);
 vec4 bare=texture2D(steel,vec2(on.y,1.-on.x));
 float strip=smoothstep(0.,.05,on.x)*smoothstep(1.02,.99,on.x)*smoothstep(0.,.02,on.y)*smoothstep(1.,.98,on.y);
 vec3 metal=bare.rgb;
 float shiny=smoothstep(.27,.36,bare.r);
 // A sheet by the tear swings round and throws the sun back.
 vec2 flash=vec2(d-13.3,off-79.);flash.y+=flash.x*4.;
 vec2 leaf=abs(flash)/vec2(.40,.4+3.2*flare);
 metal=mix(metal,vec3(.93,.92,.86),glint*smoothstep(1.,.78,max(leaf.x,leaf.y))*(.45+.55*flare));
 // Until the ship turns, the strip on the far side is seen edge on: one bright, nicked line.
 float slim=mix(.962,.912,smoothstep(.05,.45,air.x)),edge=smoothstep(slim,slim+.014,side)*step(0.,a)*step(13.9,d)*step(d,41.7),nick=grain(vec2(d*2.3,4.));
 if(a>0.){strip=edge*lined;shiny=1.;metal=vec3(.60,.61,.67)*(.60+.50*nick)*mix(1.,1.12,air.x);}
 else strip*=smoothstep(0.,3.,off-came);
 c=mix(c,metal,strip);
 // The sun stands to one side of the belly, stronger the lower she comes.
 c=mix(c,(c-.23)*1.35+.235+vec3(.17,.155,.12)*smoothstep(-.35,.8,-side)-vec3(.05,.045,.03)*smoothstep(.1,.9,side),down*(1.-strip));
 c*=mix(vec3(1.),vec3(.84,.97,.98),down*(1.-strip));
 float haze=mix(air.x,air.y,smoothstep(2.,44.,d))*mix(1.,air.z,strip*shiny);
 // The outline is never sharper than the air allows.
 haze=max(haze,smoothstep(.975,1.,abs(side))*.35*(1.-strip*shiny*.8));
 return mix(develop(c,vec2(.5)),skyBehind(),haze);
}
// Sooty steel with the sun low on the left: a bright flank that falls off fast into shade.
vec3 daySkin(vec3 at){
 float a=atan(-at.x,-at.z),d=54.-at.y,x=sin(a-turned.x)*.5+.5;
 vec2 uv=gl_FragCoord.xy/view;uv.x=(uv.x-.5)*min(1.,view.x/view.y*.5625)+.5;
 bool tower=look>1.5;
 float n=grain(vec2(a*5.,at.y*.45))*.6+grain(vec2(a*13.,at.y*1.7))*.4;
 x+=(n-.5)*.10;
 if(!tower)x*=.8;
 vec3 lit=tower?vec3(.765,.735,.675):vec3(.76,.785,.785),half_=tower?vec3(.40,.40,.385):vec3(.55,.555,.575),dim=tower?vec3(.165,.17,.17):vec3(.30,.32,.36),dark=tower?vec3(.082,.102,.118):vec3(.085,.15,.22);
 vec3 c=mix(tower?vec3(.52,.53,.52):vec3(.48,.52,.55),lit,smoothstep(.0,.10,x));
 c=mix(c,half_,smoothstep(.13,.28,x));c=mix(c,dim,smoothstep(.26,.46,x));c=mix(c,dark,smoothstep(.44,.66,x));
 c+=vec3(.035)*smoothstep(.10,.0,abs(x-.80))*n;
 c*=.86+.28*n;
 // The cone tips the light away sooner, and the skirt ends in shadow.
 c*=mix(1.,tower?.80:1.08,smoothstep(12.,3.,d));
 if(!tower)c=mix(c,vec3(.60,.64,.68),.6*smoothstep(7.,3.,d));
 c=mix(c,vec3(.10,.12,.145),smoothstep(51.6,52.2,d));
 if(!tower)c=mix(mix(vec3(.178,.275,.405),vec3(.228,.342,.498),glint)*(.96+.08*n),c,max(turned.y,.55));
 return develop(c,uv);
}
vec3 longFlat(vec3 c,float k){return mix(develop(c,vec2(.5)),skyBehind(),k);}
`,
  }
}

// Both pairs of flaps as the long lens sees them, folded back to the lee side, and the breath of
// vapour that leaves the steel strip on the way down. Points are metres: out, behind the tip, up.
export function longFlaps(ship) {
  const out = [],
    // Fore and aft pairs, one group a side: each side goes out of sight while the ship is turned from it.
    pairs = []
  const flat = (r, g, b, far, more = {}) =>
    new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms: {
        ...ship.lens.uniforms,
        ink: { value: new T.Vector3(r, g, b).divideScalar(255) },
        far: { value: far },
        // Brighter once the ship lies across the picture and catches the sun.
        sunny: { value: more.sunny ?? 0 },
        rough: { value: more.rough ?? 0 },
        late: { value: more.late ?? 0 },
      },
      vertexShader: `varying vec3 vAt;void main(){vAt=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 vAt;${ship.lens.head}
uniform vec3 ink;uniform float far,sunny,rough,late;
void main(){
 float n=grain(vAt.yx*vec2(1.1,2.3))*.6+grain(vAt.yx*5.3)*.4-.5;
 vec3 c=mix(mix(ink,vec3(.218,.244,.372),late*(1.-glint)),vec3(.80,.81,.82),sunny*glint)+vec3(.05)*n*rough;
 gl_FragColor=vec4(longFlat(c,mix(air.x,air.y,far)),1.);
}`,
    })
  let home = ship.hull
  const add = (geometry, material) => {
    const o = new T.Mesh(geometry, material)
    home.add(o)
    if (home === ship.hull) out.push(o)
    return o
  }
  const pair = () => {
    home = new T.Group()
    ship.hull.add(home)
    out.push(home)
    pairs.push(home)
  }
  const plate = flat(57, 63, 95, 0.1, { rough: 1 }),
    tail = flat(55, 61, 94, 0.8, { rough: 0.7 }),
    cheek = flat(51, 57, 92, 0.8, { rough: 0.5 }),
    rim = flat(80, 85, 112, 0.8),
    seam = flat(70, 76, 107, 0.8),
    root = flat(76, 82, 111, 0.1, { rough: 0.8, late: 1 }),
    lead = flat(66, 72, 104, 0.1, { sunny: 0.7, late: 1 }),
    bar = flat(98, 103, 128, 0.75, { sunny: 1 }),
    proud = flat(118, 121, 139, 0.4, { late: 1 }),
    stub = flat(58, 65, 99, 0.35, { late: 1 })
  // From below the open skirt would show the inside of the lee fittings.
  const floor = add(new T.CircleGeometry(4.45, 48), flat(57, 63, 95, 1))
  floor.position.y = 1.45
  floor.rotation.x = Math.PI / 2
  for (const s of [-1, 1]) {
    const at = ([x, d, z]) => new T.Vector3(s * x, 54 - d, z)
    const sheetOf = (points, material) => {
      const g = new T.BufferGeometry(),
        p = points.map(at)
      g.setFromPoints(p.slice(2).flatMap((q, i) => [p[0], p[i + 1], q]))
      add(g, material)
    }
    const line = (a, b, r, material) => {
      const from = at(a),
        d = at(b).sub(from),
        o = add(new T.CylinderGeometry(r, r, d.length(), 8), material)
      o.position.copy(from).addScaledVector(d, 0.5)
      o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize())
    }
    // Forward: swept, its tip high above the hull.
    pair()
    const A = [1.95, 3.2, 0],
      B = [6.47, 8.9, 3.3],
      C = [6.52, 10.98, 2.91],
      D = [4.45, 10.4, 1.08],
      E = [3.4, 10.2, 0.6]
    sheetOf([A, B, C, D, E], plate)
    line(A, B, 0.05, lead)
    line([4.62, 10.35, 1.1], [3.9, 6.6, 0.9], 0.1, root)
    line([3.9, 6.6, 0.9], [2.1, 3.4, 0.1], 0.08, root)
    pair()
    // Aft: a fairing along the hull, the plate beyond it, one bright bar across its front.
    const I = [4.27, 40.05, -1.45],
      O = [4.45, 42.35, 0.96],
      P = [7.53, 46.6, -0.75],
      Q = [7.4, 53.6, 0.4],
      R = [4.6, 54, 0.96],
      S = [4.35, 54, -1.45]
    sheetOf([I, O, R, S], cheek)
    sheetOf([O, P, Q, R], tail)
    line(O, P, 0.055, rim)
    line(P, Q, 0.04, seam)
    line(O, R, 0.07, rim)
    line(I, S, 0.05, seam)
    line([4.55, 40.05, -1.55], [4.72, 42.35, 0.96], 0.08, bar)
    home = ship.hull
    // Small things that break the outline: a lug on each side, covers proud of the lee side.
    const lug = add(new T.BoxGeometry(0.3, 0.5, 0.3), stub)
    lug.position.copy(at([4.55, 14.05, 0.1]))
    for (const [d0, d1] of [
      [27.4, 29.5],
      [23.6, 25.6],
      [20.3, 20.9],
    ]) {
      const o = add(new T.BoxGeometry(0.09, d1 - d0, 0.09), proud)
      o.position.copy(at([4.6 * Math.sin(2.02), (d0 + d1) / 2, -4.6 * Math.cos(2.02)]))
    }
  }
  const now = { value: 0 },
    puff = add(
      new T.PlaneGeometry(1, 1),
      new T.ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        uniforms: { ...ship.lens.uniforms, now },
        // Always faces the lens; a unit of `p` is a metre, its origin where the vapour leaves.
        vertexShader: `varying vec2 p;void main(){p=vec2(uv.x*7.-4.6,uv.y*7.-.6);vec4 o=modelViewMatrix*vec4(0.,0.,0.,1.);o.xy+=p;gl_Position=projectionMatrix*o;}`,
        fragmentShader: `varying vec2 p;${ship.lens.head}
uniform float now;
float curl(vec2 q){return grain(q)*.5+grain(q*2.1+3.)*.3+grain(q*4.3+7.)*.2;}
void main(){
 float grow=clamp((now-529.4)/7.,0.,1.),tall=.45+4.3*pow(grow,.85),h=p.y/tall;
 vec2 q=vec2(p.x,p.y-(now-529.)*2.6);
 float x=p.x+.95*smoothstep(0.,1.6,p.y)+.8*smoothstep(3.,4.2,p.y)-.34*(curl(q*vec2(.9,.8))-.5)*p.y,wide=.12+.38*smoothstep(.08,.30,h)+.06*h;
 float body=exp(-pow(x/wide,2.)*1.2)*smoothstep(-.06,.05,p.y)*smoothstep(1.05,.75,h);
 // Dense low down, then torn off in shreds that drift away above.
 float torn=curl(q*1.5+11.),keep=mix(1.,smoothstep(.40,.70,torn),smoothstep(.50,.72,h));
 keep*=mix(1.,smoothstep(.30,.55,curl(q*2.4)),.45)*mix(1.,.55,smoothstep(.5,.9,h))*(1.-.8*exp(-pow((h-.72)/.05,2.)));
 float k=1.35*body*keep*smoothstep(529.4,530.4,now);
 gl_FragColor=vec4(develop(mix(vec3(.60,.65,.78),vec3(.80,.84,.89),smoothstep(.62,.0,h)),vec2(.5)),pow(clamp(k,0.,1.),1.6)*.95);
}`,
      }),
    )
  puff.position.set(4.6 * Math.sin(1.42), 54 - 20.6, -4.6 * Math.cos(1.42))
  puff.frustumCulled = false
  puff.onBeforeRender = () => (now.value = ship.lens.now)
  const [nearFin, nearTail, , farTail] = pairs
  ship.lens.fold = (v) => {
    nearFin.scale.x = lerp(1, 0.5, smooth(520, 523, v))
    nearTail.scale.x = v < 508 ? 1 : 0.01
    farTail.scale.x = v < 508 ? 0.01 : 1
  }
  puff.renderOrder = 5
  return out
}
