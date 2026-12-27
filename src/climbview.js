import * as T from 'three'
import { table } from './broadcast'
import { read } from './shots'
import { develop, exposure } from './hullview'
import { puffNoise } from './puffs'

// The stack climbing past the camera at the tower head. Steel, frost and vapour are painted once
// and stay with the skin: the shader finds where each ray meets the hull and reads the paint there.
// The picture's own line for the stack leans a little, away and to the left as it rises.
const RADIUS = 4.5,
  EYE = [-19.4, 145.8, -8.4],
  TOP = 118.15 // where the black tiles of the nose begin
// Metres climbed since the clamps let go, read from the marks on the hull as they pass.
const climbed = table(
  '18 -.1|18.5 3|19 7.2|19.5 12.6|20 18.6|20.5 26.5|21 34.4|21.5 42.8|22 52.3|23 77|23.5 90|23.9 103|24.05 108.4|24.2 114',
)
// The hull draws in toward the nose.
const girth = (h) => (h < 111.5 ? RADIUS : RADIUS * Math.max(0.05, 1 - ((h - 111.5) / 13.5) ** 2) ** 0.6)
const up = new T.Vector3(0, 1, 0),
  flat = Math.hypot(EYE[0], EYE[2]),
  ahead = new T.Vector3(-EYE[0] / flat, 0, -EYE[2] / flat),
  right = new T.Vector3(-ahead.z, 0, ahead.x),
  foot = new T.Vector3(0, 125, 0).addScaledVector(right, 1.768).addScaledVector(ahead, 1.165),
  along = up.clone().addScaledVector(right, -0.049).addScaledVector(ahead, -0.0944).normalize(),
  lean = new T.Quaternion().setFromUnitVectors(up, along)
const lens = new T.Quaternion(-0.1768, -0.8037, -0.2209, 0.5235).normalize(),
  scale = 360 / Math.tan((59.3 / 2) * (Math.PI / 180))
// Puts both stages on that line.
export function mount(v, booster, ship) {
  booster.position.copy(foot).addScaledVector(along, (18 + read(climbed, v)[0] - 125) / along.y)
  booster.quaternion.copy(lean)
  ship.position.copy(booster.position).addScaledVector(along, 71)
  ship.quaternion.copy(lean)
}
// Where a point of the picture at time `v` lies on the hull, on a plane beside it or on a level.
// Points are given in an enlargement of the picture: its left edge and the size of its pixels.
const HALF = [422.4, 0.37647],
  THIRD = [400, 1 / 3],
  LOW = [420, 1 / 3]
function seen(v, [left, unit] = HALF) {
  const o = new T.Object3D(),
    other = new T.Object3D()
  mount(v, o, other)
  const back = lean.clone().invert(),
    e = new T.Vector3(...EYE).sub(o.position).applyQuaternion(back),
    L = Math.hypot(e.x, e.z),
    toward = new T.Vector3(e.x / L, 0, e.z / L),
    side = new T.Vector3(toward.z, 0, -toward.x)
  const ray = (x, y) => {
    const d = new T.Vector3((left + x * unit - 640) / scale, (360 - y * unit) / scale, -1)
      .applyQuaternion(lens)
      .applyQuaternion(back)
    return [d.dot(side), d.y, d.dot(toward)]
  }
  return {
    // Angle round the hull (or, past its edge, how far out), and height up the stack.
    skin([x, y]) {
      const [a, b, c] = ray(x, y),
        A = a * a + c * c,
        B = 2 * c * L
      let R = RADIUS,
        t,
        q
      for (let i = 0; i < 6; i++) {
        q = B * B - 4 * A * (L * L - R * R)
        t = q > 0 ? (-B - Math.sqrt(q)) / (2 * A) : -B / (2 * A)
        R = girth(e.y + t * b)
      }
      const s = (a / Math.sqrt(A)) * (L / R)
      return [q > 0 ? Math.asin(Math.max(-1, Math.min(1, (t * a) / R))) : s, e.y + t * b, s]
    },
    plane([x, y], behind) {
      const [a, b, c] = ray(x, y),
        t = (-behind - L) / c
      return [t * a, e.y + t * b]
    },
    level([x, y], h) {
      const [a, b, c] = ray(x, y),
        t = (h - e.y) / b
      return [t * a, L + t * c]
    },
  }
}
const random = (seed) => () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}
const points = (text) =>
  typeof text === 'string'
    ? text
        .trim()
        .split(/\s+/)
        .map((p) => p.split(',').map(Number))
    : text
// Brushes over a sheet that covers x0..x1 by y0..y1 in metres (or radians), top edge first.
// Sheets full of wide blurs are quicker drawn by the processor than by the graphics card.
function easel(w, h, [x0, x1, y0, y1], seed, blurry = false) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d', { willReadFrequently: blurry }),
    rnd = random(seed),
    X = (x) => ((x - x0) / (x1 - x0)) * w,
    Y = (y) => ((y1 - y) / (y1 - y0)) * h
  g.lineCap = g.lineJoin = 'round'
  const ink = (t, a = 1) => (typeof t === 'string' ? `rgba(${t},${a})` : t)
  const trace = (l, dx = 0) => {
    g.beginPath()
    l.forEach(([x, y], i) => (i ? g.lineTo(X(x) + dx, Y(y)) : g.moveTo(X(x) + dx, Y(y))))
  }
  const fill = (l, tone, a) => {
    trace(l)
    g.closePath()
    g.fillStyle = ink(tone, a)
    g.fill()
  }
  const line = (l, width, tone, a) => {
    trace(l)
    g.lineWidth = width
    g.strokeStyle = ink(tone, a)
    g.stroke()
  }
  // Out of focus: only the shape's shadow falls on the sheet.
  const blurred = (l, blur, tone, a, draw) => {
    g.save()
    g.shadowColor = ink(tone, a)
    g.shadowBlur = blur * 2
    g.shadowOffsetX = 9000
    trace(l, -9000)
    draw()
    g.restore()
  }
  const soft = (l, blur, tone, a = 1) =>
    blurred(l, blur, tone, a, () => {
      g.closePath()
      g.fillStyle = '#000'
      g.fill()
    })
  const haze = (l, width, blur, tone, a = 1) =>
    blurred(l, blur, tone, a, () => {
      g.lineWidth = width
      g.strokeStyle = '#000'
      g.stroke()
    })
  return { c, g, rnd, X, Y, fill, line, soft, haze, ink }
}
const texture = (renderer, c) => {
  const t = new T.CanvasTexture(c)
  t.premultiplyAlpha = true
  t.anisotropy = 4
  renderer.initTexture(t)
  return t
}

const SKIN = [-1.6, 1.6, 72, 113],
  CREST = [-1.6, 1.6, 105, 119],
  CROWN = [-11.5, 11.5, 109, 124],
  FROST = [-2, 2, -14, 100],
  WINGS = [-10, 10, 71, 89],
  FINS = [-10.5, 10.5, -5, 5],
  TAIL = [-10, 13, -46, 6],
  HANG = 3, // how far before the axis the engine bells hang
  LEVEL = 65.9

// Bare steel above, the frosted tank below, and the two feed-line covers that run down it.
function steel() {
  const b = easel(1024, 1750, SKIN, 21),
    { c, g, rnd, X, Y, fill, line, soft, haze } = b,
    { skin } = seen(20)
  const round = (l) => points(l).map((p) => skin(p).slice(0, 2))
  const angle = (x, y = 100) => skin([x, y])[0]
  // The sky, the ground and the sun, each drawn out into an upright band by the round steel.
  const bands = (stops, y0, y1, k = 1) => {
    const q = g.createLinearGradient(0, 0, c.width, 0)
    for (const [x, tone] of stops)
      q.addColorStop(Math.max(0, Math.min(1, X(angle(x)) / c.width)), `rgb(${tone})`)
    g.globalAlpha = k
    g.fillStyle = q
    g.fillRect(0, Y(y1), c.width, Y(y0) - Y(y1))
    g.globalAlpha = 1
  }
  bands(
    [
      [252, '196,196,194'],
      [272, '120,120,120'],
      [296, '56,57,60'],
      [340, '54,58,60'],
      [400, '60,68,72'],
      [560, '60,69,73'],
      [618, '61,68,72'],
      [636, '44,48,49'],
      [654, '45,48,48'],
      [680, '72,73,69'],
      [740, '75,75,71'],
      [772, '54,58,60'],
      [838, '56,60,62'],
      [866, '104,103,99'],
      [900, '122,121,115'],
      [928, '110,109,104'],
      [950, '64,67,69'],
      [1020, '68,72,74'],
      [1050, '92,95,98'],
      [1072, '190,192,194'],
      [1090, '224,226,226'],
    ],
    72,
    113,
  )
  // Handling marks and grain of the rolled sheet.
  for (let i = 0; i < 1300; i++) {
    const x = rnd() * c.width,
      y = Y(113) + rnd() * (Y(101) - Y(113))
    g.fillStyle = `rgba(${rnd() > 0.5 ? '235,236,232' : '18,20,22'},${rnd() * 0.035})`
    g.fillRect(x, y, 1 + rnd() * 5, 30 + rnd() * 260)
  }
  // The lower skirt of the bay is duller and scorched, down to a dark ring.
  const ring = (h, width, tone, k) =>
    line(
      [
        [-1.6, h],
        [1.6, h],
      ],
      width,
      tone,
      k,
    )
  const wash = g.createLinearGradient(0, Y(106.9), 0, Y(103))
  wash.addColorStop(0, 'rgba(50,50,50,0)')
  wash.addColorStop(0.3, 'rgba(52,52,51,.5)')
  wash.addColorStop(1, 'rgba(48,47,46,.8)')
  g.fillStyle = wash
  g.fillRect(0, Y(106.9), c.width, Y(103) - Y(106.9))
  haze(
    [
      [-1.6, 105.95],
      [1.6, 105.95],
    ],
    6,
    4,
    '28,29,30',
    0.62,
  )
  ring(105.72, 3, '122,121,118', 0.14)
  ring(107.4, 2, '30,32,34', 0.1)
  ring(109.2, 2, '30,32,34', 0.1)
  ring(111, 2, '30,32,34', 0.1)
  haze(round('960,392 1002,378 1020,370'), 5, 2, '226,226,222', 0.95)
  haze(round('306,300 318,360 340,392'), 5, 2, '24,25,27', 0.7)
  haze(round('1022,284 1024,340 1010,372'), 5, 2, '24,25,27', 0.7)
  // Small marks: lift points, a dark port, bolts.
  for (const [x, y, w, h] of [
    [482, 258, 6, 9],
    [888, 264, 9, 13],
    [490, 442, 6, 9],
    [864, 452, 6, 14],
    [868, 44, 5, 8],
    [902, 44, 5, 8],
  ]) {
    const [a, q] = skin([x, y])
    g.fillStyle = 'rgba(20,21,22,.9)'
    g.fillRect(X(a) - w / 2, Y(q) - h / 2, w, h)
  }
  for (const y of [282, 292, 302, 311]) haze(round(`880,${y} 916,${y - 2}`), 3, 1.2, '216,214,206', 0.7)
  // Frost: blue-grey over the tank, starting in teeth where the stringers end.
  const frostTop = skin([650, 656])[1],
    tooth = frostTop - skin([650, 700])[1]
  const tank = g.createLinearGradient(0, 0, c.width, 0)
  for (const [x, tone] of [
    [312, '122,120,120'],
    [332, '92,94,98'],
    [370, '72,76,82'],
    [480, '77,80,84'],
    [600, '82,88,94'],
    [680, '88,96,102'],
    [745, '80,87,92'],
    [850, '80,84,88'],
    [905, '98,99,103'],
    [950, '122,122,126'],
    [985, '160,160,162'],
  ])
    tank.addColorStop(Math.max(0, Math.min(1, X(angle(x, 760)) / c.width)), `rgb(${tone})`)
  g.fillStyle = tank
  g.fillRect(0, Y(frostTop), c.width, c.height - Y(frostTop))
  for (let i = 0; i < 104; i++) {
    const a = -1.6 + (i / 104) * 3.2 + 0.006,
      long = tooth * (0.55 + 0.45 * Math.cos(a) + 0.25 * rnd())
    line(
      [
        [a, frostTop + 0.3],
        [a, frostTop - long],
      ],
      5,
      '52,52,53',
      0.62,
    )
  }
  const melt = g.createLinearGradient(0, Y(frostTop + 1.4), 0, Y(frostTop - 1.1))
  melt.addColorStop(0, 'rgba(44,43,42,.0)')
  melt.addColorStop(0.5, 'rgba(48,47,46,.8)')
  melt.addColorStop(0.62, 'rgba(50,50,50,.4)')
  melt.addColorStop(1, 'rgba(58,60,62,0)')
  g.fillStyle = melt
  g.fillRect(0, Y(frostTop + 1.4), c.width, Y(frostTop - 1.1) - Y(frostTop + 1.4))
  // Streaks and patches down the tank; the lower it is, the paler and warmer.
  for (let i = 0; i < 1100; i++) {
    const a = -1.6 + rnd() * 3.2,
      y = 101.6 - Math.pow(rnd(), 0.8) * 31,
      l = 0.6 + rnd() * 5
    line(
      [
        [a, y],
        [a + (rnd() - 0.5) * 0.02, y - l],
      ],
      1 + rnd() * rnd() * 16,
      ['116,121,128', '52,56,63', '132,134,138', '92,90,96'][Math.floor(rnd() * 4)],
      0.03 + rnd() * 0.12,
    )
  }
  const pale = g.createLinearGradient(0, Y(98), 0, Y(86))
  pale.addColorStop(0, 'rgba(100,99,102,0)')
  pale.addColorStop(1, 'rgba(98,98,103,.42)')
  g.fillStyle = pale
  g.fillRect(0, Y(98), c.width, c.height)
  // Lower down, as it passes at twenty-one: bluer on the left, and the runs of the covers olive to tan.
  const later = seen(21, THIRD),
    past = (l) => points(l).map((p) => later.skin(p).slice(0, 2))
  for (const [l, blur, tone, k] of [
    ['420,-60 620,-60 650,1480 590,1480 440,700', 12, '62,70,80', 0.85],
    ['710,-60 960,-60 920,1480 710,1480', 12, '77,82,88', 0.7],
    ['632,-60 704,-60 700,1480 650,1480', 6, '46,48,49', 1],
    ['655,880 692,880 692,1480 662,1480', 7, '88,71,64', 0.7],
    ['965,200 1050,-60 1070,-60 950,1060 905,1480 890,1480 925,1000', 7, '60,63,68', 0.85],
  ])
    soft(past(l), blur, tone, k)
  // The covers. A bevelled head, a wide upper run, a taper, a joint, then a thin pipe lost in frost.
  for (const o of [
    {
      shade: '486,470 590,470 592,760 584,980 576,1500 520,1500 526,980 494,780',
      body: '503,538 578,538 577,750 573,970 560,972 556,1480 532,1480 536,972 535,812 505,752',
      head: '514,502 562,490 580,540 498,540',
      lit: '570,520 574,600 573,760 570,964',
      thin: '556,980 553,1160',
      joint: '534,968 574,968',
      core: '520,560 524,740 548,840 549,960',
      low: '546,990 544,1470',
      side: '505,545 507,750 536,812 537,960',
    },
    {
      shade: '758,470 862,470 846,760 806,960 772,1420 726,1420 736,960 744,760',
      body: '772,538 842,538 828,745 802,812 786,970 778,972 752,1400 726,1400 745,972 750,800 757,750',
      head: '784,502 828,490 850,540 768,540',
      lit: '832,520 829,640 822,752 798,816 781,964',
      thin: '774,980 762,1130 748,1290',
      joint: '744,968 787,968',
      core: '800,560 788,740 774,840 768,960',
      low: '758,990 738,1390',
      side: '772,545 758,750 750,960',
    },
  ]) {
    soft(round(o.shade), 9, '44,43,44', 0.6)
    soft(round(o.body), 2, '54,52,51', 0.95)
    haze(round(o.core), 14, 6, '66,61,59', 0.8)
    haze(round(o.side), 3, 2, '34,33,33', 0.7)
    soft(round(o.head), 2.5, '92,97,103', 0.9)
    haze(round(o.lit), 4, 1.2, '146,145,143', 0.42)
    haze(round(o.thin), 3, 1.5, '130,127,125', 0.3)
    haze(round(o.joint), 6, 1.6, '130,130,131', 0.6)
    haze(round(o.low), 9, 6, '74,64,58', 0.55)
    // Vapour drifts across the lower runs.
    const [, y0] = skin([650, 1000]),
      a = angle(points(o.low)[0][0], 1000)
    for (let i = 0; i < 60; i++) {
      const y = y0 - Math.pow(rnd(), 0.6) * 15
      haze(
        [
          [a - 0.12 + rnd() * 0.24, y],
          [a - 0.12 + rnd() * 0.24, y - 1 - rnd() * 3],
        ],
        8 + rnd() * 22,
        9,
        '98,97,101',
        0.06 + 0.4 * Math.max(0, (y0 - y) / 15),
      )
    }
  }
  const [px, py] = skin([725, 503])
  g.save()
  g.translate(X(px), Y(py))
  g.beginPath()
  g.ellipse(0, 0, 27, 14, 0, 0, 7)
  g.fillStyle = 'rgb(26,25,25)'
  g.fill()
  g.lineWidth = 2
  g.strokeStyle = 'rgba(92,90,88,.6)'
  g.stroke()
  g.restore()
  for (const x of [598, 618, 638]) {
    const [a, q] = skin([x, 495])
    g.fillStyle = 'rgba(28,28,28,.85)'
    g.fillRect(X(a) - 3, Y(q) - 2, 6, 4)
  }
  return c
}

// The ship's bay as it looks at nineteen seconds, up to the black tiles of the nose.
function crest() {
  const { c, g, rnd, X, Y, fill, line, soft, haze } = easel(1024, 620, CREST, 33),
    { skin } = seen(19, THIRD),
    at = (l) => points(l).map((p) => skin(p).slice(0, 2))
  g.fillStyle = 'rgb(46,46,46)'
  g.fillRect(0, 0, c.width, c.height)
  for (const [l, blur, tone, k] of [
    // A wide blue-white sheet of sky lies across the top.
    ['470,300 1160,300 1150,690 800,712 470,690', 10, '56,64,69', 1],
    ['560,300 780,300 780,690 600,690', 14, '68,84,95', 1],
    ['590,440 690,430 690,640 610,640', 12, '78,94,104', 0.8],
    ['800,300 865,300 865,690 800,700', 9, '73,75,74', 0.9],
    ['885,300 1130,300 1110,680 900,690', 12, '70,85,95', 1],
    ['960,470 1065,460 1060,680 975,690', 10, '106,113,115', 0.95],
    ['560,720 700,725 680,960 570,960', 14, '64,67,69', 0.9],
    ['970,700 1065,690 1040,960 975,980', 9, '88,87,81', 0.95],
    // Beneath it the steel turns dark, with bright uprights lower down.
    ['720,760 940,760 930,1390 760,1390', 14, '43,43,43', 0.9],
    ['440,1100 530,1100 560,1420 470,1360', 7, '124,112,102', 1],
    ['570,960 625,980 640,1480 575,1470', 8, '106,103,99', 0.95],
    ['640,980 675,980 690,1480 650,1480', 6, '52,51,48', 1],
    ['690,1060 740,1060 745,1430 700,1430', 8, '68,68,66', 0.9],
    ['930,960 1015,950 1010,1330 990,1490 900,1490 925,1200', 8, '142,136,124', 1],
    ['1025,960 1085,950 1070,1330 1020,1400', 7, '46,46,40', 1],
    ['1050,1250 1090,1220 1060,1480 1010,1480', 8, '96,93,80', 0.8],
  ])
    soft(at(l), blur, tone, k)
  for (let i = 0; i < 900; i++) {
    const y = rnd() * c.height
    g.fillStyle = `rgba(${rnd() > 0.5 ? '230,232,230' : '16,18,20'},${rnd() * 0.055})`
    g.fillRect(rnd() * c.width, y, 1 + rnd() * 6, 40 + rnd() * 240)
  }
  haze(at('590,694 700,706 800,709 900,706 1040,690'), 3, 1, '32,35,38', 0.75)
  line(
    [
      [-1.6, 105.86],
      [1.6, 105.86],
    ],
    2.5,
    '28,28,28',
    0.8,
  )
  // Two dark ports, a few marks.
  for (const l of ['560,935 612,937 612,1008 560,1005', '1012,935 1060,932 1058,1003 1010,1008'])
    fill(at(l), '30,31,33')
  for (const [x, y] of [
    [640, 1306],
    [954, 1300],
    [940, 1404],
  ]) {
    const [a, h] = skin([x, y])
    g.fillStyle = 'rgba(24,24,24,.9)'
    g.fillRect(X(a) - 3, Y(h) - 3, 6, 6)
  }
  // The tiles' ragged black edge comes round on both sides.
  const [, foot] = skin([500, 1112])
  for (const [e, inner] of [
    [-1.6, '505,775 520,805 522,930 524,1000 520,1112'],
    [1.6, '1122,740 1106,800 1100,930 1096,1010 1090,1100'],
  ]) {
    const l = at(inner)
    fill([[e, l[0][1] + 0.4], ...l, [l.at(-1)[0], foot], [e, foot]], '25,26,27')
  }
  soft(at('418,700 470,720 505,800 505,925 440,905'), 3, '92,90,84', 0.9)
  return c
}
// The ship's forward flaps, on the plane through its axis.
function crown() {
  const { c, g, rnd, fill, line, soft, haze } = easel(1024, 668, CROWN, 41),
    { plane } = seen(19, THIRD),
    at = (l) => points(l).map((p) => plane(p, 0))
  for (const [body, root, low, top] of [
    [
      '548,10 78,578 118,770 430,674 440,480 520,330 566,60',
      '500,100 535,60 510,330 440,480 470,300',
      '80,582 400,470 420,660 120,766',
      '548,12 78,578',
    ],
    [
      '1100,10 1527,570 1482,764 1184,672 1170,480 1130,330 1084,60',
      '1150,100 1118,60 1140,330 1180,480 1165,300',
      '1525,574 1200,470 1190,660 1480,760',
      '1100,12 1527,570',
    ],
  ]) {
    fill(at(body), '44,44,43')
    g.globalCompositeOperation = 'source-atop'
    soft(at(root), 16, '64,62,59', 0.8)
    soft(at(low), 18, '39,39,38', 0.7)
    line(at(top), 5, '20,21,21', 0.95)
    g.globalCompositeOperation = 'source-over'
  }
  g.globalCompositeOperation = 'source-atop'
  // Ribs under the skin, and faint streaks where the light rakes them.
  for (let i = 0; i < 26; i++) {
    const x = 170 + i * 7.5,
      y = 575 + rnd() * 30
    haze(at(`${x},${y} ${x + 8},${y + 25 + rnd() * 40}`), 2, 1.2, '118,114,108', rnd() * 0.5)
    const z = 1290 + i * 7
    haze(at(`${z},${y + 40} ${z + 10},${y + 70 + rnd() * 40}`), 2, 1.2, '100,97,92', rnd() * 0.4)
  }
  for (const l of ['330,275 250,700', '200,430 215,735', '1290,275 1350,715', '1420,430 1400,735'])
    haze(at(l), 2, 1, '30,30,30', 0.4)
  g.globalCompositeOperation = 'source-over'
  // Hinge fairings, dark, with a glint at each end.
  fill(at('560,0 580,40 530,200 515,340 480,470 438,560 436,664 396,650 420,480 470,330 500,160'), '25,26,27')
  fill(
    at('1090,0 1070,40 1125,200 1138,340 1150,470 1172,560 1172,664 1204,660 1200,480 1172,330 1140,160'),
    '25,26,27',
  )
  for (const l of ['425,488 468,505', '388,655 425,672', '1155,500 1195,488'])
    haze(at(l), 3, 1, '122,126,120', 0.8)
  return c
}
// What hangs below the skirt: dark bells against the exhaust, which is pale here and never glares.
function tail() {
  const { c, g, rnd, fill, soft, haze } = easel(768, 1696, TAIL, 51),
    { plane } = seen(23.9, LOW),
    at = (l) => points(l).map((p) => plane(p, -HANG))
  const x0 = at('520,1800')[0][0],
    x1 = at('1160,1800')[0][0]
  const drop = (from, to, y0, y1, blur, tone, k) =>
    soft(
      [
        [from, y0],
        [to, y0],
        [to - 0.8, y1],
        [from + (from - 1) * 0.12, y1],
      ],
      blur,
      tone,
      k,
    )
  drop(x0 + 0.8, x1 - 2.6, 0.6, -40, 34, '206,184,184', 0.8)
  drop(x0 + 0.8, x0 + 2.8, 0.2, -40, 26, '190,166,182', 0.7)
  drop(x0 + 3.8, x1 - 2.2, 1.5, -30, 34, '232,188,158', 0.85)
  for (let i = 0; i < 70; i++) {
    const x = x0 + rnd() * (x1 - x0),
      y = -1 - rnd() * 16
    haze(
      [
        [x, y],
        [x + (x - 1) * 0.06, y - 5 - rnd() * 14],
      ],
      4 + rnd() * 16,
      9,
      ['240,214,204', '176,148,178', '232,176,140', '214,190,200'][Math.floor(rnd() * 4)],
      0.15 + rnd() * 0.35,
    )
  }
  // It thins out a ship's width below.
  const away = g.createLinearGradient(0, ((6 + 14) / 52) * c.height, 0, c.height)
  away.addColorStop(0, 'rgba(0,0,0,0)')
  away.addColorStop(1, 'rgba(0,0,0,1)')
  g.globalCompositeOperation = 'destination-out'
  g.fillStyle = away
  g.fillRect(0, 0, c.width, c.height)
  g.globalCompositeOperation = 'source-over'
  // The skirt's own shadowed rim, and the bells.
  soft(at('420,1540 560,1640 560,1800 450,1720'), 4, '30,25,25', 0.9)
  const bell = (x, y, w, h) => {
    fill(
      at(
        [
          [-0.35, -1],
          [0.35, -1],
          [0.5, -0.6],
          [0.95, 0],
          [1, 0.45],
          [0.72, 0.86],
          [0.2, 1],
          [-0.2, 1],
          [-0.72, 0.86],
          [-1, 0.45],
          [-0.95, 0],
          [-0.5, -0.6],
        ].map(([a, b]) => [x + a * w, y + b * h]),
      ),
      '24,18,19',
    )
    haze(
      at([
        [x + w * 0.5, y - h * 0.6],
        [x + w * 0.96, y + h * 0.1],
        [x + w * 0.9, y + h * 0.55],
      ]),
      3,
      1.5,
      '150,96,74',
      0.55,
    )
  }
  bell(446, 1625, 39, 50)
  bell(486, 1682, 46, 56)
  bell(524, 1738, 44, 58)
  bell(700, 1796, 54, 64)
  bell(791, 1796, 57, 64)
  haze(at('735,1748 728,1762'), 6, 3, '255,244,214', 0.9)
  soft(at('850,1770 905,1800 890,1822 850,1800'), 3, '60,38,30', 0.9)
  return c
}

// The thick coat on the booster's tanks, as it hangs at twenty-two seconds; more of the same below.
function vapour() {
  // All of it is soft, so half the size will do; widths are still given for the full one.
  const { c, g, rnd, Y, ...b } = easel(512, 2048, FROST, 9, true),
    soft = (l, blur, tone, a) => b.soft(l, blur / 2, tone, a),
    haze = (l, width, blur, tone, a) => b.haze(l, width / 2, blur / 2, tone, a),
    { skin } = seen(22)
  const out = (l) =>
    points(l).map((p) => {
      const [, h, s] = skin(p)
      return [s, h]
    })
  const fade = g.createLinearGradient(0, Y(97), 0, Y(75))
  fade.addColorStop(0, 'rgba(92,92,98,0)')
  fade.addColorStop(0.45, 'rgba(86,86,92,.4)')
  fade.addColorStop(1, 'rgba(70,71,78,1)')
  g.fillStyle = fade
  g.fillRect(0, 0, c.width, Y(75) + 1)
  g.fillStyle = 'rgb(74,74,80)'
  g.fillRect(0, Y(75), c.width, c.height)
  const LILAC = '103,102,109',
    PALE = '122,117,121',
    DARK = '46,48,54',
    SLATE = '62,66,74',
    BLUE = '86,92,103',
    ROSE = '150,128,122',
    EMBER = '176,132,112'
  // Folds above and below the measured part, laid by chance in the same hand.
  const fold = (y, long, k) => {
    const s = -1.15 + rnd() * 2.3,
      sway = (rnd() - 0.5) * 0.3,
      glow = Math.max(0, 1 - y / 46)
    const tone =
      rnd() < 0.18 + glow * 0.3
        ? rnd() < glow * 0.7
          ? EMBER
          : ROSE
        : [LILAC, DARK, SLATE, BLUE, PALE, DARK][Math.floor(rnd() * 6)]
    haze(
      [
        [s, y],
        [s + sway * 0.4, y - long * 0.4],
        [s + sway, y - long],
      ],
      8 + rnd() * 54,
      6 + rnd() * 9,
      tone,
      k * (0.35 + rnd() * 0.5),
    )
  }
  for (let i = 0; i < 260; i++) fold(rnd() * 50, 2 + rnd() * 9, 1)
  for (let i = 0; i < 90; i++) fold(74 + rnd() * 14, 3 + rnd() * 8, 0.5)
  // The measured part.
  const veil = g.createLinearGradient(0, Y(74), 0, Y(42))
  veil.addColorStop(0, 'rgba(78,79,85,.9)')
  veil.addColorStop(0.7, 'rgba(90,86,90,.9)')
  veil.addColorStop(1, 'rgba(92,86,88,0)')
  g.fillStyle = veil
  g.fillRect(0, Y(74), c.width, Y(42) - Y(74))
  for (const [l, blur, tone, k] of [
    ['470,-40 720,-40 725,200 715,330 470,330 465,150', 12, '58,61,65', 1],
    ['480,318 600,322 580,430 560,560 520,560 500,460', 6, DARK, 1],
    ['600,330 725,330 720,560 690,680 640,560 610,440', 9, '50,53,58', 1],
    ['265,-40 330,-40 335,300 330,560 300,620 280,420', 8, '78,78,84', 0.9],
    ['330,-40 440,-40 455,300 460,520 440,560 380,520 345,300', 13, LILAC, 1],
    ['350,330 440,330 470,560 440,640 380,600', 10, '112,110,116', 0.8],
    ['730,-40 800,-40 806,300 830,520 780,640 740,500 735,200', 11, BLUE, 1],
    ['840,-40 900,-40 890,300 880,620 850,700 836,420', 9, '64,63,68', 0.95],
    ['910,-40 1110,-40 1090,260 1060,400 990,560 920,640 900,320', 15, '99,98,104', 1],
    ['560,560 650,540 640,900 600,1050 560,900', 10, '80,83,91', 0.95],
    ['690,660 790,640 830,900 800,1200 720,1260 700,960', 14, '98,98,106', 0.95],
    ['650,620 700,620 705,900 700,1150 660,1160 650,860', 9, '58,60,67', 0.95],
    ['840,700 910,660 890,900 850,1200 820,1300 826,960', 9, '86,80,82', 0.9],
    // Warm light creeps up inside the folds.
    ['330,560 400,600 440,800 470,1000 430,1000 380,860 320,860', 12, '126,115,112', 0.9],
    ['300,860 350,900 380,1200 400,1500 420,1680 370,1660 340,1300', 9, '142,126,116', 0.9],
    ['370,860 430,930 470,1150 500,1300 560,1500 560,1640 470,1620 410,1300', 10, '74,71,76', 1],
    ['440,1000 520,1020 560,1140 605,1240 600,1380 560,1392 520,1330 480,1200', 9, '136,119,117', 1],
    ['510,1180 590,1200 606,1330 590,1384 540,1370 516,1290', 8, '150,127,119', 0.8],
    ['600,1080 760,1120 820,1300 800,1500 640,1500 590,1330', 16, '98,92,95', 0.9],
    ['660,1200 760,1160 850,1140 840,1180 740,1220 690,1250', 7, '142,122,116', 0.8],
    ['565,1470 610,1490 650,1580 640,1640 600,1600 570,1550', 8, '166,126,109', 0.9],
    ['610,1580 700,1600 800,1600 820,1680 720,1700 650,1690', 12, '146,121,111', 0.8],
    ['640,1660 760,1680 860,1700 860,1790 720,1790 660,1750', 14, '146,114,100', 0.8],
    ['420,1600 560,1620 640,1760 600,1900 440,1900', 14, '78,70,70', 0.9],
  ])
    soft(out(l), blur, tone, k)
  // And the last thirty metres, read just before the shot ends.
  const low = seen(23.9, LOW),
    under = (l) =>
      points(l).map((p) => {
        const [, h, s] = low.skin(p)
        return [s, h]
      })
  const base = g.createLinearGradient(0, Y(34), 0, Y(27))
  base.addColorStop(0, 'rgba(92,86,91,0)')
  base.addColorStop(1, 'rgba(92,85,89,1)')
  g.fillStyle = base
  g.fillRect(0, Y(34), c.width, c.height)
  for (const [l, blur, tone, k] of [
    ['120,-60 330,-60 340,500 400,1000 420,1500 300,1200 220,700', 14, '102,97,106', 1],
    ['330,-60 470,-60 490,600 510,1300 520,1560 440,1400 380,900', 14, '92,84,92', 1],
    // The covered feed line, tan where the fire lights it.
    ['466,-60 590,-60 598,900 600,1300 520,1300 500,900 474,400', 12, '74,63,59', 1],
    ['482,-20 536,-20 548,900 552,1250 516,1250 500,800', 12, '110,88,74', 1],
    // Higher up it sinks into the vapour.
    ['472,-330 540,-330 548,40 500,40', 22, '100,82,72', 0.6],
    ['476,-180 538,-180 548,40 506,40', 16, '104,84,73', 0.7],
    ['600,-60 1040,-60 1040,560 760,560 620,700', 16, '97,90,92', 1],
    ['640,300 820,480 740,760 780,1020 640,1100 610,700', 14, '82,77,86', 1],
    ['860,420 1010,300 1030,560 960,560', 12, '110,98,97', 0.9],
    ['750,590 960,590 1010,860 1080,900 1090,1080 960,1040 830,1000 770,800', 14, '172,132,109', 1],
    ['740,1000 830,1040 820,1110 750,1070', 7, '176,128,96', 0.8],
    ['820,1080 960,1100 980,1300 860,1290', 14, '98,84,84', 1],
    // Bare steel right of it, up to the edge of the hull.
    ['1050,-60 1215,-60 1096,870 1010,860 1030,400', 9, '66,62,65', 1],
    ['620,1080 830,1120 860,1300 760,1480 640,1480', 14, '84,74,75', 1],
    ['860,1200 960,1230 1080,1330 1060,1460 960,1430 880,1300', 10, '170,126,100', 0.9],
    ['800,1360 960,1300 990,1480 960,1640 830,1660 770,1500', 12, '84,72,68', 1],
    ['640,1420 700,1460 690,1540 630,1500', 8, '152,112,88', 0.9],
    ['770,1540 850,1560 900,1700 860,1740 800,1640', 8, '176,124,92', 0.9],
    ['620,1560 780,1580 800,1720 640,1740', 9, '78,58,48', 1],
    ['470,1350 620,1350 660,1760 580,1800 500,1600', 12, '146,112,92', 0.9],
    ['280,1180 350,1200 420,1540 540,1760 500,1760 390,1560', 8, '168,130,106', 0.9],
    ['1090,860 1260,820 1240,1300 1100,1420 1080,1200', 16, '160,150,146', 1],
    ['960,1540 1080,1480 1250,1560 1270,1920 900,1920 930,1700', 16, '232,192,166', 1],
  ])
    soft(under(l), blur, tone, k)
  for (let i = 0; i < 260; i++) {
    const x = 200 + rnd() * 900,
      y = rnd() * 1760
    if (x > 440 && x < 610 && y < 1250) continue
    if (x > 1000 && y < 860) continue
    haze(
      under([
        [x, y],
        [x + (rnd() - 0.5) * 60, y + 10 + rnd() * 50],
      ]),
      8 + rnd() * 26,
      5 + rnd() * 6,
      rnd() < 0.2 + y / 4400 ? '190,140,110' : rnd() > 0.5 ? '122,113,116' : '62,56,60',
      0.1 + rnd() * 0.3,
    )
  }
  // Struts and knobs of the bare tank still show between the lumps.
  for (const l of ['606,330 580,470', '640,330 668,520', '612,330 632,430'])
    haze(out(l), 4, 2, '92,94,98', 0.4)
  for (const [x, y] of [
    [540, 610],
    [672, 630],
    [674, 742],
    [540, 740],
    [320, 436],
    [334, 530],
  ])
    haze(out(`${x},${y - 16} ${x},${y + 16}`), 11, 4, '32,33,37', 0.95)
  for (let i = 0; i < 300; i++) {
    const x = 300 + rnd() * 640,
      y = rnd() * 1600,
      l = out([
        [x, y],
        [x + (640 - x) * 0.08 + (rnd() - 0.5) * 30, y + 20 + rnd() * 70],
      ])
    haze(l, 6 + rnd() * 22, 6 + rnd() * 5, rnd() > 0.5 ? '136,131,135' : '44,45,52', 0.08 + rnd() * 0.24)
  }
  return c
}

// Aft flaps of the ship on the plane beside the hull, and beneath them the two grid fins, level.
function flaps() {
  const { c, g, rnd, fill, line, soft, haze } = easel(1024, 922, WINGS, 5),
    { plane } = seen(21, THIRD),
    at = (l) => points(l).map((p) => plane(p, -1.4))
  soft(at('420,750 335,950 192,1190 212,1290 268,1540 480,1540 480,1000'), 1.2, '34,32,31')
  soft(at('1180,830 1202,880 1333,1172 1300,1340 1258,1520 1040,1520 1080,1000'), 1.2, '34,32,31')
  soft(at('400,925 345,960 204,1196 222,1290 276,1532 480,1532 480,1000'), 1.5, '86,81,77')
  soft(at('1175,905 1212,935 1322,1176 1290,1340 1250,1512 1040,1512 1080,1000'), 1.5, '64,58,55')
  g.globalCompositeOperation = 'source-atop'
  soft(at('250,1300 440,1290 440,1530 280,1530'), 18, '92,88,85', 0.7)
  soft(at('1100,1390 1280,1400 1250,1512 1100,1512'), 14, '88,72,69', 0.8)
  // Cable runs, brackets, and the two rows of slots.
  for (const [l, w, t, k] of [
    ['432,980 446,1200 440,1420', 12, '44,42,42', 0.7],
    ['414,1080 420,1190', 14, '40,38,38', 0.6],
    ['1140,900 1150,1010', 14, '30,29,29', 0.8],
  ])
    haze(at(l), w, 4, t, k)
  for (const [x0, y0, x1, y1] of [
    [288, 1344, 398, 1350],
    [288, 1392, 408, 1396],
    [1112, 1332, 1236, 1328],
    [1112, 1370, 1228, 1366],
  ])
    for (let i = 0; i < 9; i++) {
      const u = i / 9,
        w = (x1 - x0) / 9
      fill(
        at([
          [x0 + (x1 - x0) * u, y0 - 6 + (y1 - y0) * u],
          [x0 + (x1 - x0) * u + w * 0.74, y0 - 6 + (y1 - y0) * u],
          [x0 + (x1 - x0) * u + w * 0.74, y0 + 7 + (y1 - y0) * u],
          [x0 + (x1 - x0) * u, y0 + 7 + (y1 - y0) * u],
        ]),
        '28,27,27',
        0.95,
      )
    }
  for (const [x, y] of [
    [402, 1160],
    [430, 1368],
    [1200, 1104],
    [440, 1512],
  ])
    haze(at(`${x - 6},${y} ${x + 6},${y}`), 14, 3, '26,25,25', 0.95)
  line(at('200,1200 218,1290 272,1532'), 2, '134,128,120', 0.6)
  line(at('1326,1180 1294,1340 1254,1512'), 2, '150,142,132', 0.7)
  for (let i = 0; i < 200; i++) {
    g.fillStyle = `rgba(${rnd() > 0.5 ? '150,142,136' : '36,34,34'},${rnd() * 0.06})`
    g.fillRect(rnd() * c.width, rnd() * c.height, 1 + rnd() * 4, 20 + rnd() * 120)
  }
  return c
}
function grids() {
  const { c, g, X, Y, fill } = easel(1024, 488, FINS, 3),
    { level } = seen(22),
    // The discs seen from straight above are eight-sided; the outer half is read at 22.
    at = (l) => points(l).map((p) => level(p, LEVEL)),
    side = [at('4,742 14,716 62,662 120,656'), at('1274,730 1254,706 1216,674 1130,650')]
  for (const [i, l] of side.entries()) {
    const sign = i ? 1 : -1,
      out = l[0][0],
      back = l[3][1],
      root = sign * 5.1
    const near = back + 4.4
    const l8 = [
      ...l,
      [root, back],
      [root, near - 0.9],
      [root + sign * 0.5, near],
      [out - sign * 1.1, near],
      [out, near - 1.4],
    ]
    fill(l8, '30,28,27')
    // An open honeycomb.
    g.save()
    g.beginPath()
    l8.forEach(([x, y], j) => (j ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))))
    g.closePath()
    g.clip()
    g.globalCompositeOperation = 'destination-out'
    const step = 0.46
    for (let a = -30; a < 30; a++)
      for (let b = -30; b < 30; b++) {
        const x = (l[0][0] + root) / 2 + (a + b) * step * 0.5,
          y = back + 2.2 + (a - b) * step * 0.5
        if (
          Math.abs(x - (out + root) / 2) > Math.abs(out - root) / 2 - 0.16 ||
          y < back + 0.16 ||
          y > near - 0.16
        )
          continue
        g.beginPath()
        for (const [u, w] of [
          [0, -1],
          [1, 0],
          [0, 1],
          [-1, 0],
        ])
          g.lineTo(X(x + u * step * 0.33), Y(y + w * step * 0.33))
        g.closePath()
        g.fillStyle = 'rgba(0,0,0,.86)'
        g.fill()
      }
    g.restore()
  }
  return c
}
// The corner of the tower's lifting gear, nearly all of it in shadow. Its own pixels.
const GEAR = [1150, 320, 150, 420]
function gear() {
  const b = easel(450, 1260, [0, 450, 0, 1260], 13),
    { g, rnd } = b
  // Read at three times the picture's size from its point 980, 260.
  const at = (l) => points(l).map(([x, y]) => [x - 510, 1260 - (y - 180)])
  const fill = (l, t, k) => b.fill(at(l), t, k),
    line = (l, w, t, k) => b.line(at(l), w, t, k)
  fill('842,232 970,232 970,640 860,620 846,420', '44,44,46')
  for (let i = 0; i < 70; i++) {
    const x = 850 + rnd() * 100,
      y = 236 + rnd() * 80
    line(
      `${x},${y} ${x + 2 + rnd() * 9},${y + rnd() * 12}`,
      1 + rnd() * 3,
      rnd() > 0.6 ? '176,180,184' : '18,18,19',
      0.8,
    )
  }
  fill('764,340 780,250 812,232 850,384 846,474 766,470', '64,64,72')
  fill('850,360 970,330 970,560 868,500', '60,60,66')
  line('816,236 848,382', 6, '188,190,196')
  fill('764,462 850,476 850,500 790,494', '38,38,40')
  fill('786,490 890,490 890,600 736,652 736,600 772,560', '40,40,41')
  for (const l of ['800,512 860,560', '770,590 850,540', '862,524 876,508', '838,452 836,458'])
    line(l, 5, '116,118,120', 0.55)
  b.soft(at('744,640 890,586 970,600 970,640 690,892 604,892'), 3, '56,54,53', 1)
  fill('886,590 970,560 970,700 900,680', '34,34,36')
  b.soft(at('598,896 970,872 970,962 700,966 586,966'), 3, '58,55,55', 1)
  b.soft(at('576,930 690,938 692,1440 582,1440'), 3, '46,46,48', 1)
  fill('690,964 806,960 806,1002 694,1004', '40,40,41')
  line('794,972 796,1000', 5, '176,172,166', 0.9)
  line('866,936 872,966', 6, '160,158,154', 0.8)
  fill('800,1002 970,950 970,1440 760,1440 748,1320 850,1230 810,1120', '40,40,42')
  fill('752,1310 890,1210 970,1190 970,1300 800,1340', '62,63,62', 0.9)
  g.globalCompositeOperation = 'source-atop'
  for (let i = 0; i < 160; i++) {
    g.fillStyle = `rgba(${rnd() > 0.6 ? '104,102,100' : '20,20,21'},${rnd() * 0.22})`
    g.fillRect(rnd() * 450, rnd() * 1260, 2 + rnd() * 26, 2 + rnd() * 26)
  }
  return b.c
}

const box = (b) => `vec4(${b.map((x) => x.toFixed(2)).join()})`
const fragment = `precision highp float;precision highp sampler3D;
uniform sampler2D skin,bay,flap,frost,wings,fins,below;uniform sampler3D field,puffs;
uniform vec2 range,part;uniform vec3 eye;uniform float now,base;
varying vec3 at;varying vec4 deep;
${develop}
vec4 sheet(sampler2D m,vec2 p,vec4 box,vec2 dx,vec2 dy){
 vec2 q=(p-box.xz)/(box.yw-box.xz);
 if(q.x<0.||q.x>1.||q.y<0.||q.y>1.)return vec4(0.);
 vec2 k=1./(box.yw-box.xz);return textureGrad(m,q,dx*k,dy*k);
}
float hidden(vec3 p){float z=-dot(deep,vec4(p,1.));return range.y*(z-range.x)/(z*(range.y-range.x));}
vec4 over(vec4 a,vec4 b){return a+b*(1.-a.a);}
float n3(vec3 p){return texture(field,p).r;}
float girth(float h){float f=max(0.,h-111.5)/13.5;return ${RADIUS.toFixed(2)}*pow(max(.01,1.-f*f),.6);}
// Vapour stands on the hull in heaps: round heads of three sizes, packed, with creases between them.
float ball(vec3 p){float v=texture(puffs,p).r;return .67-sqrt(max(0.,1.-v*v));}
// How thick it lies, in metres, by the way the hull faces there and the height on the stack.
float coat(vec2 n,float h){
 float right=smoothstep(.62,.98,n.x),left=smoothstep(-.70,-.98,n.x);
 float t=-.22+.56*smoothstep(79.,69.,h)*(1.-right*.4);
 t+=right*(.50*smoothstep(103.,92.,h)+.75*smoothstep(78.,58.,h)+1.9*smoothstep(56.,24.,h));
 t+=left*(.34*smoothstep(77.,64.,h)+.75*smoothstep(58.,22.,h));
 // Bare steel on the lit side low down, and the covered feed line on the other.
 if(n.y>0.){
  t-=2.*smoothstep(17.,21.,h)*smoothstep(42.,34.,h)*smoothstep(.54,.66,n.x)*smoothstep(1.,.97,n.x);
  t-=1.2*smoothstep(9.,14.,h)*smoothstep(46.,36.,h)*smoothstep(-.57,-.52,n.x)*smoothstep(-.37,-.43,n.x);
 }
 // It tears off at the skirt, but on the right the wind keeps rolling it on downward.
 return t-4.*smoothstep(3.3,.5,h)*(1.-smoothstep(.62,.9,n.x))-4.*smoothstep(-5.,-13.,h)-.2*smoothstep(101.,104.,h);
}
float heads;
float heap(vec3 p){
 float r=length(p.xz),t=coat(p.xz/r,p.y),amp=.03+.46*max(t,0.),e=r-${RADIUS.toFixed(2)};
 // Under the skirt it is a curtain, open inside.
 if(p.y<1.)e=abs(e);
 float d=t-e;
 heads=0.;
 if(d<-amp*1.7-.12)return d+amp*1.4;
 vec3 q=vec3(p.x,p.y*.86+now*.9,p.z);
 float big=ball(q*.105+.2),mid=ball(q.zxy*.235+.37),small=ball(q.yzx*.52+.71);
 heads=big*.45+mid*.35+small*.20;
 return d+amp*(1.25*big+.75*mid+.24*small);
}
const vec3 SUN=vec3(.785,.42,-.455);
void main(){
 vec3 r=at-eye;
 vec2 px=gl_FragCoord.xy/part;
 float L=eye.z,a=dot(r.xz,r.xz),b=2.*r.z*L,R=${RADIUS.toFixed(2)},q=b*b-4.*a*(L*L-R*R);
 float t=(-b-sqrt(max(q,0.)))/(2.*a);
 // Where the ray meets the hull, or passes it closest.
 if(eye.y+r.y*t>111.)for(int i=0;i<4;i++){R=girth(eye.y+r.y*t);q=b*b-4.*a*(L*L-R*R);t=(-b-sqrt(max(q,0.)))/(2.*a);}
 vec3 hit=eye+r*t;
 float s=r.x/sqrt(a)*L/R,turn=q>0.?atan(hit.x,hit.z):sign(s)*1.57,h=hit.y;
 // Everything keyed on the ground stays put while the stack goes by.
 float height=h+base,aa=fwidth(s);
 float on=smoothstep(1.+aa*.5,1.-aa*.5,abs(s))*smoothstep(${TOP.toFixed(2)}+.04,${TOP.toFixed(2)}-.04,h)*step(0.,h);
 vec2 hx=dFdx(vec2(turn,h)),hy=dFdy(vec2(turn,h));
 vec4 o=vec4(0.);vec3 where=hit;
 // --- Bare hull ---
 vec3 metal=vec3(60.);
 vec2 sp=vec2((clamp(s,-1.95,1.95)+2.)/4.,(h-(${FROST[2].toFixed(1)}))/${(FROST[3] - FROST[2]).toFixed(1)});
 vec2 px0=dFdx(sp),py0=dFdy(sp);
 if(on>0.){
  vec4 m=sheet(skin,vec2(turn,min(h,${(SKIN[3] - 0.1).toFixed(1)})),${box(SKIN)},hx,hy);
  vec4 n=sheet(bay,vec2(turn,h),${box(CREST)},hx,hy);
  // The reflections wander as it climbs.
  metal=mix(m.rgb,n.rgb,n.a*max((1.-smoothstep(19.2,19.95,now))*smoothstep(105.3,106.3,h),smoothstep(110.5,112.6,h)))*255.;
  // The frost lower down is still bright before the smoke shades it.
  metal*=1.+.42*smoothstep(20.9,20.,now)*smoothstep(94.,86.,h);
  metal=mix(textureGrad(frost,sp,px0,py0).rgb*255.,metal,smoothstep(71.5,82.,h));
  // The dark edge of the tiles bounds it on both sides, further round on the left.
  metal=mix(metal,vec3(20.,20.,21.),max(smoothstep(-.965,-.98,s)*smoothstep(73.,76.,h),smoothstep(.978,.99,s)*smoothstep(101.,104.,h)));
  // Fire from below blushes on the shaded side.
  metal=mix(metal,vec3(134.,116.,108.),.55*smoothstep(-.86,-.97,s)*smoothstep(-.985,-.965,s)*smoothstep(128.,112.,height)*smoothstep(103.,101.,h));
  metal=mix(metal,vec3(150.,100.,74.),.5*smoothstep(9.,1.,h));
 }
 o=vec4(metal,1.)*on;
 // --- What hangs beneath ---
 vec3 f=eye+r*((HANG-L)/r.z);
 f.x+=(n3(vec3(f.x*.05,f.y*.02+now*.8,now*.15))-.5)*1.1*smoothstep(-2.,-9.,f.y);
 vec2 ux=dFdx(f.xy),uy=dFdy(f.xy);
 vec4 low=sheet(below,f.xy,${box(TAIL)},ux,uy);
 low.rgb*=255.;
 // The bells are solid; clouds may roll in front of the exhaust.
 bool haze=o.a<.5&&low.a>.02&&dot(low.rgb,vec3(1.))>160.;
 if(low.a>.5&&o.a<.5)where=f;
 o=over(low,o);
 // --- Vapour ---
 float sun=0.;
 float OUT=8.6,q2=b*b-4.*a*(L*L-OUT*OUT);
 if(q2>0.&&h<106.){
  float t0=(-b-sqrt(q2))/(2.*a),t1=q>0.?t:(-b+sqrt(q2))/(2.*a),best=-9.,k=length(r);
  t0=max(t0,(104.-eye.y)/min(r.y,-1e-4));
  // Below the skirt nothing stops the ray at the hull.
  float open=eye.y+r.y*t<.5?1.:0.;
  if(open>.5)t1=(-b+sqrt(q2))/(2.*a);
  float u=t0;vec3 p=eye+r*u,found=p;bool got=false;
  bool last=false;
  for(int i=0;i<44;i++){
   if(u>t1){if(last)break;u=t1;last=true;}
   p=eye+r*u;
   if(p.y<-14.)break;
   float d=heap(p);
   if(d>best){best=d;found=p;}
   if(d>0.){got=true;break;}
   u+=max(-d*.62,.07)/k;
  }
  float body=0.;
  // Thin where little of it lies behind the edge, and combed by the slipstream, so that it frays into wisps.
  if(got){
   for(int i=1;i<5;i++)body=max(body,heap(p+r*(float(i)*.30/k)));
   vec3 w=vec3(p.x,p.y+now*1.05,p.z);
   body+=(n3(w*vec3(.10,.055,.10))-.5)*.8+(n3(w*vec3(.31,.17,.31)+.3)-.5)*.45;
  }
  float cover=got?smoothstep(-.08,.62,body):.0*smoothstep(-.05-.24*clamp(coat(normalize(found.xz),found.y)*1.6,0.,1.),.0,best);
  // Up on the dry steel there is none, and below the skirt it melts into the smoke.
  cover*=smoothstep(-.12,.03,coat(normalize(found.xz),found.y));
  cover*=smoothstep(-7.5,1.5,found.y+3.*(n3(found*.03)-.5));
  if(cover>0.){
   if(got)for(int i=0;i<3;i++){float d=heap(found);if(d<.01)break;found-=r*(d*.5/k);}
   p=found;
   heap(p);float fold=smoothstep(-.20,.26,heads),out_=smoothstep(.72,1.02,abs(s));
   vec2 e=vec2(1.,-1.)*.11;
   vec3 n=-normalize(e.xyy*heap(p+e.xyy)+e.yyx*heap(p+e.yyx)+e.yxy*heap(p+e.yxy)+e.xxx*heap(p+e.xxx)+1e-5);
   e*=4.;
   vec3 wide=-normalize(e.xyy*heap(p+e.xyy)+e.yyx*heap(p+e.yyx)+e.yxy*heap(p+e.yxy)+e.xxx*heap(p+e.xxx)+1e-5);
   vec4 v=textureGrad(frost,sp+vec2(.02,.006)*(fold-.5),px0,py0);
   vec3 ice=mix(vec3(112.,115.,120.),v.rgb/max(v.a,.01)*255.,smoothstep(82.,70.,h)*step(.02,v.a));
   // Heads are plainest at the edges; over the hull they lie flat and blurred.
   ice*=mix(mix(.84,1.08,fold),mix(.72,1.12,fold),out_)*mix(1.,.86+.30*dot(normalize(n+wide),normalize(vec3(-.25,.55,.8))),mix(.55,.8,out_));
   // The hull keeps the sun off everything but what stands out on its far right.
   float back=-dot(p.xz,SUN.xz)/dot(SUN.xz,SUN.xz),miss=length(p.xz+SUN.xz*max(back,0.));
   float free=back<0.?1.:smoothstep(3.9,5.4,miss);
   sun=free*smoothstep(-.22,.42,dot(n,SUN)*.25+dot(wide,SUN)*.75+.10*smoothstep(1.,1.3,s))*smoothstep(.78,.98,s);
   float glow=smoothstep(15.,0.,h)*smoothstep(22.2,23.6,now);
   vec3 white=mix(vec3(236.,233.,229.),vec3(244.,206.,180.),glow*.8*smoothstep(1.8,.9,s));
   ice=mix(ice,mix(vec3(176.,174.,177.),vec3(206.,164.,142.),glow),smoothstep(.96,1.12,s)*.75*mix(.75,1.05,fold));
   ice=mix(ice,white*mix(.80,1.04,fold),sun*.96);
   // Undersides catch the engines.
   float under=dot(n,normalize(vec3(.30,-.80,.45)));
   ice=mix(ice,vec3(228.,156.,112.),smoothstep(.12,.85,under)*smoothstep(24.,2.,h)*smoothstep(21.4,23.2,now)*mix(.38,.62,out_)*(1.-sun)*(1.-.7*smoothstep(.88,1.05,s)));
   if(cover>.5){where=p;haze=false;}
   o=over(vec4(ice,1.)*cover,o);
  }
 }
 // --- What stands out behind the hull ---
 vec3 w=eye+r*((1.4-L)/r.z);
 float e=(${LEVEL.toFixed(2)}-eye.y)/min(r.y,-.001);
 vec3 g=eye+r*e;
 // The stack rolls a little as it leaves the tower.
 float roll=smoothstep(21.,22.,now);
 w.y-=roll*(w.x<0.?1.5:.3);g.z-=1.-roll;
 vec2 fx=dFdx(w.xy),fy=dFdy(w.xy),gx=dFdx(g.xz),gy=dFdy(g.xz);
 if(o.a<.995){
  vec3 back=vec3(0.);vec4 far=vec4(0.);
  vec4 wing=sheet(wings,w.xy,${box(WINGS)},fx,fy);
  if(wing.a>.01){
   vec3 c=wing.rgb*255.;
   // In the glow low down they are dusty brown; up here only the cold sky lights them.
   c*=mix(vec3(1.06,1.02,.98),vec3(.86),smoothstep(20.,21.,now));
   c=mix(c,(c*.35+vec3(36.,43.,44.)),smoothstep(21.2,21.9,now)*wing.a);
   // On the right it is half lost in the vapour blown off the tank.
   float lost=step(0.,w.x)*(1.-smoothstep(20.3,20.8,now))*smoothstep(77.6,75.4,w.y+4.*(n3(vec3(w.xy*.05,.4))-.47));
   wing.a*=1.-lost*.8;
   far=vec4(c*(1.-lost*.8),wing.a);back=w;
  }
  if(e>0.){
   vec4 fin=sheet(fins,g.xz,${box(FINS)},gx,gy);
   // Seen flatter, the comb closes.
   fin=mix(fin,fin.a>.02?vec4(vec3(.10,.095,.095),1.)*smoothstep(.02,.12,fin.a):fin,smoothstep(21.2,21.7,now));
   if(fin.a>.01&&far.a<.99){far=over(far,vec4(fin.rgb*255.,fin.a));back=g;}
  }
  if(o.a<.45)where=far.a>.3?back:where;
  o=over(o,far);
 }
 // The forward flaps, and their fairings along the edge of the hull.
 vec3 c0=eye+r*(-L/r.z);
 vec2 cx=dFdx(c0.xy),cy=dFdy(c0.xy);
 vec4 fore=sheet(flap,c0.xy,${box(CROWN)},cx,cy);
 if(fore.a>.5)where=c0;
 o=over(vec4(fore.rgb*255.,fore.a),o);
 if(o.a<.01)discard;
 vec3 c=o.rgb/o.a;
 // A thin fringe keeps the depth of the ground behind it, so that the smoke there still shows.
 if(o.a<.6||haze)where=eye+r*((-base-eye.y)/min(r.y,-.001));
 gl_FragDepth=clamp(hidden(where),0.,1.);
 gl_FragColor=vec4(develop(min(c/255.,vec3(1.)),px)*o.a,o.a);
}`.replaceAll('HANG', HANG.toFixed(1))

export function climbView(renderer, scene, field) {
  const shared = exposure(),
    u = {
      ...shared,
      skin: { value: null },
      bay: { value: null },
      flap: { value: null },
      frost: { value: null },
      wings: { value: null },
      fins: { value: null },
      below: { value: null },
      field: { value: field },
      puffs: { value: null },
      map: { value: null },
      range: { value: new T.Vector2() },
      eye: { value: new T.Vector3() },
      now: { value: 0 },
      part: { value: new T.Vector2() },
      base: { value: 0 },
    }
  // None of it is needed at the start, so it is painted in the seconds after loading, one sheet
  // at a time, and at the latest when the shot begins.
  const jobs = [
    [u.puffs, puffNoise],
    [u.skin, () => texture(renderer, steel())],
    [u.bay, () => texture(renderer, crest())],
    [u.flap, () => texture(renderer, crown())],
    [u.frost, () => texture(renderer, vapour())],
    [u.wings, () => texture(renderer, flaps())],
    [u.fins, () => texture(renderer, grids())],
    [u.below, () => texture(renderer, tail())],
    [u.map, () => texture(renderer, gear())],
  ]
  let next = 0,
    ready = false
  // The shaders are translated in the background too, for a picture drawn off screen as theirs is.
  const warm = (cam) => {
    ready = true
    const was = renderer.getRenderTarget(),
      aside = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType })
    renderer.setRenderTarget(aside)
    for (const one of [card, post]) renderer.compileAsync(one, cam, scene)
    renderer.setRenderTarget(was)
    aside.dispose()
  }
  const paint = () => {
    const [into, make] = jobs.shift()
    into.value = make()
  }
  const hull = new T.Group(),
    card = new T.Mesh(
      new T.PlaneGeometry(34, 172, 1, 1).translate(0, 38, 0),
      new T.ShaderMaterial({
        uniforms: u,
        transparent: true,
        premultipliedAlpha: true,
        depthFunc: T.AlwaysDepth,
        vertexShader: `varying vec3 at;varying vec4 deep;
void main(){at=position;mat4 m=modelViewMatrix;deep=vec4(m[0].z,m[1].z,m[2].z,m[3].z);gl_Position=projectionMatrix*m*vec4(position,1.);}`,
        fragmentShader: fragment,
      }),
    )
  card.frustumCulled = false
  card.renderOrder = 41
  hull.add(card)
  scene.add(hull)
  // The tower's gear hangs on the lens itself.
  const near = 1,
    k = near / scale,
    [gx, gy, gw, gh] = GEAR
  const post = new T.Mesh(
    new T.PlaneGeometry(gw * k, gh * k).translate((gx + gw / 2 - 640) * k, (360 - gy - gh / 2) * k, -near),
    new T.ShaderMaterial({
      uniforms: { ...shared, map: u.map, now: u.now },
      transparent: true,
      premultipliedAlpha: true,
      depthFunc: T.AlwaysDepth,
      vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform sampler2D map;uniform float now;varying vec2 v;
${develop}
void main(){
 // A little soft: the lens is focused far beyond it.
 vec4 t=texture2D(map,v,1.3);if(t.a<.01)discard;
 vec3 c=t.rgb/t.a*.76;
 vec2 p=vec2(${gx}.+v.x*${gw}.,${gy}.+(1.-v.y)*${gh}.);
 // Nearly black against the ground; the passing exhaust only warms it a little.
 c=mix(c,vec3(dot(c,vec3(.33))),.6)*mix(.62,.5,smoothstep(20.,22.,now));
 c+=vec3(.022,.009,.004)*smoothstep(22.6,24.,now)*smoothstep(26.,4.,abs(p.y-572.))*smoothstep(1190.,1215.,p.x);
 gl_FragColor=vec4(develop(min(c,vec3(1.)),p/vec2(1280.,720.))*t.a,t.a);
}`,
    }),
  )
  post.frustumCulled = false
  post.renderOrder = 42
  scene.add(post)
  hull.visible = post.visible = false
  const inverse = new T.Quaternion()
  return (s, shown, cam, booster) => {
    hull.visible = post.visible = shown
    if (!ready && !shown && performance.now() > next) {
      if (jobs.length) paint()
      else warm(cam)
      next = performance.now() + 200
    }
    if (!shown) return
    while (jobs.length) paint()
    hull.position.copy(booster.position)
    hull.quaternion.copy(booster.quaternion)
    // The sheet always faces the lens, turning about the stack's own axis.
    const e = u.eye.value
      .copy(cam.position)
      .sub(hull.position)
      .applyQuaternion(inverse.copy(hull.quaternion).invert())
    card.rotation.y = Math.atan2(e.x, e.z)
    e.set(0, e.y, Math.hypot(e.x, e.z))
    post.position.copy(cam.position)
    post.quaternion.copy(cam.quaternion)
    u.range.value.set(cam.near, cam.far)
    u.now.value = s.v
    u.base.value = hull.position.y
    renderer.getDrawingBufferSize(u.part.value)
    shared.set(s)
  }
}
