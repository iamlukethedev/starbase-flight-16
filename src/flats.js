import * as T from 'three'

// The tidal flats around the pad as they lay on launch day. Outlines were measured in the
// picture of two cameras and are laid back on the ground through those cameras' poses.
const R = Math.PI / 180,
  N = 2048
export const SPAN = [-1100, -900, 3000]
const tower = { pos: [-19.4, 145.8, -8.4], yaw: 24.9, pitch: -32.7, roll: 3.6, fov: 59.3 },
  drone = { pos: [-22.8, 138.5, -151], yaw: 82.6, pitch: -4.5, roll: 0, fov: 40.1 },
  flats = { pos: [294.7, 99.6, -22.6], yaw: 175, pitch: -0.9, roll: 0, fov: 40.1 }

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

function canvas() {
  const c = document.createElement('canvas')
  c.width = c.height = N
  return c.getContext('2d', { willReadFrequently: true })
}
function pen(g, cam, span = SPAN) {
  const { at, pos } = cam.at ? cam : lay(cam),
    k = N / span[2]
  const put = ([x, y]) => {
    const d = at(x, y),
      t = Math.min(-pos[1] / Math.min(d[1], -0.0005), span[2] * 1.8)
    return [(pos[0] + d[0] * t - span[0]) * k, (pos[2] + d[2] * t - span[1]) * k]
  }
  return {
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
// Red is open water, green is scrub, blue runs from brown soil (0) over mud to pale sand (1).
const MUD = '#000080',
  SOIL = '#000028',
  SAND = '#0000ff',
  BUSH = '#00ff30',
  HEATH = '#009030',
  THIN = '#006058',
  WATER = '#ff0080',
  SHOAL = '#780080'
const isles =
  '325,77,112,26 450,103,118,21 545,72,100,20 600,50,80,11 350,262,95,46 490,255,60,27 415,187,98,17 495,157,65,9 560,15,60,10 640,28,60,7 720,50,40,4 728,75,14,3 730,92,18,3 590,93,14,3 875,190,22,9 855,75,50,7 900,83,32,7 820,62,40,5 972,74,32,10 990,98,18,4 885,28,36,5 845,268,30,12 775,147,16,6 762,160,20,8 970,142,14,4 942,343,25,11 800,375,25,13 1218,188,12,5 1185,182,14,6'
const shore =
  '1280,205 1215,222 1150,238 1100,258 1072,285 1060,320 1048,360 1025,400 1000,428 930,440 880,458 835,480 790,490'

export function flatsMap() {
  const g = canvas()
  g.fillStyle = MUD
  g.fillRect(0, 0, N, N)
  // North side, seen from the drone that circles the pad after the last catch.
  let p = pen(g, flats)
  p.area('-400,365 1700,365 1700,520 1000,560 600,540 300,512 -400,480', HEATH)
  for (const [t, w] of [
    ['-300,470 60,472 260,476 420,474', 3],
    ['120,496 330,492 520,503 760,520', 6],
    ['860,470 1000,462 1130,460 1250,474', 5],
    ['930,490 1080,484 1300,492', 6],
    ['300,440 520,446 700,444', 3],
    ['-200,430 60,436 220,432', 3],
    ['900,430 1080,440 1190,430 1400,436', 4],
    ['760,410 900,408 1010,414', 2],
  ])
    p.band(t, w, '#000098')
  p.area('-400,508 0,520 300,536 660,548 600,556 300,555 0,536 -400,524', WATER)
  p.band('-400,488 0,506 300,522 660,543', 11, SAND)
  p.area('-400,540 0,540 300,558 560,562 560,574 250,570 0,564 -400,556', THIN)
  p.area('-400,560 0,565 250,572 560,578 560,600 250,598 0,592 -400,586', WATER)
  // Inland side, from the drone behind the tower.
  p = pen(g, drone)
  p.area('950,284 1100,280 1500,300 1900,560 1900,900 1280,640 1180,540 1090,440 1000,350', BUSH)
  p.area(
    '420,530 440,490 490,450 530,425 570,408 640,398 700,392 715,440 705,530 730,600 760,800 300,900 470,640 455,590',
    HEATH,
  )
  p.area(
    '-3000,240 640,232 840,236 850,300 700,366 520,374 400,352 280,372 100,364 -300,372 -3000,310',
    WATER,
  )
  p.area('690,440 715,420 745,440 760,560 800,720 840,900 740,900 712,580', WATER)
  p.area('850,330 872,320 880,370 875,440 878,520 850,500 842,430', SHOAL)
  p.area('880,326 893,360 890,430 910,500 960,580 1040,690 1180,900 840,900 850,520 878,520 884,440', HEATH)
  p.area(
    '885,315 905,310 925,360 960,420 1010,500 1075,580 1150,660 1420,900 1180,900 1000,620 930,530 902,440 895,370',
    WATER,
  )
  p.area(
    '940,315 1000,390 1080,470 1160,550 1270,650 1500,860 1440,900 1180,640 1080,550 1000,450 950,370',
    '#0000a0',
  )
  p.area(
    '938,278 914,312 950,370 1000,450 1080,550 1180,640 1420,850 1470,850 1200,620 1110,530 1030,440 975,370 932,312 952,278',
    SAND,
  )
  p.area('985,328 1060,372 1130,420 1230,488 1400,600 1400,640 1220,512 1120,444 1050,392', '#0000a8')
  p.band('1050,300 1100,318 1160,346', 5, '#0000a8')
  p.band('1240,455 1290,474 1400,520', 14, '#0000a8')
  // Seaward side, from the camera on the tower.
  p = pen(g, tower)
  p.area('-600,335 330,325 560,322 780,350 800,420 790,500 560,1200 -600,1200', SOIL)
  p.area(`${shore} 620,620 640,1400 2400,1400 2000,60 1500,170`, HEATH)
  p.area('790,490 880,470 1000,445 1040,480 980,600 800,900 560,900 620,600', '#003a30')
  for (const row of pairs(isles)) p.blob(row, BUSH)
  p.band('700,118 830,117 900,125 960,131 1000,142 1034,149', 7, BUSH)
  p.band('470,130 600,128 720,122 832,123', 15, WATER)
  p.band('330,212 440,206 560,214', 8, THIN)
  p.blob([925, 295, 38, 25], BUSH)
  p.blob([925, 296, 25, 15], WATER)
  p.area('765,385 830,375 900,395 980,412 990,425 900,447 850,470 800,487 760,455', THIN)
  p.area('1100,20 1150,6 1400,2 1700,20 1700,120 1280,97 1230,85 1190,75 1130,62 1095,50 1140,32', WATER)
  p.band('1400,118 1250,118 1205,138 1165,148', 13, WATER)
  p.blob([1078, 194, 22, 17], WATER, 1)
  p.blob([1095, 212, 34, 8], WATER, 2)
  p.blob([1000, 198, 14, 4], WATER)
  p.band('1190,196 1120,226 1080,240 1054,268', 9, WATER)
  p.area('1054,255 1066,270 1060,300 1058,330 1040,362 1016,352 1034,322 1044,290', WATER)
  p.band('1022,378 1008,396 990,408', 14, WATER)
  p.band('984,418 940,424 900,440', 9, WATER)
  p.band('1140,255 1112,272 1086,290', 6, WATER)
  p.blob([1141, 299, 9, 3], SAND)
  // The next day's higher tide covers the outer flats.
  const h = canvas()
  h.fillStyle = '#000'
  h.fillRect(0, 0, N, N)
  p = pen(h, drone)
  p.area(
    '-3000,240 640,232 840,236 850,300 700,390 570,406 490,444 432,505 420,560 330,606 230,560 150,520 60,600 10,610 100,500 140,470 210,400 100,380 -200,410 -3000,330',
    '#f00',
  )
  p.area('690,440 715,420 745,440 760,560 800,720 840,900 740,900 712,580', '#f00')
  p.area('850,330 872,320 880,370 875,440 878,520 850,500 842,430', '#f00')
  p.area(
    '885,315 905,310 925,360 960,420 1010,500 1075,580 1150,660 1420,900 1180,900 1000,620 930,530 902,440 895,370',
    '#f00',
  )
  p = pen(h, tower)
  for (const row of pairs(isles)) p.blob(row, '#000')
  p.band('700,118 830,117 900,125 960,131 1000,142 1034,149', 7, '#000')
  p.blob([925, 295, 38, 25], '#000')
  p.blob([925, 296, 25, 15], '#f00')
  p = pen(h, flats)
  p.area('-400,508 0,520 300,536 660,548 600,556 300,555 0,536 -400,524', '#f00')
  p.area('-400,560 0,565 250,572 560,578 560,600 250,598 0,592 -400,586', '#f00')
  const a = g.getImageData(0, 0, N, N).data,
    b = h.getImageData(0, 0, N, N).data
  const data = new Uint8Array(a.buffer.slice(0))
  for (let i = 0; i < data.length; i += 4) data[i + 3] = b[i]
  const t = new T.DataTexture(data, N, N)
  t.minFilter = T.LinearMipmapLinearFilter
  t.magFilter = T.LinearFilter
  t.generateMipmaps = true
  t.anisotropy = 8
  t.needsUpdate = true
  return t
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

// The wider country, as the camera on the hull saw it from four kilometres up.
export const LAND = [-5200, -3600, 11000]
export function landMap() {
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
