import * as T from 'three'
import { table } from './broadcast'
import { develop, exposure, points, random } from './hullview'
import { read } from './shots'

// The first shot of the programme: the stack on its mount before liftoff. The camera never moves,
// so the stack, its tower and the ground are painted once, in the 1280 by 720 picture and in the
// colours seen there. Frost vapour, the deluge and the ground haze are drawn over them as thin sheets.
const rgb = (r, g, b, a = 1) => `rgba(${r},${g},${b},${a})`
const DARK = rgb(21, 24, 27)
const line = (c, text, w, tone) => {
  c.strokeStyle = tone
  c.lineWidth = w
  c.beginPath()
  points(text).forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
  c.stroke()
}
const shape = (c, text, tone) => {
  c.fillStyle = tone
  c.beginPath()
  points(text).forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
  c.closePath()
  c.fill()
}
const across = (c, x0, x1, stops) => {
  const g = c.createLinearGradient(x0, 0, x1, 0)
  for (const [x, ...tone] of stops) g.addColorStop((x - x0) / (x1 - x0), rgb(...tone))
  return g
}
const downward = (c, y0, y1, stops) => {
  const g = c.createLinearGradient(0, y0, 0, y1)
  for (const [y, ...tone] of stops) g.addColorStop((y - y0) / (y1 - y0), rgb(...tone))
  return g
}

function towerBehind(c) {
  const rnd = random(11)
  // Left column: a sunlit corner post with pipes and cable trays beside it.
  shape(c, '597.6,128 610,128 610,320 599,320', rgb(34, 36, 40))
  line(c, '598.6,150 599.4,320', 2.2, rgb(118, 118, 116))
  line(c, '601.4,166 602,320', 1, rgb(74, 54, 44))
  for (let i = 0; i < 46; i++) {
    const y = 130 + rnd() * 180,
      t = rnd() > 0.6 ? 150 + rnd() * 60 : 50 + rnd() * 40
    line(
      c,
      `${602 + rnd() * 6},${y} ${602 + rnd() * 6},${y + 1 + rnd() * 5}`,
      0.8 + rnd(),
      rgb(t, t * 0.95, t * 0.88, 0.7),
    )
  }
  // Right column: open bracing down to the clamps' level, closed panels below.
  shape(c, '648,120 663.6,120 668.6,592 652,592', rgb(23, 27, 32))
  c.save()
  c.globalCompositeOperation = 'destination-out'
  for (let y = 160; y < 374; y += 11.5) {
    const x = 651 + (y - 160) * 0.014
    c.globalAlpha = 0.5 + rnd() * 0.45
    c.beginPath()
    c.moveTo(x, y + 2)
    c.lineTo(x + 5.6, y + 5 + rnd() * 2)
    c.lineTo(x + 0.4, y + 9.4)
    c.fill()
    c.globalAlpha = 0.25 + rnd() * 0.4
    c.beginPath()
    c.moveTo(x + 7.6, y)
    c.lineTo(x + 7.8, y + 6)
    c.lineTo(x + 3.6, y + 1.4)
    c.fill()
  }
  c.restore()
  for (let i = 0; i < 40; i++) {
    const y = 140 + rnd() * 230,
      x = 651 + rnd() * 8,
      t = rnd() > 0.7 ? 150 + rnd() * 70 : 60 + rnd() * 30
    line(c, `${x},${y} ${x + rnd() * 3 - 1.5},${y + 1 + rnd() * 4}`, 0.7 + rnd() * 0.6, rgb(t, t, t, 0.65))
  }
  shape(c, '653.4,372 662.6,372 664.4,592 655.4,592', downward(c, 372, 592, [[372, 40, 46, 54], [430, 62, 69, 77], [592, 56, 62, 68]])) // prettier-ignore
  line(c, '661.8,130 665.4,592', 2.4, rgb(36, 31, 32))
  line(c, '664.4,130 668,592', 1.4, rgb(84, 86, 88))
  for (const y of [376, 383, 396, 402]) line(c, `658.6,${y} 658.8,${y + 4}`, 1.5, rgb(196, 202, 206))
  // Work platforms, and the fuelling arm behind the vapour on the left.
  shape(c, '664,207 669,208 671,212 669,219 664,220', rgb(18, 20, 24))
  shape(c, '592,212 600,208 609,208 609,219 598,221 593,218', rgb(66, 74, 80))
  line(c, '578,328 578.4,356', 0.8, rgb(34, 42, 50, 0.3))
  line(c, '585,352 591,346 596,353 603,342', 1.2, rgb(34, 42, 54, 0.35))
  line(c, '590,352 604,356', 2, rgb(36, 44, 56, 0.4))
  line(c, '592,326 604,318', 1.2, rgb(52, 58, 64, 0.5))
}

function armsAbove(c) {
  const rnd = random(4)
  // Left arm, seen from below and nearly black.
  shape(c, '586,112 600,122 610,128 610,173 602,166 595,157 589,140', rgb(24, 28, 33))
  line(c, '550,100.4 572,106 588,116 602,126', 7, rgb(25, 28, 32))
  line(c, '551,99 573,103.4 590,113 600,121', 1.1, rgb(82, 88, 92))
  line(c, '550,101 557,132', 2.4, DARK)
  line(c, '557,132 575,141 589,149 598,161 608,171', 2.8, rgb(26, 32, 40))
  line(c, '558,133 554,148.4 577,145', 1.5, DARK)
  line(c, '557,131 572,117 574,141 586,124 593,150', 2.6, rgb(26, 30, 34))
  line(c, '551,104 566,113 584,122 598,134', 5, rgb(27, 30, 35))
  line(c, '562,106 565,132', 1.6, rgb(28, 32, 38))
  line(c, '578,112 580,146', 1.8, rgb(28, 32, 38))
  line(c, '566,136 576,122 584,146', 1.5, rgb(30, 34, 42))
  for (let i = 0; i < 40; i++) {
    const u = rnd(),
      x = 552 + u * 44,
      y = 102 + u * 24 + rnd() * 12
    line(c, `${x},${y} ${x + 1 + rnd() * 2},${y + rnd()}`, 0.8, rgb(70 + rnd() * 50, 84, 86, 0.55))
  }
  line(c, '571.4,123 572.2,137', 1.3, rgb(190, 192, 190))
  line(c, '563,121 570,119', 1.2, rgb(170, 172, 168))
  line(c, '549.6,100.2 549.8,102', 1.6, rgb(236, 238, 236))
  // Right arm: its top rail lies in the sun.
  shape(c, '651,127 664,130 673,131 671,148 663,168 655,172 651,165', rgb(22, 25, 30))
  line(c, '668,134 700,126 728,116', 7, rgb(36, 35, 41))
  line(c, '690,133 692,150 712,128 714,144', 1.5, rgb(38, 38, 44))
  line(c, '661,176 672,166.6 685,154 700,146.6 722,141', 2.4, rgb(30, 32, 38))
  for (const text of [
    '672,136 675,158',
    '681,131 684,152',
    '699,126 701,147',
    '717,115 719,143',
    '729,113 720.4,143',
    '672,136 684,152',
    '684,132 700,147',
    '700,124 718,142',
  ]) {
    line(c, text, 2.3, rgb(40, 40, 45))
    line(c, text, 0.6, rgb(136, 128, 120, 0.8))
  }
  line(c, '718,143 722,156 696,149', 1.6, rgb(34, 36, 44))
  line(c, '680,125 716,111', 3.4, rgb(168, 163, 168))
  line(c, '718,113.4 730,109.8', 3, rgb(160, 156, 160))
  line(c, '681,127 716,113', 0.8, rgb(88, 84, 90))
  for (let i = 0; i < 26; i++) {
    const x = 672 + rnd() * 54,
      y = 134 - (x - 672) * 0.36 + rnd() * 5
    line(c, `${x},${y} ${x + 1 + rnd() * 2},${y}`, 0.9, rgb(130, 122, 118, 0.6))
  }
}

function ship(c) {
  // Forward flaps, edge on, with the sun along their upper rims.
  shape(c, '599.6,109 616,93 613,110 610,126 604,125 599.6,118', rgb(40, 42, 41))
  shape(c, '600,121.4 609,117 609.6,128 603,127', rgb(112, 108, 94))
  line(c, '600,109 616,93.6', 1.3, rgb(176, 180, 178))
  shape(c, '636,79 645,82 654,97 662.4,111 662,114 650,117', rgb(38, 41, 42))
  shape(c, '650,115 662.4,114 662.6,131 651,130', rgb(56, 58, 55))
  const rnd = random(8)
  for (let i = 0; i < 34; i++) {
    const u = rnd(),
      x = 637 + u * 26,
      y = 78 + u * 33 + rnd() * 2.4 - 1.2
    line(c, `${x},${y} ${x + 1},${y - 1 + rnd() * 2}`, 0.8, rgb(168, 172, 172, 0.75))
  }
  // Aft flaps.
  shape(c, '592,251 607,226 610,226 610,281 592,281', rgb(44, 46, 48))
  line(c, '591.9,250 591.9,281', 1.1, rgb(176, 192, 202))
  line(c, '604.6,236 604.6,281', 1.8, rgb(108, 98, 84))
  shape(c, '650,226 656.4,235 667,251 667,280 650,280', rgb(34, 36, 40))
  shape(c, '657.6,238 667,251 667,280 657.6,280', rgb(48, 49, 53))
  // The barrel: matte black tiles, a shade lighter where it turns to the sun.
  c.save()
  c.beginPath()
  c.moveTo(629.4, 76)
  c.bezierCurveTo(623, 83, 610.6, 100, 609, 128)
  c.lineTo(609, 276)
  c.quadraticCurveTo(630, 271, 651, 276)
  c.lineTo(651, 134)
  c.bezierCurveTo(649, 104, 637.4, 83, 631, 76)
  c.closePath()
  c.clip()
  c.fillStyle = across(c, 609, 651, [
    [609, 32, 35, 36],
    [612.5, 52, 55, 56],
    [618, 58, 60, 60],
    [624, 60, 62, 60],
    [631, 42, 44, 43],
    [640, 32, 35, 35],
    [647, 22, 26, 28],
    [651, 24, 28, 31],
  ])
  c.fillRect(600, 70, 60, 210)
  // Darker toward the nose, where it leans away.
  c.fillStyle = downward(c, 76, 280, [
    [76, 20, 24, 28, 0.62],
    [128, 24, 27, 29, 0.42],
    [190, 30, 32, 32, 0.16],
    [280, 90, 92, 92, 0.12],
  ])
  c.fillRect(600, 70, 60, 210)
  for (const [y, a] of [
    [143, 0.2],
    [183, 0.08],
    [247, 0.16],
  ]) {
    c.strokeStyle = rgb(130, 134, 132, a)
    c.lineWidth = 1
    c.beginPath()
    c.moveTo(609, y + 1.6)
    c.quadraticCurveTo(630, y - 1.6, 651, y + 1.6)
    c.stroke()
  }
  c.restore()
  // One long reflection of the sun, bent a little at every barrel section.
  const glint = [
    [112, 619.4, 0.2],
    [118, 619.5, 1.3],
    [132, 619.6, 1.9],
    [142, 619.8, 1.4],
    [147, 619.9, 2.2],
    [166, 620, 2.4],
    [182, 620.2, 1.9],
    [186, 620.1, 2.6],
    [212, 620.2, 2.5],
    [236, 620.3, 2.7],
    [248, 620.4, 3],
    [274, 620.8, 3.1],
  ]
  for (const [grow, tone] of [
    [3.4, rgb(176, 178, 174, 0.22)],
    [1, rgb(246, 247, 242)],
  ]) {
    const side = (s) => glint.map(([y, x, w]) => `${x + (s * (w + grow - 1)) / 2},${y}`)
    shape(c, [...side(-1), ...side(1).reverse()].join(' '), tone)
  }
  line(c, '609.6,234 609.4,281', 1.2, rgb(226, 228, 226))
}

function boosterFront(c) {
  const rnd = random(19)
  const left = (y) => 609 + (y - 285) * 0.006,
    right = (y) => 650.8 + (y - 285) * 0.0195
  // Frosted barrel, warm white in the sun and grey-blue where it turns away.
  shape(c, `${left(280)},278 ${right(280)},278 ${right(600)},600 ${left(600)},600`, '#fff')
  c.save()
  c.globalCompositeOperation = 'source-atop'
  shape(
    c,
    `${left(280)},278 ${right(280)},278 ${right(600)},600 ${left(600)},600`,
    across(c, 609, 657, [
      [609, 222, 219, 214],
      [617, 234, 231, 225],
      [624, 238, 235, 228],
      [629, 234, 231, 223],
      [634, 198, 196, 190],
      [639, 138, 140, 141],
      [644, 92, 101, 109],
      [650, 82, 95, 107],
      [657, 86, 98, 110],
    ]),
  )
  c.restore()
  c.save()
  c.beginPath()
  points(`${left(280)},284 ${right(280)},284 ${right(600)},600 ${left(600)},600`).forEach(([x, y], i) =>
    i ? c.lineTo(x, y) : c.moveTo(x, y),
  )
  c.clip()
  // Lower tank: frost lies thicker and the shaded side is lighter.
  c.fillStyle = downward(c, 386, 600, [
    [386, 214, 214, 212, 0],
    [430, 196, 196, 195, 0.18],
    [600, 204, 203, 201, 0.42],
  ])
  c.fillRect(630, 386, 40, 214)
  // Uneven frost: faint hoops and runs.
  for (let i = 0; i < 90; i++) {
    const y = 300 + rnd() * 290,
      x = 612 + rnd() * 34,
      w = 5 + rnd() * 18,
      t = rnd() > 0.5 ? 255 : 150
    c.strokeStyle = rgb(t, t, t, 0.05 + rnd() * 0.09)
    c.lineWidth = 0.6 + rnd() * 1.6
    c.beginPath()
    c.moveTo(x, y)
    c.quadraticCurveTo(x + w / 2, y - 1, x + w, y + (rnd() - 0.4) * 2)
    c.stroke()
  }
  for (let i = 0; i < 60; i++)
    line(
      c,
      `${611 + rnd() * 42},${300 + rnd() * 80} ${611 + rnd() * 42},${330 + rnd() * 250}`,
      0.8 + rnd() * 2,
      rgb(rnd() > 0.5 ? 255 : 170, 236, 230, 0.03),
    )
  // The joint between the tanks at half height.
  c.lineWidth = 2.4
  c.strokeStyle = rgb(112, 111, 107, 0.85)
  c.beginPath()
  c.moveTo(625, 387.6)
  c.quadraticCurveTo(639, 385.4, 653, 388.6)
  c.stroke()
  c.lineWidth = 1.4
  c.strokeStyle = rgb(150, 148, 143, 0.35)
  c.beginPath()
  c.moveTo(609, 389)
  c.quadraticCurveTo(616, 387.6, 626, 387.4)
  c.stroke()
  c.lineWidth = 1
  c.strokeStyle = rgb(252, 252, 250, 0.6)
  c.beginPath()
  c.moveTo(626, 384.6)
  c.quadraticCurveTo(639, 382.8, 653, 385.6)
  c.stroke()
  // Cable duct down the lower tank.
  line(c, '627.4,391 629.4,592', 1, rgb(250, 249, 244, 0.7))
  line(c, '628.5,391 630.6,592', 1.3, rgb(112, 108, 102, 0.85))
  for (let y = 420; y < 560; y += 9.4) line(c, `627.6,${y} 630.6,${y + 1.4}`, 1.3, rgb(120, 114, 106, 0.6))
  // Shadow the front fin throws down the barrel.
  const fall = c.createLinearGradient(630, 300, 650, 322)
  fall.addColorStop(0, rgb(120, 122, 124, 0.62))
  fall.addColorStop(1, rgb(140, 144, 148, 0))
  shape(c, '624,300 634,299 653,309 653,326', fall)
  c.restore()
  // Lower fin at the right edge.
  shape(c, '648.4,482 651,479.6 655,492 656.4,520 646,520 646.6,504', rgb(222, 220, 214))
  line(c, '648,479.6 651,480 654.6,490', 1.4, rgb(70, 72, 76))
  // Open struts between the stages: white crossed tubes over a dark gap.
  const bow = (x, y) => y + 4 * ((x - 630) / 21) ** 2
  c.fillStyle = rgb(24, 26, 28)
  c.beginPath()
  for (let x = 609.4; x <= 650.6; x += 2) c.lineTo(x, bow(x, 272.6))
  for (let x = 650.6; x >= 609.4; x -= 2) c.lineTo(x, bow(x, 281.4))
  c.fill()
  for (let i = 0; i <= 11; i++) {
    const at = (j) => 630 - 20.4 * Math.cos((Math.PI * j) / 11),
      a = at(i),
      b = at(i + 0.5),
      d = at(i + 1),
      tone = across(c, 609, 651, [
        [609, 206, 206, 202],
        [632, 236, 236, 232],
        [651, 110, 118, 126],
      ])
    if (i < 11) line(c, `${a},${bow(a, 281.6)} ${b},${bow(b, 273.6)} ${d},${bow(d, 281.6)}`, 1.15, tone)
  }
  for (let i = 0; i < 40; i++) {
    const x = 610 + rnd() * 38,
      y = bow(x, 283 + rnd() * 6)
    line(c, `${x},${y} ${x + 0.8},${y + 1 + rnd()}`, 0.8, rgb(90, 92, 92, 0.4))
  }
  // Grid fins: one faces the lens, one stands out on either side.
  c.fillStyle = rgb(20, 22, 20)
  c.beginPath()
  c.moveTo(620.4, 293)
  c.lineTo(633.4, 293)
  c.lineTo(635.8, 295.6)
  c.lineTo(635, 298.8)
  c.lineTo(631, 301.8)
  c.lineTo(627, 301.4)
  c.lineTo(620.4, 299.4)
  c.lineTo(618, 296.6)
  c.fill()
  line(c, '622,295.4 632,295.4', 0.7, rgb(58, 60, 56))
  shape(c, '651,304.4 668,304.6 669.4,307.4 668,311.4 651,311.4', rgb(19, 22, 25))
  line(c, '652,305 667,305.2', 0.7, rgb(70, 78, 84))
  shape(c, '592.6,308 603,303.6 606.4,307 605,313 594,314', rgb(38, 42, 48))
}

function pad(c) {
  const rnd = random(31)
  // Plain: warm brown earth, darkest along the far edge.
  c.fillStyle = downward(c, 672, 722, [
    [672, 58, 53, 46, 0],
    [675, 58, 53, 46],
    [684, 60, 52, 44],
    [700, 74, 64, 52],
    [722, 84, 72, 58],
  ])
  c.fillRect(0, 672, 1280, 50)
  for (let i = 0; i < 420; i++) {
    const u = rnd() ** 1.6,
      y = 677 + u * 43,
      x = rnd() * 1300 - 20,
      w = (8 + rnd() * 60) * (0.4 + u),
      dark = rnd() > 0.42
    line(
      c,
      `${x},${y} ${x + w},${y + (rnd() - 0.5) * 1.4}`,
      0.8 + u * 3 * rnd(),
      dark ? rgb(40, 36, 31, 0.2) : rgb(124, 104, 84, 0.14),
    )
  }
  line(c, '945,681 1165,680 1172,677.6 1280,676', 1, rgb(150, 140, 122, 0.55))
  // Far scrub and sheds on the left, almost lost in the haze.
  for (let i = 0; i < 70; i++) {
    const x = rnd() * 520,
      h = 1 + rnd() * 3
    c.fillStyle = rgb(46, 50, 48, 0.4 + rnd() * 0.3)
    c.fillRect(x, 675.6 - h, 6 + rnd() * 26, h + 1)
  }
  shape(c, '412,667 420,664.6 430,666 430,676 412,676', rgb(42, 45, 46))
  // Storage wall and tanks on the right.
  shape(c, '726,641.6 780,641.4 780,675 726,675', rgb(52, 60, 64))
  shape(c, '780,642.4 878,640.4 878,675 780,675', rgb(64, 62, 57))
  shape(c, '878,640.4 1079,638.6 1080,673.6 880,674.6', rgb(126, 118, 99))
  shape(c, '876,640 882,640 884,674.6 877,674.6', rgb(44, 44, 42))
  for (let i = 0; i < 60; i++) {
    const x = 884 + rnd() * 192
    line(
      c,
      `${x},640 ${x + rnd() * 2},674`,
      1 + rnd() * 5,
      rnd() > 0.5 ? rgb(146, 138, 118, 0.12) : rgb(88, 82, 70, 0.12),
    )
  }
  line(c, '780,642 878,640 1079,638.4', 1, rgb(150, 144, 126, 0.7))
  const tank = (x0, x1, y0, y1, bright, tint = [1, 1, 1]) => {
    const t = (n) => tint.map((k) => n * k)
    c.fillStyle = across(c, x0, x1, [
      [x0, ...t(bright * 0.86)],
      [x0 + (x1 - x0) * 0.35, ...t(bright)],
      [x1, ...t(bright * 0.52)],
    ])
    c.beginPath()
    c.moveTo(x0, y1)
    c.lineTo(x0 - 0.6, y0 + 2)
    c.quadraticCurveTo((x0 + x1) / 2, y0 - 2, x1, y0 + 2)
    c.lineTo(x1 + 0.6, y1)
    c.fill()
  }
  tank(776, 786, 618, 642, 62)
  tank(794, 808, 622, 641.6, 170, [1, 0.98, 0.93])
  line(c, '774,617.6 790,617.6', 1.4, rgb(48, 52, 54))
  c.fillStyle = rgb(96, 96, 90)
  c.beginPath()
  c.ellipse(868, 640, 10, 7.4, 0, Math.PI, 0)
  c.fill()
  tank(932, 937, 613, 639, 150, [0.92, 0.98, 1.05])
  tank(944, 958, 595, 639, 238)
  tank(965, 980, 594, 639, 116, [0.92, 0.98, 1.12])
  tank(1022, 1033, 612, 638.4, 214)
  tank(1041, 1052, 612, 638.4, 238)
  // Low pipework beyond the wall.
  shape(c, '1080,645 1186,648 1180,651 1080,651', rgb(150, 150, 140))
  shape(c, '1082,651 1150,651 1150,655 1082,656', rgb(70, 74, 72))
  shape(c, '1082,659 1120,661 1118,671 1082,672', rgb(158, 154, 138))
  shape(c, '1082,669 1280,668 1280,676 1082,676', rgb(70, 66, 58))
  // The mount: a clad pyramid, its right face in deep shade.
  const face = c.createLinearGradient(513, 0, 700, 0)
  face.addColorStop(0, rgb(100, 91, 74))
  face.addColorStop(0.55, rgb(124, 113, 92))
  face.addColorStop(1, rgb(108, 99, 82))
  shape(c, '512,675 554,602 606,594 646,594 701,675', face)
  shape(c, '645,594 672,592 701,601 731,636 753,675 700,675', rgb(37, 40, 42))
  line(c, '646,594 701,675', 1, rgb(138, 128, 106, 0.55))
  for (let k = 1; k < 9; k++) {
    const y = 594 + k * 9,
      a = 556 - (y - 602) * 0.575,
      b = 646 + (y - 594) * 0.679
    line(c, `${a},${y} ${b},${y}`, 0.7, rgb(78, 70, 56, 0.42))
    for (let x = a + 6 + (k % 2) * 9; x < b; x += 19)
      line(c, `${x},${y - 9} ${x - 1},${y}`, 0.6, rgb(78, 70, 56, 0.3))
  }
  for (let i = 0; i < 70; i++) {
    const y = 604 + rnd() * 68,
      a = 556 - (y - 602) * 0.575,
      b = 646 + (y - 594) * 0.679,
      x = a + rnd() * (b - a)
    line(
      c,
      `${x},${y} ${x + rnd() * 3},${y + 5 + rnd() * 14}`,
      1 + rnd() * 4,
      rgb(rnd() > 0.5 ? 150 : 74, 112, 86, 0.1),
    )
  }
  // Seat of the booster: dark between the legs.
  shape(c, '596,584 662,584 668,600 590,600', rgb(42, 44, 44))
  // Legs that carry the ring.
  shape(c, '586,590 590,580 607,573.4 611,577 600,590 598,626 586,632', rgb(92, 95, 90))
  shape(c, '571,592 575,584 588,575 606,573 590,582 586,592 586,632 571,632', rgb(158, 161, 152))
  line(c, '571.6,592 571.6,632', 0.9, rgb(196, 198, 190))
  shape(c, '641,574 662,574 681,591 673,603 660,596 650,585', rgb(122, 121, 109))
  shape(c, '662,574 666,575 684,592 681,604 673,603 681,591', rgb(62, 64, 62))
  // Low pillars at the foot.
  for (const [x, t] of [
    [531, 136],
    [586, 128],
    [634, 118],
  ]) {
    shape(c, `${x},646 ${x + 13},644 ${x + 13},675 ${x},675`, rgb(t, t, t - 12))
    shape(c, `${x + 13},645 ${x + 19},650 ${x + 19},675 ${x + 13},675`, rgb(48, 47, 42))
  }
}

// Both cards stand at the stack's own distance, so steam passes before and behind them.
const AWAY = 236,
  LENS = 360 / Math.tan((36.75 / 2) * (Math.PI / 180))
function card(root, renderer, u, [x, y, w, h], away, fine, draw) {
  const c = document.createElement('canvas').getContext('2d')
  c.canvas.width = w * fine
  c.canvas.height = h * fine
  c.scale(fine, fine)
  c.translate(-x, -y)
  c.lineCap = c.lineJoin = 'round'
  draw(c)
  const map = new T.CanvasTexture(c.canvas)
  map.anisotropy = 4
  map.premultiplyAlpha = true
  const s = away / LENS
  const o = new T.Mesh(
    new T.PlaneGeometry(w * s, h * s).translate((x + w / 2 - 640) * s, (360 - y - h / 2) * s, -away),
    new T.ShaderMaterial({
      uniforms: { ...u, map: { value: map } },
      transparent: true,
      // The smoke is enlarged along edges in depth: a card must not leave its outline there.
      depthWrite: false,
      premultipliedAlpha: true,
      vertexShader: `varying vec2 at;varying vec2 px;void main(){at=uv;px=vec2(uv.x*${w}.+${x}.,(1.-uv.y)*${h}.+${y}.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 at,px;uniform sampler2D map;
${develop}
void main(){vec4 t=texture2D(map,at);if(t.a<.02)discard;gl_FragColor=vec4(develop(t.rgb/t.a,vec2(px.x/1280.,1.-px.y/720.))*t.a,t.a);}`,
    }),
  )
  o.frustumCulled = false
  root.add(o)
  renderer.initTexture(map)
  return o
}
export function openView(root, renderer) {
  const shared = exposure(),
    g = new T.Group()
  root.add(g)
  const cards = [
    card(g, renderer, shared, [0, 560, 1280, 164], AWAY + 1, 1.5, pad),
    card(g, renderer, shared, [536, 66, 208, 534], AWAY, 4, (c) => {
      towerBehind(c)
      armsAbove(c)
      boosterFront(c)
      ship(c)
    }),
  ]
  // The ground card is drawn last: the booster stands down inside its mount.
  cards[0].renderOrder = 8
  cards[1].renderOrder = 7
  g.visible = true
  renderer.compile(g, new T.PerspectiveCamera(), root)
  g.visible = false
  return (s, cam) => {
    g.visible = !!s
    if (!s) return
    shared.set(s)
    g.position.copy(cam.position)
    g.quaternion.copy(cam.quaternion)
  }
}

// How far the thrown water reaches from the mount, every 15 degrees from 30 below the horizon on the
// right, over the top, to 30 below it on the left. Read from the picture in pixels.
const reach = table(
  '7.8 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0|8 10 16 24 32 40 38 24 12 10 12 26 36 46 40 30 20 8|8.5 20 40 65 92 114 102 62 40 36 44 76 102 128 110 86 56 22|9.5 32 60 84 136 178 146 90 64 58 80 114 140 166 160 128 100 40|11.4 100 140 170 246 256 206 126 86 80 98 122 164 238 254 236 210 110|13.2 200 290 318 326 284 222 150 106 94 108 134 192 300 352 368 360 300|14.5 260 380 404 366 288 204 146 112 98 112 156 204 312 402 428 424 380|15 250 390 420 370 270 190 140 110 98 112 160 212 326 424 446 444 400|15.5 250 400 420 360 262 186 138 108 96 110 152 202 306 430 470 466 420|16 230 380 430 380 300 240 190 110 92 104 132 176 262 420 510 510 460|17 200 330 380 350 280 220 170 100 90 100 120 160 240 400 530 540 500|18.2 200 330 380 350 280 220 170 100 90 100 120 160 240 400 540 560 520',
)
// time, softness of the edge, brightness left and right, sunlit rim, glow in the right wing, mount showing through
const wash = table(
  '7.8 .12 206 200 .5 0 0|8.5 .13 204 200 .6 0 .1|9.5 .15 200 196 .55 .1 .35|11.4 .15 180 192 .45 .2 .8|13.2 .15 164 190 .45 .3 1|14.5 .16 160 190 .40 1 1|15 .17 164 236 .36 .35 .75|15.5 .19 158 180 .25 0 .55|16 .22 158 170 .12 0 .3|18.2 .26 160 170 0 0 .2',
)
// time, height of the two jets, their strength, the dark veil they leave
const jets = table(
  '4.6 0 0 0|5.2 120 .6 .2|6 196 .95 .62|6.8 190 .8 .75|7.6 176 .3 .82|8.5 160 0 .85|9.5 120 0 .72|11.6 60 0 0',
)
// time, frost vapour, ground haze by the mount, firelight in the haze, fire on the dust to the right
const airs = table(
  '0 1 .35 0 0|6 1 .4 0 0|8 1 .45 0 0|9.5 1 .6 0 0|13.2 .95 1 0 0|14.6 .95 1 0 0|15 .95 1 .45 0|15.5 .85 1 1 .1|16 .78 .9 .8 .25|17 .6 .8 .62 1|18.2 .5 .8 .62 1',
)
// The left mist as a painted mound: how high its crest stands at x 200, 260 … 680, then its left edge,
// how soft it is, how dense, and how much spray flies off it.
const mound = table(
  '12.2 570 530 506 490 486 498 526 565 600 334 0 .96 .5|13.2 540 515 492 476 474 488 516 556 600 306 0 .96 .6|14 530 500 484 476 474 482 508 548 600 280 0 .96 .8|14.5 530 505 487 477 474 478 488 536 596 262 .05 .96 .9|15 552 516 490 476 470 468 474 520 580 226 .12 .94 1|15.5 562 514 484 474 472 474 480 508 570 212 .32 .92 1|16 590 524 490 478 476 480 488 512 566 206 .46 .9 .5|17 612 558 526 522 528 526 510 520 566 200 .72 .88 .2|18.2 622 576 544 536 540 534 512 524 570 196 .8 .84 .1',
)
// The outer edge of the vapour on the booster, from the joint at the top down to the smoke.
const cling = table(
  '12.2 592 570 580 566 570 572 560 540 520 505|13.2 592 567 580 565 570 574 562 540 518 505|15 592 569 586 560 555 572 566 550 530 510|16 592 569 590 584 553 570 572 566 552 536|17 592 586 580 572 560 555 576 577 572 556|18.2 592 588 582 574 566 556 572 576 572 556',
)
export const openMist = `
varying vec2 uv0;
uniform float now,side;uniform float rim[17];uniform float wash[6];uniform vec3 jet;uniform vec4 airs;uniform float crest[13],skirt[10];
${develop}
const vec2 FROM=vec2(632.,612.);
const float MEAN=.49;
float cloudy(vec2 p,float z){return texture(field,vec3(p,z)).r*.6+texture(field,vec3(p*2.3+.37,z*1.6)).r*.4;}
// The left edge of the frost vapour, from the hot-stage ring to the mount.
float edgeAt(float y){
 const float xs[10]=float[10](604.,586.,566.,556.,552.,546.,528.,524.,552.,596.);
 // Once the tanks are nearly full it clings closer.
 const float zs[10]=float[10](590.,577.,588.,562.,581.,572.,560.,542.,536.,580.);
 float t=clamp((y-280.)/34.,0.,8.99);int i=int(t);float f=fract(t);f=f*f*(3.-2.*f);
 return mix(mix(xs[i],xs[i+1],f),mix(zs[i],zs[i+1],f),smoothstep(9.5,12.8,now));
}
// Packed balls: how far a point lies inside the nearest one, zero on average.
float knob(vec3 q){float v=texture(puffs,q).r;return .67-sqrt(max(0.,1.-v*v));}
float crestAt(float x){
 float t=clamp((x-200.)/60.,0.,7.999);int i=int(t);float f=fract(t);
 float a0=crest[max(0,i-1)],a1=crest[i],a2=crest[i+1],a3=crest[min(8,i+2)];
 return a1+.5*f*(a2-a0+f*(2.*a0-5.*a1+4.*a2-a3+f*(3.*(a1-a2)+a3-a0)));
}
float skirtAt(float y){
 float t=clamp((y-285.)/28.5,0.,8.999);int i=int(t);float f=fract(t);
 float a0=skirt[max(0,i-1)],a1=skirt[i],a2=skirt[i+1],a3=skirt[min(9,i+2)];
 return a1+.5*f*(a2-a0+f*(2.*a0-5.*a1+4.*a2-a3+f*(3.*(a1-a2)+a3-a0)));
}
void add(inout vec4 o,vec3 c,float a){o.rgb=c*a+o.rgb*(1.-a);o.a=a+o.a*(1.-a);}
// Water and dust thrown out to the left: a rounded mound with a frayed, sunlit crest and spray falling
// outward; once the engines run, a low veil that thins toward its top.
void leftMound(vec2 p,inout vec4 o,float shown){
 float soft=crest[10],late=smoothstep(14.4,15.4,now);
 vec2 out2=p-vec2(480.,720.);float r=length(out2),turn=atan(out2.x,-out2.y);
 vec2 w=p+vec2(now*9.,now*7.);
 vec2 bend=texture(field,vec3(w*.0021,now*.02)).rg-MEAN;
 float a=texture(field,vec3(w*.0027+bend*.10,now*.03)).r-MEAN,b=texture(field,vec3(w*.0072+bend*.16+.3,now*.05)).r-MEAN;
 float big=knob(vec3(w*.0085+bend*.4,now*.05)),small=knob(vec3(w*.024+bend*.6,.4+now*.09));
 // Threads of spray run outward from the mount.
 float thread=texture(field,vec3(turn*.62,r*.0005-now*.05,.3+now*.03)).r-MEAN,fine=texture(field,vec3(turn*1.7+r*.0006,r*.0008-now*.08,.8)).r-MEAN;
 float fray=mix(big*13.+small*8.+fine*6.+b*16.,b*46.+a*60.,soft);
 float below=p.y-crestAt(p.x)+fray+a*22.;
 float lean=(p.y-600.)/100.,within=(p.x-crest[9]-lean*lean*24.)*.9+a*54.+big*11.+fine*22.;
 float k=clamp(.5+.5*(within-below)/110.,0.,1.),d=mix(within,below,k)-78.*k*(1.-k);
 float body=smoothstep(mix(-9.,-34.,soft),mix(13.,78.,soft),d);
 float veil=smoothstep(-64.,4.,d+thread*46.+fine*22.);
 float spray=veil*veil*(.55+thread*.9+fine*.5)*crest[12]*smoothstep(690.,570.,p.y)*smoothstep(540.,360.,p.x+a*90.);
 // It gives way to the vapour and the white bank on the right.
 float right=mix(1.-smoothstep(604.,664.,p.x),1.-smoothstep(606.,712.,p.x+a*130.+b*60.),late);
 float foot=smoothstep(540.,670.,p.y);
 float cover=max(mix(body*crest[11],body*.995,smoothstep(20.,mix(30.,150.,soft),d))*mix(1.,.975,foot*late),clamp(spray,0.,.62))*right*smoothstep(700.,674.,p.y+a*20.)*shown;
 if(cover<.004)return;
 float curtain=texture(field,vec3(p.x*.0052+a*.3,p.y*.0016-now*.03,.6)).r-MEAN;
 float tone=mix(172.,144.,smoothstep(20.,190.,d))*(1.+a*.30+b*.08+curtain*.045);
 float rim=exp(-max(d,0.)*mix(.085,.03,soft))*smoothstep(-14.,2.,d);
 tone+=rim*mix(20.+(small*62.+big*30.)*smoothstep(0.,50.,within-below),14.,soft)*smoothstep(-.1,.5,1.-soft*.6);
 // Later its thin top takes on the white of the bank behind.
 tone+=smoothstep(16.2,17.,now)*26.*exp(-max(d,0.)/38.);
 // Toward the ground it is thick with dust, and darker.
 tone*=1.-.17*late*smoothstep(505.,605.,p.y);
 vec3 c=vec3(tone)*mix(vec3(1.),mix(vec3(1.035,.995,.978),vec3(1.05,.985,.945),foot),late);
 // The legs of the mount stand dark behind it.
 vec2 m=(p-vec2(566.+a*60.,668.))/vec2(82.,74.);
 c=mix(c,vec3(96.,87.,76.),exp(-pow(dot(m,m),1.5))*mix(.62,.40,late));
 vec2 g=(p-vec2(494.+a*60.,630.+b*40.))/vec2(46.,40.);
 c=mix(c,vec3(212.,136.,92.),airs.z*exp(-dot(g,g))*.62);
 add(o,min(c,vec3(246.)),cover);
}
float b2(vec2 w){return texture(field,vec3(w*.0140+.6,now*.08)).r-MEAN;}
// Vapour that clings to the cold skin like a cloth.
void clingWrap(vec2 p,inout vec4 o,float shown){
 vec2 w=p+vec2(now*9.,-now*17.);
 vec2 bend=texture(field,vec3(w*.0050,now*.05)).rg-MEAN;
 float a=texture(field,vec3(w*.0052+bend*.12,now*.05)).r-MEAN;
 float big=knob(vec3(w*.0150+bend*.5,now*.07)),small=knob(vec3(w*.036+bend*.8,.3+now*.1));
 float high=smoothstep(368.,340.,p.y);
 float in2=p.x-skirtAt(p.y)+4.+a*30.+big*11.+small*5.;
 float body=smoothstep(-9.,19.,in2);
 // Up at the joint it is torn, and the arm behind shows through.
 body*=mix(1.,smoothstep(-.16,.20,a+big*.35+.10+.012*max(0.,p.x-592.))*.90,high);
 float limit=mix(640.,622.,high)+a*26.+big*6.;
 body*=1.-smoothstep(limit-32.,limit+6.,p.x);
 body*=smoothstep(280.,300.,p.y+a*30.);
 // Shreds that curl away from the edge.
 float shred=smoothstep(-30.,-4.,in2)*smoothstep(16.,0.,in2)*smoothstep(.06,.20,a*.7+b2(w)*.6)*.45;
 vec2 q=vec2(w.x*.80+w.y*.60,w.y*.80-w.x*.60);
 float fold=texture(field,vec3(q.x*.0050,q.y*.0170,now*.04)+vec3(bend*.10,0.)).r-MEAN,crease=texture(field,vec3(q.x*.0110,q.y*.034,.5+now*.06)+vec3(bend*.2,0.)).r-MEAN;
 float tone=mix(166.,217.,smoothstep(0.,46.,in2+big*12.))*(1.+fold*.19+crease*.08+big*.05);
 tone*=mix(1.,.86,high);
 add(o,min(vec3(tone)*vec3(1.008,.998,.985),vec3(247.)),max(body,shred*(1.-body))*shown*smoothstep(600.,570.,p.y));
}
void main(){
 vec2 p=vec2((uv0.x-.5)*size.x/size.y*720.+640.,(1.-uv0.y)*720.);
 vec4 o=vec4(0.);
 vec2 d=p-FROM;float r=length(d),deg=degrees(atan(-d.y,d.x));if(deg<-90.)deg+=360.;
 float painted=smoothstep(12.2,13.,now);
 if(side<.5){
  // Haze and drifting vapour along the ground on the right.
  if(p.y>600.){
   float n=cloudy(vec2(p.x*.0016-now*.005,p.y*.0044),now*.006);
   float band=smoothstep(636.,660.,p.y+(n-.5)*34.)*smoothstep(684.,672.,p.y);
   add(o,vec3(166.,167.,168.),band*smoothstep(1080.,1200.,p.x+(n-.5)*160.)*.86);
   add(o,vec3(122.,124.,124.),band*smoothstep(960.,1080.,p.x)*smoothstep(1160.,1060.,p.x)*.25*n*2.);
   float low=smoothstep(628.,676.,p.y+(n-.5)*40.)*smoothstep(690.,676.,p.y);
   add(o,vec3(128.,124.,120.),low*exp(-pow((p.x-640.)/330.,4.))*(.18+airs.y*.55));
  }
  // The old mist to the right still glows above the first smoke.
  float dome=smoothstep(14.5,14.9,now)*(1.-smoothstep(15.25,15.8,now));
  if(dome>0.&&abs(p.x-835.)<300.&&p.y>380.){
   float n=cloudy(p*.0026,.2+now*.02)-MEAN,g=texture(field,vec3(p.x*.0042,p.y*.0026-now*.018,.7)).r-MEAN;
   vec2 e=(p-vec2(835.,524.))/vec2(196.,104.);
   float up=1.-length(e)+n*.5+g*.22;
   add(o,mix(vec3(214.,214.,215.),vec3(250.,249.,246.),smoothstep(.0,.42,up)),smoothstep(-.10,.36,up)*.95*dome);
  }
  // Two water jets of the plate test, and the dark veil that falls after them.
  if(jet.z+jet.y>.01&&abs(p.x-900.)<120.&&p.y>400.){
   float n=texture(field,vec3(p.x*.008,p.y*.0022+now*.17,now*.02)).r-.5,m=texture(field,vec3(p.x*.022,p.y*.0052+now*.30,.3)).r-.5;
   float x=p.x+n*16.;
   float veil=exp(-pow((x-886.)/(27.+3.*max(0.,now-8.)),2.))*smoothstep(430.,500.,p.y+n*70.)*smoothstep(655.,600.,p.y);
   add(o,vec3(74.,82.,92.),veil*jet.z*.70);
   for(int i=0;i<2;i++){
    float at=i==0?911.:927.,top=640.-jet.x*(i==0?1.:.965),u=(p.y-top)/max(20.,640.-top);
    if(u<0.)continue;
    float wide=3.+22.*pow(u,.55);
    float body=smoothstep(1.,.25,abs(p.x-at-(i==0?-2.:5.)*u+n*13.*sqrt(u)+m*7.*u)/wide)*smoothstep(1.05,.55,u);
    add(o,mix(vec3(196.,194.,197.),vec3(152.,148.,152.),u)*(1.+m*.5),body*jet.y*clamp(.88+m*.9-.22*u,0.,1.));
   }
  }
  // Vapour that pours off the frosted tanks and is carried away to the left.
  if(painted<1.&&p.y>262.&&p.y<628.&&p.x>430.&&p.x<664.){
   float h=smoothstep(280.,560.,p.y);
   vec2 w=p+vec2(now*12.,-now*20.);
   vec2 bend=vec2(texture(field,vec3(w*.0019,now*.018)).r,texture(field,vec3(w*.0019+.4,now*.018)).r)-.5;
   w+=bend*52.;
   float a=texture(field,vec3(w*.0023,now*.022)).r,b=texture(field,vec3(w*.0058+.3,now*.035)).r,c=texture(field,vec3(w*.0145+.6,now*.05)).r;
   float n=a*.52+b*.30+c*.18-MEAN,l=texture(field,vec3((w+vec2(-11.,-12.))*.0023,now*.022)).r*.55+texture(field,vec3((w+vec2(-6.,-7.))*.0058+.3,now*.035)).r*.45-(a*.55+b*.45);
   float e=edgeAt(p.y)+9.*sin(now*.55+p.y*.021)*h+(1.-airs.x)*24.;
   float high=smoothstep(372.,346.,p.y);
   float torn2=texture(field,vec3(w*.0115+.2,now*.045)).r-MEAN,inner=(p.x-e)/34.;
   float body=smoothstep(-.3,mix(1.9,1.1,smoothstep(0.,2.,inner)),inner+n*mix(5.4,6.5,high)+torn2*2.2+high*.4+.95*smoothstep(9.5,12.8,now))*airs.x*mix(1.,.85,high);
   // Beyond the raceway the skin is bare except at the very foot.
   float foot=smoothstep(505.,560.,p.y+n*60.);
   body*=smoothstep(0.,1.,(mix(mix(630.,618.,high),655.,foot)-p.x)/mix(20.,12.,foot)+n*3.4)*smoothstep(278.,304.,p.y+n*40.)*smoothstep(624.,584.,p.y);
   // Shreds that have come loose and drift off.
   float torn=smoothstep(.05,.20,n-.005*max(0.,e-p.x)+.02)*smoothstep(0.,14.,e-p.x+20.)*.5*airs.x*smoothstep(292.,330.,p.y)*smoothstep(590.,540.,p.y);
   float sunny=smoothstep(e-6.,e+58.,p.x);
   vec3 tone=mix(vec3(172.,170.,174.),vec3(230.,226.,219.),sunny*mix(1.,.62,high))*(1.+l*.85+n*.25);
   tone=mix(tone,tone*vec3(.90,.89,.89),foot*(1.-sunny));
   add(o,min(tone,vec3(247.)),max(body,torn*(1.-body))*(1.-painted));
  }
  if(painted>0.&&p.y>270.&&p.y<602.&&p.x>470.&&p.x<670.)clingWrap(p,o,painted);
 }
 // The deluge: water and steam thrown out of the trench to both sides.
 if(now>7.8&&r<560.&&p.y<700.){
  float t=clamp((deg+30.)/15.,0.,15.999);int i=int(t);float f=fract(t);
  float a0=rim[max(0,i-1)],a1=rim[i],a2=rim[i+1],a3=rim[min(16,i+2)];
  float R=max(4.,a1+.5*f*(a2-a0+f*(2.*a0-5.*a1+4.*a2-a3+f*(3.*(a1-a2)+a3-a0))));
  float s=r/R,grow=max(60.,rim[12]);
  // Eddies grow and travel outward with the front they belong to.
  vec2 w=d/grow,k=d/max(r,1.),z=d/grow*1.05+vec2(0.,now*.02);
  float a=texture(field,vec3(w*.17,now*.028)).r,b=texture(field,vec3(w*.42+.21,now*.045)).r,c=texture(field,vec3(z,now*.05)).r;
  float ray=texture(field,vec3(k*.42,s*.10-now*.03)).r*.55+texture(field,vec3(k*1.05+.3,s*.16-now*.05)).r*.45-MEAN;
  float late=smoothstep(10.,13.5,now);
  float n=a*.5+b*.32+c*.18-MEAN;
  // Fine fringe: threads of water flung out and falling back.
  float thread=texture(field,vec3(k*.62,s*.16-now*.03)).r-MEAN,grain=texture(field,vec3(p.x*.0042,p.y*.0024-now*.022,.2+now*.012)).r-MEAN;
  float x=1.-s+n*mix(.62,.30,late)+ray*mix(.95,.12,late)+(thread*.13+grain*.05)*late;
  float torn=smoothstep(14.4,15.8,now),left=1.-smoothstep(604.-24.*torn,664.+14.*torn,p.x+torn*(n*110.-(p.y-600.)*.30));
  float body=smoothstep(0.,wash[0],x);
  float dust=(.44+ray*1.1)*late*smoothstep(-.20,.10,x+thread*.22);
  float cover=max(body,dust);
  // The far bank swallows the right wing, and the left one thins toward its top.
  cover*=1.-smoothstep(15.,15.7,now)*.75*smoothstep(655.,705.,p.x+55.*smoothstep(15.6,16.1,now));
  // The flung tips are spray, and the sky shows through them.
  cover*=1.-(1.-late)*smoothstep(.50,1.05,s)*clamp(.66-ray*2.4-(c-MEAN)*1.8,0.,.94);
  cover*=smoothstep(700.,676.,p.y)*smoothstep(560.,470.,r);
  float relief=(texture(field,vec3(w*.42+vec2(-.022,-.030)+.21,now*.045)).r-b)*.9+(texture(field,vec3(z+vec2(-.024,-.032),now*.05)).r-c)*.7;
  // Falling curtains: faint, broad and upright.
  float drop=texture(field,vec3(p.x*.0030+now*.004,p.y*.0004-now*.012,.6)).r-.5;
  float tone=mix(wash[2],wash[1],left);
  tone*=1.+relief*mix(.62,.13,late)+drop*.16*late+n*mix(.24,.16,late)+grain*.06*late;
  tone+=wash[3]*62.*smoothstep(.62,.98,s+n*.3)*smoothstep(1.25,.95,s)*smoothstep(30.,-120.,d.y);
  // The crown is in the sun; low down and toward the pad the mist is steeped in dust.
  tone*=mix(1.,mix(1.11,.80,smoothstep(470.,690.,p.y-abs(p.x-612.)*.30+60.)),late);
  // Early on the undersides are in their own shade.
  tone*=mix(mix(.70,1.,smoothstep(20.,-60.,d.y)),1.,late);
  vec3 col=tone*mix(vec3(1.012,1.,.985),vec3(1.,1.,.998),late);
  col*=mix(vec3(1.),vec3(1.025,.985,.975),left*smoothstep(14.4,15.4,now));
  col=mix(col,vec3(252.,250.,240.),wash[4]*exp(-dot((p-vec2(700.,566.))*vec2(.0125,.0135),(p-vec2(700.,566.))*vec2(.0125,.0135)))*.92);
  // The mount and its shadow darken the heart of it.
  vec2 h=(p-vec2(612.,650.)-vec2(0.,(n)*50.))/vec2(84.,78.);
  float cave=wash[5]*exp(-pow(dot(h,h),1.35));
  col=mix(col,vec3(70.,63.,54.),cave*.62);
  // Engines light the dust from inside.
  vec2 g1=(p-vec2(506.+n*70.,668.))/vec2(46.,30.+n*50.),g2=(p-vec2(672.,628.+n*60.))/vec2(30.,46.);
  col=mix(col,vec3(214.,126.,78.),clamp(airs.z*exp(-dot(g1,g1))*.34+airs.z*exp(-dot(g2,g2))*.22*(1.-smoothstep(15.6,16.4,now)),0.,1.));
  col=mix(col,col*vec3(1.05,.97,.91),airs.z*left*.7*smoothstep(260.,20.,length(p-vec2(560.,640.))));
  float mine=side<.5?1.-left*max(step(14.305,now),painted):left*(1.-painted);
  if(side>.5)cover*=mix(1.,smoothstep(470.,540.,p.y+n*90.),smoothstep(15.2,15.8,now));
  cover=1.-pow(max(1.-cover,1e-5),mine);
  add(o,min(col,vec3(252.)),cover);
 }
 if(painted>0.&&(side>.5||now<14.305)&&p.x<760.&&p.y>380.&&p.y<704.)leftMound(p,o,painted);
 // Low dust rolls out along the ground under the left bank.
 float roll=smoothstep(16.2,17.1,now);
 if(side>.5&&roll>0.&&p.x<330.&&p.y>570.){
  float n=cloudy(vec2(p.x*.0030+now*.02,p.y*.0040),.6+now*.02)-MEAN;
  float a=smoothstep(606.,650.,p.y+n*70.)*smoothstep(700.,684.,p.y)*smoothstep(320.,210.,p.x+n*60.);
  add(o,vec3(176.,167.,158.)*(1.+n*.35),a*.97*roll);
 }
 // Dust kicked up along the ground hides the foot of the banks.
 float skirts=smoothstep(15.1,16.,now);
 if(side>.5&&skirts>0.&&p.y>590.){
  float n=cloudy(vec2(p.x*.0034-now*.012,p.y*.0062),.2+now*.03)-MEAN,m=texture(field,vec3(p.x*.011,p.y*.016-now*.05,.7)).r-MEAN;
float from=mix(250.,-60.,smoothstep(15.2,17.,now));
  float a=smoothstep(640.,690.,p.y+n*120.+m*34.)*smoothstep(702.,676.,p.y+n*50.+m*20.)*smoothstep(from-40.,from+110.,p.x+n*160.);
  add(o,vec3(158.,146.,131.)*(1.+n*.5+m*.3),a*.62*skirts);
 }
 // A tongue of fire escapes at the foot of the mount.
 float lick=smoothstep(15.2,15.4,now)*(1.-smoothstep(16.2,16.7,now));
 if(side>.5&&lick>0.&&abs(p.x-676.)<70.&&p.y>570.){
  float n=texture(field,vec3(p.x*.004,p.y*.004+now*.35,now*.12)).r-MEAN,m=texture(field,vec3(p*.010+vec2(0.,now*.7),.4)).r-MEAN;
  float u=clamp((p.y-592.)/74.,0.,1.),off=p.x-(650.+44.*u)-n*12.-m*5.;
  float a=smoothstep(1.,.15,abs(off)/(4.+26.*u*(1.2-u)+m*16.))*smoothstep(0.,.18,u+m*.3)*smoothstep(1.,.80,u);
  add(o,vec3(226.,150.,104.),exp(-dot(vec2(off,p.y-640.)/vec2(34.,42.),vec2(off,p.y-640.)/vec2(34.,42.)))*.45*lick);
  add(o,mix(vec3(240.,140.,60.),vec3(255.,206.,128.),smoothstep(.4,1.,a)),a*.85*lick);
 }
 // Raw dust shows through the bank on the right, lit by the fire below it.
 if(side>.5&&airs.w>.01){
  float n=cloudy(p*.0032,.4+now*.01)-MEAN,m=texture(field,vec3(p*.013,now*.03)).r-MEAN;
  float haze=smoothstep(-.1,1.,1.-length((p-vec2(1150.,570.))/vec2(330.,150.))+n*1.6),floor2=smoothstep(684.,672.,p.y);
  add(o,vec3(222.,208.,192.),haze*.55*airs.w*floor2);
  // Hollows between the lobes glow from within: soft below, cut off above by the lobes in front.
  vec2 q=p+vec2(n,m)*vec2(34.,26.)+m*vec2(5.,-7.);
  // Knobs of the lobes in front, scalloped.
  vec2 k=q+(texture(field,vec3(p*.026,.3+now*.02)).rg-MEAN)*11.;
  float hole=1.-length(mat2(.94,.34,-.34,.94)*(q-vec2(1034.,450.))/vec2(60.,36.));
  float bite=min(length((k-vec2(1078.,488.))/vec2(1.25,1.))-27.,length(k-vec2(996.,492.))-19.);
  float glow1=smoothstep(-.10,.34,hole)*smoothstep(-2.,5.,bite);
  float top=(q.y-566.+(q.x-1090.)*.07),low=smoothstep(-20.,4.,top)*smoothstep(28.,6.,top)*smoothstep(950.,985.,q.x)*smoothstep(1240.,1170.,q.x);
  float bite2=min(length((k-vec2(1010.,592.))/vec2(1.5,1.))-20.,min(length((k-vec2(1098.,598.))/vec2(1.9,1.))-20.,length((k-vec2(1186.,592.))/vec2(1.5,1.))-19.));
  low*=smoothstep(-2.,6.,bite2);
  vec2 g3=(q-vec2(244.,434.))/vec2(25.,12.);
  add(o,vec3(208.,184.,142.),exp(-dot(g3,g3))*.5*airs.w);
  add(o,vec3(182.,142.,112.)*(1.+n*.35+.10*clamp((446.-q.y)/30.,-1.,1.)),glow1*.90*airs.w);
  add(o,mix(vec3(194.,156.,126.),vec3(214.,140.,96.),smoothstep(1070.,960.,q.x+n*60.))*(1.+n*.3),low*mix(.80,.84,smoothstep(1100.,970.,q.x))*airs.w*floor2);
 }
 if(o.a<.003)discard;
 gl_FragColor=vec4(develop(o.rgb/o.a/255.,uv0)*o.a,o.a);
}`
export function openUniforms(extra) {
  const shared = exposure()
  const u = {
    ...shared,
    ...extra,
    now: { value: 0 },
    side: { value: 0 },
    rim: { value: new Array(17).fill(0) },
    wash: { value: new Array(6).fill(0) },
    jet: { value: new T.Vector3() },
    airs: { value: new T.Vector4() },
    crest: { value: new Array(13).fill(0) },
    skirt: { value: new Array(10).fill(0) },
  }
  return Object.defineProperty(u, 'set', {
    value(s) {
      shared.set(s)
      u.now.value = s.v
      u.rim.value = read(reach, s.v)
      u.wash.value = read(wash, s.v)
      u.jet.value.fromArray(read(jets, s.v))
      u.crest.value = read(mound, s.v)
      u.skirt.value = read(cling, s.v)
      u.airs.value.fromArray(read(airs, s.v))
    },
  })
}
