// The two paintings of the country under the ship. Only where things lie is drawn here, as soft
// shapes on canvases. A worker draws them: that many blurred strokes would hold up a frame.
import { fine } from './climbfine'
export const X = -320,
  Y = -260,
  W = 2080,
  H = 1280
// The same row of numbers as hullview's, which a worker has no use for otherwise.
const random = (seed) => () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}

const list = (text, map) =>
  text.split(' ').map((p) => {
    const [u, v] = p.split(',').map(Number)
    return map ? map(u, v) : [u, v]
  })

function sheet(scale, fill) {
  const size = { width: W * scale, height: H * scale },
    c =
      typeof document === 'undefined'
        ? new OffscreenCanvas(size.width, size.height)
        : Object.assign(document.createElement('canvas'), size)
  const g = c.getContext('2d', { willReadFrequently: true })
  if (fill) {
    g.fillStyle = fill
    g.fillRect(0, 0, c.width, c.height)
  }
  g.scale(scale, scale)
  g.translate(-X, -Y)
  g.lineCap = g.lineJoin = 'round'
  const trace = (pts) => {
    g.beginPath()
    for (const p of pts) g.lineTo(p[0], p[1])
  }
  const soft = (blur, draw) => {
    g.filter = blur ? `blur(${blur * scale}px)` : 'none'
    draw()
    g.filter = 'none'
  }
  return {
    c,
    g,
    area: (pts, tone, blur = 0) =>
      soft(blur, () => {
        trace(pts)
        g.closePath()
        g.fillStyle = tone
        g.fill()
      }),
    line: (pts, width, tone, blur = 0) =>
      soft(blur, () => {
        trace(pts)
        g.lineWidth = width
        g.strokeStyle = tone
        g.stroke()
      }),
    blob: (x, y, rx, ry, turn, tone, blur = 0) =>
      soft(blur, () => {
        g.beginPath()
        g.ellipse(x, y, rx, ry, turn, 0, 7)
        g.fillStyle = tone
        g.fill()
      }),
  }
}
// A canvas of up to three masks: what is painted in one colour channel leaves the others alone.
function masks() {
  const s = sheet(0.5, '#000')
  s.g.globalCompositeOperation = 'lighter'
  return s
}
const RED = '#f00',
  GREEN = '#0f0',
  BLUE = '#00f'

// Low down: the flats in a hard evening light, the Gulf to the right, deep blue smoke shadows.
export function low() {
  const a = (u, v) => [600 + u / 2, v / 2],
    b = (u, v) => [380 + u / 2, 380 + v / 2]
  const base = sheet(0.5, '#363d49'),
    wet = masks(), // water, scrub, pale sediment
    land = masks(), // field strips, dune speckle, smoke shadow
    fen = masks(), // creek country
    over = sheet(1)
  const rnd = random(46)
  const shore = list(
    '930,-260 960,-120 1035,-40 1070,10 1105,75 1135,140 1168,230 1195,320 1220,415 1240,500 1256,580 1264,660 1266,760 1262,900 1256,1020',
  )
  base.area(list('420,0 1000,0 1040,200 1000,340 800,260 640,120 480,200', a), '#4c4a47', 30)
  base.area(list('300,-160 760,-160 780,0 620,100 420,110 300,40'), '#4b4a45', 30)
  base.area(list('0,0 420,0 300,90 150,100 60,260 0,330', a), '#4a4b49', 18)
  base.area(
    list('0,500 250,400 500,290 700,190 790,150 900,300 700,420 420,520 150,620 0,680', b),
    '#3f4746',
    9,
  )
  base.area(
    list(
      '330,560 420,505 500,480 560,430 650,395 760,330 870,345 1000,310 1150,300 1210,380 1300,420 1290,500 1340,560 1300,650 1250,720 1050,790 800,760 560,800 300,760',
      b,
    ),
    '#565558',
    24,
  )
  fen.area(list('-320,80 560,40 760,300 700,520 -320,900'), RED, 40)
  land.line(
    shore.map(([x, y]) => [x - 34, y + 8]),
    70,
    GREEN,
    8,
  )
  // The olive bank below the stack, in long lines that run with its ditch.
  land.area(list('-60,540 180,440 330,350 500,265 640,200 760,190 700,330 420,500 60,700', b), RED, 7)
  for (const [t, r] of [
    ['955,455', 30],
    ['1052,470', 24],
    ['835,395', 14],
    ['860,600', 14],
    ['1180,600', 46],
    ['1010,590', 22],
    ['1140,560', 34],
    ['930,520', 12],
    ['1240,520', 40],
    ['980,650', 30],
  ]) {
    const [x, y] = list(t, b)[0]
    wet.blob(x, y, r * 0.8, r * 0.55, rnd() * 3, RED, 3)
  }
  wet.line(list('750,545 800,565 870,555 930,578 1010,570 1100,582 1180,560', b), 7, RED, 2)
  wet.line(list('300,590 480,535 640,470 720,455 860,455', b), 5, RED, 2)
  wet.area(list('640,560 760,520 900,540 1010,610 900,660 720,640', b), BLUE, 6)
  wet.line(list('1130,400 1220,440 1210,620 1190,760'), 60, GREEN, 10)
  // The slate green bay at the head of the picture and its olive bank.
  over.area(
    head(
      '0,95 140,105 300,100 520,120 700,150 800,230 720,300 560,335 500,262 420,212 260,192 100,212 0,150',
    ),
    seen(40, 55, 66, 0.92),
    3,
  )
  over.line(head('100,226 260,200 420,220 500,270 560,344'), 8, seen(86, 80, 64, 0.8), 2)
  // Pale winding tracks on the dull ground, and the dark doubled lines that run down to the sea.
  for (const [t, w] of [
    ['180,424 204,378 250,340 290,300 300,290', 3.2],
    ['196,402 282,338 296,310 266,318 214,372 196,402', 1.8],
    ['356,308 398,330 424,368 404,402 392,440', 2.4],
    ['28,604 118,558 168,502 222,448 282,420', 1.4],
    ['170,682 248,612 302,560 340,500', 1.6],
  ])
    over.line(head(t), w, seen(122, 116, 100, 0.7), 0.6)
  for (const [t, w] of [
    ['850,290 920,335 962,402 1012,452 1062,520 1102,580 1160,622', 2.6],
    ['720,500 782,562 832,622 882,702', 2.2],
    ['150,560 260,470 330,410 420,330', 1.2],
    ['900,330 1000,450 1090,560 1170,660', 1],
  ]) {
    over.line(head(t), w, seen(24, 28, 34, 0.75), 0.6)
    over.line(
      head(t).map(([x, y]) => [x + 5, y - 3]),
      w * 0.6,
      seen(104, 98, 84, 0.45),
      0.6,
    )
  }
  // The road across the top, and the track beside the dunes, faint from here.
  over.line(list('590,0 640,80 700,160 800,265', a), 1.4, 'rgba(120,116,108,.6)', 0.6)
  over.line(list('870,0 900,60 960,130 1040,190', a), 1.2, 'rgba(105,102,96,.6)', 0.6)
  over.area(head('1120,440 1180,420 1270,450 1290,520 1220,540 1140,500'), seen(80, 68, 60, 0.55), 5)
  // Pale looped creeks behind the pad.
  for (const t of [
    '505,445 525,475 560,490 590,455 612,475 618,500 585,495 560,520 545,540 520,520 505,490 505,445',
    '450,530 490,505 510,475 505,450',
    '400,420 430,400 470,405 500,390',
    '400,600 450,560 480,520',
  ])
    over.line(list(t, a), 1.8, 'rgba(104,94,76,.55)', 0.7)
  over.line(list('0,480 200,400 420,310 600,220 680,150', b), 2.6, '#8b8a7e', 0.8)
  over.line(list('330,575 500,520 660,455', b), 2, '#99958a', 0.6)
  // The pad's apron and works, dim in the shadow, with a few pale roofs.
  over.area(list('860,560 1010,535 1110,600 1130,760 1000,840 860,840 840,700', a), 'rgba(46,52,74,.85)', 3)
  for (let i = 0; i < 70; i++) {
    const x = 1032 + rnd() * 132,
      y = 270 + rnd() * 130,
      k = 1 + rnd() * 2.6
    over.area(
      [
        [x, y],
        [x + k * 2, y + k * 0.2],
        [x + k * 1.8, y + k],
        [x - k * 0.2, y + k * 0.8],
      ],
      ['#48516a', '#171d30', '#353d54', '#687086'][i % 4],
    )
  }
  for (const [t, w] of [
    ['800,610 1000,640 1130,625', 2.4],
    ['840,660 960,680 1100,665', 1.8],
    ['1010,540 1040,700 1030,830', 1.8],
  ])
    over.line(list(t, a), w, '#59607a')
  over.area(list('500,556 540,552 550,596 508,602', a), '#747a8a')
  over.area(list('996,556 1028,566 1018,594 990,584', a), '#6c7ca6')
  for (const t of [
    '858,674 882,672 882,722 858,722',
    '893,670 908,670 908,704 893,704',
    '910,560 938,578 932,590 906,574',
    '1030,585 1046,590 1040,600 1026,594',
    '960,590 972,594 968,604 956,600',
    '955,690 990,690 990,697 955,697',
  ])
    over.area(list(t, a), '#838b9d')
  // The launch cloud's shadows: big connected lobes with soft edges.
  for (const [t, blur] of [
    [
      '70,240 100,175 185,105 215,55 285,45 330,75 385,10 455,40 540,42 500,120 455,160 420,200 400,270 485,250 495,300 440,370 400,380 370,450 300,520 200,520 100,470 50,330',
      4,
    ],
    [
      '700,370 770,310 800,240 850,205 915,230 950,300 930,390 960,440 1040,470 1090,560 1070,680 960,640 900,560 780,570 700,470',
      9,
    ],
    [
      '1100,250 1150,195 1200,215 1270,230 1320,310 1340,380 1300,480 1310,560 1250,590 1200,625 1150,600 1130,480 1085,380 1060,330',
      4,
    ],
    ['960,440 1040,390 1100,380 1110,470 1050,520 980,500', 8],
  ])
    land.area(list(t, a), BLUE, blur)
  return {
    canvases: [base.c, wet.c, land.c, fen.c, over.c],
    shore,
    // The line the field strips run along.
    ridge: list('0,540 180,470 330,380 500,300 640,230 720,180', b),
    colours: {
      pond: '#232c3e',
      rim: '#77747a',
      scrub: '#2b3240',
      pale: '#77726c',
      field: ['#2b3326', '#5a5530', '#39392f', '#66603f'],
    },
    sea: ['#4a5f78', '#24435f', '#16304c'],
    fray: [0.8, 0.12],
    tight: 0,
    foam: '#d3deee',
  }
}

// The colour to lay for a tone read off the programme: its camera warms what it takes.
const seen = (r, g, b, a = 1) => `rgba(${r},${Math.round(g * 1.035)},${Math.round(b * 1.04)},${a})`
// Outlines read off the programme's frames carried back onto this painting, each set in the pixels
// of its own enlargement: origin and enlargement.
const trace = (x, y, k) => (text) =>
  list(text, (u, v) => [(x + u / k) / 0.75 - 320, (y + v / k) / 0.75 - 260])
const chain = trace(740, 180, 4),
  lagoon = trace(860, 280, 3),
  head = trace(620, 100, 3),
  east = trace(960, 130, 3),
  south = trace(560, 500, 2)

// Three kilometres up: tan and violet flats, islands of scrub, the striped lake, and the pad far
// below.
export function high() {
  const a = (u, v) => [600 + u / 2, v / 2],
    b = (u, v) => [380 + u / 2, 380 + v / 2]
  const base = sheet(0.5, seen(116, 112, 108)),
    wet = masks(),
    land = masks(),
    fen = masks(), // creek country, islands of scrub, flats that show how the water ran
    over = sheet(1)
  const rnd = random(60)
  const shore = list(
    '-330,1060 -240,1000 100,720 300,535 450,385 560,283 625,222 700,155 760,100 820,48 870,5 940,-55 1070,-170 1190,-280',
  )
  // The floor of the lagoon: pinkish tan, paling to violet grey where it has dried last.
  base.area(
    lagoon('0,500 240,330 600,200 760,420 640,640 560,900 420,940 250,760 60,560'),
    seen(122, 111, 101),
    22,
  )
  base.area(chain('300,480 700,200 900,330 720,520 620,900 420,720'), seen(127, 116, 105), 16)
  base.area(chain('820,420 1150,330 1300,640 1180,1010 900,1150 660,1100 760,760'), seen(134, 132, 138), 22)
  base.area(east('200,0 480,0 520,300 640,700 560,900 400,720 260,500 180,200'), seen(114, 116, 130), 20)
  // Slate water to the east, and the pale sheets that lie in it.
  base.area(
    east('470,0 800,200 1300,330 1300,1500 780,1500 640,1000 660,700 560,420 520,250'),
    seen(58, 70, 100),
    16,
  )
  base.area(
    east('480,330 620,520 720,640 760,900 800,1100 640,1100 560,820 470,620'),
    seen(126, 130, 144),
    14,
  )
  base.area(east('-300,0 60,0 200,330 40,380 -300,300'), seen(74, 80, 104), 18)
  base.area(
    lagoon(
      '650,800 690,750 760,735 765,690 805,640 850,590 925,620 955,700 930,800 900,885 870,935 775,930 700,905 640,860',
    ),
    seen(140, 141, 152),
    5,
  )
  base.area(lagoon('330,200 420,110 520,150 560,260 480,400 380,470 300,420'), seen(134, 128, 130), 16)
  // Below the lagoon and the road: pale to the east, slate marsh to the west.
  base.area(south('820,180 1500,200 1500,700 820,560 780,300'), seen(130, 131, 146), 14)
  base.area(south('-500,60 400,90 640,120 800,260 860,420 700,800 -500,800'), seen(76, 86, 100), 14)
  base.area(
    list('-600,120 200,140 560,60 840,0 1000,130 1150,240 1100,420 1900,900 -600,900', b),
    seen(76, 86, 98, 0.55),
    20,
  )
  // The flats below the fields lie in slate blue shadow.
  base.area(south('-500,40 380,80 640,130 800,270 700,330 -500,330'), seen(66, 76, 92, 0.9), 12)
  base.area(east('360,700 560,780 640,940 700,1100 420,1100 300,900'), seen(128, 128, 138, 0.9), 14)
  base.area(chain('1150,1200 1650,1240 1650,1560 1250,1480'), seen(124, 125, 137, 0.9), 12)
  // The flats that show how the water ran, faintly, out beyond what is drawn by hand.
  fen.area(east('360,560 1300,700 1300,1400 700,1200'), '#005', 14)
  // The dune belt behind the beach.
  land.line(
    shore.map(([x, y]) => [x + 17, y + 19]),
    32,
    GREEN,
    5,
  )
  fine(over, rnd)
  return {
    canvases: [base.c, wet.c, land.c, fen.c, over.c],
    shore,
    ridge: list('640,-90 820,-20 900,30 1040,90 1140,160 1220,270 1300,360', b),
    colours: {
      pond: '#3c465e',
      rim: '#a8a4a6',
      scrub: '#35364a',
      pale: '#9c97a0',
      field: ['#374148', '#66644f', '#464a43', '#7f7b6c'],
    },
    sea: ['#56808c', '#2f6284', '#1f4a6c'],
    fray: [0.12, 0.05],
    tight: 1,
    foam: '#eef3f8',
  }
}
