import * as T from 'three'

// The tidal flats around the pad. Outlines were measured in the programme's own pictures and
// are laid back on the ground through each camera's pose.
const R = Math.PI / 180,
  N = 2048
export const SPAN = [-1100, -900, 3000]
// The liftoff-day country beyond the first few hundred metres, out to what the climb sees.
export const WIDE = [-200, -1500, 6400]
const tower = {
    pos: [-19.4, 145.8, -8.4],
    yaw: 24.9,
    pitch: -32.7,
    roll: 3.6,
    fov: 59.3,
  },
  launch = view([-281.7, 459.2, -115], [-0.192044, -0.782225, -0.262059, 0.531571], 32.35),
  pad = view([308.41, 97.54, -23.7], [-0.008843, 0.737214, 0.009651, 0.675532], 40.1),
  arms = view([-36.3, 133.2, -142.4], [0.000962, 0.994923, 0.009551, -0.100183], 40.1),
  // Five seconds on, turned to keep the lagoon's islands where the picture has them.
  climb = view([-281.7, 459.2, -115], [-0.113457, -0.812225, -0.168654, 0.546786], 32.35),
  close = view([-46.4, 147, -145.5], [0.009759, 0.988268, 0.071707, -0.134497], 40.1),
  coast = view([-281.7, 459.2, -115], [0.030718, -0.828801, 0.045716, 0.556826], 32.35),
  perch = view([-225.69, 84.78, -239.58], [-0.01168, 0.927329, -0.028984, -0.372941], 39.6)

// A camera given by its quaternion, as the programme holds it.
function view(pos, quat, fov) {
  const q = new T.Quaternion(...quat),
    k = 360 / Math.tan((fov / 2) * R),
    v = new T.Vector3()
  return {
    pos,
    at: (x, y) =>
      v
        .set((x - 640) / k, (360 - y) / k, -1)
        .applyQuaternion(q)
        .toArray(),
  }
}
// Rows of the matrix that turns a pixel of the 1280 by 720 frame into a ground position.
export function lay({ pos, yaw, pitch, roll, fov }) {
  const k = 360 / Math.tan((fov / 2) * R),
    p = pitch * R,
    w = yaw * R
  const c = Math.cos(roll * R),
    s = Math.sin(roll * R)
  const f = [Math.cos(p) * Math.cos(w), Math.sin(p), Math.cos(p) * Math.sin(w)],
    r = [-Math.sin(w), 0, Math.cos(w)],
    u = [-Math.sin(p) * Math.cos(w), Math.cos(p), -Math.sin(p) * Math.sin(w)]
  const X = r.map((e, i) => (e * c + u[i] * s) / k),
    Y = r.map((e, i) => (-e * s + u[i] * c) / k)
  const at = (x, y) => f.map((e, i) => e + X[i] * (x - 640) + Y[i] * (360 - y))
  return { at, pos }
}
const smoothPath = (g, pts, closed) => {
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  g.beginPath()
  if (closed) {
    g.moveTo(...mid(pts.at(-1), pts[0]))
    pts.forEach((p, i) => g.quadraticCurveTo(...p, ...mid(p, pts[(i + 1) % pts.length])))
  } else {
    g.moveTo(...pts[0])
    for (let i = 1; i < pts.length - 1; i++) g.quadraticCurveTo(...pts[i], ...mid(pts[i], pts[i + 1]))
    g.lineTo(...pts.at(-1))
  }
}
const pairs = (text) =>
  text
    .trim()
    .split(/\s+/)
    .map((p) => p.split(',').map(Number))

// The painting runs in a worker where there is one, which has no document to ask for a canvas.
function paper(width, height) {
  if (typeof document === 'undefined') return new OffscreenCanvas(width, height)
  return Object.assign(document.createElement('canvas'), { width, height })
}
function canvas(size = N) {
  return paper(size, size).getContext('2d', { willReadFrequently: true })
}
// Points are pixels of the 1280 by 720 frame, or of an enlargement by z cut from x0, y0.
function pen(g, cam, span = SPAN, [x0, y0, z] = [0, 0, 1]) {
  const { at, pos } = cam.at ? cam : lay(cam),
    k = g.canvas.width / span[2]
  const put = ([x, y]) => {
    const d = at(x0 + x / z, y0 + y / z),
      t = Math.min(-pos[1] / Math.min(d[1], -0.0005), span[2] * 1.8)
    return [(pos[0] + d[0] * t - span[0]) * k, (pos[2] + d[2] * t - span[1]) * k]
  }
  return {
    put,
    // A track of even width in metres on the ground.
    track(text, wide, color) {
      smoothPath(g, pairs(text).map(put), false)
      g.strokeStyle = color
      g.lineWidth = wide * k
      g.lineCap = 'round'
      g.stroke()
    },
    area(text, color) {
      smoothPath(g, pairs(text).map(put), true)
      g.fillStyle = color
      g.fill()
    },
    // A band given as x,y with a width in picture pixels, wider where it lies closer.
    band(text, wide, color) {
      const a = pairs(text)
      const up = a.map(([x, y]) => put([x, y - wide / 2])),
        down = a.map(([x, y]) => put([x, y + wide / 2]))
      smoothPath(g, [...up, ...down.reverse()], true)
      g.fillStyle = color
      g.fill()
    },
    blob([x, y, rx, ry], color, seed = 0) {
      const pts = []
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * 2 * Math.PI,
          j = 1 + 0.16 * Math.sin(i * 2.4 + x + seed) + 0.1 * Math.sin(i * 5.1 + y)
        pts.push(put([x + Math.cos(a) * rx * j, y + Math.sin(a) * ry * j]))
      }
      smoothPath(g, pts, true)
      g.fillStyle = color
      g.fill()
    },
  }
}
// Red is open water, green is scrub, blue runs from brown soil (0) over grey mud (half)
// and tan (three quarters) to pale sand (1). Roads are drawn on a second sheet.
const MUD = '#000080',
  SAND = '#0000e8',
  PALE = '#0000c4',
  TAN = '#0000b4',
  BEACH = '#0000a0',
  SOIL = '#000040',
  BUSH = '#00ff40',
  MARSH = '#007858',
  ROUGH = '#0048a8',
  DAMP = '#004868',
  WATER = '#ff0070',
  POOL = '#ff8070'

function sheet() {
  const g = canvas(),
    road = canvas()
  g.fillStyle = MUD
  g.fillRect(0, 0, N, N)
  road.fillStyle = '#000'
  road.fillRect(0, 0, N, N)
  return { g, road }
}
// Half the size each way, every four points averaged.
export function halved({ data, width, height }) {
  const w = width / 2,
    h = height / 2,
    out = new Uint8Array(w * h * 4),
    row = width * 4
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      for (let k = 0; k < 4; k++) {
        const i = 2 * y * row + 8 * x + k
        out[(y * w + x) * 4 + k] = (data[i] + data[i + 4] + data[i + row] + data[i + row + 4] + 2) >> 2
      }
  return { data: out, width: w, height: h }
}
// The sheets ride in one array, ground in red, green and blue and the road in alpha. Each is painted
// when its turn comes and its canvases are let go, so that they are never all there at once.
function stack(makers, half) {
  const M = half ? N / 2 : N,
    data = new Uint8Array(M * M * 4 * makers.length)
  makers.forEach((make, n) => {
    const { g, road } = make(),
      own = g.getImageData(0, 0, N, N),
      r = road.getImageData(0, 0, N, N).data
    for (let i = 0; i < r.length; i += 4) own.data[i + 3] = r[i]
    for (const c of [g.canvas, road.canvas]) c.width = c.height = 1
    data.set(half ? halved(own).data : own.data, M * M * 4 * n)
  })
  return filtered(new T.DataArrayTexture(data, M, M, makers.length))
}
export function filtered(t) {
  t.minFilter = T.LinearMipmapLinearFilter
  t.magFilter = T.LinearFilter
  t.generateMipmaps = true
  t.anisotropy = 8
  t.needsUpdate = true
  return t
}

// The long meanders that read below the haze as the climb tips over, in thirds of a picture pixel.
const MEANDERS = [
  ['1140,564 1176,504 1206,480 1263,462 1290,444 1263,432 1344,420 1440,396 1476,366 1410,342', 14],
  ['1716,462 1752,453 1812,438 1947,429 2133,432 2253,441 2427,447 2460,468 2376,483 2220,486', 13],
  ['1398,537 1641,507 1887,501 2070,516 2280,546 2460,534', 9],
  ['1152,375 1275,363 1398,369 1530,390 1641,387 1770,360 1920,366', 10],
  ['1830,300 2010,276 2220,291 2370,327 2610,318 2865,336', 8],
  ['1200,264 1410,282 1590,258 1830,240 2040,249', 6],
]

// Three seconds after that the camera has tipped up and the country runs on for kilometres:
// a winding chain of islands and channels, the shore scrub, and a lagoon with an oval island.
function beyond() {
  const s = sheet()
  s.g.fillStyle = '#000090'
  s.g.fillRect(0, 0, N, N)
  // Past two kilometres it is mostly saltmarsh, seen three seconds later again, with the meanders in it.
  const low = pen(s.g, coast, WIDE, [320, 440, 3])
  low.area('900,310 2880,300 2880,600 2100,585 1500,555 900,570', MARSH)
  for (const [t, w] of MEANDERS) low.band(t, w * 1.3, WATER)
  for (const [t, w] of [
    ['1110,600 1185,564 1296,546 1335,510 1284,489 1350,468 1485,471 1590,486 1740,516 1920,534', 13],
    ['1530,579 1740,564 1920,582 2160,570 2310,594 2490,582 2730,603', 9],
    ['2070,516 2160,483 2340,474 2580,489 2880,474', 10],
    ['960,414 1044,396 1110,408 1176,387', 7],
    ['2490,540 2640,522 2760,540 2880,528', 14],
  ])
    low.band(t, w * 1.3, WATER)
  for (const t of [
    '1140,468 1188,456 1224,471 1176,486',
    '1620,414 1755,402 1830,417 1680,432',
    '2070,450 2220,438 2295,456 2130,468',
    '1380,564 1440,552 1476,570 1416,582',
    '1860,456 1965,447 2010,465 1905,477',
    '2720,396 2610,381 2730,402 2520,414',
    '870,510 990,498 1050,519 930,534',
  ])
    low.area(t, WATER)
  const at = (x0, y0) => pen(s.g, climb, WIDE, [x0, y0, 3])
  const each = (p, list, color) => list.forEach((t) => p.area(t, color))
  // Upper left: the breakers' beach and the dark spit of scrub behind it.
  let p = at(100, 0)
  p.area(
    '720,0 600,100 500,180 400,260 300,340 200,420 80,510 200,640 330,700 420,640 500,540 620,460 700,390 760,380 700,330 800,290 900,290 1000,270 1100,255 1200,230 1300,200 1390,170 1380,120 1300,0',
    BUSH,
  )
  p.band('735,0 615,104 515,186 415,266 315,346 215,428 95,515', 9, SAND)
  each(
    p,
    [
      '460,820 600,765 800,750 930,760 1030,810 1030,870 960,900 500,900',
      '690,380 720,375 755,385 730,410 690,405',
      '1480,200 1560,185 1620,200 1560,220 1500,215',
      '1640,300 1700,290 1760,300 1700,310',
      '1580,330 1680,325 1720,345 1620,350',
      '1700,360 1800,345 1860,360 1860,380 1720,385',
      '1780,150 1860,145 1860,200 1800,195',
      '1500,20 1580,10 1660,40 1600,60',
    ],
    BUSH,
  )
  p.area('1400,245 1500,232 1540,240 1430,268 1400,262', WATER)
  // The thick chain between them, closer in.
  p = pen(s.g, climb, WIDE, [440, 40, 5])
  each(
    p,
    [
      '540,300 620,280 700,270 800,250 880,270 870,300 980,300 960,340 880,350 860,390 900,420 870,470 880,500 940,520 900,560 780,600 880,640 900,700 700,710 560,700 440,690 370,650 390,610 440,600 380,570 400,530 480,500 500,450 560,440 490,410 480,380 530,350',
      '90,790 180,745 300,740 390,760 460,740 600,715 640,745 760,765 780,800 680,830 580,830 500,855 420,850 360,830 250,845 150,830',
      '660,975 700,935 800,915 900,920 950,960 930,1010 820,1025 700,1010 650,1000',
      '620,1230 660,1140 760,1095 900,1075 960,1100 960,1320 560,1320',
      '1000,540 1080,520 1180,545 1200,580 1120,600 1040,590',
      '940,360 1000,345 1080,355 1090,375 1000,385 950,378',
      '1055,290 1120,282 1230,295 1220,320 1150,325 1070,310',
      '1100,245 1190,240 1195,255 1110,260',
      '1155,420 1210,395 1300,385 1400,370 1500,345 1600,335 1700,355 1620,385 1540,405 1420,425 1300,420 1260,440 1180,445',
      '1240,60 1330,50 1450,55 1500,75 1570,60 1560,90 1480,100 1420,140 1300,145 1265,125 1320,100 1250,85',
      '1500,590 1580,575 1600,600 1720,605 1800,590 1870,640 1800,660 1850,680 1760,700 1700,680 1780,650 1700,630 1600,625 1520,610',
      '1100,800 1200,830 1280,860 1340,880 1420,875 1500,885 1400,910 1300,900 1200,920 1100,900',
      '1120,990 1250,960 1350,975 1480,955 1600,950 1700,965 1700,1000 1560,1030 1500,1020 1420,1060 1350,1040 1250,1030 1120,1040',
      '1100,1070 1340,1050 1370,1120 1300,1160 1330,1200 1200,1240 1100,1300',
      '1700,1070 1800,1040 1920,1030 1920,1160 1800,1175 1740,1140 1620,1150 1580,1110 1700,1100',
      '1400,1150 1500,1130 1590,1140 1540,1185 1420,1180',
      '1640,860 1780,850 1920,840 1920,900 1800,905 1700,890 1640,885',
      '-20,1140 20,1150 20,1250 -20,1260',
    ],
    BUSH,
  )
  each(
    p,
    [
      '620,225 700,200 790,210 760,235 680,240 640,240',
      '1150,690 1300,660 1420,640 1560,615 1660,620 1600,670 1480,700 1350,730 1250,750 1180,770 1150,745',
      '1150,940 1250,920 1400,915 1560,900 1600,915 1500,945 1350,955 1200,975 1150,975',
    ],
    WATER,
  )
  // Upper right: the lagoon, the oval island in its pale rim, the long spit.
  p = at(660, 0)
  p.area(
    '300,-60 2000,-60 2000,290 1600,262 1400,215 1200,180 1000,175 800,170 700,140 500,135 350,115 300,80',
    WATER,
  )
  p.area('1440,110 1560,55 1700,35 1900,30 1900,240 1700,215 1540,170 1460,140', SAND)
  p.area('1505,108 1580,68 1700,50 1900,45 1900,200 1700,178 1560,148', BUSH)
  each(
    p,
    [
      '80,155 180,150 300,170 400,185 520,180 600,165 720,160 745,168 660,190 520,200 420,195 300,190 200,205 100,205',
      '1128,212 1180,215 1185,228 1140,226',
      '100,345 200,330 300,322 360,330 280,360 150,375 100,370',
      '-20,350 90,350 80,385 30,380',
      '-20,440 60,450 60,478 -20,480',
      '670,505 730,500 760,520 730,540 690,535',
      '845,485 920,490 985,510 975,525 900,512',
      '1040,568 1100,552 1050,540 1080,522 1130,525 1220,545 1200,575 1150,590 1060,585',
      '1205,512 1260,510 1300,525 1240,530',
      '1255,540 1300,545 1300,560 1260,558',
      '1290,680 1340,678 1365,695 1330,705 1295,700',
      '1100,625 1140,622 1145,637 1110,638',
      '300,480 420,475 470,505 440,540 380,548 330,540 400,505 360,500',
      '-20,640 100,640 200,660 300,660 330,635 480,625 500,650 420,675 300,690 200,700 -20,700',
      '370,760 440,730 520,728 590,750 600,775 520,785 470,800 400,800 300,800 300,780',
      '610,815 700,800 800,810 900,800 975,835 930,860 850,860 800,870 750,880 700,850 640,840',
      '1000,870 1100,865 1160,900 960,900',
      '1350,870 1420,865 1490,880 1495,900 1370,900',
    ],
    BUSH,
  )
  p.area('-20,540 100,510 300,500 360,520 200,560 40,590 -20,590', WATER)
  each(
    p,
    ['1300,330 1500,380 1760,440 1860,500 1700,470 1450,400', '1500,520 1600,500 1620,580 1550,640 1500,600'],
    PALE,
  )
  // Lower middle: the thick of the chain, with the olive water running across it.
  p = at(150, 270)
  each(
    p,
    [
      '320,-20 880,-20 860,70 760,130 700,200 600,300 540,280 520,200 500,100 400,60',
      '910,180 1000,120 1100,90 1250,60 1260,-20 1430,-20 1430,240 1380,270 1250,300 1100,310 1000,260 920,220',
      '660,350 760,310 900,300 1000,270 1100,300 1130,360 1100,420 1000,440 900,470 800,490 780,440 700,420',
      '1110,340 1240,330 1340,350 1370,390 1320,420 1200,420 1100,430 1000,470 1000,440 1100,390',
      '990,440 1100,400 1250,420 1330,400 1300,470 1200,480 1050,480',
      '1040,500 1200,480 1400,450 1430,470 1430,560 1300,600 1150,600 1070,590 1100,540',
      '960,690 1100,640 1300,630 1320,660 1250,720 1150,750 1000,750 940,730',
      '690,800 850,750 950,770 1100,800 1200,830 1220,920 690,920',
      '1550,340 1600,320 1700,330 1730,370 1680,405 1580,400',
      '1800,400 1900,390 1940,390 1940,460 1830,460 1800,430',
      '1660,680 1760,660 1940,670 1940,780 1800,780 1700,740',
      '1550,590 1700,590 1730,610 1600,650 1550,640',
      '1680,230 1800,225 1810,260 1700,265',
      '1830,240 1940,250 1940,290 1850,280',
      '1560,-20 1940,-20 1940,60 1780,40 1640,60',
      '1600,90 1700,130 1750,180 1660,200 1590,130',
    ],
    BUSH,
  )
  p.area('1100,505 1400,455 1940,462 1940,558 1700,588 1500,558 1300,560 1100,595', POOL)
  p.area('960,752 1100,748 1300,760 1400,780 1380,800 1200,800 1050,780', POOL)
  // Lower right: scattered islands, the long channel and its thread of a creek.
  p = at(640, 270)
  each(
    p,
    [
      '700,-20 1000,-20 1030,30 960,40 900,60 820,70 720,40',
      '750,90 800,80 830,100 780,108',
      '790,140 860,130 900,150 940,130 1000,150 1050,190 1100,200 1170,240 1150,260 1050,260 970,240 930,190 850,190 800,180',
      '1000,80 1120,55 1200,90 1270,110 1260,135 1150,125 1050,110',
      '1090,140 1180,170 1260,175 1250,200 1150,190',
      '1280,170 1320,110 1400,90 1420,60 1500,60 1550,90 1565,130 1540,155 1460,160 1470,190 1430,215 1380,230 1300,215 1290,190',
      '1365,325 1420,312 1465,325 1460,350 1400,352',
      '1500,300 1550,295 1585,315 1550,330 1510,325',
      '95,330 180,320 240,345 265,385 220,405 130,400 95,370',
      '210,230 290,225 345,245 330,268 260,268 205,255',
      '355,245 440,250 480,270 540,275 550,300 500,305 450,290 380,270',
      '200,280 270,278 275,300 205,305',
      '410,140 490,135 550,155 510,180 440,175',
      '-20,-20 150,-20 200,40 100,80 -20,70',
      '100,110 220,130 285,170 250,195 150,190 100,195',
      '250,80 350,90 400,120 300,120',
      '-20,460 200,450 340,440 330,400 400,385 450,400 480,440 560,425 660,425 780,430 870,445 880,480 950,495 1100,505 1200,520 1260,530 1240,545 1270,570 1260,590 1200,575 1150,560 1100,575 1000,575 900,540 820,520 700,545 620,548 660,510 780,500 700,470 600,455 400,465 -20,470',
      '200,590 350,555 500,545 660,550 670,570 560,575 400,575 200,600',
      '180,690 230,665 350,670 480,690 545,720 540,770 520,800 400,790 300,775 220,740',
      '520,625 570,620 625,655 600,700 540,690 520,660',
      '1200,615 1260,610 1285,640 1240,650 1205,640',
      '-20,600 200,600 260,610 200,650 80,660 -20,660',
      '780,920 800,870 860,855 900,870 900,920',
      '-20,810 150,810 210,850 100,870 -20,860',
    ],
    BUSH,
  )
  p.area('-20,466 400,466 600,460 720,470 800,495 700,505 620,535 500,545 200,590 -20,590', WATER)
  p.area('880,500 1000,530 1150,530 1120,545 1000,545 900,520', WATER)
  p.band(
    '1260,575 1310,595 1350,610 1400,640 1440,665 1500,680 1600,695 1670,705 1690,688 1750,695 1850,695 1940,690',
    3,
    BUSH,
  )
  p.area('1320,890 1460,825 1560,840 1580,860 1500,890', DAMP)
  p.area('1560,-20 1940,-20 1940,920 1800,900 1900,700 1800,600 1650,500 1620,350 1580,200', PALE)
  return s
}

// The same morning from the tower-side camera that watched the booster home: layered banks and bright
// water right of the pad. Its road canvas is not road but the mask of where this view is to be believed.
// The country from the far perch at the first catch, as two cards: before and after the lens is
// taken round at 418.65. Each card is read through a wide lens at its stand (perchViews), and every
// mark is traced in the picture's own pixels and laid on the ground through the lens of that moment.
const PERCH = [
  { pos: [-225.69, 100, -239.58], yaw: 42 },
  { pos: [-11.04, 145, -313.48], yaw: 90 },
]
function wideLens({ pos, yaw }) {
  const cam = new T.PerspectiveCamera(46, 2, 1, 1e5)
  cam.position.set(...pos)
  cam.lookAt(new T.Vector3(Math.cos(yaw * R), Math.tan(-18 * R), Math.sin(yaw * R)).add(cam.position))
  cam.updateMatrixWorld()
  return cam
}
export const perchViews = () =>
  PERCH.map((p) => {
    const cam = wideLens(p)
    return cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse)
  })

function perchMap() {
  const s = sheet(),
    g = s.g,
    spot = new T.Vector3()
  let own = 4211
  const die = () => (own = (own * 16807) % 2147483647) / 2147483647
  // A moment's lens: where it stood and how it was turned.
  const moment = (pos, quat) => {
    const cam = new T.PerspectiveCamera(39.6, 16 / 9, 1, 1e5)
    cam.position.set(...pos)
    cam.quaternion.set(...quat)
    cam.updateMatrixWorld()
    return cam
  }
  const lens = [
    moment([-225.69, 83, -239.58], [-0.0096, 0.9328, -0.025, -0.3593]),
    moment([-11.04, 141, -313.48], [-0.0016, 0.9976, 0.0634, 0.0263]),
  ]
  const views = perchViews()
  views.forEach((card, k) => {
    const cam = wideLens(PERCH[k])
    // A point on the ground, in card pixels.
    const onCard = (p) => {
      spot.copy(p).applyMatrix4(card)
      return [(spot.x + 1) * 1024, (1 - spot.y) * 512 + k * 1024]
    }
    const lay = (x, y) => {
      spot
        .set(x / 640 - 1, 1 - y / 360, 0.5)
        .unproject(lens[k])
        .sub(lens[k].position)
        .normalize()
      const far = spot.y < -0.004 ? (1 - lens[k].position.y) / spot.y : 24000
      return onCard(spot.multiplyScalar(far).add(lens[k].position))
    }
    const patch = (p, color, soft = 1.5, thick) =>
      soften(
        g,
        soft,
        () => {
          g.fillStyle = g.strokeStyle = color
          g.lineWidth = thick
          g.lineCap = g.lineJoin = 'round'
          smoothPath(g, p, !thick)
          if (thick) g.stroke()
          else g.fill()
        },
        false,
      )
    // Traced in the picture: a patch, or with a width a line that thick in picture pixels.
    const mark = (text, color, soft, wide) => {
      const p = pairs(text),
        [x, y] = p[p.length >> 1]
      patch(
        p.map(([a, b]) => lay(a, b)),
        color,
        soft,
        wide && Math.max(0.8, Math.abs(lay(x, y + wide)[1] - lay(x, y)[1])),
      )
    }
    g.save()
    g.beginPath()
    g.rect(0, k * 1024, 2048, 1024)
    g.clip()
    // Tones by distance: a dark near bank, brown flats, then blue air.
    const down = g.createLinearGradient(0, k * 1024, 0, k * 1024 + 1024)
    for (const [dep, color] of [
      [-4.6, 'rgb(128,140,152)'],
      [0.3, 'rgb(112,124,136)'],
      [2, 'rgb(84,90,90)'],
      [5, 'rgb(76,74,62)'],
      [11, 'rgb(66,60,46)'],
      [20, 'rgb(50,45,34)'],
      [41, 'rgb(34,31,24)'],
    ]) {
      // The card's middle column: rows fall evenly in the tangent of the angle off its axis.
      const v = Math.tan((dep - 18) * R) / Math.tan(23 * R)
      down.addColorStop(Math.min(1, Math.max(0, 0.5 + v / 2)), color)
    }
    g.fillStyle = down
    g.fillRect(0, k * 1024, 2048, 1024)
    // The country all round, laid in metres: blotches of scrub and mud, and long runs of water.
    const reach = (from, to) => {
      const a = (PERCH[k].yaw + (die() - 0.5) * 100) * R,
        d = from * (to / from) ** die()
      return [PERCH[k].pos[0] + Math.cos(a) * d, PERCH[k].pos[2] + Math.sin(a) * d]
    }
    const lie = (x, z, along, long, thick, color, soft = 1.2) => {
      const c = Math.cos(along * R),
        n = Math.sin(along * R),
        pts = []
      for (let i = 0; i <= 8; i++) {
        const u = (i / 8 - 0.5) * long,
          w = (Math.sin((i / 8) * Math.PI) * 0.7 + 0.3) * thick * (0.6 + die() * 0.7)
        pts.push([x + c * u - n * w, z + n * u + c * w])
      }
      for (let i = 8; i >= 0; i--) {
        const u = (i / 8 - 0.5) * long,
          w = (Math.sin((i / 8) * Math.PI) * 0.7 + 0.3) * thick * (0.6 + die() * 0.7)
        pts.push([x + c * u + n * w, z + n * u - c * w])
      }
      patch(
        pts.map(([a, b]) => onCard(spot.set(a, 1, b))),
        color,
        soft,
      )
    }
    for (let i = 0; i < 900; i++) {
      const [x, z] = reach(90, 3500),
        size = 4 + die() ** 2 * 30 + Math.hypot(x, z) * 0.012,
        kind = die()
      lie(
        x,
        z,
        die() * 180,
        size * (1.5 + die() * 3),
        size * 0.35,
        kind < 0.42
          ? 'rgba(34,36,26,.6)'
          : kind < 0.72
            ? 'rgba(104,94,74,.5)'
            : kind < 0.93
              ? 'rgba(54,58,40,.55)'
              : 'rgba(128,120,102,.5)',
      )
    }
    // Canals and sloughs run side by side across the flats.
    for (let i = 0; i < 46; i++) {
      const [x, z] = reach(800, 4000),
        far = Math.hypot(x - PERCH[k].pos[0], z - PERCH[k].pos[2]),
        along = 112 + (die() - 0.5) * 16,
        long = 90 + die() * far * 0.45,
        thick = 2 + die() * die() * far * 0.012
      for (let j = 0, n = 1 + Math.floor(die() * 3); j < n; j++)
        lie(x + j * thick * 7, z + j * thick * 3, along, long, thick * 0.7, 'rgba(92,106,122,.55)', 2)
    }
    // Small pools and threads of standing water all over the flats.
    for (let i = 0; i < 260; i++) {
      const [x, z] = reach(120, 2600),
        size = 3 + die() ** 2 * 26 + Math.hypot(x, z) * 0.008
      lie(
        x,
        z,
        112 + (die() - 0.5) * 70,
        size * (1 + die() * 4),
        size * (0.08 + die() * 0.2),
        'rgba(112,126,142,.75)',
        0.8,
      )
    }
    if (!k) {
      // The lit water to the right of the tower, and the slack water out toward the horizon.
      mark(
        '690,470 730,458 700,452 800,440 860,447 930,428 1010,433 1130,420 1300,414 1320,456 1240,452 1180,470 1110,468 1070,496 1010,488 960,516 900,500 830,512 850,494 765,490',
        'rgb(86,102,120)',
        4,
      )
      mark('760,478 860,470 960,452 1080,446 1180,458 1060,478 940,494 840,500', 'rgb(104,118,136)', 8)
      for (const [t, w] of [
        ['600,424 760,420 900,416 1080,412 1320,408', 7],
        ['-40,440 90,436 200,444 320,440 460,446', 9],
        ['40,424 200,420 330,424', 5],
        ['780,404 900,400 1060,403', 4],
      ])
        mark(t, 'rgba(118,134,150,.75)', 2, w * 0.7)
      // The long tongue of dark land beyond the water, and dark shores at the left.
      mark('1000,548 1060,508 1150,490 1240,462 1330,452 1330,570 1220,545 1100,535', 'rgb(46,44,32)', 1.5)
      mark(
        '-60,458 70,462 160,450 230,463 340,470 280,474 260,486 170,478 80,482 30,494 -60,492',
        'rgba(44,44,34,.75)',
        2,
      )
      // Silver canals side by side at the right, and a long pond at the left.
      for (const [t, w] of [
        ['1085,548 1150,526 1220,505 1300,482', 7],
        ['1120,566 1200,538 1320,505', 9],
        ['1190,584 1260,560 1330,545', 6],
        ['1050,536 1120,512 1190,492', 3],
      ])
        mark(t, 'rgba(128,142,158,.9)', 1.5, w)
      mark('45,546 80,534 150,526 230,520 288,524 240,534 160,540 90,548', 'rgb(112,126,142)', 1)
      mark('300,560 380,552 450,556', 'rgb(104,116,130)', 0.8, 4)
      // Pale flats under the steam, with gutters winding through them.
      mark('640,480 760,500 880,510 960,530 900,570 780,585 660,570 610,520', 'rgb(128,118,98)', 6)
      mark('600,560 700,545 800,560 860,600 780,640 660,640', 'rgb(112,102,82)', 8)
      for (const t of [
        '640,505 700,515 730,535 800,540 860,560',
        '700,495 760,520 840,525 920,515',
        '620,540 680,560 700,590 780,600',
      ])
        mark(t, 'rgb(128,138,148)', 0.8, 5)
    } else {
      // The lagoon that swings toward the sun, its dark island bars, and the hooked channel.
      mark(
        '-60,335 100,326 250,322 350,316 470,318 520,345 470,372 380,392 300,388 250,370 270,345 240,336 150,342 60,352 -60,366',
        'rgb(124,138,152)',
        3,
      )
      mark('300,334 360,318 450,322 470,352 420,378 340,376 320,356', 'rgb(150,160,172)', 8)
      for (const [t, w] of [
        ['-40,318 80,314 200,308 300,312', 11],
        ['-40,300 120,296 260,300 420,296', 6],
        ['60,290 180,288 330,292', 4],
      ])
        mark(t, 'rgb(46,52,54)', 0.8, w)
      mark('262,338 282,348 280,362 262,372 272,380 300,386', 'rgb(58,70,80)', 0.8, 7)
      // The broad pale flats, their dark islands, bright pools and the track curving through.
      mark(
        '-60,370 60,356 150,345 240,342 262,372 330,392 470,396 620,430 640,560 520,660 300,700 -60,720',
        'rgb(160,154,138)',
        5,
      )
      mark(
        '122,398 138,390 152,392 170,384 188,392 206,390 192,399 196,404 174,403 160,409 148,402 130,405',
        'rgba(46,46,36,.85)',
        2,
      )
      mark('-20,420 20,414 60,424 30,434', 'rgb(52,52,40)', 1.5)
      mark('100,470 180,455 260,462 200,478 130,484', 'rgba(92,86,72,.85)', 3)
      mark('390,464 415,462 442,474 420,479 398,474', 'rgb(214,220,228)', 0.8)
      mark('355,547 368,543 382,548 370,556', 'rgb(206,212,220)', 0.8)
      mark('430,515 480,535 512,565 522,592 505,620 478,648', 'rgb(166,156,134)', 0.8, 5)
      for (const [t, w] of [
        ['-40,470 40,462 120,440 220,436 300,420', 5],
        ['60,520 140,500 230,492 320,505 380,530 450,540', 7],
        ['200,590 260,560 330,556 370,575', 4],
      ])
        mark(t, 'rgb(94,104,112)', 1, w)
      // The dim country beyond the steam at the right.
      mark('940,300 1100,290 1340,296 1340,640 1060,600 960,480', 'rgb(52,58,60)', 8)
      for (const [t, w] of [
        ['1000,350 1100,372 1220,410 1330,452', 4],
        ['1020,420 1120,462 1240,520 1330,560', 6],
        ['1010,310 1150,318 1320,330', 4],
      ])
        mark(t, 'rgba(94,108,122,.7)', 2, w)
    }
    g.restore()
  })
  return s
}

// Liftoff day, from the camera above the tower as the stack climbs past it.
function liftoff() {
  const s = sheet(),
    c = (crop) => pen(s.g, launch, SPAN, crop)
  // The lagoon north of the pad, seen against the light at the catch.
  pen(s.g, perch).area('800,478 830,465 1000,455 1300,448 1300,478 1180,492 1050,505 950,500 870,490', WATER)
  let p = c()
  const shore =
    '1280,268 1240,283 1190,298 1140,315 1105,333 1074,346 1040,373 1020,396 1007,417 987,440 960,463 933,490 902,500 873,510 840,525 807,537 780,550 750,567 723,583'
  // Scrub behind the shore, and the pale wet margin in front of it.
  p.area(`${shore} 600,660 500,800 1100,1000 1900,800 1900,100 1420,215`, BUSH)
  p.band(
    shore.replace(/,(\d+)/g, (_, y) => `,${y - 6}`),
    11,
    PALE,
  )
  p.band(
    shore.replace(/,(\d+)/g, (_, y) => `,${+y + 3}`),
    5,
    SOIL,
  )
  // Tan apron and working ground under the rocket.
  p = c([250, 150, 3])
  p.area('560,700 700,740 900,760 1140,765 1300,900 1440,1100 1440,1400 500,1400 640,800', TAN)
  p.track('660,766 900,776 1140,780', 5, '#000030')
  p.track('1232,782 1268,900 1325,1060 1370,1200', 2.5, '#000018')
  // The long dark lagoon across the top and the creek that feeds it.
  p = c([340, 0, 3])
  p.area(
    '478,352 560,322 700,304 900,298 1100,300 1300,296 1500,294 1650,306 1735,324 1640,346 1500,356 1400,376 1250,388 1100,412 1000,432 850,446 700,448 560,446 470,436 492,380',
    WATER,
  )
  p.band(
    '430,345 520,325 640,312 750,298 900,290 1050,282 1200,286 1350,270 1450,258 1530,262 1650,278 1750,296',
    17,
    BUSH,
  )
  p.band('1100,416 1200,398 1300,392 1400,382 1500,368 1570,348 1650,334 1730,332', 13, BUSH)
  p.band('1700,296 1800,326 1920,346 2040,352', 20, BUSH)
  p.band('1700,336 1800,376 1920,388 2040,392', 18, BUSH)
  p.band('1700,318 1800,350 1920,368 2040,372', 16, WATER)
  p.area('1350,254 1450,248 1520,262 1500,282 1400,282', BUSH)
  // Rounded dark islands, traced one by one.
  for (const t of [
    '280,0 420,-10 560,0 750,0 745,66 690,100 560,110 470,104 420,80 360,60 300,45',
    '750,0 1000,0 955,20 880,36 800,30 752,20',
    '0,0 70,0 45,45 0,90',
    '95,170 210,110 300,78 345,100 490,130 525,165 450,240 385,302 250,322 150,338 100,300 80,230',
    '382,298 430,245 470,225 600,160 700,168 760,210 722,238 744,262 700,296 600,302 500,296 420,310',
    '790,112 820,96 870,95 898,112 885,132 840,140 800,130',
    '952,185 975,158 1030,146 1095,156 1135,190 1125,215 1080,236 1020,232 968,212',
    '1078,60 1130,45 1190,44 1225,70 1180,88 1110,86',
    '1062,116 1100,100 1150,108 1140,132 1085,138',
    '1045,40 1100,30 1105,48 1055,52',
    '1055,8 1100,0 1140,8 1125,22 1075,24',
    '1238,72 1290,60 1345,86 1420,92 1430,115 1385,130 1305,108 1250,95',
    '1200,252 1225,220 1300,210 1345,248 1350,280 1290,298 1210,285',
    '812,470 830,450 900,432 1030,420 1118,426 1130,442 1070,478 960,500 870,496 820,488',
    '1386,462 1420,450 1475,455 1490,490 1470,525 1420,520 1390,495',
    '1048,522 1090,492 1150,495 1230,506 1345,510 1405,532 1445,555 1410,560 1400,590 1325,606 1200,604 1130,588 1065,552',
    '1310,606 1405,602 1395,632 1330,628',
    '346,575 375,528 450,494 560,478 640,470 710,478 720,500 662,540 604,588 480,596 395,590',
    '778,580 842,546 905,540 945,520 975,528 960,545 992,568 975,598 962,632 880,632 820,608',
    '830,640 900,636 1000,652 1040,630 1062,660 1000,668 980,694 940,696 900,674 845,664',
    '15,662 100,620 250,598 400,610 520,628 620,672 612,728 520,772 420,780 300,772 180,756 100,718',
    '1618,745 1638,705 1698,676 1750,688 1742,732 1690,758 1628,762',
    '475,930 550,874 650,872 720,915 712,988 640,1012 560,1012 492,980',
    '300,918 380,888 468,915 470,1000 480,1120 300,1120',
    '940,902 1030,864 1130,880 1210,868 1275,880 1378,940 1372,975 1300,985 1232,1020 1150,1016 1100,985 1000,964 945,974',
    '1330,1000 1400,972 1432,1010 1500,1015 1565,1045 1665,1080 1450,1085 1420,1042 1340,1025',
    '1140,1020 1230,1040 1230,1100 1150,1090',
  ])
    p.area(t, BUSH)
  for (const t of [
    '110,532 170,540 160,565 115,560',
    '476,395 500,392 505,430 465,436',
    '800,250 870,262 860,275 805,265',
  ])
    p.area(t, BUSH)
  for (const t of ['430,344 500,330 495,348 440,356', '470,400 500,394 480,425']) p.area(t, BUSH)
  // Green shallows below the islands.
  p.area('350,588 600,586 700,600 790,590 860,640 1000,648 880,660 700,640 500,622 370,612', '#d06070')
  p.area(
    '170,790 350,766 500,788 620,776 700,772 775,790 760,825 705,830 765,850 745,872 620,880 500,852 350,862 180,832',
    POOL,
  )
  p = c([640, 200, 3])
  p.area(
    '230,900 380,800 500,752 600,800 740,868 820,848 920,740 1040,622 1052,662 962,780 862,880 700,915 550,950 430,1000 330,988 240,960',
    '#a08070',
  )
  for (const t of [
    '720,135 760,95 820,76 850,100 830,140 780,162 735,160',
    '0,30 100,28 175,72 90,95 0,82',
    '290,0 500,0 510,25 440,32',
    '42,300 120,266 230,298 300,268 402,290 482,340 472,380 400,392 320,422 250,420 150,378 42,368',
    '398,395 450,374 500,390 520,410 580,410 632,440 642,500 600,506 500,466 460,440 405,430',
    '682,535 712,508 690,470 760,458 842,498 868,520 820,540 812,592 752,632 696,612',
    '690,690 730,664 780,674 796,715 750,720 700,725',
    '205,495 240,470 275,488 265,525 225,522',
    '172,540 195,522 218,540 196,562',
    '360,560 395,532 420,560 412,592 375,590',
    '190,682 235,665 236,698 200,700',
    '215,650 250,628 278,650 245,672',
    '322,775 420,742 450,748 448,768 380,790 332,808',
    '45,600 100,565 180,558 212,620 160,672 80,662',
    '238,590 270,575 290,600 262,618',
    '265,778 290,774 292,800 270,800',
    '303,440 340,435 338,462 305,465',
  ])
    p.area(t, BUSH)
  p.area('712,520 750,492 800,500 830,540 805,600 740,605 705,560', '#d07868')
  // Darker water-logged patches toward the far shore.
  for (const t of [
    '1290,172 1330,130 1350,88 1388,40 1500,56 1452,120 1420,180 1382,200 1440,232 1350,292 1300,242',
    '1180,250 1290,222 1330,300 1240,332 1270,398 1190,362 1150,320',
    '1420,250 1600,170 1622,196 1755,174 1700,212 1560,240 1452,262',
    '1100,172 1170,128 1200,166 1132,182',
    '1150,330 1210,370 1180,430 1100,480 1060,560 1055,480 1110,420',
  ])
    p.area(t, DAMP)
  // Bright creeks through the scrub, as the low sun picks them out at the catch.
  const q = pen(s.g, perch)
  q.band('1045,566 1100,553 1125,556 1150,540 1200,534 1240,522 1300,510', 2.6, '#900070')
  q.band('1165,582 1200,566 1230,558 1262,548 1300,540', 1.8, '#900070')
  // The thin white creek in the corner.
  p.area('1490,1100 1600,1000 1700,928 1800,868 1925,826 1925,905 1780,985 1700,1045 1640,1100', SAND)
  // The same shore carries on inland, as the camera over the ring sees it. Metres from here.
  p = pen(s.g, plan)
  p.area('214,554 320,700 390,800 470,950 540,1150 640,1400 200,1500 100,700', BUSH)
  p.track('214,548 236,600 326,700 397,800 478,950 549,1150 650,1400', 12, PALE)
  for (const row of pairs(
    '700,850,34,22 760,920,26,40 820,985,45,30 722,1005,22,16 850,1105,30,75 645,775,22,18 905,705,28,20 610,905,14,12',
  ))
    p.blob(row, '#008060')
  return s
}
// Seen straight down: a point is its own place in metres east and south.
const plan = { pos: [0, 1, 0], at: (x, z) => [x, -1, z] }

// The same country twenty minutes later, with the tide up, from the drone at the tower head.
function fromArms({ g, road }) {
  const all = pen(g, arms)
  // Marsh beyond the road, its pale beach, and the lagoon north of the pad.
  all.area(
    '862,398 1000,398 1500,425 2300,600 2300,900 1400,830 1250,720 1167,670 1083,607 1000,543 927,480 867,420',
    MARSH,
  )
  let p = pen(g, arms, SPAN, [0, 300, 3])
  const shore =
    '1800,430 1690,450 1640,480 1655,502 1600,560 1560,590 1480,620 1420,650 1330,680 1300,710 1200,770 1150,820 1110,870 1080,900 1060,950 1060,990 1080,1040 1130,1080 1180,1130 1200,1200 1240,1260 1300,1420'
  // The water runs on behind the stack, where the tower hides it until the drone moves.
  p.area(`${shore} -900,1500 -900,216 2620,162 2450,240 2100,330 1870,385`, WATER)
  p.area(`${shore} 2300,1500 2320,960 2160,520 2000,385 1870,385`, BUSH)
  // The beach shows only here and there along that edge, never as an even rim.
  const edge = shore.replace(/(\d+),/g, (_, x) => `${+x + 16},`).split(' ')
  for (const [from, to, w] of [
    [1, 4, 2.5],
    [7, 9, 4],
    [12, 14, 2],
    [17, 20, 3],
  ])
    p.track(edge.slice(from, to).join(' '), w, TAN)
  p.area('1070,900 1150,890 1135,960 1130,1000 1155,1050 1105,1042 1070,968', PALE)
  // Sand bar and dark hummocks on the lagoon side.
  p.area(
    '-600,540 0,540 150,545 250,565 380,575 350,610 250,640 150,660 140,690 250,700 380,720 330,740 250,760 210,790 150,840 150,880 80,930 0,960 -600,1100',
    PALE,
  )
  for (const t of [
    '-600,540 0,540 60,538 170,550 170,566 100,582 60,600 0,622 -600,640',
    '135,640 200,628 262,632 255,642 200,648 145,652',
    '265,606 310,600 355,603 345,614 290,618',
    '-100,766 80,750 200,736 215,748 330,740 345,752 230,766 120,776 40,802 -100,806',
    '232,772 290,762 358,763 345,780 300,788 250,786',
    '338,742 400,734 462,737 440,746 360,750',
    '475,738 525,734 535,744 485,747',
    '0,1000 60,975 130,970 185,980 170,1005 90,1044 30,1048 0,1030',
    '330,1222 450,1198 500,1170 600,1138 720,1130 752,1135 762,1172 800,1210 868,1228 822,1248 750,1226 722,1180 660,1150 620,1165 560,1198 618,1238 700,1262 600,1270 500,1260 440,1232',
    '806,1232 865,1222 850,1242 810,1245',
    '270,1230 330,1215 340,1265 280,1270',
  ])
    p.area(t, BUSH)
  p.area(
    '0,272 200,262 450,268 600,264 900,267 892,276 660,282 600,291 450,295 200,300 -600,300 -600,276',
    '#00c060',
  )
  // The pool behind the stack, between the lagoon shore and the pad.
  all.area('712,476 670,498 645,524 636,560 642,620 660,722 690,830 775,830 748,700 722,600 714,520', WATER)
  all.track('706,482 668,503 644,527 635,560 640,620 658,722 688,830', 5, TAN)
  // The long straight channel and the beach and road on its far side.
  all.area(
    '838,437 864,457 897,510 946,580 983,627 1029,667 1073,697 1113,722 1215,800 990,840 966,722 949,693 920,673 899,640 876,617 852,580 842,547 849,480',
    WATER,
  )
  all.area(
    '840,423 852,405 867,420 900,443 927,480 967,513 1000,543 1040,580 1083,607 1120,640 1167,670 1217,700 1250,722 1400,830 1215,800 1113,722 1073,697 1029,667 983,627 946,580 897,510 864,457',
    BEACH,
  )
  // Banks of the channel on the pad's side.
  all.area(
    '718,430 838,437 849,480 842,547 852,580 876,617 899,640 920,673 949,693 966,722 990,840 775,830 748,700 722,600 714,476',
    BUSH,
  )
  const way =
    '846,388 869,389 866,401 850,413 842,425 867,457 900,510 950,580 987,627 1033,667 1077,697 1117,722 1215,800'
  if (road) {
    const top = pen(road, arms)
    top.track(way, 11, '#808080')
    top.track(way, 5, '#fff')
  }
  // Wet hollows and pale sand lie in long streaks across the marsh.
  p = pen(g, arms, SPAN, [800, 340, 3])
  p.area(
    '300,262 352,290 450,330 600,420 700,470 800,530 900,600 1000,660 1100,720 1200,780 1300,850 1520,945 1520,1045 1300,942 1200,882 1080,822 980,722 880,642 800,602 700,542 600,472 500,402 400,332 322,292',
    PALE,
  )
  p.track('360,300 520,390 660,462 800,562 940,648 1080,752 1220,838 1420,940 1600,1030', 7, '#0050a0')
  for (const t of [
    '1100,590 1150,600 1250,650 1350,682 1500,745 1440,752 1300,702 1200,662 1130,622',
    '1130,510 1200,500 1280,540 1350,560 1500,600 1440,604 1300,580 1200,542',
    '1030,830 1070,815 1128,826 1162,858 1105,864 1070,848',
    '1190,908 1262,898 1350,970 1500,1010 1500,1060 1350,1022 1200,950',
    '915,720 960,722 975,752 935,748',
    '680,272 720,276 755,290 700,286',
  ])
    p.area(t, SAND)
  for (const t of [
    '480,175 560,210 620,252',
    '660,370 740,412 805,442',
    '690,380 760,425 870,450',
    '900,400 930,412 975,424',
    '955,352 1000,372 1040,388',
    '1110,372 1200,390 1300,424 1420,455',
    '380,300 430,330 470,372',
    '740,610 760,640 790,655 830,690',
  ])
    p.track(t, 5, PALE)
  // Long thin strips of pool and sand run beside the road all the way up the marsh.
  for (const [t, w, color] of [
    ['330,215 520,330 700,430 900,540 1100,660 1300,790 1520,900', 4, WATER],
    ['430,200 640,300 860,420 1080,530 1300,640 1520,740', 3, SAND],
    ['560,190 760,270 1000,380 1250,480 1520,580', 5, '#0050a0'],
    ['700,170 900,240 1150,330 1520,440', 3, WATER],
    ['200,250 330,340 470,430 640,540', 3, SAND],
    ['1000,450 1150,540 1330,640 1520,720', 3, WATER],
  ])
    p.track(t, w, color)
  // Open water beyond the marsh, toward the river.
  all.area('868,351 950,381 1033,387 1100,397 1200,401 1600,414 1600,344 868,344', WATER)
  // The near side of the lagoon, as the drone sees it once it has risen.
  p = pen(g, close, SPAN, [0, 320, 3])
  p.area('-600,150 640,120 1000,200 900,420 1100,600 1200,780 1200,900 -600,900', WATER)
  p.area(
    '-600,150 0,190 200,205 450,175 600,205 655,232 560,270 430,300 450,330 640,352 520,420 440,462 430,520 345,580 255,618 210,680 285,712 250,780 150,842 60,892 250,880 500,860 700,880 900,900 1060,890 1200,900 1290,940 1330,1040 1250,1250 -600,1250',
    TAN,
  )
  for (const t of [
    '0,118 60,106 140,122 70,134',
    '188,212 245,176 350,163 452,182 430,203 500,215 420,225 360,244 285,252 196,236',
    '-100,222 130,228 60,242 -100,246',
    '-100,262 80,250 178,248 120,272 140,292 60,300 -100,305',
    '418,270 480,258 534,262 512,280 432,282',
    '538,236 580,230 618,238 590,250 545,248',
    '-100,452 60,436 150,420 300,394 470,372 560,388 500,398 420,402 350,422 200,450 60,470 -100,480',
    '505,410 560,398 615,402 600,418 520,422',
    '600,378 650,372 712,375 700,386 610,388',
    '281,668 300,622 400,606 455,616 430,655 340,681',
    '572,856 610,842 700,846 752,812 862,790 932,780 975,788 940,806 972,842 1008,860 1006,890 905,912 862,888 788,884 770,852 748,832 722,860 650,874 598,866',
    '-100,905 120,892 225,900 210,925 300,915 420,870 500,862 578,862 662,884 600,906 500,940 420,932 350,950 250,990 150,985 60,1040 -100,1050',
    '994,940 1060,906 1158,904 1125,940 1062,968 1004,958',
    '312,1088 340,1050 440,1052 462,1072 410,1102 335,1100',
    '40,1062 80,1036 112,1045 90,1072 50,1075',
    '680,1200 730,1150 780,1140 760,1200',
  ])
    p.area(t, BUSH)
}
// The same tide from the second drone, south of the pad, looking back across the tower.
function fromPad({ g, road }) {
  const p = pen(g, pad, SPAN, [0, 340, 3])
  p.area('-900,16 2800,16 2800,102 1920,112 1300,128 900,150 -900,150', WATER)
  for (const [t, w] of [
    ['-600,112 200,104 700,118 1100,106', 12],
    ['250,132 800,126 1350,134 1700,122', 9],
    ['900,94 1200,88 1500,96', 7],
    ['-300,176 300,170 900,184', 10],
    ['1300,180 1700,188 2100,180', 14],
  ])
    p.band(t, w, BUSH)
  for (const t of [
    '-600,200 0,198 300,193 600,190 500,230 0,238 -600,240',
    '500,298 800,290 1150,263 1000,322 800,335 550,322',
  ])
    p.area(t, DAMP)
  pen(g, pad).area(
    '1000,384 1100,394 1182,408 1282,428 1500,446 1500,480 1282,457 1200,441 1100,413 998,396',
    WATER,
  )
  for (const [t, w] of [
    ['40,352 180,348 330,356', 7],
    ['200,388 420,400 720,416 900,424', 9],
    ['838,380 930,388 1000,396', 8],
    ['1340,410 1500,413 1700,420 1950,428', 14],
    ['350,464 390,460 432,464', 11],
    ['600,478 660,470 720,486', 18],
    ['775,486 860,494 955,492', 16],
    ['1075,506 1150,501 1230,506', 9],
    ['-200,448 80,444 210,452', 8],
    ['-100,300 200,296 420,306', 6],
    ['1500,500 1700,512 1950,505', 10],
  ])
    p.band(t, w, PALE)
  p.area(
    '-600,458 0,464 600,490 1200,524 1920,560 2500,590 2500,630 1920,600 1200,572 600,540 0,512 -600,500',
    TAN,
  )
  p.area(
    '-600,510 0,520 500,553 900,574 1400,594 1920,609 2500,625 2500,672 1920,652 1400,642 900,636 500,606 0,596 -600,590',
    WATER,
  )
  p.area(
    '-600,590 0,595 500,605 900,635 1400,640 1920,652 2500,672 2500,725 1920,712 1200,710 900,690 0,681 -600,675',
    ROUGH,
  )
  p.area(
    '-600,675 0,680 500,685 900,694 1200,700 1600,710 1920,708 2300,720 2300,810 1920,792 1500,790 1100,770 600,764 200,766 0,752 -600,740',
    WATER,
  )
  p.area('-600,740 0,752 200,766 600,764 1100,770 1500,790 2300,810 2300,1500 -600,1500', ROUGH)
  for (const t of ['0,840 500,856 900,846 1300,870', '150,960 450,950 800,975 1100,968']) p.band(t, 22, TAN)
  const way = '-900,490 -300,505 0,511 400,531 800,551 1200,571 1600,586 1920,599 2500,628'
  if (road) {
    const top = pen(road, pad, SPAN, [0, 340, 3])
    top.track(way, 16, '#808080')
    top.track(way, 6, '#fff')
  }
  // Creeks that loop through the marsh south of the pad.
  const w = pen(g, plan)
  for (const t of [
    '-118,-285 -150,-262 -196,-270 -214,-238 -176,-222 -150,-190 -190,-168 -215,-140 -196,-110',
    '-240,-215 -285,-226 -330,-196 -300,-170 -250,-160 -262,-128 -310,-112 -345,-70',
    '-228,-345 -262,-300 -320,-292 -360,-250 -420,-262',
    '-260,-40 -300,10 -290,60 -340,110 -330,180',
  ]) {
    w.track(t, 15, PALE)
    w.track(t, 6, WATER)
  }
}

// The marsh is combed by old beach ridges and creeks that run with the shore.
function ridges({ g }) {
  const p = pen(g, plan)
  let seed = 41
  const rnd = () => (seed = (Math.imul(seed, 48271) >>> 0) % 2147483647) / 2147483647
  for (let i = 0; i < 170; i++) {
    let x = -215 - rnd() ** 1.3 * 850,
      z = rnd() * 2900 - 900
    const line = [],
      lean = (rnd() - 0.5) * 0.3,
      sway = 3 + rnd() * 14
    for (let j = 0, n = 4 + rnd() * 7; j < n; j++) {
      line.push(`${(x + (rnd() - 0.5) * sway).toFixed(0)},${z.toFixed(0)}`)
      x += lean * 34
      z += 26 + rnd() * 20
    }
    const wide = 3 + rnd() ** 2 * 13,
      kind = rnd()
    p.track(line.join(' '), wide, kind < 0.5 ? PALE : kind < 0.62 ? SAND : kind < 0.82 ? BUSH : DAMP)
    if (kind > 0.93) p.track(line.join(' '), wide * 0.4, WATER)
  }
}

export function flatsMaps(half) {
  // Where the two drones disagree by their pose errors, each keeps its own picture on top.
  const west = sheet(),
    east = sheet()
  for (const s of [west, east]) {
    pen(s.g, plan).area('-1100,-900 -90,-900 -90,2100 -1100,2100', MARSH)
    ridges(s)
  }
  fromPad({ g: west.g })
  fromArms(west)
  fromArms({ g: east.g })
  fromPad(east)
  return {
    sheets: stack([liftoff, () => west, () => east, ring, beyond, perchMap, padMap, armsMap], half),
    far: farMap(),
  }
}

// The camera over the ring looks down through the steam. The ground it shows is looked up
// through the tower-head pose, so these are simply the pixels of its picture.
function ring() {
  const s = sheet()
  s.g.fillStyle = '#0000d0'
  s.g.fillRect(0, 0, N, N)
  const p = pen(s.g, tower, SPAN, [640, 0, 3])
  const shore =
    '2300,560 1920,600 1800,628 1650,662 1500,728 1400,772 1335,850 1300,920 1278,1000 1232,1080 1180,1168 1100,1240 1000,1292 850,1340 700,1400'
  p.area(`${shore} 700,2000 2600,2000 2600,540`, '#00c858')
  p.area('1340,-60 2600,-60 2600,340 1900,318 1700,255 1500,185 1400,110', '#ff0090')
  p.track(
    shore.replace(/(\d+),(\d+)/g, (_, x, y) => `${x - 45},${y - 30}`),
    9,
    SAND,
  )
  p.track(shore, 3, '#000060')
  for (const t of [
    '915,208 1000,188 1070,195 1100,222 1060,232 1000,252 930,240',
    '1040,250 1090,245 1140,275 1170,290 1090,285',
    '1008,288 1060,282 1095,300 1030,300',
    '440,165 540,160 660,172 680,192 560,195 470,182',
    '510,215 640,205 700,222 800,215 870,208 800,240 850,260 760,262 700,245 560,235',
    '0,150 80,155 60,190 0,200',
    '210,213 310,215 345,232 250,232',
    '180,255 300,262 335,278 230,275',
    '355,425 410,418 455,435 430,452 370,448',
    '300,455 370,450 450,462 440,480 380,490 410,515 340,515 300,500',
    '646,578 690,545 728,545 715,575 670,592',
    '280,668 340,665 400,690 455,715 450,745 400,750 340,720 290,705',
    '360,755 440,750 470,790 420,805 380,790',
    '490,762 540,758 600,790 560,815 500,800',
    '645,830 690,788 735,830 690,848 655,845',
    '772,808 870,815 965,855 935,875 930,910 920,975 870,950 800,935 780,890 760,872',
    '900,955 945,962 940,978 905,975',
    '842,1005 880,995 940,1000 990,1042 930,1048 895,1058 850,1035',
    '375,888 410,870 450,905 440,930 390,920',
    '1610,540 1640,535 1660,558 1620,560',
    '1710,555 1750,550 1780,575 1730,578',
    '990,1140 1050,1150 1045,1175 1000,1170',
  ])
    p.area(t, '#007048')
  for (const [t, w] of [
    ['0,330 300,338 600,350 740,372 900,380 985,398 1040,422', 17],
    ['200,330 330,345 470,372 560,365', 12],
    ['1045,410 1120,420 1185,445', 3],
  ])
    p.track(t, w, '#006050')
  for (const t of [
    '1268,525 1362,532 1350,600 1392,665 1300,640 1250,602 1280,570',
    '1180,690 1230,672 1300,722 1345,700 1330,742 1240,745 1175,712',
    '1565,415 1680,420 1700,385 1780,355 1920,370 2000,355 1920,330 1760,335 1690,372 1660,405',
    '1500,615 1600,598 1590,630 1505,640',
    '1140,760 1220,775 1270,800 1215,860 1240,900 1200,900 1190,820',
    '1130,960 1250,940 1230,1000 1150,1060 1110,1030 1180,985',
  ])
    p.area(t, '#c80090')
  // Small dark hummocks scattered over the open flat, and the broken wet line inside the beach.
  for (const row of pairs(
    '600,190,48,9 700,225,60,10 790,250,34,7 160,250,55,8 250,215,40,7 300,268,36,7 330,475,30,9 860,295,28,7 690,560,38,20 560,760,30,12 420,890,32,18 690,820,45,20 1030,415,40,11 1080,428,26,7 1640,548,28,12 1745,565,32,12 1100,590,30,10 960,890,20,10 1125,285,30,8 75,140,70,8 190,120,45,6 880,125,30,6 520,800,22,10 640,720,18,8 780,740,26,9 1180,590,16,8 1520,610,22,9 470,230,30,6 1350,330,45,6',
  ))
    p.blob(row, '#007848')
  for (const [t, w] of [
    ['0,190 160,215 330,205 520,222 700,238 830,232', 9],
    ['280,665 420,712 500,770 640,800 700,800', 11],
    ['1262,660 1300,672 1262,690 1225,730', 9],
    ['1250,800 1215,835 1245,860 1215,905 1235,935', 10],
    ['1190,960 1150,985 1170,1020 1120,1035 1140,1070', 12],
    ['1085,1090 1045,1105 1070,1140 1020,1160', 9],
    ['1330,640 1370,650 1420,632', 7],
    ['1470,628 1500,615 1560,600', 8],
    ['1620,590 1680,582', 6],
    ['960,1185 930,1215 975,1235', 8],
  ])
    p.track(t, w, '#d05090')
  // The slate pools and the winding gutter inside the beach, traced from a closer look.
  const fine = pen(s.g, tower, SPAN, [680, 30, 3])
  for (const t of [
    '1150,435 1240,445 1215,490 1255,535 1340,570 1275,585 1225,540 1190,550 1135,520 1150,480',
    '640,780 660,720 740,725 845,765 815,800 800,870 760,870 735,845 690,850',
    '722,912 790,905 870,950 820,965 760,968 735,950',
    '935,500 965,485 1010,505 945,515',
    '1370,540 1420,505 1500,535 1440,550',
  ])
    fine.area(t, '#007048')
  for (const [t, w] of [
    [
      '1045,590 1110,610 1170,645 1150,690 1095,720 1110,770 1150,790 1100,830 1125,880 1060,930 1000,930 1040,985 1010,1040 960,1110 930,1180',
      5,
    ],
    ['1060,575 1120,545 1180,560 1205,600', 3],
    ['1560,225 1640,250 1600,285 1520,320 1470,355', 7],
    ['1600,330 1560,365 1470,360', 4],
    ['330,290 470,262 640,285 760,280 860,305', 6],
  ])
    fine.track(t, w, '#007048')

  // Bright wet sand runs along the lip of the beach.
  for (const [t, w] of [
    ['1800,505 1680,530 1560,560 1420,605 1300,670 1220,730 1190,790', 6],
    ['1180,840 1140,920 1090,990 1040,1060 980,1130', 4],
  ])
    fine.track(t, w, '#0000ff')
  return s
}

// Water and scrub out to the horizon: red and green on liftoff day, blue and alpha after.
// Half is no opinion about the water.
export const FAR = [-9000, -7000, 32000]
function farMap() {
  const M = 2048,
    sheets = [canvas(M), canvas(M)]
  for (const g of sheets) {
    g.fillStyle = '#800000'
    g.fillRect(0, 0, M, M)
  }
  const [early, late] = sheets,
    wet = '#ff0000',
    dry = '#000000',
    low = '#00ff00'
  // Marsh and winding water up the coast, as the drone saw them with its lens on the horizon.
  let p = pen(early, coast, FAR, [320, 440, 3])
  p.area('1040,330 1200,300 1600,290 2100,300 2100,900 1060,900', '#40c000')
  for (const t of [
    '1060,296 1300,288 1600,300 1920,286 2100,290 2100,425 1650,400 1500,428 1350,408 1200,388 1100,362',
    '1100,222 1300,205 1600,230 2100,215 2100,270 1700,282 1400,255 1150,262',
    '1750,440 1920,428 2100,430 2100,470 1780,468',
    '1500,520 1700,505 2100,500 2100,525 1720,522 1560,545',
  ])
    p.area(t, '#c40000')
  // Dry banks standing in the lagoons.
  for (const t of [
    '1180,330 1300,322 1420,340 1330,356 1230,350',
    '1450,372 1600,360 1700,375 1600,392 1500,388',
    '1750,310 1900,318 1960,336 1840,340',
    '1220,238 1400,232 1520,246 1350,252',
    '1620,246 1800,240 1900,254 1700,262',
  ])
    p.area(t, '#40c000')
  for (const [t, w] of [
    ['1120,520 1180,470 1240,452 1310,440 1322,418 1270,398 1195,380 1150,358 1175,340', 16],
    ['1330,520 1520,508 1700,500', 8],
    ['1400,340 1520,352 1600,340', 8],
    ['520,462 700,440 880,430', 8],
    ['1150,300 1300,320 1420,318', 12],
  ])
    p.band(t, w, wet)
  for (const [t, w] of MEANDERS) p.band(t, w, wet)
  p = pen(late, pad)
  p.area('-700,344.6 2000,344.6 2000,388 1300,386 900,394 -700,394', wet)
  for (const [t, w] of [
    ['-500,372 100,369 500,376 900,372', 3],
    ['100,360 500,357 900,362 1300,358', 2],
    ['600,351 1000,350 1500,352', 1.2],
  ])
    p.band(t, w, low)
  p = pen(late, arms)
  p.area('-700,346 880,346 760,380 660,420 640,470 -700,470', wet)
  p.area('868,346 1600,346 1600,414 1200,401 1100,397 868,352', wet)
  p.area('0,391 70,387 150,389 200,387 300,389 296,393 220,394 200,397 150,398 -200,400 -200,392', low)
  p.area('-200,372 60,369 260,371 420,374 250,377 60,376 -200,380', low)
  p.area('-200,357 200,355 520,357 300,361 -200,362', low)
  p.area('900,349 1100,348 1300,350 1150,352', low)
  const data = new Uint8Array(M * M * 4),
    a = early.getImageData(0, 0, M, M).data,
    b = late.getImageData(0, 0, M, M).data
  for (let i = 0; i < data.length; i += 4) data.set([a[i], a[i + 1], b[i], b[i + 1]], i)
  return filtered(new T.DataTexture(data, M, M))
}
// Pixel to ground for a frame whose vehicle was placed by eye while its ground was measured.
export function screenGround(cam = tower) {
  const { at, pos } = lay(cam),
    o = at(0, 0),
    x = at(1, 0),
    y = at(0, 1)
  return {
    pos: new T.Vector3(...pos),
    ray: new T.Matrix3().set(
      x[0] - o[0],
      y[0] - o[0],
      o[0],
      x[1] - o[1],
      y[1] - o[1],
      o[1],
      x[2] - o[2],
      y[2] - o[2],
      o[2],
    ),
  }
}

// Softens what `draw` paints. Where a browser ignores canvas filters (Safari), the same edge
// comes from a shadow thrown back onto the canvas by a shape drawn far off it.
const Brush = globalThis.CanvasRenderingContext2D ?? globalThis.OffscreenCanvasRenderingContext2D
const FILTERS = !!Brush && 'filter' in Brush.prototype
export function soften(g, px, draw, filters = FILTERS) {
  if (!px) return draw()
  g.save()
  if (filters) {
    g.filter = `blur(${px}px)`
    draw()
  } else {
    const t = g.getTransform()
    g.setTransform(t.a, t.b, t.c, t.d, t.e - 8192, t.f)
    g.shadowBlur = 2 * px
    g.shadowOffsetX = 8192
    for (const k of ['fill', 'stroke'])
      g[k] = function (...args) {
        const color = this[`${k}Style`]
        this.shadowColor = color
        this[`${k}Style`] = '#000'
        Brush.prototype[k].apply(this, args)
        this[`${k}Style`] = color
      }
    draw()
    delete g.fill
    delete g.stroke
  }
  g.restore()
}

// The sun coming off the water as the first onboard camera saw it. That camera does not move, so
// these are marks in its own picture, given in a three times enlargement of the part from x 800.
// White is glint and the shader breaks it up; the rest are tones measured there.
export function glintMap() {
  const g = paper(1280, 720).getContext('2d', { willReadFrequently: true })
  g.setTransform(1 / 3, 0, 0, 1 / 3, 800, 0)
  g.lineCap = g.lineJoin = 'round'
  const shape = (text, color, soft = 0, wide = 0) => {
    soften(g, soft, () => {
      smoothPath(g, pairs(text), !wide)
      if (wide) ((g.strokeStyle = color), (g.lineWidth = wide), g.stroke())
      else ((g.fillStyle = color), g.fill())
    })
  }
  // The open flat shines in long soft drifts toward the sun.
  shape('420,-20 800,-20 800,120 600,150 450,110', 'rgba(132,135,136,.95)', 12)
  shape(
    '560,120 900,170 1150,250 1460,310 1460,380 1150,520 900,640 700,560 620,330',
    'rgba(170,174,176,.55)',
    26,
  )
  for (const [t, w] of [
    ['700,300 830,280 960,300 1100,285 1250,300', 26],
    ['800,345 900,325 990,300', 18],
    ['930,470 1050,500 1180,480 1300,455', 30],
    ['620,205 760,225 900,210', 20],
  ])
    shape(t, 'rgba(212,216,218,.7)', 9, w)
  for (const [t, w] of [
    ['780,335 870,325 950,310', 14],
    ['960,465 1040,495 1110,490', 22],
    ['690,290 760,268 830,260', 10],
  ])
    shape(t, 'rgba(112,116,118,.7)', 5, w)
  // The lagoon at the top right burns out toward the sun, with a slate tongue reaching into it.
  shape(
    '760,-20 1460,-20 1460,330 1300,268 1150,238 1050,215 900,180 850,158 960,105 1020,85 900,35',
    'rgba(224,229,235,.93)',
    16,
  )
  shape('1150,-20 1460,-20 1460,250 1300,220 1180,150', '#f2f5f8', 30)
  shape('870,160 940,122 1020,95 1045,62 990,35', '#a9b6c6', 9, 34)
  // The dry lip and the scrub beyond it, where the picture has the shore.
  shape('960,500 1460,370 1460,610 1200,655 1050,712 930,760', 'rgba(150,150,145,.92)', 4)
  shape(
    '1460,612 1200,655 1050,712 930,765 862,835 822,935 792,1035 725,1125 680,1270 1460,1270',
    '#2b2c29',
    1,
  )
  shape('1460,590 1200,640 1050,690 920,745 840,815 800,915 778,1030 705,1130 660,1240', '#a9a9a3', 2, 30)
  // Gutters lie slate beside each run of glint.
  for (const [t, w] of [
    [
      '600,1225 645,1150 700,1105 690,1075 640,1030 680,1000 720,960 750,935 725,905 760,860 735,830 775,790',
      16,
    ],
    ['690,655 750,690 800,680 830,720 890,700 860,660 820,620 790,590', 13],
    ['1090,432 1170,440 1250,438 1210,395 1240,350 1215,340 1300,330 1460,335', 17],
    ['905,465 1000,455 1090,448', 6],
    ['850,620 930,645 1040,625 1190,602', 8],
  ])
    shape(t, '#565b5e', 1, w)
  shape('785,525 882,532 852,560 892,602 835,622 772,602 800,575', '#6d7880', 2)
  shape('668,1012 722,958 762,925 778,985 766,1045 722,1078 690,1045', '#ffffff', 1)
  for (const [t, w] of [
    ['615,1215 640,1185 668,1165', 20],
    ['690,1135 712,1090 735,1070', 11],
    ['640,1018 668,990 705,978 722,950', 9],
    ['750,925 735,900 748,878 728,852 768,828 750,800 800,775 852,762', 8],
    ['800,835 815,800 850,778', 14],
    ['695,665 720,700 770,708 800,740 835,722 872,728 900,705 935,715', 9],
    ['700,640 740,655 765,690 812,672 850,690', 6],
    ['835,615 872,645 925,665 985,645 1040,635 1100,625 1195,606', 9],
    ['1025,625 1075,605 1130,615', 14],
    ['932,826 955,812 975,790 1008,768', 16],
    ['868,880 885,866', 14],
    ['815,945 830,925', 12],
    ['1205,420 1228,385 1262,372 1290,352 1345,338 1460,322', 13],
    ['1095,446 1150,452 1215,446', 9],
    ['1005,890 1045,902', 9],
    ['590,585 640,592 672,628', 5],
    ['600,1105 615,1085', 7],
  ])
    shape(t, '#ffffff', 0, w)
  const a = g.getImageData(0, 0, 1280, 720).data
  return filtered(new T.DataTexture(new Uint8Array(a.buffer.slice(0)), 1280, 720))
}

// The wider country keeps its own tones.
const INLAND = {
  SAND: '#0000ff',
  BUSH: '#00ff30',
  HEATH: '#009030',
  THIN: '#006058',
}

// The wider country, as the camera on the hull saw it from four kilometres up.
export const LAND = [-5200, -3600, 11000]
export function landMap() {
  const { SAND, BUSH, HEATH, THIN } = INLAND
  const q = new T.Quaternion(-0.59617, -0.39039, -0.35903, 0.60272),
    k = 360 / Math.tan(37.5 * R)
  const above = {
    pos: [474.1, 4387, -1085.1],
    at: (x, y) => new T.Vector3((x - 640) / k, (360 - y) / k, -1).applyQuaternion(q).toArray(),
  }
  const g = canvas()
  g.fillStyle = '#000070'
  g.fillRect(0, 0, N, N)
  const p = pen(g, above, LAND)
  // Meadow and marsh south of the road, then the open mud beyond the scrub.
  p.area('560,470 760,430 880,455 1000,515 1010,575 780,590 700,640 740,900 300,900 300,560', HEATH)
  p.area('640,235 760,120 860,10 1000,-120 1040,-80 900,40 800,150 690,262 730,300 650,330', '#004c38')
  p.area('850,-60 960,-40 990,30 930,70 860,78 812,60', '#006040')
  p.area('1080,-60 1190,-60 1290,30 1400,200 1400,320 1280,300 1210,200 1130,60', '#003850')
  p.area('1120,440 1105,405 1150,372 1190,335 1230,330 1240,400 1200,440 1160,478 1125,470', '#0000c4')
  p.area('1230,440 1400,380 1400,520 1250,500', '#0000a4')
  p.area('780,30 850,110 800,170 740,190 770,120', '#0000a0')
  p.area('880,330 1000,220 1040,250 1050,420 1000,500 900,430', '#000094')
  // Scrub islands along the back of the dunes.
  let seed = 9
  const rnd = () => (seed = (Math.imul(seed, 48271) >>> 0) % 2147483647) / 2147483647
  p.blob([775, 195, 33, 24], BUSH)
  const chain = pairs(
    '770,258 800,290 822,302 840,225 862,200 880,175 905,150 925,118 948,98 965,62 985,50 992,110 1008,145 880,262 878,290 936,240 915,205',
  )
  for (let i = 0; i < chain.length; i++)
    for (let j = 0; j < 6; j++) {
      const [x, y] = chain[i],
        z = 4 + rnd() * 11
      p.blob([x + (rnd() - 0.5) * 34, y + (rnd() - 0.5) * 34, z, z * (0.6 + rnd() * 0.7)], BUSH, j)
    }
  for (let i = 0; i < 130; i++) {
    const x = 640 + rnd() * 900,
      y = -200 + rnd() * 1100,
      z = 2 + rnd() ** 3 * 16
    p.blob([x, y, z * (1 + rnd()), z], rnd() < 0.6 ? THIN : BUSH, i)
  }
  p.area('798,345 870,368 950,418 1008,488 1020,516 985,500 930,446 860,400 800,378', BUSH)
  // Ponds with pale rims.
  p.area('1078,196 1122,178 1162,210 1163,262 1138,318 1102,356 1074,318 1066,250', SAND)
  p.area('1085,204 1122,190 1150,216 1151,260 1127,308 1101,342 1085,310 1078,250', '#c02060')
  p.band('1086,262 1110,250 1148,240', 5, SAND)
  p.band('1090,300 1112,282 1140,272', 4, SAND)
  p.blob([1140, 436, 9, 9], '#a00060')
  p.blob([1028, 194, 5, 6], '#a00060')
  p.band('1196,-20 1232,50 1244,128 1254,178 1290,170 1400,150', 15, '#900090')
  p.area('590,540 632,520 640,600 700,640 560,720 480,640 520,590', '#a00060')
  p.area('420,650 560,620 600,680 520,800 380,760', '#b00060')
  for (const t of [
    '640,540 760,556 900,548 1000,570',
    '800,430 900,480 990,520',
    '700,470 820,500 960,548',
    '620,470 700,540 760,600',
  ])
    p.band(t, 2.4, '#0000a8')
  p.band('808,404 880,434 960,474 1030,520 1100,512 1200,490 1400,488', 6, SAND)
  p.area('1002,540 1080,520 1195,500 1205,512 1150,552 1080,560 1020,576', '#0000e0')
  p.area('1090,517 1140,509 1148,540 1098,550', '#ff00ff')
  const a = g.getImageData(0, 0, N, N).data
  const t = new T.DataTexture(new Uint8Array(a.buffer.slice(0)), N, N)
  t.minFilter = T.LinearMipmapLinearFilter
  t.magFilter = T.LinearFilter
  t.generateMipmaps = true
  t.anisotropy = 8
  t.needsUpdate = true
  return t
}

// The country round the pad, painted in the drone's own pictures and thrown back onto the
// ground from where it stood. The top of the sheet is its first picture from the skyline down,
// below that the longer view of the split screen. Colours are tones measured there.
// Percentages, eight across and five down the first drone's sheet, red green blue to a cell.
const GAIN = [
  [106, 103, 107, 94, 94, 98, 95, 93, 95, 92, 88, 88, 95, 94, 94, 86, 86, 87, 82, 83, 83, 87, 86, 91],
  [75, 78, 86, 84, 84, 88, 88, 85, 88, 100, 95, 96, 105, 97, 87, 104, 94, 83, 104, 97, 87, 96, 93, 92],
  [97, 97, 97, 91, 92, 95, 92, 93, 92, 105, 104, 108, 106, 102, 100, 91, 90, 87, 82, 83, 83, 95, 95, 89],
  [67, 67, 71, 124, 115, 106, 118, 107, 98, 129, 113, 102, 129, 113, 102, 91, 90, 87, 82, 83, 83, 95, 95, 89],
  [67, 67, 71, 124, 115, 106, 118, 107, 98, 129, 113, 102, 129, 113, 102, 91, 90, 87, 82, 83, 83, 95, 95, 89],
]
function padMap() {
  const s = sheet(),
    g = s.g
  const shape = (text, color, soft = 2, wide) => {
    const p = pairs(text)
    soften(
      g,
      soft,
      () => {
        g.fillStyle = g.strokeStyle = color
        g.lineWidth = wide
        g.lineCap = g.lineJoin = 'round'
        smoothPath(g, p, !wide)
        if (wide) g.stroke()
        else g.fill()
      },
      false,
    )
  }
  const band = (y, h, stops) => {
    const fade = g.createLinearGradient(0, y, 0, y + h)
    for (const [at, color] of stops) fade.addColorStop((at - y) / h, color)
    g.fillStyle = fade
    g.fillRect(-200, y, 3600, h)
  }
  let seed = 11
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  // Grass tufts and dark bushes, finer toward the skyline.
  const tufts = (n, x, y, w, h, size, color) => {
    for (let i = 0; i < n; i++) {
      // With no colour only the dice are thrown, so what follows falls where it did.
      if (!color) {
        for (let k = 0; k < 4; k++) rnd()
        continue
      }
      const at = y + rnd() * h
      g.fillStyle = color
      g.beginPath()
      g.ellipse(x + rnd() * w, at, size * (0.6 + rnd()), size * 0.45 * (0.6 + rnd()), 0, 0, 7)
      g.fill()
    }
  }
  // Long broken streaks lying along the shore.
  const streaks = (n, x, y, w, h, long, thick, color, soft = 1.5) => {
    for (let i = 0; i < n; i++) {
      const a = x + rnd() * w,
        b = y + rnd() * h,
        l = long * (0.3 + rnd()),
        t = thick * (0.5 + rnd())
      shape(
        `${a},${b} ${a + l * 0.33},${b - t * rnd()} ${a + l * 0.67},${b + t * rnd()} ${a + l},${b + (rnd() - 0.5) * t}`,
        color,
        soft,
        t,
      )
    }
  }
  // The first drone's marsh, traced on three times enlargements of its picture at 586: the half left
  // of the tower (side 0) and the half right of it (side 1), both from row 330. Every mark is laid on
  // the ground through that moment's lens and looked up again through the one the card is read with.
  const lens = new T.PerspectiveCamera(40.1, 16 / 9, 1, 1e5),
    card = padViews()[0],
    spot = new T.Vector3()
  lens.position.set(254.4, 111.4, -19.8)
  const yaw = 174.66 * R,
    pitch = -1.85 * R
  lens.lookAt(
    spot
      .set(Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch), Math.cos(pitch) * Math.sin(yaw))
      .add(lens.position),
  )
  lens.updateMatrixWorld()
  const lay = (side, x, y) => {
    spot
      .set((side * 640 + x / 3) / 640 - 1, 1 - (330 + y / 3) / 360, 0.5)
      .unproject(lens)
      .sub(lens.position)
    spot.normalize()
    const far = spot.y < -0.004 ? (1 - lens.position.y) / spot.y : 27000
    spot.multiplyScalar(far).add(lens.position).applyMatrix4(card)
    return [(spot.x + 1) * 1024, ((1 - spot.y) * 360 - 340) * 1.6]
  }
  g.save()
  g.beginPath()
  g.rect(0, -4, 2048, 604)
  g.clip()
  // A patch with soft edges, or with a width a line of even thickness in the picture.
  const mark = (side, text, color, soft = 1.5, wide) => {
    const p = pairs(text).map(([x, y]) => lay(side, x, y))
    let thick = 0
    if (wide) {
      const [x, y] = pairs(text)[pairs(text).length >> 1]
      thick = Math.max(0.8, Math.abs(lay(side, x, y + wide)[1] - lay(side, x, y)[1]))
    }
    soften(
      g,
      soft,
      () => {
        g.fillStyle = g.strokeStyle = color
        g.lineWidth = thick
        g.lineCap = g.lineJoin = 'round'
        smoothPath(g, p, !wide)
        if (wide) g.stroke()
        else g.fill()
      },
      false,
    )
  }
  const tone = g.createLinearGradient(0, 0, 0, 600)
  for (const [y, color] of [
    [342, 'rgb(150,168,188)'],
    [358, 'rgb(124,143,163)'],
    [376, 'rgb(100,120,138)'],
    [392, 'rgb(90,108,118)'],
    [404, 'rgb(94,106,96)'],
    [440, 'rgb(108,110,92)'],
    [500, 'rgb(114,110,92)'],
    [560, 'rgb(120,110,94)'],
    [640, 'rgb(132,120,102)'],
    [720, 'rgb(138,124,106)'],
  ])
    tone.addColorStop((y - 340) / 380, color)
  g.fillStyle = tone
  g.fillRect(0, -20, 2048, 640)
  // Scrapes and wet threads over the middle ground, long and thin across the whole view.
  let own = 977
  const die = () => (own = (own * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 330; i++) {
    const side = i % 2,
      y = 250 + die() ** 1.15 * 560,
      x = die() * 2000 - 40,
      long = 160 + die() ** 1.5 * 900,
      kind = die(),
      lean = side ? die() * 0.03 : 0.02 + die() * 0.04,
      thick = 1 + die() * die() * (y - 180) * 0.016
    const color =
      kind < 0.34
        ? side
          ? 'rgba(164,150,128,.5)'
          : 'rgba(142,126,104,.5)'
        : kind < 0.55
          ? 'rgba(86,78,70,.42)'
          : 'rgba(82,92,64,.5)'
    mark(
      side,
      `${x},${y} ${x + long * 0.34},${y + long * lean * 0.3 + (die() - 0.5) * 12} ${x + long * 0.68},${y + long * lean * 0.7 + (die() - 0.5) * 12} ${x + long},${y + long * lean}`,
      color,
      1.1,
      thick,
    )
  }
  // Far water, its long low islands and the green shore in front of it.
  // The far water is broken all over by thin bars of marsh and slicks of sky.
  for (let i = 0; i < 260; i++) {
    const side = i % 2,
      y = 40 + die() * 165,
      x = die() * 2000 - 60,
      long = 140 + die() ** 1.6 * 1100
    mark(
      side,
      `${x},${y} ${x + long * 0.5},${y + (die() - 0.5) * 5} ${x + long},${y + (die() - 0.4) * 6}`,
      die() < 0.6 ? 'rgba(68,90,96,.62)' : 'rgba(170,186,204,.55)',
      0.8,
      0.9 + die() * die() * y * 0.03,
    )
  }
  for (const [side, t, w] of [
    [0, '-40,186 200,181 420,176 640,180 830,184', 9],
    [0, '540,142 700,146 900,150 1100,143 1300,150', 7],
    [0, '1150,168 1350,160 1560,176 1800,186 1960,182', 12],
    [0, '620,122 800,126 960,120', 4],
    [0, '1300,108 1500,112 1700,104', 4],
    [1, '300,190 520,183 700,194', 9],
    [1, '380,160 600,166 820,158 1060,184', 16],
    [1, '1300,150 1500,160 1700,152 1960,168', 11],
    [1, '1420,196 1650,205 1960,198', 14],
  ])
    mark(side, t, 'rgb(66,86,88)', 1, w)
  for (const [side, t, color] of [
    [
      0,
      '-60,226 260,236 520,224 900,232 1200,226 1600,238 1960,228 1960,268 1500,262 1100,282 800,262 400,270 -60,258',
      'rgba(72,88,66,.85)',
    ],
    [1, '-60,222 300,232 700,222 1000,230 1060,262 700,268 400,250 -60,262', 'rgba(76,92,68,.85)'],
    [1, '290,412 520,420 760,436 700,452 480,442 290,440', 'rgba(76,88,60,.75)'],
    [1, '700,386 1000,392 1300,412 1250,428 900,414 700,404', 'rgba(80,90,62,.7)'],
  ])
    mark(side, t, color, 3)
  // The shadows of the clouds, ragged and dark over the left middle.
  for (const [x, y, w, h, n, a] of [
    [930, 262, 300, 26, 16, 0.46],
    [1530, 372, 300, 24, 16, 0.5],
    [120, 306, 220, 14, 7, 0.36],
    [1900, 250, 130, 14, 5, 0.34],
  ])
    for (let i = 0; i < n; i++) {
      const u = x + (die() - 0.5) * w * 1.6,
        v = y + (die() - 0.5) * h * 1.3,
        r = w * (0.16 + die() * 0.26),
        t = h * (0.3 + die() * 0.5)
      mark(
        0,
        `${u - r},${v} ${u - r * 0.3},${v - t} ${u + r * 0.5},${v - t * die()} ${u + r},${v} ${u + r * 0.2},${v + t * die()} ${u - r * 0.5},${v + t * 0.6}`,
        `rgba(48,62,68,${a})`,
        4,
      )
    }
  // The reach that swings round the point from the upper right.
  mark(1, '1120,152 1260,178 1330,212 1500,236 1700,256 1960,292', 'rgb(98,116,138)', 1.5, 34)
  mark(1, '1180,160 1040,190 880,196 720,205', 'rgb(104,122,142)', 1.5, 16)
  // Pale banks braiding across, the longest of them looping back on itself.
  for (const [side, t, w] of [
    [0, '330,500 470,516 560,522 700,540 900,552 1010,566', 13],
    [0, '420,508 450,514', 16],
    [0, '-20,512 180,526 330,552 470,560', 8],
    [0, '1020,506 1100,516 1260,530 1400,532', 9],
    [0, '1200,575 1330,592 1450,590 1620,612 1960,622', 10],
    [0, '720,636 790,632 850,646', 24],
    [0, '900,640 1000,660 1060,668 1180,664', 17],
    [0, '490,606 560,614', 12],
    [0, '600,470 720,484 840,488', 9],
    [0, '80,378 260,392 420,394', 5],
    [1, '320,356 420,358 500,366', 7],
    [1, '1140,398 1500,404 1700,388 1880,370 1960,352', 11],
    [1, '1090,522 1190,512 1320,528 1480,534 1640,520 1960,512', 9],
    [1, '1290,548 1330,534 1450,538 1540,560 1700,566', 14],
    [1, '1440,566 1620,582 1800,574', 18],
    [1, '300,628 520,646 800,652 960,646 1100,650 1250,640', 14],
    [1, '960,648 1010,664 1180,678 1340,680 1380,658 1260,640', 9],
    [1, '1420,652 1520,640 1640,650 1720,668 1600,692 1440,676 1420,652', 7],
    [1, '1700,652 1760,688 1880,712 1960,740', 9],
    [1, '320,590 520,606 700,606', 7],
    [1, '1060,688 1250,702 1430,712 1560,716 1650,742 1500,752', 12],
    [1, '330,700 560,718 760,716', 8],
    [1, '1250,300 1450,292 1600,300', 6],
  ])
    mark(side, t, side ? 'rgb(168,156,136)' : 'rgba(150,134,112,.6)', side ? 1 : 2.5, w)
  // Wet channels: dark brown mud where they have drained, slate where water stands.
  for (const [side, t, color, w] of [
    [1, '480,728 700,748 960,752 1200,756 1420,762 1640,770 1960,772', 'rgb(84,78,76)', 46],
    [1, '1380,752 1560,760 1760,770 1960,776', 'rgb(90,100,118)', 34],
    [1, '320,684 600,698 900,690 1100,700', 'rgb(92,84,76)', 20],
    [1, '1380,630 1500,620 1700,628 1960,640', 'rgb(90,84,82)', 26],
    [1, '1700,540 1820,548 1960,540', 'rgb(94,104,122)', 34],
    [1, '1300,590 1150,596 900,586 640,570 500,560', 'rgb(94,88,76)', 13],
    [1, '360,796 600,806 800,810 1000,812', 'rgb(102,96,86)', 20],
    [1, '640,838 900,842 1200,846 1500,848 1960,852', 'rgb(94,100,108)', 22],
    [0, '1280,690 1500,706 1700,712 1960,722', 'rgb(100,90,80)', 26],
    [0, '-60,590 100,606 300,622 420,640', 'rgb(128,122,124)', 26],
  ])
    mark(side, t, color, 1.5, w)
  // The road's broad bank of pale sand, with the track along its lip.
  mark(
    0,
    '-80,584 200,602 420,628 600,652 900,688 1200,694 1500,704 1960,714 1960,862 1620,828 1200,798 900,772 600,748 300,712 -80,668',
    'rgb(146,134,122)',
    1.5,
  )
  mark(0, '-60,628 250,672 600,712 900,744 1200,766 1500,788 1960,824', 'rgb(174,162,148)', 1.5, 15)
  mark(0, '-60,667 300,712 600,745 900,772 1200,798 1500,818 1960,856', 'rgb(190,180,164)', 0.8, 7)
  mark(1, '-60,824 300,862 700,922 1100,976 1300,1000', 'rgb(164,150,134)', 2, 66)
  // Ragged ground at every size: tussocks, rust weed, bare tan and damp hollows, browner to the left
  // and nearer the pad. One path to a colour, so that the softening is paid once.
  for (const [color, n, soft, left, right] of [
    ['rgba(64,60,42,.4)', 900, 0.7, 1, 0.8],
    ['rgba(128,100,76,.3)', 260, 1, 1, 0.35],
    ['rgba(170,152,124,.32)', 260, 0.8, 0.55, 1],
    ['rgba(100,102,68,.38)', 420, 1.2, 0.6, 1],
    ['rgba(96,76,62,.34)', 130, 7, 1, 0.5],
    ['rgba(172,150,122,.3)', 110, 7, 0.7, 1],
    // The left of the picture is the more broken ground.
    ['rgba(52,48,32,.5)', 700, 0.5, 1, 0],
    ['rgba(178,160,130,.36)', 260, 0.7, 1, 0],
  ]) {
    const big = soft > 5
    const dots = []
    for (let i = 0; i < n; i++) {
      const side = die() < left / (left + right) ? 0 : 1,
        y = 180 + die() ** 0.85 * 1020,
        x = side ? die() * 1960 : die() * 2660 - 700,
        w = (big ? 40 + die() * 130 : 3 + die() ** 3 * 44) * (0.25 + y / 800),
        h = w * (0.07 + die() * 0.17)
      // Far off on the right the video's ground is smooth.
      if (side && y < 360 && i % 3) continue
      const [u, v] = lay(side, x, y)
      dots.push([u, v, Math.abs(lay(side, x + w, y)[0] - u), Math.abs(lay(side, x, y + h)[1] - v)])
    }
    soften(
      g,
      soft,
      () => {
        g.fillStyle = color
        g.beginPath()
        for (const [u, v, a, b] of dots) {
          // A torn outline: eight points, each at its own reach.
          for (let k = 0; k < 8; k++) {
            const reach = 0.35 + 1.3 * die(),
              x = u + Math.cos(k * 0.785) * a * reach,
              y = v + Math.sin(k * 0.785) * Math.max(0.8, b) * reach
            g[k ? 'lineTo' : 'moveTo'](x, y)
          }
          g.closePath()
        }
        g.fill()
      },
      false,
    )
  }
  // The near channel bends away out of the picture between soft sandy banks, and the wet ground
  // below it breaks up into the mud.
  const reach =
    '-760,640 -520,628 -300,646 -80,668 300,712 600,748 900,773 1200,798 1500,820 1960,858 1960,906 1500,902 1200,892 900,866 600,838 300,802 -80,772 -300,748 -520,722 -760,738'
  mark(
    0,
    '-760,634 -520,621 -300,640 -80,662 300,704 600,740 900,765 1200,790 1500,812 1960,850',
    'rgba(170,154,132,.8)',
    6,
    16,
  )
  mark(0, reach, 'rgb(74,88,94)', 3.5)
  mark(0, '-700,676 -300,694 100,736 500,774 900,806 1300,838 1700,864', 'rgba(104,116,116,.55)', 6, 18)
  mark(0, '1150,848 1400,862 1700,868 1960,880 1960,900 1600,897 1300,880', 'rgb(98,112,108)', 4)
  mark(
    0,
    '-760,742 -520,724 -300,750 -80,774 300,802 600,838 900,866 1200,892 1500,903 1960,908 1960,1012 1400,1006 1200,988 900,968 600,944 300,914 -80,904 -400,880 -760,892',
    'rgb(124,110,90)',
    5,
  )
  mark(
    0,
    '-760,908 -520,892 -240,920 -80,906 130,924 300,914 460,938 600,944 760,930 900,968 1050,960 1200,990 1400,1008 1960,1014 1960,1150 1500,1142 1300,1112 1200,1134 1000,1086 900,1102 700,1050 600,1078 440,1030 300,1058 100,1012 -80,1052 -300,1010 -520,1060 -760,1040',
    'rgba(78,86,82,.82)',
    9,
  )
  mark(0, '1100,1040 1350,1050 1700,1090 1800,1130 1500,1130 1250,1100', 'rgba(104,112,96,.8)', 8)
  mark(
    0,
    '-760,1070 -300,1040 -80,1054 300,1060 600,1080 900,1104 1200,1136 1960,1145 1960,1260 -760,1260',
    'rgb(140,122,102)',
    6,
  )
  mark(1, '-60,862 100,880 160,905 60,900 -60,890', 'rgb(80,100,100)', 2)
  mark(0, '-40,800 300,826 620,862 700,900 420,900 100,860', 'rgba(86,90,62,.75)', 5)
  mark(
    0,
    '-80,906 300,914 600,944 900,968 1200,990 1400,1008 1960,1014 1960,1150 1500,1142 1200,1134 900,1102 600,1078 300,1058 -80,1052',
    'rgb(64,74,78)',
    1,
  )
  mark(0, '1100,1040 1350,1050 1700,1090 1800,1130 1500,1130 1250,1100', 'rgba(104,112,96,.8)', 8)
  mark(
    0,
    '-80,1054 300,1060 600,1080 900,1104 1200,1136 1960,1145 1960,1260 -80,1260',
    'rgb(140,126,110)',
    1.5,
  )
  mark(1, '-60,862 100,880 160,905 60,900 -60,890', 'rgb(80,100,100)', 2)
  // The spit and the near shore are rough too: weed, rust and bare patches, clear of the water.
  for (const [color, n] of [
    ['rgba(66,60,44,.45)', 260],
    ['rgba(122,90,70,.4)', 220],
    ['rgba(170,150,122,.45)', 200],
  ])
    for (let i = 0; i < n; i++) {
      const low = die() < 0.6,
        x = die() * 2100 - 700,
        y = low ? 1085 + die() * 150 + x * 0.04 : 800 + die() * 130 + x * 0.1,
        w = 6 + die() ** 3 * 60
      mark(
        0,
        `${x},${y} ${x + w * 0.4},${y - die() * 7} ${x + w},${y + die() * 5} ${x + w * 0.5},${y + die() * 7}`,
        color,
        0.8,
      )
    }
  // Right of the tower: dark scrub along the near shore and the teal pond by the pad.
  mark(
    1,
    '500,836 640,848 800,866 1000,892 1150,915 1280,942 1200,950 1000,915 800,892 600,862',
    'rgb(82,84,62)',
    2.5,
  )
  mark(1, '1400,972 1450,948 1540,940 1620,956 1600,990 1520,1000 1440,996', 'rgb(98,112,104)', 1.5)
  mark(1, '1400,972 1450,946 1540,938 1630,955', 'rgba(72,80,56,.9)', 1.5, 9)
  for (const at of ['150,772', '300,910', '1290,900', '660,850', '830,860', '1180,610', '560,690', '95,915'])
    mark(0, `${at} ${+at.split(',')[0] + 22},${+at.split(',')[1] + 2}`, 'rgba(48,56,40,.9)', 0.8, 11)
  // Ponds and blue grey bands across the far marsh on the right, smaller the farther off they lie.
  for (let i = 0; i < 150; i++) {
    const side = i % 5 ? 1 : 0,
      y = 40 + die() ** 1.3 * 400,
      x = side ? 250 + die() * 1700 : die() * 1500 - 300,
      long = (0.25 + die() * die()) * (60 + y * 0.9),
      thick = 1.5 + die() * y * 0.035,
      kind = die()
    mark(
      side,
      `${x},${y} ${x + long * 0.3},${y - thick * die()} ${x + long * 0.65},${y + (die() - 0.5) * thick * 2} ${x + long},${y + (die() - 0.3) * 7}`,
      kind < 0.45 ? 'rgba(122,142,166,.85)' : kind < 0.75 ? 'rgba(78,94,108,.8)' : 'rgba(164,172,178,.6)',
      0.8,
      thick,
    )
  }
  // The far country runs into the haze.
  const haze = g.createLinearGradient(0, 0, 0, 130)
  haze.addColorStop(0, 'rgba(146,164,184,1)')
  haze.addColorStop(0.25, 'rgba(130,150,172,.35)')
  haze.addColorStop(1, 'rgba(130,148,166,0)')
  g.fillStyle = haze
  g.fillRect(0, -20, 2048, 160)
  // Faint steam stands off the works on the far shore: a few soft heads drifting up and right.
  for (const [x, y, r, a] of [
    [872, 154, 17, 0.3],
    [862, 138, 13, 0.24],
    [950, 154, 20, 0.36],
    [966, 134, 18, 0.32],
    [988, 118, 15, 0.26],
    [1010, 104, 18, 0.18],
    [766, 148, 11, 0.24],
  ])
    mark(
      1,
      `${x - r},${y} ${x - r * 0.5},${y - r * 0.7} ${x + r * 0.4},${y - r * 0.8} ${x + r},${y - r * 0.1} ${x + r * 0.3},${y + r * 0.5} ${x - r * 0.6},${y + r * 0.4}`,
      `rgba(226,230,236,${a})`,
      4,
    )
  // Measured colour: what each eighth of the sheet must be multiplied by to come out as the drone's
  // camera had it, blended from cell to cell.
  const sown = g.getImageData(0, 0, N, 604),
    pix = sown.data
  for (let y = 0; y < 604; y++) {
    const v = Math.min(Math.max((y / 604) * GAIN.length - 0.5, 0), GAIN.length - 1.001),
      j = Math.floor(v)
    for (let x = 0; x < N; x++) {
      const u = Math.min(Math.max((x / N) * 8 - 0.5, 0), 6.999),
        i = Math.floor(u),
        at = (y * N + x) * 4
      for (let k = 0; k < 3; k++) {
        const top = GAIN[j][i * 3 + k] * (i + 1 - u) + GAIN[j][i * 3 + 3 + k] * (u - i),
          low = GAIN[j + 1][i * 3 + k] * (i + 1 - u) + GAIN[j + 1][i * 3 + 3 + k] * (u - i)
        pix[at + k] *= (top + (low - top) * (v - j)) / 100
      }
    }
  }
  g.putImageData(sown, 0, 0)
  g.restore()
  seed = 470764757
  // The split screen's longer view, in a one and a half times enlargement of its own picture.
  const down = () => g.setTransform(1.6 / 1.5, 0, 0, 1.6 / 1.5, 0, 456)
  down()
  g.save()
  g.beginPath()
  g.rect(-100, 143, 2200, 1100)
  g.clip()
  band(143, 940, [
    [143, 'rgb(184,196,204)'],
    [285, 'rgb(150,163,172)'],
    [330, 'rgb(100,116,128)'],
    [420, 'rgb(108,112,104)'],
    [560, 'rgb(136,130,114)'],
    [700, 'rgb(142,128,110)'],
    [840, 'rgb(168,148,130)'],
    [1083, 'rgb(172,150,130)'],
  ])
  streaks(40, 150, 285, 1800, 90, 300, 7, 'rgba(108,128,142,.85)', 1.5)
  streaks(110, 350, 380, 1600, 190, 170, 6, 'rgba(96,108,80,.55)', 1)
  streaks(100, 450, 420, 1600, 280, 140, 5, 'rgba(172,160,138,.65)', 0.7)
  streaks(60, 700, 440, 1300, 320, 160, 5, 'rgba(96,94,84,.45)', 0.7)
  tufts(420, 350, 360, 1600, 330, 4, 'rgba(78,90,64,.5)')
  streaks(46, 800, 370, 1180, 200, 300, 9, 'rgba(96,98,90,.6)', 1)
  streaks(34, 800, 390, 1180, 200, 260, 7, 'rgba(180,166,146,.8)', 1)
  streaks(18, 700, 300, 1300, 40, 380, 6, 'rgba(104,124,140,.85)', 1)
  // The broad water on the left, with the green point between it and the channels.
  shape(
    '-40,330 120,335 250,345 200,372 90,398 30,430 10,480 20,560 30,620 90,660 200,680 300,700 420,730 470,780 500,830 420,850 250,870 100,900 -40,920',
    'rgb(128,142,148)',
    2.5,
  )
  shape('30,620 90,662 200,682 320,704 420,732 480,790 530,830', 'rgb(166,156,136)', 2, 9)
  shape('-40,740 90,750 200,790 300,830 340,880 240,900 100,890 -40,880', 'rgba(164,153,138,.85)', 14)
  shape('300,748 420,760 500,800 520,830 420,810 330,800 260,775', 'rgba(150,152,140,.7)', 10)
  shape(
    '25,432 90,390 180,365 290,352 320,368 260,392 262,440 290,520 340,570 450,615 560,650 680,690 640,720 520,710 400,700 250,675 120,655 50,600 20,520',
    'rgb(100,106,96)',
    5,
  )
  shape('60,420 140,384 230,370 200,420 120,470 60,500 40,460', 'rgba(102,112,88,.8)', 16)
  // Three long channels swinging round from the far end of the road, pale banks between.
  for (const [t, color, w] of [
    [
      '252,398 268,430 280,480 320,530 400,570 520,615 640,655 760,680 880,700 980,722 1070,735',
      'rgb(112,128,138)',
      26,
    ],
    ['290,394 320,430 380,480 470,520 560,560 660,600 780,632 900,660 1000,668', 'rgb(152,142,122)', 13],
    [
      '296,385 340,420 420,455 520,495 620,540 720,578 820,605 920,630 1020,648 1090,660 1180,678 1300,706 1420,740',
      'rgb(108,124,136)',
      30,
    ],
    [
      '315,370 350,400 440,440 560,480 660,515 760,545 860,575 960,603 1080,635 1200,660 1330,695 1460,730 1600,775',
      'rgb(176,164,144)',
      24,
    ],
    ['330,345 318,370 340,385', 'rgb(176,164,144)', 14],
    ['1180,655 1300,685 1420,715 1560,740 1700,765 1920,800', 'rgb(108,116,108)', 18],
    ['1400,690 1550,720 1750,760 1920,772', 'rgb(98,102,88)', 12],
  ])
    shape(t, color, 1.2, w)
  shape('560,600 700,640 860,690 1000,720 1080,750 900,740 700,690 560,640', 'rgba(116,128,110,.8)', 6)
  // Damp stains on the open ground beside the pad.
  for (const t of [
    '10,750 60,722 110,728 180,735 150,755 70,750 20,765',
    '210,738 250,730 268,745 230,752',
    '245,810 280,805 300,830 265,838',
    '0,830 40,820 62,834 20,840',
    '0,862 60,858 80,875 30,884',
    '10,900 80,890 110,915 30,930',
    '70,865 130,860 150,880 100,884',
  ])
    shape(t, 'rgba(78,76,66,.8)', 2)
  shape('100,912 250,900 420,872 650,842', 'rgba(96,82,68,.7)', 2.5, 7)
  streaks(40, 0, 800, 900, 260, 130, 14, 'rgba(108,92,76,.5)', 6)
  streaks(30, 0, 820, 900, 250, 110, 14, 'rgba(168,150,128,.55)', 6)
  // The far lagoon and the hazed shore under the skyline.
  streaks(30, 200, 275, 1700, 90, 260, 5, 'rgba(100,118,130,.8)', 1.5)
  shape('1150,335 1400,345 1700,372 1920,380 1920,366 1600,350 1300,328', 'rgba(108,126,140,.9)', 2)
  // Reaches of open water across the far country on the right, showing pale through the haze.
  for (const [t, color, w] of [
    ['1560,452 1700,458 1820,452 1960,462', 'rgb(112,136,156)', 12],
    ['1320,470 1440,474 1560,482 1660,478', 'rgb(128,146,160)', 8],
    ['1680,484 1800,492 1960,488', 'rgb(122,142,158)', 9],
    ['1100,450 1220,447 1330,452', 'rgb(132,150,164)', 6],
    ['1500,441 1680,436 1960,440', 'rgb(94,108,112)', 5],
  ])
    shape(t, color, 1, w)
  g.restore()
  const far = g.createLinearGradient(0, 143, 0, 430)
  for (const [at, a] of [
    [143, 1],
    [280, 0.85],
    [400, 0.8],
    [428, 0.72],
    [450, 0.36],
    [485, 0.1],
    [520, 0],
  ])
    far.addColorStop((at - 143) / 377, `rgba(166,178,188,${a})`)
  g.fillStyle = far
  g.fillRect(-100, 143, 2200, 380)
  return s
}

// What the drone at the tower head saw of the far bank, the road and the glare on the lagoon, in
// a one and a half times enlargement of its own picture. Colour on one sheet, weight on the other.
function armsMap() {
  const s = sheet()
  for (const g of [s.g, s.road]) g.setTransform(1.2 / 1.5, 0, 0, 1.2 / 1.5, 72, 0)
  s.g.fillStyle = 'rgb(84,86,76)'
  s.g.fillRect(-300, 0, 2600, 1140)
  // The whole sheet counts in full, so only the colour is drawn.
  const shape = (text, color, soft = 1.5, wide) =>
    soften(
      s.g,
      soft,
      () => {
        s.g.fillStyle = s.g.strokeStyle = color
        s.g.lineWidth = wide
        s.g.lineCap = s.g.lineJoin = 'round'
        smoothPath(s.g, pairs(text), !wide)
        if (wide) s.g.stroke()
        else s.g.fill()
      },
      false,
    )
  // A run that widens as it comes nearer.
  const run = (text, color, from, to, soft = 1.2) => {
    const p = pairs(text)
    for (let i = 1; i < p.length; i++) {
      const u = (i - 0.5) / (p.length - 1)
      shape(`${p[i - 1]} ${p[i]}`, color, soft, from + (to - from) * u * u)
    }
  }
  let seed = 23
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  // Two squares of the picture were read off by eye, each enlarged: the road side three times from
  // (800, 220), the lagoon side two and a half times from (0, 220).
  const road = (x, y) => [1200 + x / 2, 330 + y / 2],
    lagoon = (x, y) => [x * 0.6, 330 + y * 0.6],
    plain = (x, y) => [x * 1.5, y * 1.5]
  // An outline or a line through picked points, its long stretches broken up a little.
  const rough = (where, text, amp = 0, step = 16) => {
    const p = text.split(' ').map((q) => where(...q.split(',').map(Number))),
      out = [p[0]]
    for (let i = 1; i < p.length; i++) {
      const [x0, y0] = p[i - 1],
        [x1, y1] = p[i],
        n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / step))
      for (let k = 1; k <= n; k++) {
        const j = k < n ? amp : amp * 0.3
        out.push([
          x0 + ((x1 - x0) * k) / n + (rnd() - 0.5) * j,
          y0 + ((y1 - y0) * k) / n + (rnd() - 0.5) * j * 0.6,
        ])
      }
    }
    return out.map((q) => q.map((c) => c.toFixed(1)).join(',')).join(' ')
  }
  const area = (where, text, color, { amp = 0, soft = 1.2 } = {}) =>
    shape(rough(where, text, amp), color, soft)
  const line = (where, text, color, from, to, soft = 0.8) =>
    run(rough(where, text, 0, 40), color, from, to, soft)
  // The far water under the haze, silver on the left and slate on the right, with long flat shoals.
  for (const [g, tones] of [
    [
      s.g,
      [
        [0, '210,218,223'],
        [0.13, '203,213,220'],
        [0.21, '193,205,212'],
        [0.32, '172,186,195'],
        [0.4, '155,170,180'],
        [0.5, '139,153,165'],
        [0.58, '122,135,148'],
        [0.7, '108,121,136'],
        [1, '104,117,132'],
      ],
    ],
    [s.road, [[0, '255,255,255']]],
  ]) {
    const fill = g.createLinearGradient(-300, 0, 2550, 0)
    for (const [u, tone] of tones) fill.addColorStop(u, `rgb(${tone})`)
    g.fillStyle = fill
    g.fillRect(-300, 300, 2900, 210)
    // Plain ground wherever nothing else is drawn.
    g.fillStyle = g === s.g ? 'rgb(54,55,45)' : '#fff'
    g.fillRect(-300, 510, 2900, 890)
  }
  for (const [text, color] of [
    ['960,240 1040,238 1175,240 1060,243', 'rgb(104,117,131)'],
    ['930,252 1060,254 1230,258 1100,260 960,256', 'rgb(99,111,125)'],
    ['1180,246 1320,247 1600,254 1400,256', 'rgb(101,114,128)'],
    ['900,246 980,247 940,250', 'rgb(108,121,134)'],
    ['1000,263 1200,268 1400,276 1240,274', 'rgb(134,146,160)'],
    ['40,247 200,244 330,248 180,251', 'rgb(160,176,187)'],
    ['260,256 420,252 560,255 400,259', 'rgb(150,166,177)'],
    ['-100,268 90,264 220,268 60,272', 'rgb(222,229,233)'],
    ['420,268 560,264 700,268 560,272', 'rgb(172,186,195)'],
  ])
    area(plain, text, color, { amp: 2, soft: 2 })
  // The bay at the foot of the works, and the green bank this side of it.
  area(plain, '780,276 900,270 952,273 938,288 884,302 780,308', 'rgb(112,125,130)', { soft: 2 })
  area(plain, '780,308 884,301 934,288 918,302 908,322 860,332 780,350', 'rgb(63,73,64)', { soft: 2 })
  // Marsh to the right of the road, hazier with distance.
  const marsh =
    '365,128 500,142 700,150 900,165 1050,195 1200,215 1440,236 2720,292 2720,2100 1900,2060 1340,1500 1050,1270 800,1045 600,760 450,500 345,300 350,250 450,190 440,150'
  area(road, marsh, 'rgb(69,76,75)', { soft: 2 })
  area(
    road,
    '430,215 700,205 1050,250 1440,300 2720,380 2720,2100 1900,2060 700,900 400,350',
    'rgb(57,63,59)',
    { soft: 9 },
  )
  area(road, '470,330 760,330 1100,440 1440,560 2720,880 2720,2100 1900,2060 700,850', 'rgb(48,51,44)', {
    soft: 14,
  })
  area(road, '700,620 900,640 1200,840 1440,980 2720,1630 2720,2100 1900,2060 1000,1000', 'rgb(46,41,33)', {
    soft: 12,
  })
  // Fine combing, all one way.
  for (let i = 0; i < 150; i++) {
    const v = rnd(),
      x = 480 + rnd() * 1450,
      y = 200 + (x - 480) * 0.18 + v * v * 900,
      k = 0.35 + (y - 200) / 900,
      long = (50 + rnd() * 130) * k
    area(
      road,
      `${x},${y} ${x + long * 0.5},${y + long * 0.24} ${x + long},${y + long * 0.56} ${x + long * 0.45},${y + long * 0.34}`,
      ['rgb(39,41,35)', 'rgb(62,64,57)', 'rgb(70,67,57)'][i % 3],
      { amp: 5 * k, soft: 1.5 },
    )
  }
  // Pale threads and bare pans.
  const pan = 'rgb(112,104,91)',
    dull = 'rgb(82,81,73)'
  for (const [text, color, a, b] of [
    ['730,235 800,270 870,300 1020,345 1200,390 1440,462 1900,600', 'rgb(80,84,80)', 2, 7],
    ['905,452 960,480 1000,508 1050,535 1130,580', dull, 3, 5],
    ['1230,452 1290,480 1345,503', 'rgb(88,87,80)', 3, 4],
    ['1370,512 1440,535 1560,585', 'rgb(88,87,80)', 4, 5],
    ['640,450 690,510 760,555 800,600', dull, 4, 6],
    ['830,620 870,655 922,696', 'rgb(94,88,77)', 6, 9],
    ['968,755 1010,785 1086,830', 'rgb(92,85,74)', 8, 9],
    ['1120,880 1150,905 1212,924', pan, 10, 12],
    ['1240,630 1300,655', dull, 4, 5],
    ['1180,226 1300,240 1440,268 1800,320', 'rgb(92,96,96)', 2, 5],
    ['1440,640 1600,700 1900,800', dull, 8, 14],
  ])
    line(road, text, color, a / 2, b / 2)
  for (const [text, color] of [
    ['915,342 955,344 1005,362 960,362', 'rgb(98,99,93)'],
    ['1140,490 1180,487 1220,514 1175,510', dull],
    ['620,288 668,290 640,296', 'rgb(92,95,92)'],
    ['780,290 815,296 800,303', dull],
    ['1370,598 1440,600 1600,650 1700,720 1440,646 1390,630', 'rgb(88,83,76)'],
    ['1302,668 1340,672 1370,700 1440,730 1560,800 1440,782 1400,752 1330,718', pan],
    ['940,714 965,716 985,742 958,738', pan],
    ['1106,850 1135,840 1165,866 1150,882 1120,872', pan],
    ['1500,860 1640,900 1760,985 1640,960', 'rgb(98,90,79)'],
  ])
    area(road, text, color, { amp: 7, soft: 1 })
  // The second water, tan along its rims.
  const second = [
    '525,328 600,372 690,424 760,494 850,564 960,646 1010,706 1080,774 1180,816 1230,886 1300,926 1380,1012 1440,1064 1700,1290 1900,1450',
    '1900,1110 1700,1010 1440,872 1360,816 1210,744 1140,678 1000,602 900,546 790,464 700,396 552,322',
  ]
  area(road, second.join(' '), 'rgb(94,88,81)', { amp: 8 })
  area(
    road,
    '700,436 780,490 860,548 990,630 1060,700 1140,752 1230,800 1300,880 1440,976 1700,1170 1900,1330 1900,1180 1700,1060 1440,908 1350,846 1200,770 1120,700 1000,624 900,566 780,478',
    'rgb(63,58,58)',
    { amp: 9, soft: 4 },
  )
  area(
    road,
    '1208,972 1250,945 1310,958 1345,965 1400,1022 1440,1062 1560,1160 1560,1230 1440,1124 1384,1090 1360,1046 1290,1012',
    'rgb(119,109,94)',
    { amp: 8 },
  )
  area(road, '1296,980 1340,985 1390,1025 1370,1040 1310,1005', 'rgb(66,60,49)', { amp: 6 })
  // Wet sand between the road and the marsh.
  const flat = [
    '385,285 415,370 470,488 550,615 645,752 740,896 860,1025 1010,1150 1170,1285 1400,1470 1650,1670 1980,1960',
    '2100,1840 1900,1640 1700,1470 1440,1250 1300,1150 1200,1060 1110,970 1050,920 990,850 900,790 800,690 740,620 680,570 600,500 570,440 480,380 440,310 420,285',
  ]
  area(road, flat.join(' '), 'rgb(103,96,88)', { amp: 9 })
  area(
    road,
    '520,410 590,470 640,560 740,640 830,740 960,850 1080,980 1190,1080 1330,1210 1440,1300 1440,1360 1250,1230 1100,1110 960,990 830,860 720,740 610,600 540,480',
    'rgb(90,87,87)',
    { amp: 8, soft: 7 },
  )
  for (const [text, color, a, b] of [
    ['470,400 540,520 640,660 760,800 880,930 1040,1060', 'rgb(117,103,91)', 8, 30],
    ['700,690 790,810 900,940', 'rgb(78,70,61)', 5, 8],
    ['1000,1060 1120,1140 1250,1240 1440,1390', 'rgb(82,75,68)', 5, 12],
    ['860,880 980,1000 1100,1090', 'rgb(110,101,92)', 6, 16],
  ])
    line(road, text, color, a / 2, b / 2, 2)
  // The road: a broad worn band, its two tracks parted by a darker seam, a bright kerb at the water.
  const middle =
    '447,190 436,232 372,276 412,372 468,488 545,612 640,752 735,896 850,1025 1000,1150 1170,1290 1400,1470 1600,1640 1960,1950'
  line(road, middle, 'rgb(98,89,80)', 13, 74, 1.2)
  line(road, middle, 'rgb(119,110,99)', 11, 58, 1)
  line(
    road,
    '392,300 432,390 488,502 566,618 662,752 758,884 880,1012 1030,1132 1200,1266 1440,1452 1700,1670 2000,1930',
    'rgb(134,124,111)',
    3,
    20,
    1,
  )
  line(
    road,
    '372,292 408,378 462,494 540,620 632,758 724,902 836,1032 984,1156 1150,1290 1390,1476 1600,1656 1920,1950',
    'rgb(88,80,71)',
    1.5,
    9,
    1,
  )
  line(
    road,
    '405,215 365,250 340,268 350,312 420,414 450,500 505,604 604,764 722,960 805,1048 905,1132 1054,1272 1204,1392 1344,1502 1500,1640 1840,1960',
    'rgb(163,156,144)',
    2.2,
    8,
    0.6,
  )
  // Water between the spit and the road, darker as it comes nearer.
  const canal = [
    '250,290 262,350 288,480 295,640 310,760 350,870 400,950 460,1040 500,1110 590,1210 680,1350 810,1500 900,1700 1000,1990',
    '1870,1990 1520,1670 1335,1506 1045,1276 895,1136 795,1052 712,962 594,768 496,606 442,502 412,416 340,312 326,275',
  ]
  area(road, canal.join(' '), 'rgb(74,84,86)', { amp: 5 })
  area(road, '252,292 330,285 420,440 440,520 295,540', 'rgb(93,104,107)', { soft: 10 })
  area(
    road,
    '330,800 590,780 720,980 900,1150 1330,1510 1850,1990 1000,1990 800,1480 590,1200 420,950',
    'rgb(58,67,65)',
    { soft: 16 },
  )
  area(road, '560,1150 880,1150 1330,1510 1850,1990 1000,1990 800,1480', 'rgb(48,55,51)', { soft: 16 })
  // The near verge of the road, with a few dark tufts.
  line(road, '478,622 520,690 560,760', 'rgb(52,48,38)', 8, 16, 1)
  for (let i = 0; i < 26; i++) {
    const [x, y] = [
      [330, 800],
      [370, 910],
      [550, 1190],
      [630, 1285],
      [700, 1380],
      [480, 1090],
    ][i % 6]
    area(
      road,
      `${x},${y + rnd() * 30} ${x + 16},${y + rnd() * 30} ${x + 8},${y + 12 + rnd() * 30}`,
      'rgb(30,29,23)',
      { amp: 6 },
    )
  }
  // The lagoon on the left: grey-green water, silver toward the sun, tan flats and dark low islands.
  area(
    lagoon,
    '-100,196 600,190 1100,176 1500,170 1930,150 1930,330 1600,480 1280,520 1060,700 1040,790 1110,900 1160,1010 1050,1240 880,1640 -100,1640',
    'rgb(124,136,138)',
    { soft: 26 },
  )
  area(lagoon, '-100,190 700,200 900,330 800,560 420,640 -100,560', 'rgb(146,155,158)', { soft: 50 })
  area(lagoon, '-100,60 260,90 460,190 420,330 160,400 -100,400', 'rgb(200,206,208)', { soft: 40 })
  area(lagoon, '330,640 700,700 900,850 880,1010 560,980 250,960 200,800', 'rgb(147,151,152)', {
    soft: 30,
  })
  area(lagoon, '700,960 1060,900 1140,1010 1040,1240 760,1240', 'rgb(119,118,107)', { soft: 26 })
  area(
    lagoon,
    '-100,470 180,470 440,520 500,560 360,640 330,690 236,750 178,800 250,850 170,940 90,985 -100,1010',
    'rgb(129,126,122)',
    { amp: 5, soft: 3 },
  )
  line(lagoon, '360,640 340,690 240,748 180,798 246,846 172,936 90,984 -60,1008', 'rgb(174,179,181)', 7, 9, 3)
  area(lagoon, '-100,1090 200,1070 560,1010 820,1030 1040,1090 880,1640 -100,1640', 'rgb(127,121,111)', {
    amp: 8,
    soft: 12,
  })
  const isle = 'rgb(40,42,38)'
  for (const [text, color] of [
    ['-60,154 200,148 450,146 700,152 960,160 620,176 300,187 -60,192', 'rgb(133,147,155)'],
    ['0,352 50,340 120,350 60,360', 'rgb(104,116,118)'],
    ['155,430 210,396 290,385 380,402 330,430 260,456 170,456', 'rgb(66,79,78)'],
    ['300,436 370,428 415,434 330,446', 'rgb(70,78,75)'],
    ['350,478 410,467 442,472 380,485', 'rgb(66,72,69)'],
    ['450,450 480,444 516,449 480,456', 'rgb(72,79,77)'],
    ['-60,438 60,432 108,438 -20,452', 'rgb(72,80,78)'],
    ['-60,474 90,456 148,462 100,494 -60,512', 'rgb(66,72,69)'],
    ['-60,622 170,590 390,561 470,578 420,584 290,606 130,632 -60,648', isle],
    ['420,592 470,585 512,589 470,600', isle],
    ['502,568 560,562 596,566 540,572', isle],
    ['232,798 260,768 340,756 378,770 360,795 290,814 240,812', isle],
    [
      '-60,1000 100,990 185,996 194,1022 240,1030 270,1000 400,970 470,966 552,986 520,1004 440,1020 300,1046 230,1060 200,1080 130,1070 70,1092 -60,1140',
      isle,
    ],
    ['828,1040 850,1014 900,1004 962,1003 950,1022 900,1054 850,1056', isle],
    ['262,1146 290,1124 385,1134 370,1160 290,1168', isle],
    ['36,1140 70,1116 96,1124 70,1146', isle],
    ['-60,1190 60,1180 130,1215 60,1260 -60,1260', isle],
    ['840,986 885,984 860,994', isle],
    ['400,1160 470,1140 500,1170 440,1200', 'rgb(92,86,75)'],
    ['580,1230 640,1200 640,1240 590,1262', 'rgb(82,82,76)'],
  ])
    area(lagoon, text, color, { amp: 5, soft: 1.2 })
  line(
    lagoon,
    '480,962 556,972 612,936 700,916 796,906 832,956 826,986 750,1000 684,988 648,966',
    isle,
    6,
    12,
    2.6,
  )
  for (let i = 0; i < 40; i++) {
    const x = 120 + rnd() * 560,
      y = 1070 + rnd() * 150,
      w = 8 + rnd() * 26
    area(
      lagoon,
      `${x},${y} ${x + w},${y - 4} ${x + w * 0.8},${y + 8}`,
      i % 2 ? 'rgb(96,88,76)' : 'rgb(140,135,125)',
      { amp: 6, soft: 1.6 },
    )
  }
  // Long soft lanes of light.
  for (const [text, tone, a, b] of [
    ['-60,258 120,264 260,272', 'rgb(176,184,188)', 10, 12],
    ['-60,120 60,112 180,96', 'rgb(224,230,232)', 6, 4],
    ['420,560 640,640 900,700', 'rgb(140,150,152)', 14, 40],
    ['620,860 820,800 1000,760', 'rgb(136,146,147)', 16, 34],
  ])
    line(lagoon, text, tone, a, b, 9)
  // The near headland behind the ship, a thin line of foam along it, with the inner water beside it.
  const shore =
    '879,287 781,304 691,338 625,360 595,390 574,404 520,428 482,455 450,480 428,508 420,530 428,556 444,580 456,602 466,626 468,642 448,670 428,696 410,730 380,800 350,890'
  area(plain, `${shore} 760,890 730,760 700,600 692,470 730,410 800,362 866,308`, 'rgb(45,47,41)', { amp: 3 })
  area(plain, '600,378 700,345 850,306 830,335 700,385 620,410', 'rgb(58,69,51)', { soft: 9 })
  area(plain, '470,500 640,470 700,560 720,660 560,640 480,590', 'rgb(38,40,34)', { soft: 24 })
  area(plain, '480,640 720,640 830,890 380,890', 'rgb(50,46,38)', { soft: 18 })
  area(plain, '428,512 446,500 452,520 442,552 446,570 432,554', 'rgb(84,76,67)', {
    amp: 7,
    soft: 3,
  })
  line(plain, shore, 'rgb(150,155,152)', 2, 3.6, 0.9)
  area(
    plain,
    '781,386 726,403 702,430 689,470 686,517 696,558 708,594 720,631 753,675 800,760 860,890 960,890 890,760 825,649 789,594 776,552 765,533 760,469 782,405',
    'rgb(108,115,113)',
    { amp: 4 },
  )
  area(plain, '700,560 780,560 890,760 960,890 860,890 800,760', 'rgb(66,72,68)', { soft: 16 })
  // The spit: brown olive, a shallow pale pond on its far side, rough dunes at the near end.
  const spit =
    '782,405 800,390 842,325 884,316 888,340 896,380 898,433 903,473 917,510 933,537 953,567 967,590 997,623 1027,670 1070,722 1105,790 1140,890 960,890 825,649 789,594 776,552 765,533 760,469'
  area(plain, spit, 'rgb(57,55,43)', { amp: 5 })
  area(plain, '800,392 846,330 880,325 884,350 840,420 790,430', 'rgb(66,71,62)', { soft: 8 })
  area(plain, '800,600 960,600 1010,660 1060,730 850,740', 'rgb(52,46,37)', { soft: 14 })
  area(
    road,
    '176,306 214,290 216,350 226,420 220,500 240,560 232,610 196,642 242,690 232,712 186,740 208,790 214,830 234,880 226,902 172,892 146,846 118,786 60,740 40,560 110,500 152,430 178,372',
    'rgb(112,116,112)',
    { amp: 6 },
  )
  area(road, '168,560 184,590 172,640 158,630', 'rgb(66,64,52)', { amp: 4 })
  for (let i = 0; i < 150; i++) {
    const x = 90 + rnd() * 560,
      y = 960 + rnd() * 540,
      w = 6 + rnd() * 20
    if (x > 330 + (y - 960) * 0.75) continue
    area(
      road,
      `${x},${y} ${x + w},${y + 3} ${x + w * 0.7},${y + 8}`,
      i % 2 ? 'rgb(38,34,27)' : 'rgb(74,68,52)',
      { amp: 4, soft: 0.8 },
    )
  }
  // Dunes and low growth on the headland.
  for (let i = 0; i < 170; i++) {
    const y = 470 + rnd() * 290,
      x = 480 + rnd() * 230,
      w = 3 + rnd() * 9
    if (x < 470 && y < 600) continue
    area(
      plain,
      `${x},${y} ${x + w},${y + 1} ${x + w * 0.6},${y + 3}`,
      i % 2 ? 'rgb(33,34,28)' : 'rgb(58,57,47)',
      { amp: 2, soft: 0.8 },
    )
  }
  return s
}
// Where the two drones of the later shots stood: the sheet above is read back through these.
export const padViews = () =>
  [
    [308.41, 97.54, -23.7, -0.008843, 0.737214, 0.009651, 0.675532],
    [164, 133, -284.1, -0.020244, 0.966893, 0.081192, 0.241073],
    [-46.4, 147, -145.5, 0.009759, 0.988268, 0.071707, -0.134497],
  ].map(([x, y, z, ...q]) => {
    const cam = new T.PerspectiveCamera(40.1, 16 / 9, 1, 1e5)
    cam.position.set(x, y, z)
    cam.quaternion.set(...q)
    cam.updateMatrixWorld()
    return cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse)
  })
