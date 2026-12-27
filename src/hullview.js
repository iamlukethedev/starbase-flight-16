import * as T from 'three'
import { AFT, mounted } from './director'
import { finishAt } from './finish'
import { read } from './shots'
import { curve } from './broadcast'

// The ship's flank as its own aft-looking camera sees it. The camera is bolted to the hull,
// so the hull never moves in the picture: it is painted here in the programme's 1280 by 720
// pixels, hung on the hull in front of that lens, and lit anew as the flight goes on.
const S = 2.8,
  EDGE = 8,
  W = 720,
  H = 736,
  TILES = 300, // width of the part that carries the joints between tiles
  STEEL = 320
export const random = (seed) => () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}
const table = (text) => text.split(/[|\n]/).map((row) => row.trim().split(/\s+/).map(Number))
// A smooth run through measured points.
export const flow = (list, n = 5) => {
  const out = []
  for (let i = 0; i < list.length - 1; i++) {
    const [a, b, c, d] = [list[i - 1] ?? list[i], list[i], list[i + 1], list[i + 2] ?? list[i + 1]]
    for (let j = 0; j < n; j++) {
      const t = j / n
      out.push(
        [0, 1].map((k) => {
          const m = (c[k] - a[k]) / 2,
            o = (d[k] - b[k]) / 2,
            f = b[k] - c[k]
          return ((2 * f + m + o) * t - 3 * f - 2 * m - o) * t * t + m * t + b[k]
        }),
      )
    }
  }
  return [...out, list[list.length - 1]]
}
export const points = (text) => text.split(' ').map((p) => p.split(',').map(Number))

// Corners of the hexagonal tiles, column by column. Each P is the right end of one joint and
// has a pin beside it; the Q of the same name lies at the foot of the steep joint below it.
const P = {},
  Q = {}
const corners = (into, col, first, text) => points(text).forEach((p, j) => (into[[col, first + j]] = p))
corners(P, 0, -1, '56,-22 41,24.5 26,77.5 10,137 0,199 -8,262 -14,324 -20,390 -26,450')
corners(
  P,
  1,
  -1,
  '99,-28 88,18 74.5,68 62,122.5 50,183 37.5,245 26,309 17.5,373.5 9,435 3,495 -3,546 -10,598',
)
corners(P, 2, 0, '129,13 121,60 110,111 99.5,167.5 87.5,225.5 77,287 66,347 57.5,408.5 51,466 40.5,520.5')
corners(P, 2, 10, '34,569.5 26,618 18,664')
corners(P, 3, 0, '168.5,11.5 160.5,54 152,100 142,152 131,208 123,266 112,324 103.5,382 96,437.5 88,493')
corners(P, 3, 10, '76.5,543 69.5,589 62,637 52,684 42,732')
corners(P, 4, 5, '164,245.5 155,302 146.5,356 138,413 129,467.5 119,516')
corners(P, 5, 6, '193,281.5 187,336 177,388.5 168,440.5 157,490')
corners(P, 6, 7, '220,316 213,365 203.5,417 195,464')
corners(P, 7, 8, '246.5,346 240,393 229,441')
corners(P, -1, 0, '0,25 -16,84')
corners(Q, -1, -1, '12,14 -2,68 -18,128 -28,192')
corners(Q, 0, -1, '60.5,8 47.5,55 34.5,112 20,174 6,238 -4,304 -8,367 -14,428 -20,490 -26,545')
corners(Q, 1, -1, '104.5,3 94,46 82.5,99 70,157.5 57.5,218 45,280 34.5,342 25,405 17,464.5 11.5,520.5 8,572')
corners(Q, 1, 10, '2,622 -4,668')
corners(Q, 2, -1, '144,-4 136.5,43 126.5,87.5 116.5,143 105,200 93.5,258 81.5,320.5 74.5,379.5 64.5,440')
corners(Q, 2, 8, '58.5,494 51,545 44,593 37,642 28,688')
corners(Q, 3, -1, '182,-2 174,38 167,82 158,132 148.5,185 139,240.5 128,297 119,354.5 110.5,412.5 101.5,466')
corners(Q, 3, 9, '93,517 86,565 79,607.5 72,660 63,708')
corners(Q, 4, 5, '170,277 160.5,332 152,387 143,441 134,491.5')
corners(Q, 5, 6, '199,312 190,364.5 182,416.5 173,464')
corners(Q, 6, 7, '226,344 217,395 208.5,441')
corners(Q, 7, 8, '252,371 242,417')
// The last whole tiles before the bare panels wear a pale outline.
const rim =
  'Q3,-1 P3,0 Q3,0 P3,1 Q3,1 P3,2 Q3,2 P3,3 Q3,3 P3,4 Q3,4 P4,5 Q4,5 P5,6 Q5,6 P6,7 Q6,7 P7,8 Q7,8 P7,9 Q7,9 P7,10 Q6,9 P6,10 Q5,9 P5,10 Q4,9 P4,10 Q3,9 P3,10 Q3,10 P3,11 Q3,11 P3,12 Q3,12 P3,13'
    .split(' ')
    .map((name) => [name, (name[0] === 'P' ? P : Q)[name.slice(1)]])
// Cut tiles beside that outline, down to the folded skirt at the bottom.
const cuts =
  `174,38 193,55|167,82 185,98|158,132 177,143|148.5,185 167,193|164,245.5 174.5,226|193,281.5 202.5,263
220,316 229.5,296.5|246.5,346 254.5,326|252,371 268,374.5|268,374.5 270,393 261,417.5|242,417 261,417.5
261,417.5 263.5,440.5 247,441 240,451 232,457|195,464 199,479 211,514 236,513.5|232,459 244,491 236,513.5 259,538.5 254,555
244,491 263,492 265.5,521|211,514 206.5,535 218.5,563.5 250,565.5 254,555|157,490 162.5,503 168,521 173,536 155.5,555.5
173,535 205.5,535.5|119,516 124.5,522 122,552 119.5,574 116,592 106.5,617|122,552.5 155.5,555.5 166,579 200,583 218.5,563.5
250,565.5 256.5,589.5 280.5,589|256.5,589.5 236,609 208,605.5 200,583|208,605.5 183,620 157,617 148,596.5 166,579
148,596.5 117,592|86,565 120.5,561.5|79,607.5 112,603|236,609 235,643 213,657 176,652 183,620
176,652 168,662 143,661 133,652 157,617|133,652 101,646|106.5,617 101,646 92,690 85,732|72,660 97,664
143,661 137,694 158,711 194,704 206,684 213,657|235,643 231,682 206,684|137,694 126,704 90,700|126,704 122,732
158,711 154,732|194,704 200,732`
    .split(/[|\n]/)
    .map(points)
const skirt = points(
  '124,521 163,503 197,482 232,459 247,441 263,440.5 260,480 266,521 275,550 286,566 286,576 280.5,589 278,606 262,618 240,632 232,680 224,730 84,730 92,690 106,617 116,592',
)
const facet = points(
  '119,516 163,503 197,482 232,459 247,441 263,440.5 260,480 266,521 275,550 286,566 286,576 280.5,589 278,606 262,618 240,632 232,680 224,730 42,730 63,708 52,684 72,660 62,637 79,607.5 69.5,589 86,565 76.5,543 93,517',
)
const border = points(
  '197,-8 193,30 189,60 183,100 177,140 172,170 165.5,211 200,257 237,302 252,320 277.5,349 272,372 273,392 266,417 264,440 262,480 266,521 275,550 286,566 286,576 280,590 278,606 262,618 236,640 226,728',
)
// Bare steel over the shoulder, its silhouette, and the fairing that rides along it.
const brow = points(
  '305,-3 318,8 331,19 350,36.5 363,50 370,61 380,84 391,111 400,136 408,157 417,182 425,204 432,226 439,258 447,291',
)
const foot = points('447,291 461,296 500,312 540,328 577,342.5 602,353 640,368 680,384 709,397')
const sill = points(
  '368,-8 376,7 400,31 410,41 425,57 435,66 447,79 455,88 470,89 485,95 492,101 501,112 519,130 532,147 540,156 552,169 570,189 586,211 605,232 619,250 644,275 660,297 677,316 700,337 713,358 715,377 709,397',
)
const under = points(
  '709,397 711,430 708,452 701,463 675,475 640,491 620,508 596,523 564,541 520,562 480,589 452,601 421,619 330,666 250,706 210,728',
)
const keel = points(
  '708,447 690,459 640,480 600,503 540,529 500,545 460,559 424,574 410,581 385,592 360,600 340,609 320,620 287,639 240,662 208,682 190,700 180,728',
)

function paint() {
  const c = document.createElement('canvas')
  c.width = Math.round((W + TILES + STEEL / S) * S)
  c.height = Math.round(H * S)
  const g = c.getContext('2d'),
    rnd = random(1973)
  g.setTransform(S, 0, 0, S, EDGE * S, EDGE * S)
  g.lineCap = g.lineJoin = 'round'
  const trace = (list) => {
    g.beginPath()
    for (const p of list) g.lineTo(p[0], p[1])
  }
  const fill = (list, tone) => {
    trace(list)
    g.closePath()
    g.fillStyle = tone
    g.fill()
  }
  const line = (list, width, tone) => {
    trace(list)
    g.lineWidth = width
    g.strokeStyle = tone
    g.stroke()
  }
  const dot = (x, y, r, tone) => {
    g.beginPath()
    g.arc(x, y, r, 0, 7)
    g.fillStyle = tone
    g.fill()
  }
  const ramp = (x0, y0, x1, y1, stops) => {
    const q = g.createLinearGradient(x0, y0, x1, y1)
    stops.forEach(([at, tone]) => q.addColorStop(at, tone))
    return q
  }
  const within = (list, draw) => {
    g.save()
    trace(list)
    g.closePath()
    g.clip()
    draw()
    g.restore()
  }
  // A line whose strength wanders, as worn joints do.
  const worn = (list, width, tone, k, step = 7) => {
    let level = rnd()
    for (let i = 1; i < list.length; i++) {
      const [x0, y0] = list[i - 1],
        [x1, y1] = list[i],
        n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / step))
      for (let j = 0; j < n; j++) {
        level = level * 0.6 + rnd() * 0.4
        const a = j / n,
          b = (j + 1) / n
        g.strokeStyle = `rgba(${tone},${Math.min(1, k * (0.25 + level * 1.5))})`
        g.lineWidth = width
        g.beginPath()
        g.moveTo(x0 + (x1 - x0) * a, y0 + (y1 - y0) * a)
        g.lineTo(x0 + (x1 - x0) * b, y0 + (y1 - y0) * b)
        g.stroke()
      }
    }
  }
  const smudge = (x, y, a, b, turn, tone, k) => {
    g.save()
    g.translate(x, y)
    g.rotate(turn)
    g.scale(a, b)
    const q = g.createRadialGradient(0, 0, 0, 0, 0, 1)
    q.addColorStop(0, `rgba(${tone},${k})`)
    q.addColorStop(0.5, `rgba(${tone},${k * 0.55})`)
    q.addColorStop(1, `rgba(${tone},0)`)
    g.fillStyle = q
    g.fillRect(-1, -1, 2, 2)
    g.restore()
  }

  // Uneven glaze, dirt and film grain, laid over whatever is already painted.
  const dust = document.createElement('canvas')
  dust.width = dust.height = 256
  const d = dust.getContext('2d'),
    raw = d.createImageData(256, 256)
  for (let i = 0; i < raw.data.length; i += 4) {
    raw.data[i] = raw.data[i + 1] = raw.data[i + 2] = 255 * (0.5 + (rnd() + rnd() + rnd() - 1.5) * 0.62)
    raw.data[i + 3] = 255
  }
  d.putImageData(raw, 0, 0)
  const cloud = (sx, sy, turn, k) => {
    g.save()
    g.globalCompositeOperation = 'overlay'
    g.globalAlpha = k
    g.rotate(turn)
    g.scale(sx, sy)
    const cell = 256
    for (let x = -Math.ceil(300 / sx / cell); x * cell * sx < 760; x++)
      for (let y = -Math.ceil(300 / sy / cell); y * cell * sy < 760; y++)
        g.drawImage(dust, x * cell, y * cell)
    g.restore()
  }

  // --- Matt panels ---------------------------------------------------------------------
  const hull = [[-8, -8], ...sill, ...under, [-8, 728]]
  fill(
    hull,
    ramp(0, -8, 0, 560, [
      [0, 'rgb(23,27,37)'],
      [0.3, 'rgb(26,29,38)'],
      [0.75, 'rgb(29,32,41)'],
      [1, 'rgb(29,31,37)'],
    ]),
  )
  // Hoop joints all bow alike: how far a joint sits from its place at height 400.
  const bow = table(
    '-10 27|100 25|210 23|257 19|300 13.5|336 9|361 5|400 0|434 -8|464 -16|491 -26|510 -32|545 -48|577 -68|640 -112|700 -160',
  )
  const hoop = (u, from, to) => {
    const list = [],
      k = u < 330 ? 0.82 : 1
    for (let y = from; ; y = Math.min(to, y + 14)) {
      list.push([u + read(bow, y)[0] * k, y])
      if (y >= to) return list
    }
  }
  within(hull, () => {
    // Sheets of slightly different tone, brighter toward the tail where the light grazes them.
    g.fillStyle = ramp(440, 0, 720, 0, [
      [0, 'rgba(150,158,180,0)'],
      [1, 'rgba(150,158,180,.17)'],
    ])
    g.fillRect(440, 280, 280, 300)
    const sheet = (u0, u1, y0, y1, k) => {
      // Sheets end at joints above and below, but the eye loses them before that.
      const hue = k > 0 ? '128,134,156' : '0,0,4',
        full = `rgba(${hue},${Math.abs(k)})`
      fill(
        [...hoop(u0, y0, y1), ...hoop(u1, y0, y1).reverse()],
        y0 > 380 || y1 - y0 < 100
          ? full
          : ramp(0, y0, 0, y1, [
              [0, `rgba(${hue},0)`],
              [0.45, full],
              [1, full],
            ]),
      )
    }
    for (const s of [
      [269, 282, 160, 385, 0.05],
      [282, 318, 160, 385, -0.16],
      [318, 376, 215, 390, 0.045],
      [376, 426, 230, 393, 0.02],
      [426, 446, 300, 396, 0.05],
      [330, 376, 393, 660, 0.07],
      [376, 406, 396, 660, -0.22],
      [406, 416, 396, 512, 0.03],
      [416, 442, 396, 508, 0.05],
      [454, 476, 400, 500, -0.28],
      [500, 511, 402, 490, 0.03],
      [511, 526, 404, 660, -0.12],
      [539, 550, 404, 442, -0.2],
      [550, 562, 404, 470, 0.05],
      [562, 576, 340, 660, -0.12],
      [590, 603, 410, 520, 0.06],
      [612, 622, 412, 520, -0.12],
      [640, 660, 380, 500, 0.05],
      [668, 676, 384, 480, -0.12],
    ])
      sheet(...s)
    for (let i = 0; i < 26; i++) {
      const u = 300 + rnd() * 400,
        y = 60 + rnd() * 460
      sheet(u, u + 3 + rnd() * 16, y, y + 20 + rnd() * 80, (rnd() - 0.55) * 0.11)
    }
    // Hand-wiped smears and dull stains.
    for (let i = 0; i < 90; i++) {
      const y = -10 + rnd() * 620
      smudge(
        170 + rnd() * 500,
        y,
        7 + rnd() * 34,
        3 + rnd() * 13,
        1.5 + rnd() * 0.5,
        rnd() > 0.5 ? '96,100,118' : '0,0,4',
        rnd() * 0.15,
      )
    }
    for (const [x, y, a, b, turn, k] of [
      [300, 492, 26, 12, 0.3, 0.2],
      [340, 484, 15, 10, 0.6, 0.18],
      [310, 545, 22, 30, 0.3, 0.17],
      [312, 72, 24, 34, 0, 0.12],
      [345, 60, 22, 30, 0.5, 0.12],
      [286, 316, 18, 34, 0.1, 0.12],
      [336, 430, 20, 34, 0.3, 0.12],
      [262, 340, 12, 22, 0.4, 0.14],
      [300, 610, 40, 26, -0.4, 0.1],
    ])
      smudge(x, y, a, b, turn, '118,122,132', k)
    smudge(222, 74, 44, 80, 0.1, '0,0,6', 0.42)
    smudge(292, 452, 24, 22, 0, '0,0,6', 0.42)
    smudge(345, 575, 34, 12, -0.7, '0,0,4', 0.45)
    // Fine brushed marks along the hoops.
    for (let i = 0; i < 230; i++) {
      const u = 200 + rnd() * 500,
        y = rnd() * 560
      line(
        hoop(u, y, y + 8 + rnd() * rnd() * 80),
        0.3 + rnd() * 0.5,
        `rgba(${rnd() > 0.45 ? '136,140,158' : '0,0,4'},${0.03 + rnd() * rnd() * 0.24})`,
      )
    }
    for (let i = 0; i < 240; i++) {
      const x = 190 + rnd() * 500,
        y = rnd() * 560
      g.fillStyle = `rgba(158,162,176,${0.05 + rnd() ** 4 * 0.5})`
      g.fillRect(x, y, 0.5 + rnd() * 0.9, 0.5 + rnd() * rnd() * 3)
    }

    cloud(20, 60, 0.12, 0.1)
    cloud(6, 26, 0.16, 0.08)
    cloud(1.6, 7, 0.2, 0.05)
    cloud(0.85, 1.1, 0.1, 0.07)

    // --- Joints between the panels -----------------------------------------------------
    const joint = (list, light, dark = 0.8, off = 1.1) => {
      worn(list, 1, '0,0,3', dark, 5)
      worn(
        list.map(([x, y]) => [x + off, y]),
        0.75,
        '168,171,184',
        light * 0.95,
        2.2,
      )
    }
    joint(points('289.5,156 290,170 287.5,200 284,230 280,257 276,289 271,320 269,334'), 0.14, 0.9, -1.2)
    joint(
      points('306,168 305,199 301,229 299,250 296,270 292.5,295 289,314 285,345 283,358 280,371 279,384'),
      0.5,
    )
    joint(points('279,392 279,434 272,470 262,520 250,548'), 0.16, 0.4)
    joint(points('303,36 302,80 301.5,120 305,160'), 0.1, 0.25)
    joint(
      points('343.5,92 344,130 344,170 341,210 340,230 337,257 335,282 332,307 329,332 324,355 320,377'),
      0.26,
      0.85,
    )
    joint(points('396,110 397,180 395,250 390,300 385.5,336 381,361 377,391'), 0.4, 0.5)
    joint(points('375,408 367,434 357.5,471 346,510 340,527 329,557'), 0.52, 0.5)
    joint(points('320,560 306,602 296,622'), 0.24, 0.4)
    joint(points('437,308 435,330 431,359 426,391'), 0.42)
    line(points('451,336 444,392'), 1.6, 'rgba(120,122,130,.16)')
    line(points('446,300 456,336 464,392'), 1.4, 'rgba(120,122,130,.2)')
    joint(points('407,396 399,434 390,469 377,509 371,518'), 0.5)
    joint(points('417,396 409,434 402,456 387,509'), 0.42)
    joint(points('442,401 431,450 414,505'), 0.34, 0.5)
    joint(points('455,410 442,461 430,499'), 0.18, 0.3)
    joint(points('476,408 465,456 451,499'), 0.38)
    for (const [u, y0, y1, k] of [
      [511, 408, 545, 0.34],
      [526, 405, 535, 0.42],
      [539, 406, 440, 0.34],
      [536, 446, 540, 0.18],
      [562, 340, 520, 0.44],
      [583, 420, 515, 0.32],
      [593, 397, 510, 0.42],
      [604, 402, 508, 0.22],
      [616, 412, 500, 0.3],
      [629, 412, 495, 0.2],
      [642, 372, 480, 0.2],
      [655, 414, 480, 0.26],
      [667, 380, 476, 0.22],
      [682, 390, 466, 0.18],
      [694, 392, 460, 0.18],
      [534, 350, 368, 0.4],
      [548, 336, 380, 0.12],
      [578, 346, 396, 0.2],
    ])
      joint(hoop(u, y0, y1), k * 0.72, 0.34, 0.9)
    // The long joint and the lower one, both scuffed where the sheets meet the tiles.
    const long = points(
      '279,384.5 295,386 327,387.5 340,390 376,393 407,395.5 470,399 504,402.5 541,404 579,409 617,411 652,413 701,416',
    )
    line(long, 2.4, 'rgba(0,0,4,.35)')
    worn(long, 0.9, '158,158,168', 0.46)
    worn(points('294,385.5 306,386.5 320,387 328,386'), 1.9, '176,174,180', 0.52, 3)
    worn(points('599,409.5 617,411'), 1, '210,212,220', 0.7)
    worn(points('632,412 652,413.5'), 1, '190,192,200', 0.6)
    worn(
      points('370,519 376,516 410,509 429,504 475,493 516,484 545,477 569,472 620,455'),
      0.9,
      '150,150,162',
      0.24,
      3,
    )
    worn(points('531,442 552,441'), 0.9, '160,160,172', 0.45)
    // Old scrapes running down across the panels.
    worn(points('184,137 210,149 231,157.5 250,166 277,179 290,185'), 1.5, '150,146,150', 0.3, 5)
    worn(points('190,144 214,154 240,167 268,180'), 2.2, '132,128,132', 0.16, 5)
    worn(points('341,211 354,217 367,223'), 1.1, '186,184,190', 0.7)
    worn(points('367,223 400,237 436,250'), 1.8, '130,126,130', 0.13)
    worn(points('412,219 431,229'), 1, '178,176,184', 0.42)
    worn(points('352,72 368,82 384,96'), 2.4, '128,118,118', 0.2)
    worn(points('268,14 284,28 292,34'), 1.2, '150,150,158', 0.22, 3)
    worn(points('363,190 366,196'), 1.1, '190,190,200', 0.5, 2)
    worn(points('300,402 296,410 290,417'), 1.4, '130,130,142', 0.3, 3)

    // Ports: two round ones beside the tiles, a pair of slots and one oval further aft.
    joint(points('252,219 250,250 245,276 243,292'), 0.13, 0.8)
    smudge(237.5, 258, 9, 11, 0, '150,150,152', 0.5)
    for (let i = 0; i < 26; i++) {
      const a = rnd() * 7,
        r = rnd() * 5.5
      g.fillStyle = `rgba(${rnd() > 0.4 ? '196,196,196' : '30,30,34'},${rnd() * 0.5})`
      g.fillRect(237 + r * Math.cos(a), 258 + r * 1.2 * Math.sin(a), 0.9, 0.9)
    }
    const oval = (x, y, a, b, turn, from = 0, to = 7) => {
      g.beginPath()
      g.ellipse(x, y, a, b, turn, from, to)
    }
    const ringed = (width, tone) => {
      g.lineWidth = width
      g.strokeStyle = tone
      g.stroke()
    }
    oval(263, 258, 7.6, 10.5, -0.35)
    g.fillStyle = 'rgba(82,82,92,.6)'
    g.fill()
    ringed(0.8, 'rgba(120,120,130,.4)')
    oval(263, 258, 7.8, 11, -0.35, -1, 1.1)
    ringed(1.3, 'rgba(222,222,226,.85)')
    line(points('260,260 264,262 266.5,265'), 1.3, 'rgba(236,236,240,.9)')
    line(points('260.5,258.6 265,260.6'), 1, 'rgba(0,0,0,.7)')
    for (const [x, y] of [
      [405.5, 474],
      [418, 474.5],
    ]) {
      oval(x, y, 6.2, 16.5, 0.24)
      g.fillStyle = 'rgba(78,80,92,.4)'
      g.fill()
      ringed(0.8, 'rgba(196,198,208,.4)')
      g.setLineDash([3, 1.6])
      ringed(0.9, 'rgba(206,208,218,.6)')
      g.setLineDash([])
      oval(x, y - 0.5, 2.7, 9.5, 0.28)
      g.fillStyle = '#020208'
      g.fill()
    }
    line(points('402,472 401.6,479 402.4,484'), 1.4, 'rgba(240,242,246,.85)')
    oval(530, 481, 4.6, 14, 0.46)
    g.fillStyle = 'rgba(0,0,3,.95)'
    g.fill()
    ringed(0.7, 'rgba(120,122,132,.5)')
    oval(530, 481, 5, 14.3, 0.46, 0.5, 2)
    ringed(1.4, 'rgba(206,206,210,.75)')
    smudge(568, 461, 4, 5.5, 0.5, '150,152,162', 0.3)
    worn(points('566,458 565.6,463 568,466'), 0.9, '200,202,210', 0.6, 2)
    line(points('626.5,464 630,456'), 1.5, 'rgba(226,228,232,.85)')
    line(points('284.5,535 284,540'), 1.8, 'rgba(180,178,174,.8)')
    line(points('288.5,534 288,541'), 2, 'rgba(200,198,194,.7)')
    line(points('285,534.5 291,533.5'), 1.2, 'rgba(170,168,164,.6)')
    oval(406, 534, 2.6, 3, 0)
    ringed(0.6, 'rgba(130,130,140,.4)')
  })

  // --- Tiles ---------------------------------------------------------------------------
  const zone = [[-8, -8], ...border, [-8, 728]]
  const heights = table('60 30 37 55|220 36 44 60|400 36 38 51|540 20 21 33'),
    tone = (y) => read(heights, y)
  const shade = (y, k, warm = 0) => {
    const [r, gr, b] = tone(y)
    return `rgb(${Math.round(r * k + warm)},${Math.round(gr * k + warm * 0.8)},${Math.round(b * k - warm * 0.4)})`
  }
  within(zone, () => {
    for (let y = -8; y < 728; y += 4) {
      g.fillStyle = shade(y, 1)
      g.fillRect(-8, y, 300, 4.5)
    }
    for (const at in Q) {
      const [i, j] = at.split(',').map(Number),
        list = [Q[at], P[[i + 1, j + 1]], Q[[i + 1, j + 1]], P[[i + 1, j + 2]], Q[[i, j + 1]], P[[i, j + 1]]]
      const k = 0.93 + rnd() * 0.13,
        warm = rnd() > 0.72 ? 1 + rnd() * 3 : 0
      if (list.some((p) => !p)) continue
      const x = (list[0][0] + list[3][0]) / 2,
        y = (list[0][1] + list[3][1]) / 2
      // Every tile lies at its own slight angle to the sky.
      const turn = rnd() * 7
      fill(
        list,
        ramp(
          x - 30 * Math.cos(turn),
          y - 30 * Math.sin(turn),
          x + 30 * Math.cos(turn),
          y + 30 * Math.sin(turn),
          [
            [0, shade(y, k * (0.93 + rnd() * 0.05), warm)],
            [1, shade(y, k * (1.03 + rnd() * 0.08), warm)],
          ],
        ),
      )
    }
    cloud(30, 24, 0, 0.1)
    cloud(8, 6, 0.1, 0.12)
    cloud(3.4, 1.6, 0, 0.06)
    cloud(0.85, 0.85, 0.1, 0.07)
    // Dust and wiping marks on the glaze.
    for (let i = 0; i < 130; i++) {
      const y = 120 + rnd() * 540
      smudge(
        rnd() * 270,
        y,
        3 + rnd() * 20,
        2 + rnd() * 9,
        rnd() * 0.5 - 0.2,
        rnd() > 0.45 ? '112,116,142' : '0,0,8',
        rnd() * rnd() * 0.36,
      )
    }
    for (let i = 0; i < 150; i++) {
      const x = rnd() * 255,
        y = 330 + rnd() * 320
      line(
        [
          [x, y],
          [x + 6 + rnd() * 34, y + rnd() * 3 - 1.5],
        ],
        0.4 + rnd(),
        `rgba(${rnd() > 0.4 ? '120,124,146' : '0,0,6'},${rnd() * 0.14})`,
      )
    }
    // Cut tiles between the outline and the fold stand at another angle and look paler.
    const strip = rim.slice(0, 21).map(([, p]) => p)
    fill([...strip, ...border.slice(0, 12).reverse()], 'rgba(70,78,86,.22)')
    for (const [list, paint] of [
      ['131,208 148.5,185 167,193 165,211 174.5,226 164,245.5 139,240.5', 'rgba(92,84,80,.26)'],
      ['164,245.5 174.5,226 202.5,263 193,281.5 170,277', 'rgba(74,70,76,.4)'],
      ['193,281.5 202.5,263 229.5,296.5 220,316 199,312', 'rgba(74,74,88,.4)'],
      ['220,316 229.5,296.5 254.5,326 246.5,346 226,344', 'rgba(92,100,110,.5)'],
      ['246.5,346 254.5,326 277.5,349 268,374.5 252,371', 'rgba(60,58,66,.5)'],
      ['252,371 268,374.5 270,393 261,417.5 242,417 240,393', 'rgba(74,84,98,.42)'],
      ['242,417 261,417.5 263.5,440.5 247,441 232,459 229,441', 'rgba(48,64,84,.5)'],
    ])
      fill(points(list), paint)
    line(points('176,0 170,40 164,90 160,128'), 0.8, 'rgba(120,134,136,.3)')
    line(points('164,96 160,122'), 1.3, 'rgba(132,144,140,.42)')
    worn(points('165,247 180,252 193,254'), 1.6, '132,120,120', 0.4)
    // Folded skirt: pale metal above, nearly black below, each piece its own tone.
    fill(skirt, 'rgb(38,39,48)')
    for (const [list, from, to] of [
      ['119,516 134,491.5 157,490 162.5,503 124.5,522', '92,95,99', '74,78,82'],
      ['157,490 173,464 195,464 199,481 162.5,503', '76,79,79', '58,60,68'],
      ['195,464 208.5,441 229,441 232,459 199,481', '46,48,60', '42,43,54'],
      ['124.5,522 162.5,503 168,521 173,536 155.5,555.5 122,552.5', '66,70,80', '36,40,54'],
      ['162.5,503 199,480 211,514 206.5,535 173,536', '34,36,46', '48,50,66'],
      ['199,480 232,459 244,491 236,513.5 211,514', '54,56,66', '44,46,56'],
      ['232,459 247,441 263,440.5 262,480 263,492 244,491', '46,56,74', '78,80,90'],
      ['244,491 263,492 266,521 259,538.5 236,513.5', '48,50,58', '54,55,64'],
      ['211,514 236,513.5 259,538.5 254,555 250,565.5 218.5,563.5 206.5,535', '44,46,64', '50,50,64'],
      ['122,552.5 155.5,555.5 166,579 148,596.5 117,592', '25,24,30', '22,21,27'],
      ['155.5,555.5 173,536 206.5,535 218.5,563.5 200,583 166,579', '29,25,31', '25,23,30'],
      ['166,579 200,583 208,605.5 183,620 157,617 148,596.5', '38,38,44', '24,24,28'],
      ['200,583 218.5,563.5 250,565.5 256.5,589.5 236,609 208,605.5', '27,27,33', '25,25,31'],
      ['250,565.5 254,555 259,538.5 265.5,538 286,566 286,576 280.5,589 256.5,589.5', '58,58,70', '66,68,80'],
      ['256.5,589.5 280.5,589 278,606 262,618 236,622 236,609', '62,64,74', '30,31,38'],
      ['119,516 124.5,522 122,552 86,565 76.5,543 93,517', '58,64,74', '50,54,68'],
      ['86,565 120.5,561.5 116,592 112,603 79,607.5 69.5,589', '46,54,70', '58,66,82'],
      ['79,607.5 112,603 101,646 97,664 72,660 62,637', '40,46,60', '30,34,46'],
      ['72,660 97,664 92,690 85,730 42,730 63,708 52,684', '34,38,52', '26,29,40'],
      ['117,592 148,596.5 157,617 133,652 101,646 106.5,617', '42,45,56', '30,31,40'],
      ['208,605.5 236,609 235,643 213,657 176,652 183,620', '40,42,52', '28,29,38'],
      ['183,620 176,652 168,662 143,661 133,652 157,617', '27,28,36', '33,34,44'],
      ['101,646 133,652 143,661 137,694 126,704 90,700 92,690', '30,32,42', '24,25,34'],
      ['143,661 168,662 176,652 213,657 206,684 194,704 158,711 137,694', '36,37,47', '25,26,34'],
      ['235,643 231,682 206,684 213,657', '48,50,61', '34,35,45'],
      ['206,684 231,682 224,730 200,730 194,704', '30,31,40', '24,24,32'],
      ['137,694 158,711 154,730 122,730 126,704', '31,32,42', '23,23,31'],
    ]) {
      const p = points(list)
      const y0 = Math.min(...p.map((q) => q[1])),
        y1 = Math.max(...p.map((q) => q[1]))
      fill(
        p,
        ramp(140, y0, 150, y1, [
          [0, `rgb(${from})`],
          [1, `rgb(${to})`],
        ]),
      )
    }
    within(skirt, () => {
      cloud(14, 5, -0.1, 0.14)
      cloud(2.4, 1.2, 0, 0.12)
      cloud(0.7, 0.7, 0, 0.12)
      for (let i = 0; i < 420; i++) {
        const x = 90 + rnd() * 200,
          y = 445 + rnd() * 285
        g.fillStyle = `rgba(${rnd() > 0.35 ? '170,174,192' : '0,0,6'},${rnd() ** 3 * 0.4})`
        g.fillRect(x, y, 0.6 + rnd() * 2.6, 0.5 + rnd() * 0.6)
      }
      for (let i = 0; i < 50; i++)
        smudge(
          120 + rnd() * 160,
          460 + rnd() * 150,
          3 + rnd() * 15,
          1 + rnd() * 5,
          rnd() * 0.6 - 0.2,
          rnd() > 0.4 ? '134,138,158' : '0,0,6',
          rnd() * 0.2,
        )
    })
    line(points('250,470 262,470'), 1, 'rgba(150,154,168,.4)')
    for (let y = 452; y < 488; y += 5)
      line(
        [
          [247, y],
          [262, y + 0.5],
        ],
        0.6,
        'rgba(150,154,168,.16)',
      )
  })
  within(facet, () => {
    cloud(20, 12, 0.3, 0.12)
    cloud(3, 1.6, -0.1, 0.09)
  })
  // The hull's fold: a straight worn edge between the tiles and the matt panels.
  worn(points('195,-8 192,30 188.5,60 182.5,100 176.5,140 171,170 165,210'), 1.1, '136,138,142', 0.6)
  worn(points('165.5,211 200,257 237,302 254,324 277.5,350'), 1.2, '176,172,170', 0.62)
  worn(points('277.5,350 273,373 275,392 270,404 268,417'), 1, '150,152,164', 0.6, 4)
  worn(points('277,354 271,396'), 1.8, '142,144,158', 0.3, 3)
  worn(points('274,398 272,432 268,470 264,484'), 1, '112,114,126', 0.32, 5)
  worn(points('263,441 261,470 263,492'), 0.8, '130,134,150', 0.5)
  worn(
    points('266,538 280,556 286,566 286,576 280.5,589 278,606 262,618 240,624'),
    0.9,
    '150,154,170',
    0.55,
    5,
  )
  // Filler squeezed from three joints over the fold, dried to thin spikes.
  for (const [x, y, x1, y1, u, v] of [
    [193, 13, 206, 22, 226, 41],
    [189, 53, 201, 62, 213, 73],
    [184, 97, 196, 105, 199, 107],
  ]) {
    fill(
      [
        [x, y - 1],
        [x1, y1],
        [x1 - 7, y1 - 1],
        [x + 1, y + 4],
      ],
      'rgba(158,162,166,.72)',
    )
    worn(
      [
        [x - 6, y - 5],
        [x1, y1],
      ],
      1.1,
      '214,218,222',
      0.8,
      4,
    )
    worn(
      [
        [x1, y1],
        [u, v],
      ],
      0.7,
      '150,152,158',
      0.55,
      4,
    )
  }
  // Pale filler round the outline and the cut tiles.
  const filler = (list, k, width) => {
    line(list, width + 1.8, `rgba(3,4,10,${k * 0.42})`)
    worn(list, width * 0.95, '196,203,217', k * 1.05, 5)
    worn(list, width * 0.5, '236,240,246', k * 0.85, 4)
  }
  for (const list of cuts) filler(list, list[0][1] < 420 ? 0.5 : 0.62, 1.15)
  const chain = rim.map(([, p]) => p)
  filler(chain.slice(0, 11), 0.62, 1.15)
  filler(chain.slice(10, 22), 0.68, 1.2)
  filler(chain.slice(21), 0.86, 1.4)
  worn(points('124.5,522 163,503 197,482 232,458 247,441'), 1, '188,192,200', 0.55, 5)
  // One tile set in fresh filler all round.
  filler([Q['1,8'], P['2,9'], Q['2,9'], P['2,10'], Q['1,9'], P['1,9'], Q['1,8']], 0.6, 1.25)
  trace([Q['1,8'], P['2,9'], Q['2,9'], P['2,10'], Q['1,9'], P['1,9']])
  g.fillStyle = 'rgba(6,6,16,.5)'
  g.fill()

  // Pins: one ringed at the corner of each tile and three small ones round it.
  const pin = (x, y, r, k) => {
    dot(x, y, r + 0.9, `rgba(4,5,12,${0.5 * k})`)
    if (r < 1.4 && rnd() < (y - 370) / 110) {
      const d = 0.5 + rnd() * 1.1
      line(
        [
          [x - d, y + d * 0.6],
          [x + d, y - d * 0.6],
        ],
        1.2,
        `rgba(206,210,224,${0.78 * k})`,
      )
    } else dot(x, y, r, `rgba(224,229,238,${k})`)
  }
  for (const at in P) {
    const [i, j] = at.split(',').map(Number),
      [x, y] = P[at]
    if (y < -5 || y > 728) continue
    const outer = i > 5 || (i > 2 && j < 5) || (i === 3 && j > 9),
      jig = () => (rnd() - 0.5) * 1.4
    const cx = x + 4.2 + jig(),
      cy = y + 2.6 + jig()
    if (!outer || rnd() > 0.3) {
      const r = outer ? 1.1 : 1.35 + rnd() * 0.65
      pin(cx, cy, r, outer ? 0.55 : j < 3 ? 0.62 : 0.85 + rnd() * 0.15)
      if (r > 1.6 && rnd() > 0.3) dot(cx + jig() * 0.8, cy + jig() * 0.6, r * 0.4, 'rgba(50,54,70,.7)')
      if (rnd() > 0.4)
        line(
          [
            [cx - 3.4, cy - 1.5],
            [cx - 1.2, cy - 0.6],
          ],
          1.2,
          'rgba(190,196,212,.55)',
        )
    }
    if (j < 3) continue
    for (const [dx, dy] of [
      [11, 2.4],
      [-5.6, -15.4],
      [-10, 12],
    ]) {
      if (rnd() < (i > 5 ? 0.6 : 0.07)) continue
      pin(x + dx + jig(), y + dy + jig(), 0.7 + rnd() * 0.45, 0.62 + rnd() * 0.38)
    }
  }
  for (const [x, y, dx, dy] of [
    [222, 366, 0.4, 3],
    [234, 379, 0.3, 4],
    [241, 355, 3, 4],
    [230, 404, 2.6, -1.4],
    [226, 429, 2, 2.4],
    [212, 416, 2.4, 2.6],
    [268, 397, 1, 1.4],
    [245, 389, 0.6, 2],
  ])
    worn(
      [
        [x - dx, y - dy],
        [x + dx, y + dy],
      ],
      1.1,
      '196,202,216',
      0.7,
      1,
    )
  for (let i = 0; i < 90; i++) {
    const x = rnd() * 255,
      y = rnd() * 640
    if (x < 150 || (y > 270 && y < 460))
      dot(x, y, 0.35 + rnd() * 0.4, `rgba(170,178,200,${0.12 + rnd() * 0.4})`)
  }

  // --- Steel -----------------------------------------------------------------------------
  // Painted as a grey shine; the shader gives it the colours of whatever it mirrors.
  const steel = [
    ...brow,
    ...foot.slice(1, 5),
    [588, 348],
    [585.5, 312],
    [580, 280],
    [571, 245],
    [556.5, 212],
    [541, 190],
    [525, 170],
    [508, 152],
    [498, 139],
    ...sill.slice(0, 8).reverse(),
  ]
  within(steel, () => {
    g.fillStyle = 'rgb(128,128,128)'
    g.fillRect(300, -8, 320, 380)
    // Broad soft bands lie square to the hoops, fine brushing runs along them.
    for (const [x0, y0, x1, y1, w, k] of [
      [360, 0, 452, 300, 20, -0.05],
      [386, 0, 474, 300, 12, 0.08],
      [420, 40, 500, 320, 16, -0.07],
      [470, 110, 530, 320, 12, 0.08],
      [540, 180, 566, 345, 10, 0.12],
      [570, 220, 590, 350, 16, 0.1],
    ])
      for (let i = 5; i > 0; i--)
        line(
          [
            [x0, y0],
            [(x0 + x1) / 2 + 14, (y0 + y1) / 2 - 10],
            [x1, y1],
          ],
          (w * i) / 3,
          `rgba(${k > 0 ? 255 : 0},${k > 0 ? 255 : 0},${k > 0 ? 255 : 0},${Math.abs(k) / 3})`,
        )
    for (let i = 0; i < 420; i++) {
      const x = 330 + rnd() * 270,
        y = rnd() * 340,
        l = 6 + rnd() * 46,
        lean = 0.42 - (y / 340) * 0.34
      line(
        [
          [x, y],
          [x + l * lean, y + l],
        ],
        0.3 + rnd() * 0.9,
        `rgba(${rnd() > 0.5 ? '255,255,255' : '0,0,0'},${0.02 + rnd() * rnd() * 0.12})`,
      )
    }
    for (let i = 0; i < 60; i++) {
      const x = 330 + rnd() * 250,
        y = rnd() * 340
      smudge(x, y, 8 + rnd() * 30, 2 + rnd() * 6, 0.4, rnd() > 0.5 ? '255,255,255' : '0,0,0', rnd() * 0.1)
    }
    cloud(6, 70, -0.3, 0.09)
    cloud(1.6, 26, -0.26, 0.05)
    cloud(0.6, 8, -0.22, 0.05)
    cloud(0.7, 0.7, 0, 0.05)
    // Dents and chips near the crest.
    for (let i = 0; i < 90; i++)
      dot(340 + rnd() * 70, 4 + rnd() * 80, 0.3 + rnd() * 0.8, `rgba(255,255,255,${rnd() * 0.3})`)
    // Hoop welds, stitched with bright spots.
    const weld = (list, k) => {
      line(
        list.map(([x, y]) => [x + 1.4, y]),
        0.8,
        `rgba(0,0,0,${k * 0.2})`,
      )
      g.setLineDash([2.2, 1.9])
      line(list, 1.25, `rgba(255,255,255,${k * 0.34})`)
      g.setLineDash([])
      worn(list, 1.3, '255,255,255', k * 0.55, 2.2)
    }
    weld(flow(points('326,-8 331,17')), 0.7)
    weld(
      flow(
        points(
          '419,62 430,86 437.5,104 441,117 447.5,140 452.5,161 456,180 457.5,194 460.6,217 462,240 463,264 462.5,297',
        ),
      ),
      1,
    )
    weld(flow(points('508,152 524,166 546,195 557.5,222 565,242 571,267 576,289 578,314 578,344')), 0.6)
    worn(points('440,75 457.5,100 470,126 476,141 484,162 489,177 494,200'), 1.8, '236,240,240', 0.26, 2)
    worn(points('443,75 460,100 473,126 487,162 492,177'), 1.2, '0,0,0', 0.26, 2)
    worn(points('497,254 501,263 502,276 502,284'), 1.3, '244,246,248', 0.6, 4)
    worn(points('533,290 533,322'), 0.8, '240,242,246', 0.22)
    // Rows of rivets.
    for (let r = 0; r < 5; r++)
      for (let x = 428; x < 494; x += 3.4)
        if (rnd() > 0.35 + 0.3 * Math.sin(x * 0.21 + r * 2.3))
          dot(
            x + rnd() * 1.8,
            190 + r * 9 + (x - 428) * 0.36 + (rnd() - 0.3) * 2.2,
            0.45 + rnd() * 0.45,
            `rgba(${rnd() > 0.2 ? '0,0,0' : '250,252,250'},${0.12 + rnd() * 0.42})`,
          )
    // Stencilled loading table.
    line(points('501,262 503,292 548,313'), 0.7, 'rgba(255,255,255,.34)')
    for (let r = 0; r < 2; r++)
      for (let i = 0; i < 20; i++) {
        const x = 505 + i * 2.2,
          y = 281 + r * 11 + i * 0.86
        if (rnd() < 0.24) continue
        line(
          [
            [x, y],
            [x + 0.2, y + 2 + rnd() * 3],
          ],
          0.7,
          `rgba(${r ? '255,255,255' : '20,20,20'},${0.2 + rnd() * 0.26})`,
        )
      }
    // Recess: a speckled collar round a deep slot, black along its lit side.
    const collar = [
      ...flow(
        points(
          '493,174 496,200 501,220 508,240 517,257 526,267 534,271 539,265 540.5,250 538.5,232 533,214 527,200',
        ),
      ),
      ...flow(points('525,204 529,222 531,238 528,246.5 521,244.5 513,227 506,204 499,176')),
    ]
    fill(collar, 'rgba(226,226,226,.24)')
    within(collar, () => {
      // Worn through in places, thick with sealant in others.
      for (let i = 0; i < 26; i++) {
        const u = rnd()
        smudge(
          498 + u * 36 + rnd() * 6,
          184 + u * 82 + rnd() * 8,
          2 + rnd() * 6,
          1 + rnd() * 3,
          1 + rnd() * 0.5,
          rnd() > 0.45 ? '250,250,244' : '24,26,28',
          0.2 + rnd() * 0.4,
        )
      }
      for (let i = 0; i < 900; i++) {
        g.fillStyle = `rgba(${rnd() > 0.45 ? '255,255,255' : '20,20,20'},${rnd() * 0.55})`
        g.fillRect(493 + rnd() * 48, 175 + rnd() * 97, 0.6 + rnd(), 0.6 + rnd())
      }
    })
    worn(
      flow(points('496,196 501,220 508,240 517,257 526,267.5 534,271.5 540,265 541,250 539,232')),
      1,
      '250,252,250',
      0.5,
      4,
    )
    fill(
      flow(points('502,180 508,205 515,227 522,242 528,243 529,226 525,208 518,188 508,166')),
      'rgba(0,0,0,.12)',
    )
    for (const [x, y, k] of [
      [543, 232, 1],
      [547.5, 234.5, 1],
      [548, 241, 0.7],
      [540, 229, 0.8],
      [543, 236, 0.9],
      [548.5, 210, 0.7],
      [527, 281, 1],
      [529.5, 281, 0.9],
      [501, 236, 0.9],
      [502, 252, 0.8],
      [507, 256, 0.7],
      [540, 298, 0.5],
      [581, 309, 1],
      [512, 268, 0.6],
      [517, 286, 0.6],
      [524, 288, 0.5],
    ])
      dot(x, y, 0.95, `rgba(255,255,255,${k * 0.85})`)
  })
  // Print follows the hull: letters lean with the hoops and step down along the hull line.
  const glyph = (x, y, lines) => {
    const place = ([a, b]) => [x + a * 7 + b * 4.2, y + b * 36 + a * 2.6]
    for (const l of lines) {
      line(l.map(place), 2.5, 'rgb(22,26,38)')
    }
  }
  glyph(552.4, 281, [
    points('.95,.17 .78,.03 .4,0 .1,.08 .02,.22 .1,.36 .45,.47 .82,.58 1,.74 .9,.91 .6,1 .25,.97 .05,.82'),
  ])
  glyph(562, 284.5, [points('.66,1 .62,0 .02,.68 1.02,.7')])
  glyph(571.4, 288, [
    points('.05,.14 .3,.01 .68,.03 .88,.16 .84,.34 .46,.45 .86,.55 1,.74 .86,.93 .5,1 .14,.95 .02,.82'),
  ])

  // Pale beads mark where the steel laps over the black.
  worn(brow, 1.1, '204,214,220', 0.72, 4)
  worn(foot.slice(0, 5), 0.9, '186,190,192', 0.42, 4)
  for (const [x, y] of points('435,230 433,222 495,308.5 555,333 583,344.5'))
    dot(x, y, 1, 'rgba(236,238,236,.8)')

  // Frosted tank skirt beyond the steel, burnt out by the sun.
  const lace = points('498,139 508,152 526,170 543,190 560,212 576,245 586,280 592,312 594,350')
  const frost = [...lace, ...foot.slice(5), ...sill.slice(9).reverse()]
  fill(frost, 'rgb(252,254,253)')
  worn(points('668,290 684,318 692,344 696,364 697,378'), 2.2, '150,156,158', 0.4, 3)
  worn(points('665,287 681,318 689,344 693,364 694,378'), 0.8, '70,76,84', 0.3, 3)
  // Clips stitch the two together, each throwing a short shadow over the frost.
  const hem = flow(lace, 12)
  fill(
    [
      ...hem.slice(20),
      ...hem
        .slice(20)
        .map(([x, y], i) => [x - 2 - i * 0.085, y + 1.5])
        .reverse(),
    ],
    'rgb(128,129,122)',
  )
  for (let i = 0; i < 900; i++) {
    const at = 20 + Math.floor(rnd() * (hem.length - 20)),
      [x, y] = hem[at]
    const w = 2 + (at - 20) * 0.085
    line(
      [
        [x - rnd() * w, y + rnd() * 2],
        [x - rnd() * w, y + 1 + rnd() * 2],
      ],
      0.5 + rnd() * 0.6,
      `rgba(${rnd() > 0.5 ? '250,250,240' : '40,40,38'},${0.3 + rnd() * 0.6})`,
    )
  }
  for (let i = 0; i < 27; i++) {
    const at = 40 + ((i + rnd() * 0.45) / 27) * (hem.length - 42),
      [x, y] = hem[Math.floor(at)],
      l = (3.4 + (at / hem.length) * 7) * (0.8 + rnd() * 0.45),
      d = 1.5 + (at / hem.length) * 1.3
    line(
      [
        [x - l * 0.75, y - 3.4],
        [x - l * 0.05, y - 0.8],
      ],
      d * 0.9,
      `rgba(250,250,242,${0.6 + rnd() * 0.4})`,
    )
    line(
      [
        [x - l * 0.45, y - 1.4],
        [x + l * (0.5 + rnd() * 0.25), y + l * 0.55 + rnd()],
      ],
      d * (0.85 + rnd() * 0.35),
      `rgba(46,44,40,${0.7 + rnd() * 0.3})`,
    )
    if (rnd() > 0.55) dot(x + l * 0.45, y + 1.2, 0.8, 'rgba(120,118,110,.8)')
  }
  for (let i = 0; i < 5; i++) {
    const y = 357 + i * 8.7,
      x = 594.5 - i * 0.8
    fill(
      [
        [x - 2, y - 3],
        [x + 14, y],
        [x + 13, y + 7],
        [x - 3, y + 5],
      ],
      'rgba(10,11,16,.75)',
    )
    dot(x, y + 1, 1.25, 'rgba(226,230,234,.9)')
    fill(
      [
        [x + 7, y + 2],
        [x + 11.6, y + 2.6],
        [x + 11, y + 6],
        [x + 6.6, y + 5.4],
      ],
      'rgba(224,226,228,.95)',
    )
    line(
      [
        [x + 2, y + 2.6],
        [x + 7, y + 4],
      ],
      0.8,
      'rgba(130,134,144,.6)',
    )
  }
  for (const [x, y] of points('679.5,393 679,401 678.6,405')) dot(x, y, 0.9, 'rgba(214,216,220,.8)')

  // --- Fairing along the crest ---------------------------------------------------------------
  const lower = points(
    '455,88 465,99 476,111 489,127.5 499,138 510,150 522,163 534,175 547,187 562,199 583,220 601,239 620,259 636,277 656,300 676,321 697,342 707,362 709,397',
  )
  fill([...lower, ...sill.slice(7).reverse()], 'rgb(158,162,154)')
  within([...lower, ...sill.slice(7).reverse()], () => {
    line(sill.slice(7), 5, 'rgba(94,108,112,.7)')
    line(sill.slice(10), 1.6, 'rgba(70,84,100,.5)')
    for (let i = 0; i < 1100; i++) {
      const f = 1.2 + rnd() ** 0.8 * 16,
        a = lower[Math.min(17, Math.floor(f))],
        b = lower[Math.min(18, Math.floor(f) + 1)],
        h = rnd() * 15
      const x = a[0] + (b[0] - a[0]) * (f % 1) + h * 0.75,
        y = a[1] + (b[1] - a[1]) * (f % 1) - h * 0.7
      line(
        [
          [x, y],
          [x + rnd() * 1.4, y + 0.6 + rnd() * 2.6],
        ],
        0.4 + rnd() * 0.6,
        `rgba(${rnd() > 0.45 ? '250,250,238' : '34,38,40'},${0.2 + rnd() * 0.6})`,
      )
    }
    fill(points('455,88 470,89 486,95 500,110 492,106 481,101 470,102'), 'rgb(98,106,102)')
    fill(
      points('470,102 481,101 490,106 500,112 500,132 492,129 480,113'),
      ramp(474, 122, 497, 104, [
        [0, 'rgb(238,240,234)'],
        [0.5, 'rgb(244,246,240)'],
        [1, 'rgb(150,156,150)'],
      ]),
    )
    line(points('476,109 481,103 490,106'), 1.1, 'rgba(120,118,108,.75)')
    line(points('500,111 500.5,132'), 1, 'rgba(60,62,60,.7)')
  })
  // Its shadow gap runs on down into the recess.
  const slot = flow(
    points(
      '455,88 465,99 476,111 489,127.5 499,142.5 507.5,160 515,177 521,193 526,210 529,225 530.4,237 527.5,244.6 522,243.6',
    ),
  )
  line(
    slot.map(([x, y]) => [x - 1.6, y + 0.4]),
    1,
    'rgba(210,206,196,.4)',
  )
  line(slot, 1.6, 'rgb(5,8,12)')
  line(slot.slice(34, 58), 2.3, 'rgb(4,6,10)')
  worn(points('492,130 505,143 521,161 538,180 552,198'), 0.7, '40,44,46', 0.6, 4)
  worn(points('376,7 400,31 410,41 425,57 435,66 447,79 455,88'), 1, '176,196,210', 0.5, 5)

  // --- White gauge strip ----------------------------------------------------------------------
  const left = points('496,321 494,331 492.5,350 486,396 480,427 470,464 460,491 454,508 438,542 416,577'),
    right = points(
      '507.5,324 507,332 505,355 499,395 492.5,425 482.5,462 472.5,491 465,509 450,540 429.5,572',
    )
  line(left, 1.8, 'rgba(4,4,8,.6)')
  line(right, 1.8, 'rgba(4,4,8,.6)')
  fill([...left, ...right.slice().reverse()], 'rgb(192,193,183)')
  within([...left, ...right.slice().reverse()], () => {
    const along = (list, u) => {
      const f = u * (list.length - 1),
        i = Math.min(list.length - 2, Math.floor(f)),
        k = f - i
      return [list[i][0] + (list[i + 1][0] - list[i][0]) * k, list[i][1] + (list[i + 1][1] - list[i][1]) * k]
    }
    for (let i = 0; i < 100; i++) {
      const u = i / 99
      line([along(left, u), along(right, u)], 0.9, `rgba(84,84,82,${0.1 + rnd() * 0.26})`)
    }
    line([along(left, 0.44), along(right, 0.44)], 1.8, 'rgba(70,70,70,.6)')
    for (let i = 0; i < 60; i++) {
      const [x, y] = along(left, rnd())
      smudge(
        x + rnd() * 12,
        y,
        3 + rnd() * 5,
        2 + rnd() * 4,
        0,
        rnd() > 0.5 ? '240,240,232' : '130,130,124',
        rnd() * 0.24,
      )
    }
  })

  // --- Lower edge: thin ribs lapped over a bright turning hull ---------------------------------
  const belly = [...keel, [200, 728], ...under.slice(3).reverse()]
  fill(belly, 'rgb(118,118,118)')
  within(belly, () => {
    cloud(16, 5, -0.44, 0.12)
    cloud(3, 1, -0.44, 0.08)
    cloud(0.8, 0.8, 0, 0.07)
    // The outermost turn of the hull glitters with rivets and frost, thickest half way down.
    const crest = points(
      '250,704 330,664 421,617 452,598 480,585 520,558 564,537 596,520 620,505 640,489 672,470 697,457',
    )
    for (let i = 0; i < 1500; i++) {
      const x = 700 - rnd() ** 0.8 * 330,
        far = Math.exp(-(((x - 520) / 34) ** 2)),
        y = read(crest, x)[0] - Math.abs(rnd() + rnd() - 1) * (3.4 + 15 * far) + 0.5
      const l = 0.4 + rnd() * 2
      line(
        [
          [x, y],
          [x - l, y + l * (0.2 + rnd() * 0.8)],
        ],
        0.35 + rnd() * 0.45,
        `rgba(${rnd() > 0.34 ? '255,255,255' : '8,14,24'},${0.2 + rnd() * 0.7})`,
      )
    }
    worn(crest, 1.1, '255,255,255', 0.62, 2)
    worn(points('566,521 542,539 520,556 496,574 480,588'), 1.2, '255,255,255', 0.5, 2)
    for (let i = 0; i < 320; i++) {
      const x = 700 - rnd() * 450,
        y = read(rail, x)[0] + rnd() ** 1.6 * (6 + (700 - x) * 0.07)
      line(
        [
          [x, y],
          [x - rnd() * 1.6, y + 0.4 + rnd() * 1.8],
        ],
        0.4 + rnd() * 0.5,
        `rgba(${rnd() > 0.4 ? '240,244,255' : '6,10,20'},${0.12 + rnd() * 0.5})`,
      )
    }
  })
  worn(keel, 1, '6,6,10', 0.5)
  // Ribs: leaning strokes with a hooked foot or a short return, no two alike, some missing.
  for (let x = 694; x > 262;) {
    const u = (694 - x) / 426,
      y = read(rail, x)[0],
      l = (3 + u * 9.5) * (0.7 + rnd() * 0.6),
      lean = 0.12 + rnd() * 0.5,
      k = 0.25 + rnd() * 0.75,
      foot = [x - l * lean, y + l * 0.9]
    if (rnd() > 0.24) worn([[x + l * lean, y - l * 0.3], foot], 0.8, '244,247,252', k, 1.6)
    const kind = rnd()
    if (kind > 0.62) worn([foot, [foot[0] + l * 0.4, foot[1] - l * 0.12]], 0.8, '244,247,252', k * 0.8, 1.5)
    else if (kind > 0.3)
      worn(
        [
          [x + l * 0.02, y + l * 0.3],
          [x + l * 0.42, y + l * 0.12],
          [x + l * 0.3, y + l * 0.75],
        ],
        0.75,
        '244,247,252',
        k * 0.8,
        1.5,
      )
    if (rnd() > 0.5)
      worn(
        [
          [x + l * 0.6, y - l * 0.3],
          [x + l * 0.2, y - l * 0.1],
        ],
        0.7,
        '232,236,244',
        k * 0.6,
        1.5,
      )
    x -= (3.6 + u * 9.5) * (0.55 + rnd() * 0.95)
  }
  // Nothing may spill past the silhouette.
  g.globalCompositeOperation = 'destination-in'
  fill(hull, '#000')
  g.globalCompositeOperation = 'source-over'
  // The lamp stands clear of the crest.
  fill(points('412.5,45 418,43.6 427.5,47.5 421,55 418.5,54'), 'rgb(240,240,228)')
  line(points('412,44.6 418,54.6'), 1, 'rgba(40,44,46,.8)')
  line(points('418,49.6 420,51.4'), 1.2, 'rgba(120,110,90,.7)')

  // --- Second part of the sheet: joints by direction, then where the steel lies ----------------
  g.setTransform(S, 0, 0, S, (W + EDGE) * S, EDGE * S)
  g.save()
  g.beginPath()
  g.rect(-EDGE, -EDGE, TILES, H)
  g.fillStyle = '#000'
  g.fill()
  g.clip()
  g.globalCompositeOperation = 'lighter'
  const outline = new Set(rim.slice(1).map(([name], i) => [rim[i][0], name].sort().join(' ')))
  const seam = (a, b, from, to, tone) => {
    if (!from || !to || outline.has([a, b].sort().join(' '))) return
    // Joints stop just short of the corners, and few run their whole length.
    const s = 0.05 + rnd() * 0.05,
      e = 0.93 - rnd() * 0.07
    worn(
      [
        [from[0] + (to[0] - from[0]) * s, from[1] + (to[1] - from[1]) * s],
        [from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e],
      ],
      1.25,
      tone,
      0.8 + rnd() * 0.3,
      10,
    )
  }
  for (const at in Q) {
    const [i, j] = at.split(',').map(Number)
    seam('Q' + at, `P${i},${j + 1}`, Q[at], P[[i, j + 1]], '255,0,0')
    seam('Q' + at, `P${i + 1},${j + 1}`, Q[at], P[[i + 1, j + 1]], '0,255,0')
    seam('Q' + at, 'P' + at, P[at], Q[at], '0,0,255')
  }
  g.restore()
  // Red marks steel, green frost, blue the belly; at the video's own scale.
  g.setTransform(1, 0, 0, 1, (W + TILES) * S - 300, 0)
  g.fillStyle = '#000'
  g.fillRect(300, 0, STEEL, c.height)
  g.beginPath()
  g.rect(300, 0, STEEL, c.height)
  g.clip()
  fill(steel, '#f00')
  line(steel, 1.2, '#f00')
  // Beneath them, red the folded skirt and green the cut tiles above it.
  g.setTransform(1, 0, 0, 1, (W + TILES) * S + 10, 800)
  fill(facet, '#f00')
  fill([...rim.slice(0, 21).map(([, p]) => p), ...border.slice(0, 12).reverse()], '#0f0')
  fill(
    points(
      '119,516 134,491.5 157,490 173,464 195,464 208.5,441 229,441 240,412 263,412 263.5,441 247,441 232,459 199,481 162.5,503 124.5,522',
    ),
    '#0f0',
  )
  fill(points('240,393 252,371 278,349 272,372 273,392 266,417 242,417'), '#0f0')
  // The belly and the frost run on past this block, so they are drawn at half size below.
  g.setTransform(0.5, 0, 0, 0.5, (W + TILES) * S - 80, 420)
  fill(frost, '#0f0')
  fill(belly, '#00f')
  return c
}
const rail = keel.slice().reverse()

// The light on the hull, minute by minute: time, then display colours for four heights on the
// tiles, two on the panels, six on the steel (from its foot to its crest), belly and frost.
const light =
  table(`43.3 25 30 41 32 37 45 58 62 71 42 50 66 27 28 35 47 47 50 74 78 74 80 82 78 66 74 74 70 88 88 44 70 80 36 64 84 76 80 80 206 214 226
50 25 30 41 32 37 45 58 62 71 42 50 66 27 28 35 47 47 50 84 84 76 90 90 80 72 78 74 88 104 100 46 73 82 37 66 86 78 82 84 234 238 242
56 21 26 36 32 37 45 58 62 71 42 50 66 27 28 35 47 47 50 92 90 79 100 96 82 77 81 75 106 121 111 48 75 83 38 68 88 80 84 88 252 254 253
60 34 42 54 54 60 73 49 54 68 44 49 68 33 37 43 47 48 51 127 123 111 113 111 100 102 102 97 82 87 92 96 113 114 52 84 105 72 78 84 252 254 253
65 36 44 57 50 57 70 44 49 64 38 43 60 32 36 43 43 44 48 130 128 118 114 114 106 104 106 103 88 95 100 98 115 119 52 84 110 68 76 86 252 254 253
92 46 55 71 38 45 62 32 34 49 22 23 35 30 33 43 31 33 40 138 146 152 112 126 140 110 124 134 112 122 128 106 124 134 50 82 120 56 70 94 252 254 253
108 39 47 63 36 43 60 31 33 48 21 22 34 29 32 42 30 32 39 138 149 158 109 126 143 110 126 138 112 122 128 108 126 137 50 82 124 55 69 96 252 254 253
130 26 33 50 36 44 60 36 38 51 20 21 33 25 28 39 31 33 41 95 112 131 106 119 124 84 107 122 66 94 120 54 82 114 34 64 109 60 83 122 252 254 253
140 16 18 30 26 30 43 36 43 57 24 26 39 19 22 29 31 32 39 66 85 98 38 62 87 28 54 82 25 50 84 25 50 84 24 51 98 74 101 148 226 232 236
160 15 17 28 23 27 40 31 37 51 24 26 38 18 20 28 28 29 37 54 74 92 34 56 82 26 50 80 24 47 82 24 48 84 23 49 98 66 94 144 220 228 236
181 16 18 29 22 26 39 28 33 47 22 24 36 18 20 28 26 28 36 50 70 92 34 55 82 27 49 80 24 47 82 24 48 84 23 49 98 60 90 140 218 226 236`)
// Which joints shine: height, spread and strength for rising (twice), level and steep ones.
const shine = table(`43.3 10 60 .3 400 60 0 330 60 .1 330 110 .5
52 20 60 .35 400 60 0 330 70 .12 320 110 .5
56 30 60 .45 400 60 .02 320 70 .14 305 120 .5
60 60 80 .95 420 50 .1 300 62 1 175 95 .38
65 70 90 .9 420 60 .1 290 66 .8 180 95 .4
92 60 85 .85 420 60 .1 285 60 .4 170 90 .45
108 65 85 .8 420 60 .08 280 50 .22 160 95 .45
120 70 90 .72 400 60 .4 300 66 .75 200 60 .5
130 75 85 .62 385 55 .62 305 68 1 215 52 .6
140 60 60 .02 390 60 .04 330 60 .03 465 62 .62
160 60 70 .1 420 60 .05 250 70 .22 430 80 .5
181 70 80 .2 420 60 .1 200 70 .3 400 90 .45`)
// Sun on the folded skirt: a streak from one point to another, half width, strength, grain;
// then the strength of its second face and of the flash on the steel.
const flash = table(`43.3 128 527 190 547 2.5 .3 .4 0 0
52 129 530 220 558 2.8 .8 .35 0 0
56 129 530 226 560 2.6 1 .35 0 0
60 134 527 200 547 2 .55 .8 0 0
65 136 526 210 548 2 .4 .8 0 0
92 143 523 240 556 3 .7 .8 0 .3
108 147 523 256 561 3.2 .95 .7 0 1
116 144 523 260 560 2.6 1 .4 0 .25
130 140 523 264 559 2 1.25 .12 0 0
136 140 526 268 563 2.2 1 .4 .4 0
140 138 531 272 566 1.6 .5 .7 1 0
150 140 532 272 568 2 .4 .8 .5 0
160 142 533 272 570 2.4 .4 .8 .2 0
181 150 534 266 568 2.4 .4 .8 0 0`)
// A soft patch of sky on the tiles: place, size and colour.
const patch = table(
  '43.3 215 410 60 0 0 0|56 215 405 50 8 8 6|60 128 236 52 24 24 24|65 128 220 60 14 14 14|92 134 84 40 8 6 2|108 134 76 40 10 6 0|130 140 128 44 7 6 0|136 168 250 40 22 18 6|140 172 288 40 46 38 14|150 180 330 44 20 17 8|181 190 360 50 6 6 4',
)

// The cut tiles' brightness, how plain the skirt's reflection is, and the skirt's brightness.
const lean = table(
  '43.3 .8 .65 1.1|56 .82 .6 1.1|60 1 .5 .95|65 .95 .45 .9|92 1.05 0 .95|108 1.05 0 .95|130 1 0 1|140 .75 0 .7|181 .7 0 .75',
)

// From the cut the camera exposes for the sunlit smoke and opens up as the cloud thins: time, then
// what it records of painted values 34, 61, 80, 120, 183, 218 and 250.
const IN = [0, 34, 61, 80, 120, 183, 218, 250, 256]
const stop = table(`43.3 0 0 0 0 0 0 4 4 9 9 10 18 17 23 40 60 100 165 100 145 215
46 0 0 0 0 0 0 4 4 9 9 10 18 17 23 40 60 100 165 100 145 215
47.5 0 0 1 0 0 2 6 8 15 11 13 24 18 25 46 70 118 182 115 160 222
50 11 12 17 13 15 21 22 24 32 40 44 54 70 73 82 125 156 190 162 192 228
53 26 28 38 30 33 43 46 48 55 74 77 84 119 122 127 168 190 212 200 222 240
55 31 34 45 39 41 49 55 57 63 92 94 96 170 172 170 213 217 220 244 248 250
58 34 38 46 44 45 51 62 63 67 108 108 109 185 186 183 218 219 219 250 252 250
61 34 38 46 58 59 63 78 79 81 120 120 120 183 183 183 218 218 218 250 250 250`)
export const stopAt = (v, into) => {
  const row = read(stop, v)
  into.forEach((t, i) => t.fromArray(row, i * 3))
}
export const stops = () => ({ value: Array.from({ length: 7 }, () => new T.Vector3()) })
export const expose = `uniform vec3 knee[7];uniform float shut;
vec3 expose(vec3 c){
 if(shut<=0.)return c;
 const float at[9]=float[9](${IN.map((v) => `${v}.`).join(',')});
 vec3 o[9];o[0]=vec3(0.);for(int i=0;i<7;i++)o[i+1]=knee[i];o[8]=knee[6]+6.;
 vec3 r=vec3(0.);
 for(int i=0;i<3;i++){
  float x=clamp(c[i],0.,255.9);int k=0;
  for(int j=1;j<8;j++)if(x>=at[j])k=j;
  r[i]=mix(o[k][i],o[k+1][i],(x-at[k])/(at[k+1]-at[k]));
 }
 return r;
}
`

// The grade's exact inverse, so the picture ends up with the colours painted here.
export const develop = `uniform vec4 grade;uniform vec3 gain,lift;
vec3 develop(vec3 o,vec2 v){
 o=clamp((o-lift)/gain,0.,1.);
 vec3 b=vec3(.003,.012,.023);
 vec3 c=pow(max((o-b)/(1.-b),0.),vec3(1./grade.y));
 float l=dot(c,vec3(.2126,.7152,.0722));
 c=clamp(l+(c-l)/grade.z,0.,.95);
 vec3 A=2.51-2.43*c,B=.03-.59*c;
 c=(-B+sqrt(B*B+.56*A*c))/(2.*A);
 v-=.5;
 return c/(1.12*grade.x*(1.-grade.w*dot(v,v)));
}
`

const fragment = `precision highp float;
uniform sampler2D map;uniform vec2 sheet,look;uniform vec3 tone[14],joint[4],spot,warm;
uniform vec4 streak;uniform vec4 streakIs;uniform float early,still,gleam,dusk,hinge,calm;uniform vec3 turn;
varying vec2 at;
vec4 sampleAt(vec2 p){return texture2D(map,vec2(p.x,sheet.y-p.y)/sheet,-.7);}
float hash(vec2 p){return fract(sin(dot(floor(p),vec2(12.9898,78.233)))*4375.85);}
vec3 ladder(float y){
 return y<220.?mix(tone[0],tone[1],smoothstep(60.,220.,y)):y<400.?mix(tone[1],tone[2],smoothstep(220.,400.,y)):mix(tone[2],tone[3],smoothstep(400.,540.,y));
}
vec3 ladder0(float y){
 vec3 a=vec3(30.,37.,55.),b=vec3(36.,44.,60.),c=vec3(36.,38.,51.),d=vec3(20.,21.,33.);
 return y<220.?mix(a,b,smoothstep(60.,220.,y)):y<400.?mix(b,c,smoothstep(220.,400.,y)):mix(c,d,smoothstep(400.,540.,y));
}
float bell(float y,vec3 k){float q=(y-k.x)/k.y;return k.z*exp(-q*q);}
float beam(vec2 p,vec2 a,vec2 b,float w){
 vec2 d=b-a;float u=dot(p-a,d)/dot(d,d);
 float across=dot(p-a,vec2(-d.y,d.x))/length(d);
 w*=mix(1.3,.75,clamp(u,0.,1.));
 return exp(-across*across/(w*w))*smoothstep(-.06,.06,u)*smoothstep(1.06,.84,u);
}
${develop}
${expose}
void main(){
 // The tail end sat a few pixels further in while the hull was still cold.
 vec2 p=at;
 float low=max(0.,p.y-220.)/360.;
 p.x+=early*9.*low*low;
 // Beyond the painting's edge the sheet holds the masks.
 if(p.x>${W - EDGE - 1.5})discard;
 vec4 t=sampleAt((p+${EDGE}.)*${S.toFixed(1)});
 if(t.a<.02)discard;
 vec3 c=t.rgb/t.a*255.,raw=c;
 float glow=smoothstep(70.,170.,dot(c,vec3(.33)));
 // Matt panels, and the tiles to the left of the fold.
 float edge=p.y<211.?197.-p.y*.15:p.y<350.?165.+(p.y-211.)*.81:p.y<440.?277.-(p.y-350.)*.14:262.+22.*exp(-pow((p.y-577.)/30.,2.));
 float tiled=smoothstep(2.,-2.,p.x-edge);
 vec3 dull=mix(tone[4]/vec3(25.,28.,39.),tone[5]/vec3(31.,33.,41.),smoothstep(80.,480.,p.y));
 vec3 glaze=ladder(p.y)/ladder0(p.y);
 // Cut tiles by the fold and the folded skirt lean away from the rest, so they answer the light less.
 vec2 cut=p.x<290.?sampleAt(vec2(${((W + TILES) * S + 10).toFixed(1)}+p.x,p.y+800.)).rg:vec2(0.);
 glaze=mix(mix(glaze,vec3(turn.x),cut.g),vec3(turn.z),cut.r);
 dull=mix(dull,vec3(dot(dull,vec3(.33))),smoothstep(45.,90.,c.g)*.7);
 vec3 lit=mix(dull,glaze,tiled);
 c*=mix(lit,vec3(mix(1.,1.22,tiled)),glow);
 // Early on the skirt mirrors one plain stretch of sky, which hides its patchwork.
 c=mix(c,mix(vec3(42.,49.,70.),vec3(72.,82.,106.),smoothstep(505.,560.,p.y))*(.32+.68*raw.g/45.),turn.y*cut.r*tiled*(1.-glow)*smoothstep(740.,600.,p.y));
 if(p.x<290.){
  // Every joint is a dark gap until the light stands square to its lip.
  vec3 k=sampleAt((p+vec2(${W + EDGE}.,${EDGE}.))*${S.toFixed(1)}).rgb;
  float gap=max(k.r,max(k.g,k.b));
  float fade=mix(.85,.42,smoothstep(330.,470.,p.y));
  float some=.6+.6*hash(p/vec2(37.,31.)+3.);
  float near=smoothstep(250.,60.,p.x)*.35+.65;
  vec3 on=vec3(bell(p.y,joint[0])+bell(p.y,joint[1])*smoothstep(130.,40.,p.x),bell(p.y,joint[2]),bell(p.y,joint[3]))*near;
  float bright=dot(k,on)*min(1.,some);
  float haze=.3*smoothstep(330.,430.,p.y)*gap;
  // Later in the flight the joints far out on the left are finer and fainter, their corners catching a little.
  float left=calm*smoothstep(290.,130.,p.x);
  bright*=mix(1.,.5*smoothstep(.2,.9,gap),left);
  if(left>0.){
   vec3 wide=texture2D(map,vec2((p.x+${W + EDGE}.)*${S.toFixed(1)},sheet.y-(p.y+${EDGE}.)*${S.toFixed(1)})/sheet,1.6).rgb;
   c+=vec3(52.,60.,78.)*left*smoothstep(.03,.14,wide.r+wide.g+wide.b-max(wide.r,max(wide.g,wide.b)))*(1.-glow);
  }
  c=mix(c,vec3(3.,4.,11.),clamp(gap*fade*(1.-smoothstep(.1,.4,max(on.r*step(.02,k.r),max(on.g*step(.02,k.g),on.b*step(.02,k.b))))),0.,1.));
  c=mix(c,vec3(222.,228.,240.),clamp(bright*1.15+haze,0.,1.));
  vec2 q=(p-spot.xy)/spot.z;
  c+=warm*exp(-dot(q,q)*1.4)*tiled*(1.-glow);
  // The skirt turns through the sun.
  if(p.y>500.&&p.y<640.){
   float fold=dot(p-vec2(124.,521.),normalize(vec2(-19.,-39.)));
   float inside=smoothstep(1.,-2.,fold)*smoothstep(118.,125.,p.x);
   vec2 grit=p*1.5;
   float n=hash(grit)*.6+hash(grit*.5+9.)*.4;
   float rough=mix(1.,.25+1.5*n*n,streakIs.z);
   float s=beam(p,streak.xy,streak.zw,streakIs.x)*rough+.45*beam(p+vec2(0.,-2.),streak.xy,streak.zw,streakIs.x*2.4)*rough*streakIs.z;
   // Where the streak meets the seam it spreads into the corner.
   vec2 nook=(p-streak.xy-vec2(9.,-4.+early*12.))/vec2(14.,8.);
   s+=streakIs.w>.4?0.:.85*exp(-dot(nook,nook))*(1.-streakIs.z)*(.6+.6*n);
   s+=.16*beam(p+vec2(0.,-9.),streak.xy,streak.zw-vec2(40.,8.),9.)*(.5+n);
   vec2 d=streak.zw-streak.xy;
   float below=dot(p-streak.xy,vec2(-d.y,d.x))/length(d);
   // Low sun: a white bar by the seam, a clean upper edge, and glitter dying away beneath it.
   float bar=dot(p-vec2(129.,522.),vec2(.985,.17)),down=(p.y-522.)/70.;
   float side=smoothstep(5.2,3.4,abs(bar))*smoothstep(0.,.05,down)*mix(1.,.2+1.1*n*n,smoothstep(.3,.6,down))*smoothstep(1.15,.7,down);
   float run=clamp((p.x-138.)/132.,0.,1.);
   side+=smoothstep(-.8,1.,below)*smoothstep(134.,140.,p.x)*smoothstep(274.,270.,p.x)*exp(-max(below,0.)/mix(17.,26.,run))*(.2+1.4*n*n*n)*mix(.75,1.25,run);
   vec2 blob=(p-vec2(257.,569.))/vec2(17.,7.5);
   side+=1.7*exp(-dot(blob,blob))*smoothstep(-1.,1.,below)*smoothstep(275.,271.,p.x);
   side*=streakIs.w;
   vec3 sunlit=vec3(250.,250.,255.);
   c=mix(c,sunlit,clamp((s*streakIs.y+side)*inside,0.,1.));
  }
 }
 const float base=${((W + TILES) * S).toFixed(1)};
 vec2 far=p.x>180.?sampleAt(vec2(base-80.+p.x*.5,p.y*.5+420.)).gb:vec2(0.);
 if(p.x>300.){
  float mirror=p.x<610.&&p.y<370.?sampleAt(vec2(base+p.x-300.,p.y)).r:0.;
  if(mirror>0.){
   // Lines of equal reflection run nearly along the hull.
   float q=292.+(p.x-445.)*.395-p.y+1.6*sin(p.x*.031+p.y*.021);
   vec3 e=mix(tone[6],tone[7],smoothstep(12.,50.,q));
   e=mix(e,tone[8],smoothstep(58.,88.,q));e=mix(e,tone[9],smoothstep(94.,116.,q));
   e=mix(e,tone[10],smoothstep(122.,146.,q));e=mix(e,tone[11],smoothstep(150.,225.,q));
   vec3 metal=raw/128.*e*(1.+.20*smoothstep(530.,590.,p.x));
   metal=mix(metal,vec3(236.,240.,238.),smoothstep(185.,250.,raw.g)*.8);
   float sun=still*exp(-pow((q-114.)/3.4,2.))*smoothstep(405.,416.,p.x)*smoothstep(520.,470.,p.x);
   sun+=still*.35*exp(-pow((q-114.)/11.,2.))*smoothstep(560.,470.,p.x);
   metal=mix(metal,vec3(252.,246.,206.),clamp(sun*.9,0.,1.));
   c=mix(c,metal,mirror);
  }
  c=mix(c,raw/vec3(252.,254.,253.)*tone[13],far.x);
 }
 vec3 ribs=raw/118.*tone[12];
 c=mix(c,mix(ribs,raw,smoothstep(150.,230.,raw.g)*.8),smoothstep(.2,.8,far.y));
 float sheen=max(0.,c.b-c.r-18.)*smoothstep(330.,270.,p.y)*dusk;
 // Two hinge bosses stand proud of the panels near the flap.
 if(hinge>0.){
  for(int i=0;i<2;i++){
   vec2 d=at-(i==0?vec2(236.,258.):vec2(263.,262.));float r=length(d*vec2(1.,.86));
   c*=1.-.45*smoothstep(8.,6.,r);
   c=mix(c,vec3(132.,138.,146.),smoothstep(1.6,.4,abs(r-7.))*(.35-.3*d.y/8.)*t.a);
  }
 }
 c=expose(c)+vec3(1.7,2.2,3.1)*sheen;
 // A panel low on the left stands square to the sun for a few seconds.
 if(gleam>0.){
  // A soft wedge with a bright upper edge, fading downwards, and the dark window beside it.
  float top=at.y-(529.+(at.x-122.)*.31);
  float inside=smoothstep(-3.,3.,top)*smoothstep(72.,20.,top)*smoothstep(-12.,10.,at.x-124.+(at.y-529.)*.2)*smoothstep(12.,-14.,at.x-150.-(at.y-529.)*.72);
  float n=.62+.38*hash(at*1.7)+.34*smoothstep(170.,118.,at.x);
  float edge=smoothstep(5.,.5,abs(top-3.))*smoothstep(116.,128.,at.x)*smoothstep(205.,165.,at.x);
  c=mix(c,vec3(214.,220.,232.),clamp((inside*n*.8+edge*.7)*gleam,0.,1.));
  vec2 w=(at-vec2(200.,578.))/vec2(17.,24.);
  c*=1.-.5*gleam*smoothstep(1.3,.6,length(w));
 }
 gl_FragColor=vec4(develop(c/255.,vec2(at.x/1280.,1.-at.y/720.))*t.a,t.a);
}`

// The uniforms `develop` reads, kept in step with the shot's look and finish.
export function exposure() {
  const u = {
    grade: { value: new T.Vector4(1, 0.47, 1, 0.3) },
    gain: { value: new T.Vector3(1, 1, 1) },
    lift: { value: new T.Vector3() },
  }
  const set = (s) => {
    u.grade.value.fromArray(s.cast.look)
    const end = finishAt(s.v)
    u.gain.value.fromArray(end, 1)
    u.lift.value.fromArray(end, 4)
  }
  return Object.defineProperty(u, 'set', { value: set })
}
// Hangs a card on the hull in front of the aft lens, laid out in the picture's own pixels.
export function pin(root, [x, y, w, h], material) {
  const near = 0.7,
    k = near / (360 / Math.tan((37.5 * Math.PI) / 180))
  material.vertexShader = `varying vec2 at;
void main(){at=vec2(uv.x*${w}.+${x.toFixed(1)},(1.-uv.y)*${h}.+${y.toFixed(1)});gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`
  const card = new T.Mesh(
    new T.PlaneGeometry(w * k, h * k).translate((x + w / 2 - 640) * k, (360 - y - h / 2) * k, -near),
    material,
  )
  card.frustumCulled = false
  // The mount is solved once; from then on the card belongs to the hull, not to the lens.
  const lens = new T.Object3D(),
    ship = new T.Object3D()
  mounted(lens, ship, AFT, 75)
  lens.updateMatrix()
  ship.updateMatrix()
  ship.matrix.invert().multiply(lens.matrix).decompose(card.position, card.quaternion, card.scale)
  root.add(card)
  return card
}

const gleam = table('43.3 0|47.5 0|50 .15|53 .3|55 .75|56 .5|58 .05|60 0|181 0')
export function hullView(root) {
  const c = paint(),
    map = new T.CanvasTexture(c)
  map.anisotropy = 1
  map.premultiplyAlpha = true
  const shared = exposure()
  const some = (n) => ({ value: Array.from({ length: n }, () => new T.Vector3()) })
  const u = {
    map: { value: map },
    sheet: { value: new T.Vector2(c.width, c.height) },
    ...shared,
    tone: some(14),
    joint: some(4),
    streak: { value: new T.Vector4() },
    streakIs: { value: new T.Vector4() },
    spot: { value: new T.Vector3() },
    warm: { value: new T.Vector3() },
    turn: { value: new T.Vector3() },
    early: { value: 0 },
    still: { value: 0 },
    knee: stops(),
    shut: { value: 0 },
    gleam: { value: 0 },
    hinge: { value: 0 },
    dusk: { value: 0 },
    calm: { value: 0 },
  }
  const card = pin(
    root,
    [-EDGE, -EDGE, W, H],
    new T.ShaderMaterial({
      uniforms: u,
      transparent: true,
      premultipliedAlpha: true,
      fragmentShader: fragment,
    }),
  )
  // Drawn after the frost and the booster's hoops, which end behind this skin.
  card.renderOrder = 42
  return (s) => {
    card.visible = s.cast?.kind === 'aft'
    if (!card.visible) return
    const v = s.v,
      now = read(light, v)
    u.tone.value.forEach((t, i) => t.fromArray(now, i * 3))
    const joints = read(shine, v)
    u.joint.value.forEach((t, i) => t.fromArray(joints, i * 3))
    const [x0, y0, x1, y1, wide, power, grain, second, sun] = read(flash, v)
    u.streak.value.set(x0, y0, x1, y1)
    u.streakIs.value.set(wide, power, grain, second)
    u.turn.value.fromArray(read(lean, v))
    u.still.value = sun
    const glow = read(patch, v)
    u.spot.value.fromArray(glow)
    u.warm.value.fromArray(glow, 3)
    u.early.value = v < 92 ? 1 : 0
    u.calm.value = v < 92 ? 0 : 1
    u.shut.value = v < 61 ? 1 : 0
    stopAt(v, u.knee.value)
    u.gleam.value = curve(gleam, v)
    u.hinge.value = v < 66 ? 1 : 0
    u.dusk.value = T.MathUtils.smoothstep(-v, -53, -47.5)
    shared.set(s)
  }
}
