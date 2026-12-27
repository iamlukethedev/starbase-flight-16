import { later } from './later.js'
// The right picture of the last split screen: the tower, its pad and the coast from high above the
// flats. The lens stands still for the whole shot, so the view is painted once, in the panel's own
// 640x360 picture and its final colours. Only the shadows of the clouds and one small cloud move.
const W = 960,
  H = 540,
  K = W / 640,
  HORIZON = 85
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const mix = (a, b, k) => a + (b - a) * k
const points = (text) => text.split(' ').map((p) => p.split(',').map(Number))

const hash = (x, y) => {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}
// Noise about nought, and three octaves of it.
const noise = (x, y) => {
  const i = Math.floor(x),
    j = Math.floor(y)
  let u = x - i,
    v = y - j
  u *= u * (3 - 2 * u)
  v *= v * (3 - 2 * v)
  return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v) * 2 - 1
}
const many = (x, y) =>
  (noise(x, y) + noise(x * 2.1 + 7, y * 2.1 + 3) * 0.5 + noise(x * 4.3, y * 4.3 + 11) * 0.25) / 1.4

const sheet = (w = W, h = H) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}
const brush = (canvas) => {
  const g = canvas.getContext('2d', { willReadFrequently: true })
  g.scale(K, K)
  g.lineCap = g.lineJoin = 'round'
  const fill = (c) => (g.fillStyle = g.strokeStyle = `rgb(${c})`)
  return {
    g,
    // Straight-sided, for what people built.
    flat(c, text) {
      fill(c)
      g.beginPath()
      for (const p of points(text)) g.lineTo(...p)
      g.closePath()
      g.fill()
    },
    // Rounded, for land and water.
    area(c, text) {
      fill(c)
      const p = points(text),
        n = p.length,
        mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
      g.beginPath()
      g.moveTo(...mid(p[n - 1], p[0]))
      p.forEach((q, i) => g.quadraticCurveTo(...q, ...mid(q, p[(i + 1) % n])))
      g.fill()
    },
    // A strip that swells and thins: x, y, width.
    strip(c, text) {
      fill(c)
      const p = points(text)
      for (let i = 1; i < p.length; i++) {
        const [a, b, r] = p[i - 1],
          [x, y, s] = p[i],
          n = Math.ceil(Math.hypot(x - a, y - b) / 3)
        for (let j = 0; j < n; j++) {
          g.lineWidth = mix(r, s, (j + 0.5) / n)
          g.beginPath()
          g.moveTo(mix(a, x, j / n), mix(b, y, j / n))
          g.lineTo(mix(a, x, (j + 1) / n), mix(b, y, (j + 1) / n))
          g.stroke()
        }
      }
    },
    line(c, w, text) {
      fill(c)
      g.lineWidth = w
      g.beginPath()
      for (const p of points(text)) g.lineTo(...p)
      g.stroke()
    },
  }
}
// The sheet's colours times their cover, softened by `r` picture pixels.
function* soften(canvas, r) {
  const w = canvas.width,
    h = canvas.height,
    from = canvas.getContext('2d').getImageData(0, 0, w, h).data
  let a = new Float32Array(w * h * 4),
    b = new Float32Array(w * h * 4)
  for (let i = 0; i < a.length; i += 4) {
    const k = (a[i + 3] = from[i + 3] / 255)
    for (let c = 0; c < 3; c++) a[i + c] = from[i + c] * k
  }
  // Two passes of a box whose ends are weighed, so that a fraction of a pixel counts too.
  const reach = r * K * 1.22,
    whole = Math.floor(reach),
    part = reach - whole,
    sum = 2 * reach + 1
  yield
  const pass = function* (n, m, step, next) {
    for (let j = 0; j < m; j++) {
      if (j % 160 === 159) yield
      for (let c = 0; c < 4; c++) {
        const o = j * next + c,
          at = (i) => a[o + Math.min(n - 1, Math.max(0, i)) * step]
        let s = 0
        for (let i = -whole; i <= whole; i++) s += at(i)
        for (let i = 0; i < n; i++) {
          b[o + i * step] = (s + part * (at(i - whole - 1) + at(i + whole + 1))) / sum
          s += at(i + whole + 1) - at(i - whole)
        }
      }
    }
    ;[a, b] = [b, a]
  }
  for (let i = 0; i < 2; i++) {
    yield* pass(w, h, 4, w * 4)
    yield* pass(h, w, w * 4, 4)
  }
  return a
}

// The middle of the sand road. The plain's strips run alongside it, closer together with distance.
const road = points(
  '100,116 120,127 160,144 200,160 240,173 280,185 320,196 360,207 400,216 440,227 480,240 520,256 560,273 650,312',
)
const roadAt = (x) => {
  if (x <= road[0][0]) return road[0][1]
  const i = Math.max(
      1,
      road.findIndex((p) => p[0] >= x),
    ),
    [a, b] = road[i - 1],
    [c, d] = road[i]
  return mix(b, d, (x - a) / (c - a))
}

const skies = [
  [3, 236, 246, 250, 194, 221, 235, 158, 195, 219, 137, 184, 208],
  [25, 212, 235, 246, 199, 225, 238, 167, 202, 223, 145, 188, 212],
  [50, 224, 239, 247, 217, 231, 240, 186, 205, 220, 159, 187, 206],
  [72, 226, 238, 246, 217, 229, 236, 188, 202, 214, 156, 185, 202],
  [84, 215, 229, 237, 211, 222, 231, 183, 197, 210, 155, 184, 200],
  [97, 200, 214, 224, 194, 208, 218, 164, 180, 193, 149, 173, 190],
  [104, 184, 199, 210, 177, 191, 203, 160, 173, 186, 129, 158, 175],
]
const across = [15, 105, 330, 632]

// Broad tones first, then the shapes on them, then the fine strips.
function washes() {
  const { g, area, flat } = brush(sheet())
  const down = g.createLinearGradient(0, 104, 0, 300)
  for (const [y, c] of [
    [104, '164,177,190'],
    [112, '147,160,172'],
    [119, '130,143,152'],
    [126, '117,126,128'],
    [140, '115,119,115'],
    [160, '108,110,102'],
    [180, '105,107,97'],
    [205, '110,108,98'],
    [235, '116,112,100'],
    [300, '122,116,103'],
  ])
    down.addColorStop((y - 104) / 196, `rgb(${c})`)
  g.fillStyle = down
  g.fillRect(0, 98, 640, 262)
  // The far water at the right.
  area('140,161,174', '400,99 520,101 660,103 660,127 560,124 480,122 400,123')
  area('118,150,167', '575,99 660,98 660,126 610,124 585,110')
  area('117,122,123', '420,133 520,135 660,138 660,152 540,146 440,143')
  // The sea and the lagoon at the left.
  area('172,187,195', '-30,108 60,109 112,109 104,118 70,124 30,132 10,150 -30,190')
  area('140,150,156', '-30,185 5,195 30,217 80,226 130,236 150,252 130,266 60,262 -30,268')
  // Sand under the road, brown and paler towards the plain.
  area('135,126,120', '330,190 420,198 470,212 520,232 580,262 620,288 560,280 480,240 400,212 330,204')
  area('130,120,117', '390,195 440,205 480,222 500,240 470,236 420,218 390,212')
  // Flats and mud.
  area('163,152,142', '-20,254 60,252 130,238 160,256 190,282 120,296 50,304 -20,308')
  area('149,142,124', '84,262 120,250 145,254 172,276 150,284 110,286 88,280')
  area('140,125,113', '136,240 200,234 260,230 330,244 330,262 250,272 200,280 160,262')
  area('152,133,118', '-20,308 60,304 130,294 200,286 236,292 270,310 300,338 330,362 -20,362')
  area('178,158,142', '150,312 200,304 218,322 190,350 160,348')
  area('128,110,96', '104,304 150,300 160,316 130,322 108,316')
  area('139,123,109', '-20,308 40,308 60,320 30,336 -20,336')
  area('158,150,138', '-20,285 60,282 100,292 40,304 -20,304')
  flat('172,158,145', '470,238 500,240 540,258 580,278 640,300 640,320 580,300 520,264')
  return g.canvas
}
function shapes() {
  const { g, area, strip } = brush(sheet())
  // The marsh: bright grass at the far end, brown and then dark olive towards the lens.
  area(
    '104,108,100',
    '104,117 86,119 60,123 38,129 20,134 8,146 6,156 14,163 15,172 9,181 5,188 6,199 16,208 34,218 58,224 88,228 118,235 146,241 176,240 206,234 232,226 214,217 186,213 164,206 140,196 116,184 98,173 92,163 95,154 88,143 80,133 92,128 102,124',
  )
  // The strip between the channels, bare at the far end.
  area(
    '124,130,132',
    '92,128 108,131 128,141 152,154 178,168 206,182 236,194 214,195 184,186 160,176 134,161 110,143 94,134',
  )
  // Two channels, pale where the sky lies in them.
  area(
    '124,137,148',
    '80,133 92,133 104,139 114,150 128,163 148,177 172,188 198,199 226,206 256,214 290,222 322,232 350,240 366,246 366,254 330,250 300,240 268,230 240,226 214,218 184,212 158,202 136,193 114,182 97,173 92,163 95,154 88,143',
  )
  area(
    '136,146,152',
    '100,127 112,128 134,138 160,148 190,160 220,171 250,182 282,193 320,203 360,212 400,218 432,228 452,238 440,240 410,234 366,224 326,218 290,209 254,197 222,186 194,172 166,158 138,146 114,136',
  )
  area(
    '112,124,130',
    '166,154 196,167 226,178 262,190 300,201 350,211 400,219 440,232 430,238 390,230 340,219 296,209 256,196 220,183 190,169',
  )
  area('94,107,113', '260,191 300,202 350,212 362,215 362,222 326,217 290,207')
  // The island and its bare back.
  area(
    '106,111,109',
    '96,134 112,141 132,154 152,167 178,178 206,189 236,197 264,204 292,211 330,219 362,226 362,238 330,231 296,222 262,214 226,205 194,197 166,186 144,175 126,162 110,148',
  )
  area('95,94,82', '172,184 206,190 240,197 280,206 262,212 226,204 196,197')
  area('90,89,85', '256,205 296,211 336,220 362,226 362,234 330,230 290,220')
  strip('139,141,142', '112,136,1.5 126,143,4 146,158,7 160,171,8 176,178,5 196,186,3 212,191,1')
  strip('98,103,103', '148,155,1 162,166,3 176,173,3 190,179,3 200,182,1')
  strip('104,112,116', '105,156,1 112,162,2.4 117,166,1')
  strip('122,97,82', '334,228,2 350,232,4 362,235,3')
  // The road, broad and pale to the horizon.
  strip(
    '162,157,153',
    '104,115,3 112,122,8 126,130,7 160,143,7 200,158,9 240,171,12 280,184,13 320,195,13 360,206,11 400,215,8 440,226,8 470,237,9',
  )
  strip('176,166,157', '180,152,2 240,176,4 290,191,5 330,201,5 362,209,4')
  strip('174,163,152', '390,214,3 440,227,4 470,237,9 510,252,12 550,270,14 600,290,8')
  // The flats' edges, wet sand catching the light.
  strip(
    '168,170,165',
    '6,199,2 18,210,2.4 34,219,2 60,225,1.6 90,229,1.2 118,236,1.2 138,242,2 146,251,2 156,261,2 168,270,2 176,276,1',
  )
  area('166,178,184', '-6,157 8,157 14,164 15,171 10,180 0,183 -6,182')
  strip('178,184,184', '2,186,3 3,194,3 6,201,2')
  area('207,204,193', '570,288 590,291 612,292 634,287 650,287 650,303 612,301 582,302')
  return g.canvas
}
// What tints them: young grass, shade, deeper water.
function tints() {
  const { g, area, strip } = brush(sheet())
  area('126,146,118', '64,124 38,130 20,136 9,147 22,166 44,164 54,146 72,132')
  area('124,138,104', '22,152 40,146 48,160 36,168 20,166')
  area(
    '91,95,84',
    '10,184 60,180 100,182 142,199 188,215 226,222 206,234 150,240 110,232 60,223 30,214 8,199',
  )
  area('82,86,76', '50,202 100,196 150,206 190,218 214,226 180,236 120,232 60,218')
  area(
    '118,131,143',
    '108,158 128,170 150,184 180,196 214,206 250,214 300,226 340,238 300,238 258,226 220,218 186,208 150,192 122,178',
  )
  area('88,99,112', '196,205 232,209 268,216 300,224 326,232 306,236 270,228 236,222 206,214')
  area('126,130,118', '300,232 330,236 362,244 362,255 330,252 306,242')
  area('160,174,178', '40,110 108,110 104,118 84,120 58,124 34,128')
  area('112,113,107', '60,140 84,140 92,160 86,176 62,176')
  area('86,96,104', '320,206 362,214 362,226 320,220')
  area('131,125,117', '396,186 440,192 470,202 450,206 410,200')
  area('88,88,82', '300,176 326,184 350,192 330,192 306,184')
  strip('150,160,167', '90,140,6 100,158,9 108,172,8 128,184,4')
  area('174,166,155', '440,232 480,238 520,250 560,268 540,268 500,256 460,246')
  area('140,132,125', '400,204 440,212 480,226 450,226 410,214')
  area('126,109,96', '200,262 262,260 300,258 262,270 220,276')
  area('152,135,120', '-10,314 60,310 80,330 40,350 -10,350')
  strip('98,95,82', '236,197,4 290,208,5 340,221,4')
  return g.canvas
}
function strips() {
  const { g, area, flat, strip } = brush(sheet())
  for (const [c, text] of [
    // Far shores and water between them.
    ['168,183,195', '150,107,2 260,106,3 360,107,4'],
    ['152,164,175', '140,104,1 180,103,1.6 210,104,1'],
    ['154,168,180', '224,95,1 250,95,2 280,95,1'],
    ['150,160,170', '296,110,2 330,112,3 360,113,2'],
    ['158,175,190', '390,108,1 440,108,3 520,109,5 580,112,5 612,116,1'],
    ['134,151,164', '446,103,1 470,105,2 500,106,1'],
    ['126,145,158', '430,110,2 456,112,3 484,116,4 520,115,2 560,117,2'],
    ['118,140,153', '392,116,3 420,115,1'],
    ['113,136,149', '512,121,1 550,124,2.4 590,125,2.4 640,127,2'],
    ['98,117,122', '430,127,2 470,129,4 510,131,4 540,132,1'],
    ['102,114,110', '520,134,1 560,139,2.4 590,140,1'],
    ['98,108,108', '480,146,1 520,150,2.4 560,155,2 612,163,2.4 640,166,1'],
    ['98,107,108', '560,151,1 600,152,3 640,156,2'],
    ['144,155,157', '580,159,1 610,161,2 640,164,3'],
    ['84,96,79', '542,172,1 560,172,5 580,174,5 598,175,1'],
    // Pale sand.
    ['158,152,143', '152,133,1.6 180,141,1.4 214,152,1.4 256,160,1'],
    ['152,157,157', '206,133,1 214,133,1.8 222,133,1'],
    ['178,168,150', '292,160,1 312,165,2 336,171,1.8 362,178,1.4'],
    ['160,150,138', '262,163,1 290,172,1.6 312,178,1'],
    ['181,166,152', '330,182,1 344,188,3 358,191,2'],
    ['176,164,152', '290,174,1 298,176,2 306,177,1'],
    ['186,176,162', '312,181,1 322,182,1.6'],
    ['142,132,118', '386,172,2 410,177,2'],
    ['150,146,138', '422,181,1.6 446,185,3 470,190,2.6 500,195,1.6 540,201,1'],
    ['140,136,126', '426,167,1 450,171,1.2 474,174,1'],
    ['186,176,155', '486,198,1.4 510,202,2 540,210,2 562,216,1'],
    ['168,162,146', '490,203,1.6 512,207,1'],
    ['194,183,161', '540,212,1 566,218,2.2 590,224,2 610,228,1'],
    ['152,148,132', '500,198,1 550,203,2 600,212,2 640,218,2'],
    ['170,165,148', '586,199,1.4 610,204,1.6 640,210,1.4'],
    ['178,172,158', '622,217,3 628,221,3'],
    ['140,134,118', '560,209,3 600,216,5 640,224,4'],
    ['130,122,108', '500,223,2 540,231,4 580,239,3 640,250,2'],
    ['128,123,107', '570,246,1 604,257,3 616,260,3'],
    // Dark strips, wet or overgrown.
    ['92,93,83', '390,178,2 430,192,2 470,204,2 500,214,3 530,222,2'],
    ['94,97,86', '470,193,1 520,202,2 560,207,1'],
    ['93,96,93', '540,184,1 580,190,2.4 640,201,2'],
    ['86,87,88', '510,216,1 560,227,5 610,236,6 640,240,6'],
    ['98,99,98', '540,238,2 590,248,4 640,257,4'],
    ['78,82,68', '500,237,1 530,243,3 556,251,6 584,262,6 602,269,1'],
    ['84,82,72', '324,183,1 340,190,2.4 356,195,2'],
    ['94,90,80', '270,167,1 300,177,2 326,185,1'],
    // The bank beyond the pad.
    ['98,102,92', '604,270,2 620,277,5 640,276,7'],
    ['120,128,128', '614,282,2 640,281,6'],
    ['100,90,76', '606,287,1 624,287,2'],
  ])
    strip(c, text)
  // Weed and wet hollows on the flats.
  for (const [c, text] of [
    ['96,100,100', '1,250,5 8,246,4 24,241,2.4 40,244,2.4 52,247,3.4 40,250,1.8 24,251,1.4 8,249,3'],
    ['110,112,112', '54,247,1.6 66,245,1'],
    ['92,88,84', '72,248,3 80,246,5 86,246,4'],
    ['106,99,89', '0,278,3 12,276,3.4 20,275,2'],
    ['118,117,106', '82,269,3 90,272,4 97,276,3'],
    ['130,124,110', '86,283,2 92,283,1.6'],
    ['112,100,90', '6,290,3 16,288,3'],
    ['94,80,72', '24,290,3 34,289,4 38,287,2'],
    ['96,82,74', '42,292,3 50,292,2.4'],
    ['90,83,77', '-2,302,12 20,302,11 32,301,6'],
    // Tracks in the mud.
    ['104,90,79', '-2,314,4 14,308,2.4 40,306,1.6 60,302,1.6 100,297,1 116,294,1.8 140,292,1'],
    ['126,111,99', '140,292,1.2 170,286,1.2 206,280,1.6'],
    ['84,72,64', '206,280,1 226,278,1.8 256,273,1.4'],
    ['100,82,70', '222,284,1 210,290,1.8 196,297,2 190,302,2'],
    ['110,92,79', '190,302,1.6 194,310,1.6 206,312,1.6 218,316,1'],
    ['122,104,91', '168,297,1.4 182,294,1 190,288,1 196,294,1'],
    ['108,92,80', '160,244,2 176,252,4 190,258,3 204,262,2 226,270,2'],
    ['124,107,95', '180,263,1 210,268,2 236,272,1'],
    ['106,92,82', '268,266,2 300,263,4 316,258,3'],
    ['120,101,86', '116,312,1 126,308,3 138,303,1'],
    ['134,116,102', '132,336,2 140,340,2 150,332,2'],
    ['172,152,130', '222,300,3 236,304,5 246,306,2'],
  ])
    strip(c, text)
  area('108,96,84', '18,310 34,312 28,317 16,316')
  // Dwellings and masts beyond the marsh, half lost in haze.
  flat('137,164,181', '-4,89.5 26,89.5 27.5,92.5 37.5,92.5 38,106 -4,106')
  flat('146,165,180', '45.5,92 55.5,92 55.5,105 45.5,105')
  strip('128,147,160', '8,106,1 42,108,3 66,109,4 100,109,2.4')
  strip('127,144,155', '88,108,2 106,108,4 140,110,4 176,111,2 200,114,1')
  strip('212,224,232', '84,110,2 90,111,2')
  strip('214,224,232', '146,112,1.6 149,112,2')
  strip('184,196,206', '158,112,1 170,112,1')
  return g.canvas
}
// How much of each grain a place wears: strips along the coast, blotched mud, tufts of grass.
function grains() {
  const { g, area } = brush(sheet())
  g.fillStyle = '#000'
  g.fillRect(0, 0, 640, 360)
  area('255,0,0', '120,118 660,112 660,300 580,282 500,246 440,222 360,200 280,178 200,150')
  area('0,255,0', '-20,258 140,246 230,232 330,246 330,362 -20,362')
  area('0,0,255', '100,120 40,130 4,150 8,200 60,224 140,240 220,226 140,196 96,172 84,134')
  area('0,0,170', '120,152 180,182 260,208 360,230 360,226 260,200 180,172')
  return g.canvas
}

// The pad with everything on it but the tower.
const slab =
  '216,279.5 238,276 259,271.5 306,265 330,261 361,256 384,252 412,248.5 450,245 470,243 484,249 500,254 522,266 552,286 580,303 604,322 642,330 642,362 334,362 318,349 300,339 291,328 287,321 262,302 240,291'
function concrete() {
  const { g, flat } = brush(sheet())
  flat('196,187,175', slab)
  return g.canvas
}
// Dust, damp and wear on it.
function wear() {
  const { g, area, strip } = brush(sheet())
  area('214,204,192', '216,276 262,268 300,264 312,268 304,290 288,306 276,308 258,298 240,290')
  area('186,180,171', '262,276 296,268 302,276 294,296 284,306 268,296 256,286')
  area('221,207,192', '240,282 258,276 262,284 252,296 236,288')
  area('178,171,162', '330,258 400,250 470,242 480,252 440,262 390,268 340,268')
  area('190,183,173', '410,262 460,257 500,262 510,274 440,278 392,276')
  area('207,194,181', '330,310 370,294 420,294 432,330 438,362 340,362 316,340 314,322')
  area('186,181,170', '290,312 322,314 330,328 350,340 390,344 370,352 326,346 298,334')
  area('200,186,173', '376,296 424,292 428,310 396,306')
  area('210,199,186', '396,326 430,322 438,362 390,362')
  strip('222,210,196', '330,330,2 350,320,4 372,304,3')
  strip('176,170,160', '340,344,2 366,341,5 396,346,2')
  return g.canvas
}
function pad() {
  const { g, flat, area, line, strip } = brush(sheet())
  line('232,220,204', 2.2, '217,280 240,291')
  line('226,216,203', 2.6, '289,325 293,332 300,338 318,348')
  line('208,198,184', 1, '240,291 262,302 287,320')
  line('214,205,194', 1.2, '262,271 304,265')
  // Stains.
  area('157,140,128', '404,313 412,310 420,316 418,326 408,321')
  strip('152,136,124', '392,313,1.2 404,317,1.4')
  strip('146,132,122', '396,321,1.2 406,325,2 408,328,1.4')
  strip('150,138,132', '365,298,1.4 372,301,2.4 376,299,1.2')
  strip('166,154,146', '400,297,1.2 406,299,1.4')
  strip('120,112,106', '304,324,1 311,325,1.2')
  strip('126,112,100', '381,348,0.8 381,358,1')
  // A long low wall beyond the tower.
  flat('32,36,43', '408,248.5 416,244 440,240 462,237 466,237 466,243.5 440,246 420,248.5')
  line('112,108,106', 0.8, '466,244 474,244.5')
  // The foot's shadow, and the hood's.
  flat('62,68,77', '390,279 420,282 421,289.5 384,288')
  flat('52,57,67', '350,276 372,284 384,287 372,290 364,297 350,300 330,303 332,292')
  // The deflector: a dark mouth under a hood, its flanks dusted pale.
  area('208,196,184', '313,260 319,263 316,272 309,284 304,297 297,303 300,290 306,274 309,264')
  flat('108,105,104', '318,265 330,264 345,265 352,276 341,290 332,302 326,300 334,276 318,272')
  flat('42,46,54', '345,266 352,277 346,290 333,302 331,300 337,280')
  area('64,66,70', '318,266 328,265 338,269 332,275 318,274')
  flat('20,22,26', '291.5,309 300,297 309,277 316,275 331,276 328,290 322,302 314,310')
  flat('38,40,46', '309,277 316,275 331,276 329,286 308,287')
  line('170,162,155', 2, '346,266 333,277 327,297 316,312')
  line('150,141,133', 1.1, '292,310 314,311')
  line('70,68,68', 1, '352,277 360,271')
  works({ g, flat, area, line, strip })
  return g.canvas
}
// Tanks, racks and sheds, cut off by the picture's corner.
function works({ g, flat, area, line, strip }) {
  // Pipes, trestles and their shadows, too small to tell apart.
  const clutter = (n, x, y, w, h, lean, seed) => {
    for (let i = 0; i < n; i++) {
      const a = x + hash(i, seed) * w,
        b = y + hash(i, seed + 1) * h,
        k = hash(i, seed + 2),
        l = 1.5 + hash(i, seed + 3) * 5,
        c = k < 0.6 ? 40 + k * 70 : 120 + k * 110
      line(`${c},${c},${c + 3}`, 0.7 + hash(i, seed + 4) * 1.1, `${a},${b} ${a + l},${b + l * lean}`)
    }
  }
  // The wall that runs along the road, and what lies at its foot.
  clutter(16, 500, 257, 18, 13, 0.25, 67)
  strip('196,196,194', '502,262,1.4 512,264,2 520,268,1')
  strip('86,88,92', '504,258,1 516,263,1.6')
  line('92,92,95', 4.6, '492,248 512,257 540,274 566,293 580,304')
  line('74,74,78', 1.6, '494,251 514,261 540,278 564,295')
  line('150,144,138', 1, '496,247 516,256 544,273 570,292')
  flat('48,48,50', '481,252.5 490,246 496,249 493,253')
  flat('96,88,82', '506,276 526,275.5 533,281 506,280.5')
  line('214,210,202', 1, '506,273 528,273')
  area('206,200,190', '540,276 556,284 560,292 546,286')
  // Shade over the road beyond.
  flat('60,66,72', '580,299 642,302 642,322 616,321 600,312')
  strip('98,104,108', '590,304,1 604,309,2 620,316,1')
  flat('140,136,128', '604,315 642,322 642,336 620,330')
  // Inside the yard.
  flat('160,155,148', '426,282 500,279 545,290 575,304 606,336 600,362 440,362 438,330')
  flat('186,178,166', '548,342 590,342 600,362 552,362')
  flat('106,115,124', '496,285 520,287 548,290 562,298 566,304 540,300 500,299')
  line('150,162,172', 1.4, '500,289 540,290 560,296')
  flat('82,83,86', '431,302 438,316 446,322 455,338 462,353 441,352 441,330')
  flat('216,208,197', '421,281 427,281 441.5,330 442,352 438,352 437,332')
  line('150,143,135', 0.8, '427,282 441.5,330')
  // Pipe racks.
  flat('62,63,66', '436,280 496,281 504,290 505,299 442,300')
  for (let i = 0; i < 17; i++) {
    const x = 440 + i * 3.45
    line('150,147,142', 0.9, `${x},280.5 ${x + 1.2},282.6`)
    line('46,46,48', 1.1, `${x + 1.6},277.6 ${x + 1.8},281`)
    if (i % 2) line('112,114,118', 0.8, `${x},286 ${x + 4},286.4`)
  }
  line('126,126,128', 0.9, '441,284 498,285')
  line('46,47,50', 2.6, '442,290 503,293')
  clutter(40, 441, 284, 58, 13, 0.04, 53)
  strip('122,122,122', '452,297,1 466,295,2.4 474,297,1')
  flat('88,91,95', '428,283 438,283 442,300 432,300')
  flat('240,241,240', '426.5,283 431,282.5 433,296 429,298')
  flat('196,200,204', '437,285 440,285 442,297 439.5,298')
  // Two flat roofs with pale battens.
  for (const [a, b, c, d, rows] of [
    [[433, 301.5], [492, 301], [504, 316], [440, 317], 4],
    [[446, 322], [494, 321], [508, 344], [457, 345], 6],
  ]) {
    const at = (u, v) =>
      [0, 1].map((k) => mix(mix(a[k], b[k], u), mix(d[k], c[k], u), v).toFixed(2)).join(',')
    flat(rows > 4 ? '196,187,171' : '192,183,168', `${at(0, 0)} ${at(1, 0)} ${at(1, 1)} ${at(0, 1)}`)
    flat('232,226,212', `${at(0, 0)} ${at(0.17, 0)} ${at(0.17, 1)} ${at(0, 1)}`)
    for (let i = 0; i < rows; i++)
      line(
        rows > 4 ? '232,229,220' : '222,216,203',
        rows > 4 ? 1.6 : 1.2,
        `${at(0.2, (i + 0.5) / rows)} ${at(0.98, (i + 0.5) / rows)}`,
      )
    if (rows > 4)
      for (let i = 1; i < 6; i++)
        line('176,164,148', 0.8, `${at(0.17 + i * 0.14, 0.03)} ${at(0.17 + i * 0.14, 0.9)}`)
    line('228,229,228', 2.6, `${at(0.02, 0.96)} ${at(0.99, 0.96)}`)
  }
  line('112,106,100', 1.8, '440,319.2 502,318.4')
  line('228,222,210', 2.4, '490,301 500,315')
  line('196,199,202', 2.4, '442,321.5 455,313')
  line('236,237,236', 2.2, '446,325 458.5,315.5')
  flat('66,64,65', '460,347 508,346 509,352 466,353')
  strip('150,142,136', '466,349,1 480,349,1.6 500,350,1')
  strip('116,72,62', '496,352,2 504,353,4 508,351,2')
  line('220,217,210', 1.6, '459,346 463,353')
  // The pipe bridge that crosses the yard.
  flat('84,82,82', '500,313 510,311 553,362 536,362')
  strip('176,172,166', '507,318,3 514,325,5')
  strip('58,56,57', '506,328,5 514,331,5')
  strip('178,170,160', '522,342,4 532,352,6')
  line('140,138,136', 1, '509,312 551,361')
  line('52,51,54', 1.6, '514,322 546,359')
  flat('72,71,74', '506,338 520,340 526,354 512,350')
  // Dark plant between the tanks.
  flat('50,56,62', '536,292 552,291 556,303 548,307 538,303')
  flat('240,240,236', '511,307.5 519,306.5 522,316 514,317.5')
  flat('184,177,166', '542,309 556,308 566,324 551,326')
  line('214,210,202', 1, '545,316 560,315')
  flat('86,98,110', '551,326 567,325 577,337 562,338')
  line('176,188,198', 1, '554,331 572,333')
  line('150,164,176', 1, '566,326 577,338')
  flat('58,64,72', '564,318 570,318 588,341 578,343')
  flat('66,68,72', '558,339 586,339 590,344 574,347 560,345')
  for (const y of [348, 353.5]) line('112,108,104', 2, `546,${y} 590,${y + 4}`)
  // The long shed, its near side a row of dark bays.
  flat('117,122,125', '564,300 580,300 624,331 597,333')
  flat('176,168,156', '562,301 566,300 597,333 594,336')
  for (let i = 0; i < 8; i++) {
    const x = 569 + i * 3.4,
      y = 305 + i * 3.55
    line('44,45,48', 2.3, `${x},${y} ${x + 1.4},${y + 2.2}`)
  }
  flat('48,50,54', '597,330.5 620,329 624,332.6 597,333.6')
  clutter(26, 500, 312, 24, 40, 0.5, 11)
  clutter(18, 462, 346, 48, 8, 0.03, 23)
  clutter(14, 536, 292, 26, 12, 0.3, 37)
  clutter(20, 552, 322, 30, 24, 0.5, 41)
  // Two pairs of standing tanks.
  for (const [x, y, w, h] of [
    [525, 293, 6.6, 33],
    [530, 297, 6.8, 34],
    [538, 317, 5.6, 28],
    [541, 321, 7, 28],
  ]) {
    const shade = g.createLinearGradient(x, 0, x + w, 0)
    for (const [k, c] of [
      [0, '214,216,218'],
      [0.35, '247,248,247'],
      [0.75, '240,241,240'],
      [1, '196,200,204'],
    ])
      shade.addColorStop(k, `rgb(${c})`)
    g.fillStyle = shade
    g.beginPath()
    g.roundRect(x, y, w, h, 2)
    g.fill()
  }
  // The white hall in the corner.
  flat('229,230,225', '594,334 632,332.5 642,338 642,362 608,362 594,349')
  line('214,213,206', 1, '594,334 600,348 612,362')
  flat('66,68,68', '604,346 622,356 628,362 620,362')
  strip('238,238,234', '545,352,3 552,360,7')
}

// The ship in the arms and the tower, clear of the clouds' shadows.
function tower() {
  const { g, flat, line, strip } = brush(sheet())
  const slope = (top, foot, y) => mix(top, foot, (y - 118) / 150)
  // Arms and the carriage that holds them.
  flat('98,110,121', '355,91 363,91 364,118 359,115 355,104')
  strip('46,52,62', '351,92,3 354,99,4 352,106,2')
  line('42,48,57', 2.2, '350,104 360,117')
  line('44,51,61', 2.6, '322,90 362,90')
  line('58,66,76', 1.3, '324,92 326.4,98 326.4,105')
  line('70,78,88', 1, '328,92 326.4,99 334,98')
  line('66,74,84', 0.9, '330,92 334,96')
  flat('48,54,62', '358,83 361,83 362,90 358,90')
  // The ship, black against the light but for its left flank.
  g.fillStyle = 'rgb(30,37,46)'
  g.beginPath()
  for (const p of points(
    '341,68 344.4,73.5 350,82 347.6,85 348.4,100 348.6,140 349.4,151 336,151 335.4,110 335.8,82 338,75',
  ))
    g.lineTo(...p)
  g.fill()
  flat('62,80,92', '341,68 342,74 341.4,86 336,87 335.8,82 338,75')
  flat('74,86,95', '335,96 338.4,96 337.6,122 335,122')
  strip('136,141,143', '335.4,116,1.2 335.2,128,2 335.2,150,2')
  flat('46,55,64', '344.6,90 347.8,90 348.4,124 345,124')
  line('42,48,57', 2, '334,90.4 350,90.4')
  // The small arm below it.
  flat('134,134,130', '336.5,157 346,155.4 351,157.4 349,161 338,161.4')
  line('70,72,74', 1, '338,161 349,161.4')
  flat('60,60,61', '349,157 363,157.6 363,168 357,163.6 349,161.6')
  // The column: pale edge, grey face, dark side.
  const left = (y) => slope(364.6, 361.6, y),
    right = (y) => slope(387, 382, y)
  flat('84,90,96', `${left(117)},117 ${right(117)},117 ${right(270)},270 ${left(270)},270`)
  const face = g.createLinearGradient(0, 117, 0, 270)
  for (const [k, c] of [
    [0, '80,87,93'],
    [0.3, '80,83,88'],
    [0.42, '108,112,118'],
    [0.55, '150,157,165'],
    [0.68, '120,125,130'],
    [1, '104,107,111'],
  ])
    face.addColorStop(k, `rgb(${c})`)
  g.fillStyle = face
  g.beginPath()
  for (const [x, y] of [
    [369, 117],
    [377, 117],
    [373.6, 270],
    [366, 270],
  ])
    g.lineTo(x, y)
  g.fill()
  flat('104,108,112', '379,130 381.4,130 378.6,270 375.6,270')
  flat('55,57,62', '383.4,117 387,117 382,270 378.6,270')
  line('62,65,70', 0.9, '377.6,120 374.6,268')
  line('66,69,74', 0.8, '369,170 366,268')
  strip('186,190,192', '363.8,119,1.2 363.6,130,2')
  line('224,224,220', 2, '363.6,130 362.2,200')
  line('216,212,202', 2, '362.2,200 361,262')
  // Dark lattice fills the upper half and thins out downwards.
  for (let i = 0; i < 15; i++) {
    const y = 121 + i * 5,
      a = slope(369.4, 366.4, y),
      b = slope(377.4, 374.4, y),
      k = i < 6 ? 58 : 50
    line(
      `${k},${k + 4},${k + 9}`,
      i < 8 ? 1 : 1.3,
      i % 2 ? `${a},${y} ${b},${y + 5}` : `${b},${y} ${a},${y + 5}`,
    )
    if (i < 9) line('128,133,137', 0.7, `${a + 3},${y + 2.4} ${a + 4.4},${y + 3}`)
  }
  flat('48,49,54', '372.6,176 376,172 376,192 374.6,200 373.4,190')
  strip('54,55,60', '385,132,2 384.8,140,2.4')
  for (let y = 236; y < 266; y += 7) line('140,138,134', 0.7, `379.4,${y} 379.2,${y + 2.4}`)
  strip('60,62,66', '373,198,.8 372.4,240,1')
  // The open top of the tower, with the sky between its braces, under a solid head.
  flat('74,87,98', '361,78 387.4,78 387,118 364,118')
  for (let row = 0; row < 6; row++)
    for (let i = 0; i < 4; i++) {
      const y = 81.6 + row * 6.1,
        x = 367.6 + i * 4.9,
        k = i === 3 ? 0.35 : row > 3 ? 0.75 : 1
      line(
        `${mix(84, 192, k)},${mix(96, 208, k)},${mix(108, 220, k)}`,
        1.5,
        `${x},${y} ${x + (i % 2 ? 1.2 : -1.2)},${y + 2.4}`,
      )
      line('48,57,68', 0.9, `${x - 2.4},${y - 1.4} ${x + 2.4},${y + 4.4}`)
    }
  strip('190,204,214', '363,81,2.4 364.6,86,2')
  line('38,45,55', 1.9, '358,90 387,90')
  line('46,54,63', 1.4, '364,103 387,103')
  line('40,45,53', 2.2, '360,117 387,117')
  line('54,66,78', 1.6, '386.4,68 386.4,117')
  flat('66,83,97', '360,66.6 387.6,66 387.6,78.6 360,79')
  flat('58,73,87', '382,66 387.6,66 387.6,79 382,79')
  line('56,68,80', 1, '360,66.8 387.4,66.4')
  // The foot.
  flat('92,92,92', '363,267 378,267 383,273 383,287 370,287 361,282 361,271')
  flat('102,100,98', '361,271 372,273 372,287 361,282')
  flat('52,55,61', '378,266 390,272 392.6,277 392,287 383,288 383,273')
  return g.canvas
}

// Shadows as they lie at 600 s: middle, half length, half depth, how dark.
const shadows = points(
  '225,222,72,15,.27 262,226,34,9,.08 160,246,76,10,.19 238,255,34,7,.18 70,250,80,10,.05 372,220,66,18,.26 430,206,56,8,.17 470,231,62,11,.15 512,211,48,8,.14 395,185,50,7,.1 488,187,58,7,.22 470,130,48,3.4,.2 520,133,38,3,.16 585,152,56,4,.2 640,157,34,5,.22 335,127,40,2.6,.12 262,124,30,2.4,.06 345,356,34,10,.2 450,358,44,7,.1',
)
const DRIFT = 0.143,
  LEFT = 260,
  WIDE = 1160
function* shade() {
  const c = sheet(WIDE / 2, 180),
    g = c.getContext('2d'),
    im = g.createImageData(c.width, c.height)
  for (let j = 0; j < c.height; j++) {
    if (j % 12 === 11) yield
    for (let i = 0; i < c.width; i++) {
      const x = i * 2 + 1 - LEFT,
        y = j * 2 + 1
      let light = 1
      if (y > 112) {
        const d = y - HORIZON,
          u = x / d,
          w = 420 / d
        const px = x + many(u * 2.2, w * 2.2) * d * 0.16,
          py = y + many(u * 2.2 + 9, w * 2.2 + 5) * d * 0.035
        for (const [cx, cy, rx, ry, dark] of shadows)
          light *= 1 - dark * Math.exp(-(Math.hypot((px - cx) / rx, (py - cy) / ry) ** 2.5))
      }
      const o = (j * c.width + i) * 4
      im.data[o] = 255 * light
      im.data[o + 1] = 255 * Math.min(1, light * 1.004)
      im.data[o + 2] = 255 * light ** 0.86
      im.data[o + 3] = 255
    }
  }
  g.putImageData(im, 0, 0)
  return c
}
// The small cloud in the upper left corner, as it stands at 600 s.
function puff() {
  const c = sheet(150, 60),
    g = c.getContext('2d'),
    im = g.createImageData(150, 60)
  for (let j = 0; j < 60; j++)
    for (let i = 0; i < 150; i++) {
      const x = i - 90,
        y = j
      const n = many(x / 15, y / 8) * 0.5
      let a = 0
      for (const [cx, cy, rx, ry, k] of [
        [20, 8, 34, 7, 0.7],
        [44, 15, 17, 6, 0.75],
        [-26, 9, 34, 8, 0.6],
      ])
        a = Math.max(a, k * smooth(1.5, 0.35, Math.hypot((x - cx) / rx, (y - cy) / ry) + n))
      im.data.set([244, 250, 253, 255 * a], (j * 150 + i) * 4)
    }
  g.putImageData(im, 0, 0)
  return c
}

function* sky(pic) {
  for (let j = 0; j < H; j++) {
    if (j % 24 === 0) yield
    const y = (j + 0.5) / K,
      n = Math.max(
        1,
        skies.findIndex((r) => r[0] >= y),
      ),
      row = y >= 104 ? skies.length - 1 : n,
      a = skies[row - 1],
      b = skies[row],
      k = smooth(a[0], b[0], y)
    for (let i = 0; i < W; i++) {
      const x = (i + 0.5) / K,
        m = x < across[1] ? 1 : x < across[2] ? 2 : 3,
        u = Math.min(1, Math.max(0, (x - across[m - 1]) / (across[m] - across[m - 1]))),
        o = (j * W + i) * 3
      // Thin high cloud, a little brighter in two places.
      const wisp =
        many(x / 60, y / 13) * 4 * smooth(100, 40, y) * smooth(0, 14, y) +
        9 * Math.exp(-(Math.hypot((x - 186) / 22, (y - 46) / 6) ** 2)) +
        8 * Math.exp(-(Math.hypot((x - 282) / 26, (y - 48) / 5) ** 2))
      for (let c = 0; c < 3; c++) {
        const p = mix(a[m * 3 - 2 + c], a[m * 3 + 1 + c], u),
          q = mix(b[m * 3 - 2 + c], b[m * 3 + 1 + c], u)
        pic[o + c] = mix(p, q, k) + wisp * (c === 2 ? 0.7 : 1)
      }
    }
  }
}
// Lays a softened sheet over the picture. `stray` lets land and water wander off the drawn line.
function* lay(pic, from, stray = 0) {
  for (let j = 0; j < H; j++) {
    if (j % 24 === 0) yield
    const y = (j + 0.5) / K,
      d = Math.max(8, y - HORIZON)
    for (let i = 0; i < W; i++) {
      let p = i,
        q = j
      if (stray && y > 100) {
        const x = (i + 0.5) / K,
          u = ((x - 320) / d) * 9,
          w = 1000 / d,
          far = Math.min(1, d / 110)
        p = Math.min(W - 1, Math.max(0, i + noise(u * 0.8, w * 0.8) * stray * 2.4 * far * K))
        q = Math.min(H - 1, Math.max(0, j + noise(u * 0.8 + 31, w * 0.8 + 17) * stray * far * K))
      }
      const a = Math.floor(p),
        b = Math.floor(q),
        s = p - a,
        t = q - b,
        at = (b * W + a) * 4,
        r = a < W - 1 ? 4 : 0,
        l = b < H - 1 ? W * 4 : 0,
        o = (j * W + i) * 3
      const get = (c) =>
        mix(mix(from[at + c], from[at + r + c], s), mix(from[at + l + c], from[at + l + r + c], s), t)
      const cover = get(3)
      if (cover < 0.002) continue
      for (let c = 0; c < 3; c++) pic[o + c] = pic[o + c] * (1 - cover) + get(c)
    }
  }
}
function* grain(pic, worn) {
  const line = new Float32Array(W)
  for (let i = 0; i < W; i++) line[i] = roadAt((i + 0.5) / K)
  for (let j = Math.floor(104 * K); j < H; j++) {
    if (j % 12 === 0) yield
    const y = (j + 0.5) / K,
      d = y - HORIZON
    for (let i = 0; i < W; i++) {
      const at = (j * W + i) * 4,
        x = (i + 0.5) / K,
        [a, b, c] = [worn[at] / 255, worn[at + 1] / 255, worn[at + 2] / 255]
      let n = 0,
        warm = 0
      if (a > 0.01) {
        const k = Math.log(Math.max(0.05, (y - 92) / (line[i] - 92))) * 9,
          s = many(x / 85 + 5, k) + 0.6 * many(x / 38, k * 2.6 + 9)
        n += a * (s * 0.1 + 0.06 * noise(x / 24, k * 6)) * smooth(112, 150, y)
        // Bare sand along the strips.
        const bare = smooth(0.28, 0.62, noise(x / 46 + 60, k * 3.1 + 2) + 0.3 * noise(x / 13, k * 6))
        n += a * bare * 0.13 * smooth(150, 185, y)
        warm += a * bare * 2
        warm += a * many(x / 90 + 40, k * 0.8 + 4) * 5
      }
      const u = (x - 320) / d,
        w = 420 / d
      if (b > 0.01) {
        // Fine tracks, dry channels no wider than a step.
        const crease =
          0.08 *
          smooth(0.12, 0, Math.abs(noise(u * 4 + noise(u * 11, w * 9) * 0.4, w * 5 + 3))) *
          smooth(0, 0.5, noise(u * 3 + 20, w * 4))
        n += b * (many(u * 5, w * 6) * 0.08 + many(u * 17, w * 15) * 0.08 - crease)
        warm += b * many(u * 4 + 9, w * 5) * 3
      }
      if (c > 0.01) {
        n += c * (many(u * 7, w * 6) * 0.07 + many(u * 24, w * 20) * 0.07)
        warm -= c * many(u * 5, w * 4 + 8) * 3
      }
      const o = (j * W + i) * 3
      pic[o] = pic[o] * (1 + n) + warm
      pic[o + 1] = pic[o + 1] * (1 + n) + warm * 0.4
      pic[o + 2] = pic[o + 2] * (1 + n) - warm
    }
  }
}
const develop = (data, n, alpha) => {
  const c = sheet(),
    g = c.getContext('2d'),
    im = g.createImageData(W, H)
  for (let i = 0, o = 0; i < im.data.length; i += 4, o += n) {
    const a = alpha ? data[o + 3] : 1
    for (let k = 0; k < 3; k++) im.data[i + k] = a ? data[o + k] / a + 0.5 : 0
    im.data[i + 3] = a * 255 + 0.5
  }
  g.putImageData(im, 0, 0)
  return c
}

// The whole painting, in slices of a few thousandths of a second.
function* paint() {
  const pic = new Float32Array(W * H * 3)
  yield* sky(pic)
  const far = yield* soften(washes(), 3.4)
  // The land takes over from the sky without a line.
  for (let j = 0; j < H; j++) {
    const k = smooth(98, 109, (j + 0.5) / K)
    for (let i = j * W * 4; i < (j + 1) * W * 4; i++) far[i] *= k
  }
  yield* lay(pic, far)
  yield* lay(pic, yield* soften(shapes(), 0.6), 1.3)
  yield* lay(pic, yield* soften(tints(), 4.5))
  yield* lay(pic, yield* soften(strips(), 0.5), 0.8)
  yield* grain(pic, yield* soften(grains(), 5))
  const base = yield* soften(concrete(), 0.6),
    worn = yield* soften(wear(), 2.6)
  for (let i = 0; i < base.length; i += 4) {
    if (i % (W * 96) === 0) yield
    if (!base[i + 3]) continue
    const x = ((i / 4) % W) / K,
      y = i / 4 / W / K,
      d = y - HORIZON,
      u = (x - 320) / d,
      w = 420 / d,
      n = 1 + many(u * 9, w * 9) * 0.035 + many(u * 28, w * 24) * 0.055
    for (let c = 0; c < 3; c++)
      base[i + c] = (base[i + c] * (1 - worn[i + 3]) + worn[i + c] * base[i + 3]) * n
  }
  yield* lay(pic, base)
  yield* lay(pic, yield* soften(pad(), 0.55))
  const land = develop(pic, 3)
  yield
  const steel = yield* soften(tower(), 0.5)
  // Streaks and patches down the column.
  for (let i = 0; i < steel.length; i += 4) {
    if (!steel[i + 3]) continue
    const x = ((i / 4) % W) / K,
      y = i / 4 / W / K,
      n =
        1 +
        (many(x * 0.7, y * 0.09) * 0.14 + many(x * 0.6 + 9, y * 0.35) * 0.13) *
          smooth(84, 124, y) *
          smooth(270, 262, y)
    for (let c = 0; c < 3; c++) steel[i + c] *= n
  }
  yield
  const front = develop(steel, 4, true)
  yield
  return { land, front, shadow: yield* shade(), cloud: puff() }
}

export function splitView() {
  let work = paint(),
    done = null
  // A few slices in each idle moment. The cut finishes whatever is left.
  const advance = (time) => {
    const start = performance.now()
    while (!done && performance.now() - start < time) {
      const { value, done: last } = work.next()
      if (last) {
        done = value
        work = null
      }
    }
  }
  const idle = () => {
    advance(8)
    if (!done) later(idle)
  }
  later(idle)
  return (pen, v, x, y, w, h) => {
    advance(Infinity)
    const { land, front, shadow, cloud } = done
    const t = v - 600,
      k = w / 640
    pen.save()
    pen.beginPath()
    pen.rect(x, y, w, h)
    pen.clip()
    pen.drawImage(land, x, y, w, h)
    pen.translate(x, y)
    pen.scale(k, k)
    pen.drawImage(cloud, -90 + t * 3.2, 0, 150, 60)
    // The clouds' shadows slide over the flat land, faster the nearer they lie.
    pen.save()
    pen.transform(1, 0, DRIFT * t, 1, -HORIZON * DRIFT * t, 0)
    pen.globalCompositeOperation = 'multiply'
    pen.drawImage(shadow, -LEFT, 0, WIDE, 360)
    pen.restore()
    pen.drawImage(front, 0, 0, 640, 360)
    // The thin dark seam between the two pictures.
    pen.fillStyle = 'rgba(16,30,38,.85)'
    pen.fillRect(0, 0, 1.6, 360)
    pen.restore()
  }
}
