// Launch-webcast telemetry overlay, drawn from scratch on canvas.
// All geometry is in 1920x1080 design units. Node-importable: no DOM access at module level.

const W = 1920
const H = 1080
const TOP = 830 // top of the bottom canvas, design units
const PX_PER_S = 1.52 // timeline scroll speed

// ---------------------------------------------------------------- telemetry

const table = (s) => s.split('|').map((r) => r.trim().split(/\s+/).map(Number))

// v, km/h, km
const STACK = table(`
17 0 .1|19 2 .1|20 10 .1|21 22 .1|22 36 .1|23 51 .1|25 84 .1|27 119 .2|28 136 .2|30 171 .3|32 208 .3|34 245 .4|36 284 .6|
39 344 .8|42 405 1.1|46 494 1.5|49 565 1.9|50 590 2.1|54 691 2.7|58 804 3.4|63 953 4.5|68 1116 5.7|70 1184 6.3|
75 1358 7.7|80 1519 9.4|85 1698 11.1|90 1918 13|95 2162 15.1|100 2368 16.8|106 2774 20.2|112 3151 23.5|
118 3552 27|124 3962 30.9|130 4382 35.1|136 4802 39.5|142 5231 44.3|148 5559 49.2|154 5755 54.3|158 5821 57|
162 5822 60`)
const SHIP_SPEED = table(`
157 5815|162 5822|164.5 5853|170 5936|175 6017|182 6136|188 6246|195 6384|202 6530|210 6708|218 6897|226 7098|
234 7311|242 7534|250 7768|258 8016|266 8280|274 8559|282 8854|290 9167|298 9501|306 9846|314 10214|322 10604|
330 11013|338 11423|346 11887|354 12362|360 12734|366 13115|374 13647|382 14207|390 14787|398 15386|404 15850|
410 16336|420 17186|435 18526|440 18980`)
const BOOSTER = table(`
209 1865 86|210 1855 86.5|218 1749 88.2|226 1681 89.3|234 1656 89.8|242 1676 89.7|250 1739 89|258 1841 87.7|
266 1976 85.7|274 2137 83.2|282 2320 80.1|290 2520 76.3|298 2735 71.9|306 2955 67|314 3188 61.4|322 3427 55.1|
330 3668 48.2|338 3892 40.9|346 4094 33.1|354 4125 24.4|360 3764 18.1|364 3500 15`)
const SHIP_ALT = table('420 156|435 153|440 152')
const RETURN = table(`
459 595 13.1|462 584 12.6|470 564 11.3|480 537 9.8|488 514 8.7|494 498 7.8|498 486 7.3|502 472 6.7|506 455 6.2|
510 443 5.7|514 435 5.2|518 428 4.7|522 423 4.3|526 416 3.8|530 409 3.4|534 402 2.9|538 395 2.5|542 388 2.1|
546 381 1.7|550 374 1.3|553 368 1|555 364 .8|557 360 .6|560 354 .4|562 350 .3|564 346 .2|570 330 .1`)

const BOOSTER_LEVEL = table('0 .96|17 .96|32 .94|50 .83|68 .66|100 .48|130 .28|158 .12|190 .07|384 .04|409 0')
const SHIP_LEVEL = table('157 1|245 .75|314 .55|389 .25|411 .15|451 .05|553 .04|571 .02')
// v, screen tilt from vertical (deg, + = nose right), foreshortening yaw
const STACK_ATT = table(`
0 0 0|17 0 0|33 3 0|42 8 0|50 13 0|68 26 0|90 38 0|100 43 0|130 49 0|155 55 0|158 50 0|162 2 0|163 -14 0|165 -52 0|167 -90 0|
170 -98 0|175 -98 0|182 -95 0|188 -92 0|207 -95 0`)
const SHIP_ATT = table(`
418 58 10|440 63 10|459 78 0|480 76 0|494 65 0|506 62 0|510 55 0|514 20 55|518 -40 40|522 -62 15|550 -68 10|
553 -75 10|555 70 60|556 20 40|558 -20 20|561 -30 10|564 -5 0|566 0 0`)
const BOOSTER_ARMS = table('397 1|400 .45|402 .22|404 .1|406 0')
const SHIP_ARMS = table('562 1|564 .55|566 .2|568 .08|570 0')
const GLOBE_PATH = table('459 -112 27|480 -104 26.5|504 -97.5 26')

// piecewise linear, clamped at both ends
function lerp(tb, x, col = 1) {
  if (x <= tb[0][0]) return tb[0][col]
  for (let i = 1; i < tb.length; i++) {
    const b = tb[i]
    if (x <= b[0]) {
      const a = tb[i - 1]
      return a[col] + ((b[col] - a[col]) * (x - a[0])) / (b[0] - a[0])
    }
  }
  return tb[tb.length - 1][col]
}

const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x)

const EVENTS = [
  { t: 0, label: 'LIFTOFF', below: false },
  { t: 62, label: 'MAX Q', below: true },
  { t: 138, label: 'STAGE SEP', below: false },
  { t: 388, label: 'SUPER HEAVY LANDING', below: true },
  { t: 486, label: 'SECO', below: false },
]

// v from which each booster engine count holds (boostback 163..201, landing burn 384..408)
const BOOSTER_COUNTS = table(
  '15.5 33|158 3|163 13|164 23|166 33|180 13|188 5|192 3|201 0|384 13|388 12|390 5|395 3|404 2|408 0',
)

function boosterEngines(v) {
  if (v < 14.6) return 0
  if (v < 15.5) return Math.round((33 * (v - 14.6)) / 0.9)
  let n = 0
  for (const [from, count] of BOOSTER_COUNTS) if (v >= from) n = count
  return n
}

function shipEngines(v) {
  if (v < 159.5) return 0
  if (v < 451) return 6
  if (v < 553) return 0
  if (v < 562) return 3
  if (v < 569) return 2
  if (v < 571) return 1
  return 0
}

const pad = (n) => String(n).padStart(2, '0')
function clockAt(v) {
  if (v >= 411 && v < 441) return { sign: '-', text: '12:00:00' }
  let s
  let sign = '+'
  if (v < 16.8) {
    sign = '-'
    s = Math.max(0, Math.floor(16 - v))
  } else if (v < 441) s = Math.max(0, Math.floor(v - 16.49))
  else s = Math.floor(v + 80512.7)
  return { sign, text: `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}` }
}

// When the instruments make way for the small clock in the corner.
const CHIP = 577.15
// The viewer count beside the LIVE mark, as the programme showed it.
const VIEWS = [
  [0, '537.4K'],
  [15, '541.4K'],
  [32, '541.5K'],
  [46, '547.7K'],
  [60, '550.7K'],
  [74, '554K'],
  [90, '557.2K'],
  [106, '560.2K'],
  [120, '563.0K'],
  [136, '566.2K'],
  [150, '569.2K'],
  [162, '571.0K'],
  [178, '574.5K'],
  [194, '577K'],
  [212, '579.8K'],
  [226, '582.2K'],
  [240, '584.7K'],
  [262, '587.4K'],
  [282, '592.7K'],
  [300, '595.3K'],
  [316, '597.9K'],
  [332, '600.5K'],
  [346, '602.8K'],
  [360, '605.2K'],
  [376, '607.9K'],
  [392, '610.2K'],
  [406, '612.1K'],
  [420, '615K'],
  [441, '618.3K'],
  [459, '4.1M'],
]
function views(v) {
  let out = VIEWS[0][1]
  for (const [from, count] of VIEWS) if (v >= from) out = count
  return out
}
// From the way home on the programme carries captions: our own radio calls, as they are heard.
const CALLS = [
  [407.4, 'Booster caught!'],
  [462.4, 'Ship on a nominal trajectory.'],
  [512.4, 'Ship is transonic.'],
  [553.3, 'Landing burn.'],
  [555.5, 'Flip maneuver.'],
  [572.4, 'Ship caught!'],
]
const said = (v) =>
  CALLS.filter(([from]) => v >= from)
    .map(([, line]) => line)
    .join(' ')

/**
 * Overlay state for video time v (seconds, 0..620). `live` may override speed (km/h), altitude (km)
 * and enginesLit of the primary vehicle: stack (v<209), booster (209..411), ship (v>=411).
 */
export function overlayState(v, live = {}) {
  const primary = v < 209 ? 'stack' : v < 411 ? 'booster' : 'ship'
  const pick = (val, key, who) => (live[key] != null && who === primary ? live[key] : val)

  // dial ranges read off the arc end angles: the booster dials are scaled tighter than the ship's
  const speedG = (value, who) => ({
    type: 'speed',
    value: pick(value, 'speed', who),
    max: who === 'booster' ? 8000 : 27000,
  })
  const altG = (value, who) => ({
    type: 'altitude',
    value: pick(value, 'altitude', who),
    max: who === 'booster' ? 95 : 210,
  })
  const eng33 = () => ({
    type: 'engines33',
    lit: pick(boosterEngines(v), 'enginesLit', primary === 'ship' ? 'none' : primary),
    level: lerp(BOOSTER_LEVEL, v),
  })
  const eng6 = () => ({
    type: 'engines6',
    lit: pick(shipEngines(v), 'enginesLit', 'ship'),
    level: lerp(SHIP_LEVEL, v),
  })
  const att = (tb, vehicle) => ({
    type: 'attitude',
    pitch: lerp(tb, v, 1),
    yaw: lerp(tb, v, 2),
    roll: 0,
    vehicle,
  })
  const arms = (tb) => {
    const open = lerp(tb, v)
    return { type: 'arms', open, caught: open <= 0.001 }
  }

  let left
  if (v < 209) left = [eng33(), att(STACK_ATT, v < 158 ? 'stack' : 'booster')]
  else if (v < 364) left = [speedG(lerp(BOOSTER, v, 1), 'booster'), altG(lerp(BOOSTER, v, 2), 'booster')]
  else if (v < 418) left = [eng33(), arms(BOOSTER_ARMS)]
  else if (v < 459) left = [speedG(lerp(SHIP_SPEED, v), 'ship'), altG(lerp(SHIP_ALT, v), 'ship')]
  else if (v < 526) left = [speedG(lerp(RETURN, v, 1), 'ship'), altG(lerp(RETURN, v, 2), 'ship')]
  else left = [arms(SHIP_ARMS), altG(lerp(RETURN, v, 2), 'ship')]

  let right
  if (v < 157) right = [speedG(lerp(STACK, v, 1), 'stack'), altG(lerp(STACK, v, 2), 'stack')]
  else if (v < 418) right = [speedG(lerp(SHIP_SPEED, v), primary === 'stack' ? 'stack' : 'none'), eng6()]
  else if (v >= 459 && v < 505)
    right = [
      att(SHIP_ATT, 'ship'),
      { type: 'globe', lon: lerp(GLOBE_PATH, v, 1), lat: lerp(GLOBE_PATH, v, 2) },
    ]
  else right = [att(SHIP_ATT, 'ship'), eng6()]

  const labelled = v >= 209 && v < 418
  const returning = v >= 451
  return {
    v,
    clock: clockAt(v),
    left,
    right,
    leftLabel: labelled ? 'SUPER HEAVY' : '',
    rightLabel: labelled ? 'STARSHIP' : '',
    timeline: {
      t: returning ? v + 80512 : v - 17,
      events: v >= 411 ? [] : EVENTS,
      mode: returning ? 'return' : 'launch',
    },
    corner: v >= CHIP,
    fade: v < CHIP ? clamp((CHIP - v) / 0.25) : clamp((v - CHIP - 0.35) / 0.75),
    views: views(v),
    said: v < 459 ? '' : said(v),
    visible: true,
    gaugesIn: clamp((v - 7) / 0.8),
  }
}

// ---------------------------------------------------------------- stroke font

// [width / cap height, ...strokes]; points are x,y in 0..1; a trailing 'z' closes the stroke,
// a '!' after a point keeps that corner sharp.
const F = {
  0: [0.7, '0,0 1,0 1,1 0,1 z'],
  1: [0.7, '.14,.2 .55,0! .55,1'],
  2: [0.7, '0,.22 0,0 1,0 1,.5 0,.5 0,1! 1,1'],
  3: [0.7, '0,0 1,0 1,.48 .3,.48', '.3,.48! 1,.48 1,1 0,1'],
  4: [0.74, '.7,0! 0,.7! 1,.7', '.74,.4 .74,1'],
  5: [0.7, '.96,0 0,0! 0,.46! 1,.46 1,1 0,1 0,.8'],
  6: [0.7, '.95,.16 .95,0 0,0 0,1 1,1 1,.47 0,.47!'],
  7: [0.68, '0,0 1,0! 1,.14! .42,1'],
  8: [0.7, '.04,0 .96,0 .96,.48 .04,.48 z', '0,.48 1,.48 1,1 0,1 z'],
  9: [0.7, '1,.53! 0,.53 0,0 1,0 1,1 0,1 .05,.84'],
  A: [0.78, '0,1! .36,0! .64,0! 1,1', '.18,.66 .82,.66'],
  B: [0.68, '0,0! .9,0 .9,.48 0,.48', '0,.48! 1,.48 1,1 0,1! 0,0!'],
  C: [0.68, '1,.2 1,0 0,0 0,1 1,1 1,.8'],
  D: [0.7, '0,0! 1,0 1,1 0,1! z'],
  E: [0.62, '1,0 0,0! 0,1! 1,1', '0,.49 .9,.49'],
  F: [0.6, '1,0 0,0! 0,1', '0,.5 .9,.5'],
  G: [0.72, '1,.2 1,0 0,0 0,1 1,1 1,.52! .52,.52'],
  H: [0.7, '0,0 0,1', '1,0 1,1', '0,.5 1,.5'],
  I: [0.16, '.5,0 .5,1'],
  J: [0.6, '1,0 1,1 0,1 0,.7'],
  K: [0.68, '0,0 0,1', '.98,0 .02,.55', '.34,.36 1,1'],
  L: [0.6, '0,0 0,1! 1,1'],
  M: [0.84, '0,1 0,0! .5,.62! 1,0! 1,1'],
  N: [0.72, '0,1 0,0! 1,1! 1,0'],
  O: [0.72, '0,0 1,0 1,1 0,1 z'],
  P: [0.66, '0,1 0,0! 1,0 1,.55 0,.55!'],
  Q: [0.74, '0,0 .94,0 .94,.94 0,.94 z', '.6,.66 1,1'],
  R: [0.68, '0,1 0,0! 1,0 1,.52 0,.52!', '.55,.52 1,1'],
  S: [0.66, '.98,.18 .98,0 0,0 0,.49 1,.49 1,1 0,1 0,.82'],
  T: [0.66, '0,0 1,0', '.5,0 .5,1'],
  U: [0.7, '0,0 0,1 1,1 1,0'],
  V: [0.76, '0,0! .4,1! .6,1! 1,0'],
  W: [1.02, '0,0! .23,1! .5,.2! .77,1! 1,0'],
  X: [0.7, '0,0 1,1', '1,0 0,1'],
  Y: [0.72, '0,0! .5,.52! 1,0', '.5,.52 .5,1'],
  Z: [0.66, '0,0 1,0! 0,1! 1,1'],
  '-': [0.5, '0,.56 1,.56'],
  '+': [0.62, '0,.56 1,.56', '.5,.33 .5,.79'],
  '/': [0.5, '0,1 1,0'],
}

const parsed = new Map()
function strokes(ch) {
  let p = parsed.get(ch)
  if (p) return p
  p = F[ch].slice(1).map((s) => {
    const tokens = s.split(' ')
    const closed = tokens[tokens.length - 1] === 'z'
    if (closed) tokens.pop()
    const pts = tokens.map((t) => {
      const sharp = t.endsWith('!')
      const [x, y] = t.replace('!', '').split(',').map(Number)
      return [x, y, sharp]
    })
    return { pts, closed }
  })
  parsed.set(ch, p)
  return p
}

const glyphCache = new Map()
function glyphPath(ch, w, h, sw, round) {
  const key = `${ch}|${w}|${h}|${sw}|${round}`
  let path = glyphCache.get(key)
  if (path) return path
  path = new Path2D()
  const hs = sw / 2
  const rad = round * Math.min(w, h)
  for (const { pts, closed } of strokes(ch)) {
    const P = pts.map(([x, y, sharp]) => [hs + x * (w - sw), hs + y * (h - sw), sharp])
    const n = P.length
    const corner = (i) => {
      const a = P[(i + n - 1) % n]
      const b = P[i]
      const c = P[(i + 1) % n]
      const l1 = Math.hypot(a[0] - b[0], a[1] - b[1])
      const l2 = Math.hypot(c[0] - b[0], c[1] - b[1])
      const r = b[2] ? 0 : Math.min(rad, l1 * 0.5, l2 * 0.5)
      return {
        in: [b[0] + ((a[0] - b[0]) * r) / l1, b[1] + ((a[1] - b[1]) * r) / l1],
        v: b,
        out: [b[0] + ((c[0] - b[0]) * r) / l2, b[1] + ((c[1] - b[1]) * r) / l2],
      }
    }
    const turn = (k) => {
      path.lineTo(...k.in)
      path.bezierCurveTo(
        k.in[0] + (k.v[0] - k.in[0]) * 0.6,
        k.in[1] + (k.v[1] - k.in[1]) * 0.6,
        k.out[0] + (k.v[0] - k.out[0]) * 0.6,
        k.out[1] + (k.v[1] - k.out[1]) * 0.6,
        ...k.out,
      )
    }
    if (closed) {
      path.moveTo(...corner(0).out)
      for (let i = 1; i <= n; i++) turn(corner(i % n))
      path.closePath()
    } else {
      path.moveTo(P[0][0], P[0][1])
      for (let i = 1; i < n - 1; i++) turn(corner(i))
      path.lineTo(P[n - 1][0], P[n - 1][1])
    }
  }
  glyphCache.set(key, path)
  return path
}

const PUNCT = { ' ': 0.42, '.': 0.2, ':': 0.2 }
const advance = (ch) => (F[ch] ? F[ch][0] : PUNCT[ch] || 0.5)

/** Centred text at (x, y = vertical middle). `width` fits the run by adjusting letter spacing. */
function text(g, str, x, y, cap, sw, color, width, align = 'center') {
  let glyphs = 0
  for (const ch of str) glyphs += advance(ch) * cap
  const gaps = Math.max(1, str.length - 1)
  const space = width ? (width - glyphs) / gaps : cap * 0.2
  const total = glyphs + space * (str.length - 1)
  let px = align === 'left' ? x : x - total / 2
  const py = y - cap / 2
  g.strokeStyle = color
  g.fillStyle = color
  g.lineWidth = sw
  g.lineCap = 'square'
  g.lineJoin = 'miter'
  g.miterLimit = 2
  for (const ch of str) {
    const w = advance(ch) * cap
    if (F[ch]) glyph(g, ch, px, py, w, cap, sw, 0.3)
    else if (ch === '.') g.fillRect(px, py + cap - sw * 1.25, sw * 1.2, sw * 1.25)
    else if (ch === ':') {
      g.fillRect(px, py + cap * 0.28, sw, sw)
      g.fillRect(px, py + cap * 0.72, sw, sw)
    }
    px += w + space
  }
}

function glyph(g, ch, x, y, w, h, sw, round) {
  g.translate(x, y)
  g.stroke(glyphPath(ch, w, h, sw, round))
  g.translate(-x, -y)
}

// ---------------------------------------------------------------- drawing helpers

const white = (a) => `rgba(255,255,255,${a})`
const RAD = Math.PI / 180

function circle(g, x, y, r, fill, stroke, lw) {
  g.beginPath()
  g.arc(x, y, r, 0, Math.PI * 2)
  if (fill) {
    g.fillStyle = fill
    g.fill()
  }
  if (stroke) {
    g.strokeStyle = stroke
    g.lineWidth = lw
    g.stroke()
  }
}

function poly(g, pts, fill) {
  g.beginPath()
  g.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1])
  g.closePath()
  g.fillStyle = fill
  g.fill()
}

// speed/engine arc: 240 degrees from lower left (210) over the top to lower right (-30)
function arcGauge(g, level) {
  const R = 66.5
  const start = 150 * RAD
  const sweep = 240 * RAD
  const end = start + sweep * clamp(level)
  g.lineCap = 'butt'
  g.lineWidth = 4.1
  g.strokeStyle = white(0.27)
  g.beginPath()
  g.arc(0, 0, R, end, start + sweep)
  g.stroke()
  g.strokeStyle = white(0.98)
  g.beginPath()
  g.arc(0, 0, R, start, end)
  g.stroke()
  for (const [a, lit, dir] of [
    [start, level > 0.001, 1],
    [start + sweep, level >= 0.999, -1],
  ]) {
    const c = Math.cos(a)
    const s = Math.sin(a)
    // wedge tick pointing inward from the arc end
    poly(
      g,
      [
        [c * (R + 2.3), s * (R + 2.3)],
        [c * (R - 8.5), s * (R - 8.5)],
        [c * (R - 6) - s * 5 * dir, s * (R - 6) + c * 5 * dir],
      ],
      lit ? white(0.95) : white(0.3),
    )
  }
}

function dashedRing(g) {
  g.setLineDash([3, 1.6])
  circle(g, 0, 0, 57, null, white(0.22), 1.1)
  g.setLineDash([])
}

const ENGINES33 = (() => {
  const out = []
  const ring = (n, r, offset) => {
    for (let i = 0; i < n; i++) {
      const a = (offset + (i * 360) / n) * RAD
      out.push([Math.sin(a) * r, -Math.cos(a) * r])
    }
  }
  ring(3, 9.4, -60) // top-left, top-right, bottom
  ring(10, 26.5, 18)
  ring(20, 43.5, 9)
  return out
})()
// lighting order: bottom, top-left, top-right, middle ring, every other outer engine, the rest
const ORDER33 = (() => {
  const idx = ENGINES33.map((_, i) => i)
  const outer = idx.slice(13)
  return [2, 0, ...idx.slice(3, 13), 1, ...outer.filter((i) => i % 2), ...outer.filter((i) => !(i % 2))]
})()
// three small sea-level engines first (lower left, lower right, top), then the vacuum engines
const ENGINES6 = [
  [-7.9, 4.5, 5.6],
  [7.9, 4.5, 5.6],
  [0, -9, 5.6],
  [-27, -15.4, 14],
  [26.8, -15.4, 14],
  [0, 31.5, 14],
]

function litSet(lit, order) {
  if (typeof lit !== 'number') return new Set(lit)
  return new Set(order.slice(0, Math.max(0, Math.round(lit))))
}

function drawEngines(g, o, n) {
  arcGauge(g, o.level ?? 1)
  dashedRing(g)
  if (n === 33) {
    const on = litSet(o.lit, ORDER33)
    ENGINES33.forEach(([x, y], i) => circle(g, x, y, 5.9, on.has(i) ? '#fff' : white(0.27)))
  } else {
    const on = litSet(o.lit, [0, 1, 2, 3, 4, 5])
    ENGINES6.forEach(([x, y, r], i) => circle(g, x, y, r, on.has(i) ? '#fff' : white(0.3)))
  }
}

function drawReadout(g, o, name, unit, value) {
  arcGauge(g, o.value / o.max)
  const nameW = name === 'SPEED' ? 48.5 : 70
  text(g, name, 0, -32, 10.6, 1.9, white(0.74), nameW)
  const cap = 27
  // tabular digits: 19 wide on a 22.3 pitch
  let w = 0
  for (const ch of value) w += ch === '.' ? 10 : 22.3
  w -= 3.3
  let x = -w / 2
  g.strokeStyle = '#fff'
  g.fillStyle = '#fff'
  g.lineWidth = 3.7
  g.lineCap = 'square'
  g.lineJoin = 'miter'
  for (const ch of value) {
    if (ch === '.') {
      g.fillRect(x + 0.5, cap / 2 - 2 - 4.2, 4.2, 4.2)
      x += 10
      continue
    }
    if (F[ch]) glyph(g, ch, x, -2 - cap / 2, 19, cap, 3.7, 0.32)
    x += 22.3
  }
  text(g, unit, 0, 28, 10.4, 1.8, white(0.7), unit === 'KM' ? 20 : 39)
}

// ---- attitude indicator

function drawAttitude(g, o) {
  circle(g, 0, 0, 67.5, null, white(0.19), 1.5)
  g.strokeStyle = white(0.17)
  g.lineWidth = 1.4
  g.beginPath()
  g.ellipse(0, 1, 67, 28.5, 0, 0, Math.PI * 2)
  g.moveTo(-50, -18)
  g.lineTo(35, 24)
  g.moveTo(-61, 13)
  g.lineTo(59, -11)
  g.stroke()
  text(g, 'N', -31.5, -32.5, 11, 2.2, white(0.6))
  drawVehicle(g, o)
}

function drawVehicle(g, o) {
  const { vehicle = 'stack', pitch = 0, yaw = 0, roll = 0 } = o
  const squash = Math.max(0.3, Math.cos(yaw * RAD))
  const len = vehicle === 'stack' ? 112 : vehicle === 'booster' ? 88 : 80
  const wid = vehicle === 'ship' ? 13 : 9.6
  g.save()
  g.rotate(pitch * RAD)
  g.scale(1, squash)
  const top = -len / 2
  const bot = len / 2
  // lit when lying across the gauge, dark when it stands upright
  const lit = vehicle === 'ship' ? clamp(Math.abs(Math.sin(pitch * RAD)) * 1.4, 0.14) : 0.95
  const shade = (k) => {
    const a = Math.round(38 + k * (228 - 38))
    const gr = g.createLinearGradient(-wid / 2, 0, wid / 2, 0)
    const c = (m) => `rgb(${Math.round(a * m)},${Math.round(a * m)},${Math.round(a * m * 1.02)})`
    gr.addColorStop(0, c(0.66))
    gr.addColorStop(0.45, c(1.1))
    gr.addColorStop(1, c(0.72))
    return gr
  }
  const body = (y0, y1, fill, nose) => {
    g.beginPath()
    if (nose) {
      g.moveTo(-wid / 2, y1)
      g.lineTo(-wid / 2, y0 + wid * 1.3)
      g.quadraticCurveTo(-wid / 2, y0 + 2, 0, y0)
      g.quadraticCurveTo(wid / 2, y0 + 2, wid / 2, y0 + wid * 1.3)
      g.lineTo(wid / 2, y1)
    } else g.rect(-wid / 2, y0, wid, y1 - y0)
    g.fillStyle = fill
    g.fill()
  }
  const flap = (y, h, side, fill) => {
    const s = side * (wid / 2)
    const out = side * (vehicle === 'stack' ? 1.6 : 2 + 3.5 * Math.abs(Math.cos(roll * RAD)))
    poly(
      g,
      [
        [s, y],
        [s + out, y + h * 0.55],
        [s + out, y + h],
        [s, y + h],
      ],
      fill,
    )
  }
  if (vehicle !== 'booster') {
    const split = vehicle === 'stack' ? top + len * 0.42 : bot
    const fill = shade(vehicle === 'stack' ? 0.42 : Math.min(1, lit * 1.12))
    body(top, split, fill, true)
    for (const s of [-1, 1]) {
      flap(top + 8, 11, s, fill)
      flap(split - 17, 16, s, fill)
    }
    if (vehicle === 'ship') {
      g.fillStyle = 'rgba(14,14,16,.8)'
      g.fillRect(wid * 0.2, top + 15, wid * 0.3, len - 17)
      g.fillRect(-wid * 0.12, top + 11, wid * 0.3, 7)
      g.fillRect(-wid / 2, bot - 21, wid * 0.8, 2)
    }
  }
  if (vehicle !== 'ship') {
    const from = vehicle === 'stack' ? top + len * 0.42 + 1 : top
    body(from, bot, shade(lit), false)
    g.fillStyle = 'rgba(30,30,32,.6)'
    g.fillRect(-wid / 2, from + 4, wid, 1.6)
    g.fillRect(-wid / 2, bot - 16, wid, 1)
    g.fillRect(-wid / 2 + 2, bot - 28, 1.2, 28)
    g.fillRect(-wid / 2 - 2, from + 7, 2, 6)
    g.fillRect(wid / 2, from + 7, 2, 6)
  }
  g.fillStyle = 'rgba(25,25,27,.9)'
  g.fillRect(-wid / 2 + 1.5, bot, wid - 3, 2.5)
  g.restore()
}

// ---- catch arms: left arm traced closed and fully open (relative to the gauge centre),
// vertex for vertex so any opening interpolates between them; the right arm is its mirror

const ARM_CLOSED = table(`
-22 -48|-36 -36|-36 18|-23 34|-12 35|-2 22|-5 16|-18 13|-22 8`)
const ARM_OPEN = table(`
-65 -3|-68 11|-30 43|-26 47|-15 47|-6 27|-7 24|-18 27|-25 31`)
const RAIL_CLOSED = table('-22 -36|-18.5 -36|-18.5 6|-22 6')
const RAIL_OPEN = table('-63 -2|-60.5 -4.5|-25 27|-27.5 29.5')

function drawArms(g, o) {
  const open = clamp(o.open ?? 0)
  const mix = (from, to, side) =>
    from.map(([x, y], i) => [-side * (x + (to[i][0] - x) * open), y + (to[i][1] - y) * open])
  g.save()
  g.beginPath()
  g.arc(0, 0, 69, 0, Math.PI * 2)
  g.clip()
  const foot = g.createLinearGradient(0, 22, 0, 52)
  foot.addColorStop(0, 'rgba(88,90,93,.85)')
  foot.addColorStop(1, 'rgba(58,60,63,.25)')
  poly(
    g,
    [
      [-7, 21],
      [7, 21],
      [20, 56],
      [-20, 56],
    ],
    foot,
  )
  g.globalAlpha *= 1 - 0.3 * open // the open arms read darker
  for (const side of [-1, 1]) {
    const gr = g.createLinearGradient(0, -55, 0, 40)
    gr.addColorStop(0, '#a9abad')
    gr.addColorStop(1, '#6d6f72')
    poly(g, mix(ARM_CLOSED, ARM_OPEN, side), gr)
    poly(g, mix(RAIL_CLOSED, RAIL_OPEN, side), open > 0.5 ? '#77797c' : '#d4d6d8')
  }
  g.restore()
  if (o.caught) {
    g.setLineDash([3.2, 2.6])
    circle(g, 0, -14, 16, null, white(0.62), 1.6)
    g.setLineDash([])
  }
}

// ---- globe

const LAND = [
  // North and Central America
  `-168 66|-160 71|-140 70|-125 70|-95 72|-82 68|-95 60|-90 57|-82 55|-79 62|-70 61|-60 55|-55 52|-66 49|
  -60 46|-70 43|-74 40|-76 35|-81 31|-80 25|-83 29|-90 30|-97 28|-98 22|-95 18|-90 21|-87 21|-88 16|-83 15|
  -83 9|-78 9|-80 7|-85 10|-92 15|-105 20|-110 23|-115 29|-118 34|-124 40|-124 48|-135 58|-150 61|-165 55`,
  // South America
  `-78 9|-72 12|-60 9|-50 0|-35 -6|-39 -15|-48 -26|-58 -35|-65 -41|-69 -52|-74 -50|-71 -30|-70 -18|-81 -5|-77 4`,
  // Greenland, Cuba, Hispaniola
  `-55 60|-43 60|-22 70|-20 80|-60 82|-72 78|-55 70`,
  `-85 22|-80 23|-74 20|-78 20|-82 22`,
  `-74 19.8|-68 19|-72 18`,
].map(table)

function drawGlobe(g, o) {
  const R = 68
  const lon0 = (o.lon ?? -97) * RAD
  const lat0 = (o.lat ?? 26) * RAD
  const sea = g.createRadialGradient(-26, -30, 6, 0, 0, R)
  sea.addColorStop(0, '#8f9092')
  sea.addColorStop(0.55, '#55575a')
  sea.addColorStop(1, '#17181a')
  circle(g, 0, 0, R, sea)
  g.save()
  g.beginPath()
  g.arc(0, 0, R, 0, Math.PI * 2)
  g.clip()
  const s0 = Math.sin(lat0)
  const c0 = Math.cos(lat0)
  g.beginPath()
  for (const land of LAND) {
    land.forEach(([lon, lat], i) => {
      const dl = lon * RAD - lon0
      const la = lat * RAD
      const c = Math.cos(la)
      let x = c * Math.sin(dl)
      let y = c0 * Math.sin(la) - s0 * c * Math.cos(dl)
      // points behind the limb are pushed onto it
      if (s0 * Math.sin(la) + c0 * c * Math.cos(dl) < 0) {
        const m = Math.hypot(x, y) || 1
        x /= m
        y /= m
      }
      g[i ? 'lineTo' : 'moveTo'](x * R, -y * R)
    })
    g.closePath()
  }
  g.fillStyle = 'rgba(205,206,208,.5)'
  g.fill()
  const shade = g.createRadialGradient(-20, -24, 20, 0, 0, R)
  shade.addColorStop(0, 'rgba(0,0,0,0)')
  shade.addColorStop(1, 'rgba(0,0,0,.6)')
  circle(g, 0, 0, R, shade)
  g.restore()
  circle(g, 0, 0, 8, null, '#fff', 2)
  circle(g, 0, 0, 3.2, '#fff')
}

const GAUGE = {
  engines33: (g, o) => drawEngines(g, o, 33),
  engines6: (g, o) => drawEngines(g, o, 6),
  speed: (g, o) => drawReadout(g, o, 'SPEED', 'KM/H', String(Math.round(o.value))),
  altitude: (g, o) =>
    drawReadout(g, o, 'ALTITUDE', 'KM', o.value < 99.95 ? o.value.toFixed(1) : String(Math.round(o.value))),
  attitude: drawAttitude,
  arms: drawArms,
  globe: drawGlobe,
}

function drawGauge(g, o, x, y) {
  g.save()
  g.translate(x, y)
  if (o.type !== 'globe') circle(g, 0, 0, 71, 'rgba(8,9,11,.34)')
  GAUGE[o.type]?.(g, o)
  g.restore()
}

// ---- background: bottom gradient, centre shadow, side panels

function drawShade(g, k) {
  const a = 0.7 + 0.3 * k
  const gr = g.createLinearGradient(0, 870, 0, H)
  for (const [y, al] of [
    [870, 0],
    [915, 0.08],
    [960, 0.26],
    [1000, 0.55],
    [1040, 0.82],
    [1080, 0.9],
  ])
    gr.addColorStop((y - 870) / (H - 870), `rgba(3,4,6,${al * a})`)
  g.fillStyle = gr
  g.fillRect(0, 870, W, H - 870)
  g.save()
  g.translate(960, 1040)
  g.scale(1, 0.3)
  const r = g.createRadialGradient(0, 0, 60, 0, 0, 520)
  r.addColorStop(0, `rgba(0,0,0,${0.42 * a})`)
  r.addColorStop(1, 'rgba(0,0,0,0)')
  circle(g, 0, 0, 520, r)
  g.restore()
}

function panel(g, mirrored) {
  g.save()
  if (mirrored) {
    g.translate(W, 0)
    g.scale(-1, 1)
  }
  const gr = g.createLinearGradient(0, 900, 0, H)
  gr.addColorStop(0, 'rgba(22,23,27,.5)')
  gr.addColorStop(0.55, 'rgba(14,15,18,.42)')
  gr.addColorStop(1, 'rgba(4,5,7,.3)')
  g.beginPath()
  g.moveTo(0, 900)
  g.lineTo(346, 900)
  g.quadraticCurveTo(376, 900, 399, 919)
  g.lineTo(505, 1005)
  g.lineTo(598, H)
  g.lineTo(0, H)
  g.closePath()
  g.fillStyle = gr
  g.fill()
  g.restore()
}

// ---- timeline

// curvature of the timeline (1/px) against mission time: flat until stage separation
const CURVE = table('138 0|148 .00019|190 .00043|228 .00060|300 .00078|372 .00085|420 .00083')

function drawTimeline(g, tl) {
  const t = tl.t
  const k = tl.mode === 'return' ? 0 : lerp(CURVE, t)
  const bend = clamp(k / 0.0006)
  const y0 = 932.4 - 8.4 * bend
  const at = (s, off = 0) => {
    if (k < 1e-6) return [960 + s, y0 + off, 0]
    const R = 1 / k
    const th = s / R
    return [960 + Math.sin(th) * (R - off), y0 + R - Math.cos(th) * (R - off), th]
  }
  const line = (from, to, off) => {
    g.beginPath()
    if (k < 1e-6) {
      g.moveTo(960 + from, y0 + off)
      g.lineTo(960 + to, y0 + off)
    } else {
      const R = 1 / k
      g.arc(960, y0 + R, R - off, from / R - Math.PI / 2, to / R - Math.PI / 2)
    }
    g.stroke()
  }
  const fade = (x0, x1, a) => {
    const gr = g.createLinearGradient(x0, 0, x1, 0)
    const left = x0 < 960
    gr.addColorStop(0, white(left ? 0 : a))
    gr.addColorStop(1, white(left ? a : 0))
    return gr
  }
  const solid = (x0, x1, a, stops) => {
    const gr = g.createLinearGradient(x0, 0, x1, 0)
    for (const [p, m] of stops) gr.addColorStop(p, white(a * m))
    return gr
  }
  g.lineCap = 'butt'
  g.lineWidth = 2.1
  g.strokeStyle = solid(415, 960, 0.92, [
    [0, 0],
    [0.45, 0.8],
    [1, 1],
  ])
  line(-548, 0, 0)
  g.lineWidth = 1.5
  g.strokeStyle = solid(960, 1500, 0.36, [
    [0, 1],
    [0.6, 0.85],
    [1, 0],
  ])
  line(0, 548, 0)
  if (bend > 0.01) {
    g.lineWidth = 1.2
    g.setLineDash([3.4, 1.8])
    g.strokeStyle = fade(430, 960, 0.32 * bend)
    line(-548, 0, 31)
    g.strokeStyle = fade(1490, 960, 0.32 * bend)
    line(0, 548, 31)
    g.setLineDash([])
  }
  g.fillStyle = '#fff'
  g.fillRect(958.6, y0 - 7.5, 2.4, 15)

  let last = -1
  while (last + 1 < tl.events.length && tl.events[last + 1].t <= t) last++
  for (const [i, e] of tl.events.entries()) {
    const s = (e.t - t) * PX_PER_S
    const d = Math.abs(s)
    if (d > 540) continue
    const [x, y, th] = at(s)
    const far = clamp(1 - (d - 280) / 260, 0, 1)
    const passed = s <= 0.5
    g.globalAlpha = far
    if (passed) {
      circle(g, x, y, 6.6, 'rgba(16,17,19,.9)', white(0.92), 1.8)
      circle(g, x, y, 2.2, '#fff')
    } else circle(g, x, y, 6.6, 'rgba(24,25,28,.36)', white(0.17), 1.2)
    const bright = i === last + 1 ? 1 : i === last ? 0.86 : passed ? 0.5 : 0.66
    // labels drop off once an event is two behind, or far ahead
    if (passed ? d < 300 || (i >= last - 1 && d < 430) : d < 380) {
      g.save()
      g.translate(x, y)
      g.rotate(th)
      text(g, e.label, 0, e.below ? 19 : -18, 11, 2.05, white(bright))
      g.restore()
    }
    g.globalAlpha = 1
  }
}

// ---- clock

function drawClock(g, clock) {
  g.strokeStyle = white(0.66)
  g.lineCap = 'square'
  g.lineJoin = 'miter'
  g.lineWidth = 4
  glyph(g, 'T', 832.5, 978.5, 16, 21.5, 4, 0.18)
  g.lineWidth = 3.8
  if (clock.sign === '-') glyph(g, '-', 852, 978.5, 14, 21.5, 3.8, 0)
  else glyph(g, '+', 852, 978.5, 15, 21.5, 3.8, 0)

  const xs = [879, 908, null, 954.4, 983.3, null, 1029.8, 1058.6]
  g.strokeStyle = '#fbfbfb'
  g.fillStyle = '#fbfbfb'
  g.lineWidth = 4.9
  let i = 0
  for (const ch of clock.text) {
    const x = xs[i++]
    if (ch === ':') {
      const cx = i === 3 ? 939.8 : 1015.2
      for (const y of [981, 996.2]) {
        g.beginPath()
        g.roundRect(cx, y, 5.2, 5.2, 1.2)
        g.fill()
      }
    } else if (x != null && F[ch]) glyph(g, ch, x, 970.4, 23.2, 34, 4.9, 0.34)
  }
}

const CAPTION = 'STARSHIP FLIGHT 16'

// The soft dark the small clock stands in: from the corner to about 870 along and 250 down.
function drawDusk(g) {
  const long = (y) => {
    const gr = g.createLinearGradient(0, 0, 870, 0)
    for (let i = 0; i <= 8; i++) {
      const x = i / 8
      gr.addColorStop(x, `rgba(0,0,0,${0.58 * (1 - x ** 1.5) * (1 - y / 255) ** 1.8})`)
    }
    return gr
  }
  for (let y = 0; y < 255; y += 3) {
    g.fillStyle = long(y)
    g.fillRect(0, y, 870, 3)
  }
}

function drawCorner(g) {
  drawDusk(g)
  g.beginPath()
  g.moveTo(0, 60)
  g.lineTo(308, 60)
  g.quadraticCurveTo(322, 61, 311, 70)
  g.lineTo(256, 117)
  g.quadraticCurveTo(254, 118.5, 250, 118.5)
  g.lineTo(0, 118.5)
  g.closePath()
  g.fillStyle = 'rgba(0,0,0,.66)'
  g.fill()
  g.lineCap = 'square'
  g.lineJoin = 'miter'
  g.strokeStyle = white(0.7)
  g.lineWidth = 2.6
  glyph(g, 'T', 44, 85, 9.5, 12.5, 2.4, 0.18)
  glyph(g, '+', 56, 85, 10, 12.5, 2.4, 0)
}

function drawCornerText(g, clock) {
  g.strokeStyle = '#fff'
  g.fillStyle = '#fff'
  g.lineCap = 'square'
  g.lineJoin = 'miter'
  g.lineWidth = 3.4
  let x = 81
  for (const ch of clock.text) {
    if (ch === ':') {
      g.fillRect(x + 1.5, 84.5, 3.8, 3.8)
      g.fillRect(x + 1.5, 94.5, 3.8, 3.8)
      x += 10.9
    } else {
      glyph(g, ch, x, 78, 18.2, 23.5, 3.5, 0.34)
      x += 21.6
    }
  }
  text(g, CAPTION, 42.5, 138, 10, 1.6, white(0.68), 158, 'left')
}

// ---- LIVE mark and captions

const SANS = "'Helvetica Neue', Helvetica, Arial, sans-serif"
function drawLive(g, count) {
  g.font = `500 14.5px ${SANS}`
  g.textBaseline = 'middle'
  const words = `${count} views`,
    wide = g.measureText(words).width + 17
  g.fillStyle = 'rgba(8,8,10,.86)'
  g.beginPath()
  g.roundRect(52, 1047, wide + 3, 21, [0, 5, 5, 0])
  g.fill()
  g.fillStyle = '#d8377a'
  g.beginPath()
  g.roundRect(12, 1047, 43, 21, [5, 0, 0, 5])
  g.fill()
  g.fillStyle = 'rgba(255,255,255,.94)'
  g.fillText(words, 63, 1058)
  g.font = `700 13px ${SANS}`
  g.textAlign = 'center'
  g.fillText('LIVE', 33.5, 1058)
  g.textAlign = 'left'
}

function drawSaid(g, words) {
  g.fillStyle = 'rgba(0,0,0,.8)'
  g.beginPath()
  g.roundRect(686, 943, 548, 109, 4)
  g.fill()
  g.strokeStyle = white(0.13)
  g.lineWidth = 1
  g.stroke()
  g.font = `400 17px ${SANS}`
  g.textBaseline = 'middle'
  g.fillStyle = 'rgba(255,255,255,.95)'
  const rows = ['']
  for (const word of words.split(' ')) {
    const next = `${rows.at(-1)} ${word}`.trim()
    if (g.measureText(next).width > 500) rows.push(word)
    else rows[rows.length - 1] = next
  }
  rows.slice(-2).forEach((row, i) => g.fillText(row, 710, 985 + i * 24.5))
}

// ---------------------------------------------------------------- component

const num = (x, step) => Math.round((x || 0) / step)
function gaugeKey(list) {
  if (!list) return ''
  let k = ''
  for (const g of list) {
    k += g.type
    switch (g.type) {
      case 'speed':
        k += num(g.value, 1)
        break
      case 'altitude':
        k += num(g.value, 0.1)
        break
      case 'engines33':
      case 'engines6':
        k += `${typeof g.lit === 'number' ? g.lit : [...g.lit].join('.')},${num(g.level, 0.004)}`
        break
      case 'attitude':
        k += `${num(g.pitch, 0.5)},${num(g.yaw, 0.5)},${num(g.roll, 1)},${g.vehicle}`
        break
      case 'arms':
        k += `${num(g.open, 0.01)},${g.caught}`
        break
      case 'globe':
        k += `${num(g.lon, 0.2)},${num(g.lat, 0.2)}`
        break
    }
  }
  return k
}

export class Overlay {
  constructor(parent) {
    const root = document.createElement('div')
    root.className = 'tv-overlay'
    root.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden'
    const canvas = () => {
      const c = document.createElement('canvas')
      c.style.cssText = 'position:absolute;left:0;display:block'
      root.appendChild(c)
      return c
    }
    this.back = canvas()
    this.front = canvas()
    this.foot = canvas()
    this.root = root
    this.keys = { back: '', front: '', foot: '' }
    this.state = null
    this.w = 0
    this.h = 0
    parent.appendChild(root)
    const r = root.getBoundingClientRect()
    this._resize(r.width, r.height)
    this.observer = new ResizeObserver(([entry]) => {
      this._resize(entry.contentRect.width, entry.contentRect.height)
    })
    this.observer.observe(root)
  }

  get el() {
    return this.root
  }

  destroy() {
    this.observer.disconnect()
    this.root.remove()
  }

  _resize(w, h) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    if (w === this.w && h === this.h && dpr === this.dpr) return
    this.w = w
    this.h = h
    this.dpr = dpr
    this.compact = w < 900 && w < h * 1.1
    this.keys.back = this.keys.front = this.keys.foot = ''
    if (this.state) this.update(this.state)
  }

  // canvas rows: bottom strip for the gauges, or the top-left chip in the corner state
  _fit(corner) {
    const { w, dpr, compact } = this
    const s = compact ? w / 640 : w / W
    const height = corner ? 255 * (compact ? w / 700 : s) : compact ? 330 * s : (H - TOP) * s
    for (const c of [this.back, this.front]) {
      c.width = Math.round(w * dpr)
      c.height = Math.round(height * dpr)
      c.style.width = `${w}px`
      c.style.height = `${height}px`
      c.style.top = corner ? '0' : 'auto'
      c.style.bottom = corner ? 'auto' : '0'
    }
    this.s = s
  }

  update(o) {
    this.state = o
    const show = o.visible !== false && this.w > 0
    const mode = !show ? 'off' : o.corner ? 'corner' : 'full'
    const k = o.corner ? 0 : clamp(o.gaugesIn ?? 1)
    const backKey = `${mode}|${num(k, 0.02)}`
    let frontKey = mode
    if (mode !== 'off') {
      frontKey += `|${o.clock.sign}${o.clock.text}`
      if (mode === 'full') {
        const tl = o.timeline
        const moving = tl && (tl.events.length > 0 || tl.t < 420)
        frontKey += `|${gaugeKey(o.left)}|${gaugeKey(o.right)}|${o.leftLabel}|${o.rightLabel}`
        frontKey += `|${tl ? `${tl.mode}${tl.events.length},${moving ? num(tl.t, 0.2) : 0}` : ''}|${num(k, 0.02)}`
      }
    }
    if (backKey !== this.keys.back) {
      if (this.keys.back.split('|')[0] !== mode) {
        this.root.style.visibility = mode === 'off' ? 'hidden' : 'visible'
        if (mode !== 'off') this._fit(mode === 'corner')
        this.keys.front = ''
      }
      this.keys.back = backKey
      if (mode !== 'off') this._drawBack(mode, k)
    }
    this.back.style.opacity = this.front.style.opacity = o.fade ?? 1
    this._drawFoot(o, show && !this.compact)
    if (frontKey !== this.keys.front) {
      this.keys.front = frontKey
      if (mode !== 'off') this._drawFront(o, mode, k)
    }
  }

  _drawFoot(o, show) {
    const key = show && o.views ? `${o.views}|${o.said}` : ''
    if (key === this.keys.foot) return
    this.keys.foot = key
    const c = this.foot,
      s = this.w / W,
      height = 150 * s
    c.hidden = !key
    c.style.display = key ? 'block' : 'none'
    if (!key) return
    c.width = Math.round(this.w * this.dpr)
    c.height = Math.round(height * this.dpr)
    c.style.width = `${this.w}px`
    c.style.height = `${height}px`
    c.style.bottom = '0'
    const g = this._context(c)
    this._place(g, s, 0, height, 0, H)
    if (o.said) drawSaid(g, o.said)
    drawLive(g, o.views)
  }

  _context(canvas) {
    const g = canvas.getContext('2d')
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, canvas.width, canvas.height)
    return g
  }

  // map design coords so that design point (dx, dy) lands at css point (x, y) of the canvas
  _place(g, s, x, y, dx, dy) {
    const d = this.dpr
    g.setTransform(s * d, 0, 0, s * d, (x - dx * s) * d, (y - dy * s) * d)
  }

  _drawBack(mode, k) {
    const g = this._context(this.back)
    const { w, s, compact } = this
    const height = this.back.height / this.dpr
    if (mode === 'corner') {
      const cs = compact ? w / 700 : s
      this._place(g, cs, 0, 0, 0, 0)
      drawCorner(g)
    } else if (compact) {
      const gr = g.createLinearGradient(0, 0, 0, this.back.height)
      gr.addColorStop(0, 'rgba(3,4,6,0)')
      gr.addColorStop(0.45, 'rgba(3,4,6,.62)')
      gr.addColorStop(1, 'rgba(3,4,6,.92)')
      g.fillStyle = gr
      g.fillRect(0, 0, this.back.width, this.back.height)
    } else {
      this._place(g, s, 0, height, 0, H)
      drawShade(g, k)
      if (k > 0) {
        g.globalAlpha = k
        g.translate(0, (1 - k) * 60)
        panel(g, false)
        panel(g, true)
        g.globalAlpha = 1
      }
    }
  }

  _drawFront(o, mode, k) {
    const g = this._context(this.front)
    const { w, s, compact } = this
    const height = this.front.height / this.dpr
    if (mode === 'corner') {
      this._place(g, compact ? w / 700 : s, 0, 0, 0, 0)
      drawCornerText(g, o.clock)
      return
    }
    // centre block: timeline, clock, caption
    if (compact) this._place(g, w / 600, w / 2, height - 165 * s, 960, 1030)
    else this._place(g, s, 0, height, 0, H)
    if (o.timeline) drawTimeline(g, o.timeline)
    drawClock(g, o.clock)
    text(g, CAPTION, 960, 1022, 10, 2, white(0.66), 157)

    if (k <= 0) return
    g.globalAlpha = k
    const sides = [
      [o.left, o.leftLabel, [155, 320], 196, 85, -1],
      [o.right, o.rightLabel, [1600, 1765], 1682, 405, 1],
    ]
    for (const [list, label, xs, labelX, compactX, dir] of sides) {
      if (compact) this._place(g, s, compactX * s, height - 82 * s, xs[0], 990)
      else this._place(g, s, dir * (1 - k) * 90 * s, height, 0, H)
      list?.forEach((item, i) => item && drawGauge(g, item, xs[i], 990))
      if (label) {
        const x = compact ? xs[0] + 75 : labelX
        const width = label === 'STARSHIP' ? 75 : 103
        text(g, label, dir < 0 && !compact ? 237 : x, 1046.5, 10, 2.3, white(0.93), width)
      }
    }
    g.globalAlpha = 1
  }
}
