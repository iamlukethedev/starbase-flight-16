import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { group } from './models'
import { puff } from './vapour'

// The last wide view, seen long and close: ship, tower head, hoist and arm drawn to the outlines of
// the broadcast picture. Every part is real geometry standing where the drone's view at 612 puts it,
// so the drift of the shot gives it parallax. Points are picked on a twice enlarged square of that
// picture (1280x720, from x 480, y 110); `near` is metres towards the camera from the ship's axis.
const EYE = new T.Vector3(-46.4, 147, -145.5),
  LOOK = new T.Quaternion(0.009759, 0.988268, 0.071707, -0.134497).normalize(),
  TALL = Math.tan((20.05 * Math.PI) / 180),
  AHEAD = new T.Vector3(0, 0, -1).applyQuaternion(LOOK).setY(0).normalize()

export function seen(x, y, near = 0) {
  const ray = new T.Vector3(
    ((480 + x / 2) / 640 - 1) * TALL * (16 / 9),
    (1 - (110 + y / 2) / 360) * TALL,
    -1,
  ).applyQuaternion(LOOK)
  return ray.multiplyScalar((-near - EYE.dot(AHEAD)) / ray.dot(AHEAD)).add(EYE)
}
// Metres in one unit of the enlargement, at the ship.
const UNIT = 0.0781

// What the path leaves over at the ship: time, then how far right and down the drawn parts move, in
// units of the enlargement.
const DRIFT = [
  [605.45, 0, 4],
  [609, 2, -2],
  [612, -8, 0],
  [616, 2, -2],
  [619.8, 0, 2],
]

// Tones as they read on screen.
const STEEL = [17, 21, 23],
  BRACE = [5, 7, 8],
  DEEP = [3, 4, 5],
  BLACK = [0, 0, 0]

function sheet() {
  const parts = []
  // Faces are toned by the way they turn, so members read solid under a flat paint.
  const paint = (geo, tone) => {
    const flat = geo.index ? geo.toNonIndexed() : geo
    flat.deleteAttribute('uv')
    const n = flat.attributes.normal,
      colors = new Float32Array(n.count * 3),
      v = new T.Vector3(),
      c = new T.Color()
    for (let i = 0; i < n.count; i++) {
      v.fromBufferAttribute(n, i)
      const face = -v.dot(AHEAD),
        shade = v.y > 0.6 ? 1.35 : face > 0.7 ? 1 : v.x > 0 ? 0.55 : 0.75
      c.setRGB(...tone.map((t) => Math.min(255, t * shade) / 255), T.SRGBColorSpace)
      c.toArray(colors, i * 3)
    }
    flat.setAttribute('color', new T.BufferAttribute(colors, 3))
    parts.push(flat)
  }
  // A member between two picked points, `wide` units across.
  const beam = (a, b, wide, tone, deep = wide) => {
    const p = seen(...a),
      q = seen(...b),
      x = q.clone().sub(p),
      long = x.length()
    x.normalize()
    const z = AHEAD.clone().negate().addScaledVector(x, x.dot(AHEAD)).normalize(),
      y = z.clone().cross(x)
    const geo = new T.BoxGeometry(long, wide * UNIT, deep * UNIT)
    geo.applyMatrix4(new T.Matrix4().makeBasis(x, y, z).setPosition(p.add(q).multiplyScalar(0.5)))
    paint(geo, tone)
  }
  // A plate cut to a picked outline, standing square to the camera.
  const plate = (points, near, deep, tone) => {
    const right = AHEAD.clone().cross(new T.Vector3(0, 1, 0)),
      origin = AHEAD.clone().multiplyScalar(-near)
    const shape = new T.Shape(
      points.map(([x, y]) => {
        const p = seen(x, y, near).sub(origin)
        return new T.Vector2(p.dot(right), p.y)
      }),
    )
    const geo = new T.ExtrudeGeometry(shape, { depth: deep, bevelEnabled: false })
    geo.applyMatrix4(
      new T.Matrix4()
        .makeBasis(right, new T.Vector3(0, 1, 0), AHEAD.clone().negate())
        .setPosition(origin.addScaledVector(AHEAD, deep)),
    )
    paint(geo, tone)
  }
  return { parts, beam, plate }
}

function tower({ beam, plate }) {
  const bottom = 1900
  // Levels, closer together further down as the drone looks along them.
  const levels = [188, 243, 357, 440, 522, 605, 680, 752]
  while (levels.at(-1) < bottom) levels.push(levels.at(-1) + 72)
  // Corner columns: front, the two flanks, and the dim one at the back.
  const front = [566, 11],
    right = [707, 7],
    left = [480, 3],
    back = [624, -2]
  // Uprights draw together downward, as the drone looks along them.
  const pt = ([x, near], y) => [x + ((320 - x) / 13900 + 0.011) * (y - 300), y, near]
  beam(pt(front, 180), pt(front, bottom), 26, [43, 53, 60])
  beam(pt(right, 187), pt(right, bottom), 29, [46, 56, 63])
  beam(pt(left, 283), pt(left, bottom), 20, BRACE)
  beam(pt(back, 250), pt(back, bottom), 14, DEEP)
  for (const y of [300, 640, 965, 1290])
    for (const c of [front, right]) beam(pt(c, y), pt(c, y + 5), 31, STEEL)
  const face = (a, b, tone, inset, top = 0) => {
    const span = b[0] - a[0],
      mid = (u) => [a[0] + span * u, a[1] + (b[1] - a[1]) * u]
    for (let i = 1; i < levels.length; i++) {
      if (levels[i] < top) continue
      const y0 = Math.max(top, levels[i - 1]),
        y1 = levels[i],
        half = (y0 + y1) / 2
      beam(pt(a, y1), pt(b, y1), 7, tone)
      // Four short diagonals to a cell leave a wide six-sided opening in the middle.
      for (const [from, to] of [
        [a, mid(inset)],
        [b, mid(1 - inset)],
      ]) {
        beam(pt(from, half), pt(to, y0 + 3), 7.5, tone)
        beam(pt(from, half), pt(to, y1 - 3), 7.5, tone)
        const s = from === a ? 1 : -1
        plate(
          [
            [from[0], half - 12],
            [from[0] + s * 17, half],
            [from[0], half + 12],
          ],
          from[1] + 0.2,
          0.3,
          tone,
        )
      }
      // Knees under each level.
      for (const u of [inset, 1 - inset]) {
        const [x, near] = mid(u)
        plate(
          [
            [x - 13, y1],
            [x + 13, y1],
            [x, y1 - 13],
          ],
          near + 0.2,
          0.3,
          tone,
        )
      }
    }
  }
  face(front, right, BRACE, 0.36)
  face(left, front, BRACE, 0.36, 283)
  // A caged landing on the outer side, low down.
  for (const [a, b, wide] of [
    [[718, 985], [767, 1008], 9],
    [[767, 1006], [765, 1096], 8],
    [[765, 1092], [712, 1168], 8],
    [[742, 996], [740, 1132], 5],
    [[716, 1040], [767, 1052], 6],
    [[718, 1090], [765, 1092], 6],
    [[720, 1000], [765, 1050], 4],
    [[765, 1056], [718, 1130], 4],
    [[728, 1010], [728, 1150], 12],
  ])
    beam([...a, 7], [...b, 7], wide, BLACK)
  // The far faces show faintly through, with the risers and landings between.
  for (let i = 1; i < levels.length; i++) {
    const y0 = levels[i - 1],
      y1 = levels[i]
    beam(pt(left, y1 - 20), pt(back, y0 - 20), 6, DEEP)
    beam(pt(back, y1 - 20), pt(right, y0 - 20), 6, DEEP)
    beam([575, y1 - 12, -7], [662, y1 - 12, -7], 7, DEEP, 30)
    beam([588, y1 - 30, -6], [606, y1 - 30, -6], 16, BLACK)
  }
  // Ladders, cables and cabinets about the middle of the shaft.
  let seed = 31
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  for (const x of [594, 602, 650, 658]) beam([x, 250, 1], [x - 6, bottom, 1], 3, DEEP)
  for (let y = 258; y < bottom; y += 14) beam([594, y, -5], [602, y, -5], 1.5, DEEP)
  for (let i = 0; i < 420; i++) {
    const x = 492 + rnd() * 185,
      y = 300 + rnd() * (bottom - 300),
      w = 5 + rnd() * 17
    beam([x, y, 1], [x + w, y + (rnd() - 0.5) * 3, 1], 1.6 + rnd() ** 2 * 9, i % 3 ? BLACK : DEEP)
    // Wet gratings and handrails catch a spark of sky.
    if (i % 5 === 0) beam([x, y - 3, 1.6], [x + w * 1.3, y - 4 + rnd() * 3, 1.6], 1.1, [60, 70, 75])
    if (i % 4 === 0) beam([x, y, 1], [x, y - 14 - rnd() * 18, 1], 1.8, BLACK)
  }
  for (const y of levels.slice(2)) {
    beam([492, y - 16, -3.5], [690, y - 15, -5.5], 2.2, DEEP)
    for (let x = 500; x < 690; x += 16) beam([x, y - 16, -4], [x, y - 2, -4], 1.5, DEEP)
  }
  // The hoist way is an open cage with cabinets hung in it here and there.
  for (const x of [600, 613, 627]) beam([x, 190, 0], [x - 10, bottom, 0], 3.4, BLACK)
  for (let y = 200; y < bottom; y += 15) {
    const x = 613 - (y - 190) / 171
    beam([x - 13, y, 0], [x + 14, y + (rnd() - 0.5) * 14, 0], 2.4, BLACK)
    if (rnd() < 0.36) beam([x - 8 + rnd() * 10, y, 0.4], [x + rnd() * 12, y, 0.4], 9 + rnd() * 9, BLACK)
  }
  beam([596, 250, 1], [586, bottom, 1], 5, DEEP)
  beam([640, 250, -8], [640, bottom, -8], 6, DEEP)
  // The catch carriage's two collars.
  for (const y of [392, 650]) {
    beam([468, y, 3.5], [566, y + 6, 11.6], 17, BLACK)
    beam([566, y + 6, 11.6], [598, y + 4, 9], 13, DEEP)
  }
}

function crown({ beam, plate }) {
  // Cladding in sheets of slightly different blue-grey, toothed along the foot.
  const tones = [
    [33, 45, 52],
    [29, 40, 46],
    [36, 49, 55],
    [27, 37, 43],
  ]
  for (let i = 0; i < 9; i++) {
    const x = 400 + i * 16.9
    plate(
      [
        [x, 191],
        [x + 16.2, 191],
        [x + 16.2, 279],
        [x, 279],
      ],
      3.2,
      1.4,
      tones[[0, 0, 1, 2, 2, 1, 3, 0, 1][i]],
    )
    beam([x, 192, 3.4], [x, 278, 3.4], 1.6, DEEP)
    for (const u of [2, 10]) beam([x + u, 282, 3], [x + u + 4, 282, 3], 8, STEEL)
  }
  beam([400, 192, 3.5], [553, 192, 3.5], 5, DEEP)
  beam([400, 276, 3.5], [553, 276, 3.5], 3, DEEP)
  // Roof deck and its railing.
  beam([398, 178, 3.4], [712, 176, 5], 17, STEEL, 40)
  beam([398, 187, 3.6], [712, 186, 5], 4, DEEP, 40)
  for (const y of [149, 159]) beam([400, y, 3.4], [712, y - 1, 5], 2.6, STEEL)
  for (let i = 0; i <= 34; i++) {
    const u = i / 34,
      x = 400 + 312 * u,
      near = 3.4 + 1.6 * u
    beam([x, i % 6 ? 149 : 144, near], [x, 171, near], i % 6 ? 2.2 : 3.6, STEEL)
  }
  // Sheaves and struts seen under the deck, right of the cladding.
  beam([580, 243, 1], [640, 190, -4], 11, DEEP)
  beam([692, 243, -4], [645, 190, -4], 11, DEEP)
  beam([590, 205, -3], [680, 205, -5], 20, BLACK)
}

function hoist({ beam, plate }) {
  for (const x of [415, 444]) beam([x, 284, 3], [x, 320, 3], 3.2, BLACK)
  plate(
    [
      [419, 314],
      [440, 314],
      [446, 333],
      [439, 356],
      [421, 356],
      [414, 333],
    ],
    3,
    1,
    BLACK,
  )
  beam([430, 355, 3], [430, 380, 3], 9, BLACK)
  beam([418, 362, 3.2], [444, 362, 3.2], 5, BLACK)
}

function arm({ beam, plate }) {
  const k = 6.6
  // The deck across the ship, deep, with rails and gear on it.
  beam([74, 381, k], [470, 385, 4], 13, BLACK)
  beam([78, 402, k], [470, 408, 4], 8, BLACK)
  for (let x = 88; x < 460; x += 27) beam([x, 383, k], [x + 14, 402, k - 0.3], 4.5, BLACK)
  beam([80, 364, k], [300, 366, 5], 2, BLACK)
  // Daylight along the deck's lip and lower chord shows where it crosses the hull.
  beam([74, 374, k + 0.4], [470, 378, 4.4], 2.4, [44, 52, 56])
  beam([78, 399, k + 0.4], [470, 405, 4.4], 1.6, [26, 31, 34])
  for (let x = 176; x < 306; x += 9)
    beam([x, 368 - ((x * 7) % 5), k + 0.4], [x + 5, 368, k + 0.4], 2 + ((x * 3) % 7), x % 4 ? BLACK : STEEL)
  for (const [x, y] of [
    [196, 470],
    [232, 498],
    [286, 486],
  ])
    beam([x, 406, k], [x + 16, y, k - 0.6], 7, BLACK)
  for (let x = 82; x < 470; x += 11)
    beam([x, 364 + (x > 300 ? 2 : 0), k - (x > 300 ? 2 : 0)], [x, 378, k - (x > 300 ? 2 : 0)], 1.8, BLACK)
  for (const [x, top, wide, tall] of [
    [86, 372, 24, 10],
    [140, 364, 26, 14],
    [318, 370, 18, 9],
    [350, 362, 6, 18],
    [372, 369, 24, 10],
    [396, 354, 4, 26],
    [408, 366, 12, 14],
    [452, 352, 4, 28],
    [462, 368, 16, 12],
  ])
    beam([x, top + tall / 2, 4.6], [x + wide, top + tall / 2, 4.6], tall, BLACK)
  // Hoses, brackets and small gear crowding the tower end of the deck and the lower clamp.
  let seed = 57
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  for (const [x0, x1, y0, y1, count] of [
    [312, 476, 388, 432, 46],
    [76, 196, 372, 400, 16],
    [405, 540, 612, 668, 34],
    [480, 575, 376, 430, 18],
  ])
    for (let i = 0; i < count; i++) {
      const x = x0 + rnd() * (x1 - x0),
        y = y0 + rnd() * (y1 - y0),
        near = 3.2 + rnd() * 1.6
      beam([x, y, near], [x + 4 + rnd() * 14, y + (rnd() - 0.5) * 8, near], 3 + rnd() * 9, BLACK)
      if (i % 3 === 0) beam([x, y, near], [x + (rnd() - 0.5) * 22, y + 12 + rnd() * 20, near], 2.4, BLACK)
    }
  // The end frame and its hanging leg.
  for (const [a, b, wide] of [
    [[84, 396], [113, 480], 11],
    [[110, 478], [192, 478], 9],
    [[113, 478], [119, 535], 8],
    [[119, 533], [216, 487], 6],
    [[114, 474], [178, 404], 10],
    [[126, 404], [113, 447], 7],
    [[190, 480], [150, 404], 10],
    [[186, 404], [190, 480], 9],
  ])
    beam([...a, k], [...b, k], wide, BLACK)
  // Large triangles down to the lower collar on the tower's side.
  for (const [a, b, wide] of [
    [[304, 508, 6], [432, 630, 3], 17],
    [[300, 404, 6], [312, 512, 6], 14],
    [[312, 408, 6], [368, 506, 4.6], 9],
    [[366, 408, 4.6], [406, 606, 3.4], 16],
    [[372, 408, 4.6], [336, 502, 5.4], 8],
    [[418, 408, 4], [425, 624, 3], 17],
    [[416, 420, 4], [372, 470, 4.6], 7],
    [[312, 510, 6], [380, 500, 4.4], 6],
    [[404, 628, 3], [566, 660, 3], 21],
    [[470, 404, 3], [470, 640, 3], 10],
  ])
    beam(a, b, wide, BLACK)
  // The narrow lattice mast between arm and tower.
  for (const x of [438, 465]) beam([x, 404, 2.4], [x, 626, 2.4], 4, DEEP)
  for (let y = 410, s = 0; y < 616; y += 19, s ^= 1) {
    beam([438, y, 2.4], [465, y, 2.4], 3, DEEP)
    beam([s ? 438 : 465, y, 2.4], [s ? 465 : 438, y + 19, 2.4], 2.6, DEEP)
  }
}

// The ship: a long ogive with nearly straight flanks and a small round tip, its nose flap a
// slanted fin whose lower end stands off the hull.
function ship(material) {
  const rows = [
    [184, 0],
    [185.5, 6],
    [189, 10.5],
    [199, 17],
    [217, 28],
    [238, 38],
    [261, 46],
    [285, 53],
    [310, 58],
    [345, 61],
    [390, 62],
    [500, 61.5],
    [700, 60],
    [896, 58.5],
    [905, 40],
    [906, 0],
  ]
  // She hangs a little out of true: the axis moves right on the way down.
  const middle = (y) => 240 + (y - 184) * 0.027,
    around = 96
  const at = [],
    pic = [],
    index = []
  const right = AHEAD.clone().cross(new T.Vector3(0, 1, 0))
  for (const [y, half] of rows) {
    const mid = middle(y)
    const c = seen(mid, y),
      r = seen(mid + half, y).distanceTo(c)
    for (let i = 0; i <= around; i++) {
      const a = (i / around) * Math.PI * 2,
        side = Math.sin(a),
        front = Math.cos(a)
      const p = c
        .clone()
        .addScaledVector(right, side * r)
        .addScaledVector(AHEAD, -front * r)
      at.push(p.x, p.y, p.z)
      pic.push(side, y, front)
    }
  }
  const n = around + 1
  for (let j = 0; j + 1 < rows.length; j++)
    for (let i = 0; i < around; i++) {
      const a = j * n + i
      index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1)
    }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(at, 3))
  geo.setAttribute('pic', new T.Float32BufferAttribute(pic, 3))
  geo.setIndex(index)
  return new T.Mesh(geo, material)
}

// Near black. A pale soft reflection under the flap, a dim uneven grey band down the right half, and
// the brown of the ground along the right flank.
function skin() {
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexShader: `attribute vec3 pic;varying vec3 vPic;
void main(){vPic=pic;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 vPic;
float grit(vec2 p){
 vec2 i=floor(p),f=fract(p);f*=f*(3.-2.*f);
 float a=fract(sin(dot(i,vec2(12.99,78.23)))*43758.55),b=fract(sin(dot(i+vec2(1.,0.),vec2(12.99,78.23)))*43758.55),
  c=fract(sin(dot(i+vec2(0.,1.),vec2(12.99,78.23)))*43758.55),d=fract(sin(dot(i+1.,vec2(12.99,78.23)))*43758.55);
 return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
}
vec3 linear(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}
void main(){
 float x=vPic.x,y=vPic.y;
 // Navy steel in the open, black in the shade of the arm.
 vec3 tone=vec3(5.,7.,9.5)*(1.-smoothstep(376.,384.,y)*(1.-.45*smoothstep(500.,560.,y)))*(1.-.6*x*x);
 float rough=grit(vec2(x*7.,y*.022)),fine=grit(vec2(x*22.,y*.06));
 // The sky down the left of the nose, and a hairline on the left flank.
 tone+=vec3(9.,11.,12.)*exp(-pow((x+.62)/.16,2.))*smoothstep(215.,290.,y)*(1.-smoothstep(330.,420.,y))*(.5+rough);
 tone+=vec3(26.,31.,33.)*smoothstep(-.93,-.985,x)*smoothstep(380.,520.,y);
 // The paler panel below the flap.
 float from=mix(.34,.52,smoothstep(262.,345.,y));
 float panel=smoothstep(from-.12,from+.16,x)*smoothstep(1.,.80,x)*smoothstep(262.,290.,y)*smoothstep(385.,325.,y);
 tone+=vec3(50.,54.,56.)*panel*(.35+.9*rough);
 // The band: narrow above, wider toward the foot, broken by darker plates.
 float low=smoothstep(735.,790.,y),left=mix(.12,-.24,low)+(rough-.5)*.10;
 float band=smoothstep(left-.03,left+.08,x)*smoothstep(.66,.60,x)*smoothstep(440.,500.,y);
 tone+=vec3(34.,35.,34.)*band*(.25+1.1*grit(vec2(x*4.,y*.017))+.35*fine);
 tone+=vec3(40.,42.,43.)*exp(-pow((x-.24)/.08,2.)-pow((y-628.)/22.,2.));
 // Ground light on the flank.
 float edge=smoothstep(.68,.74,x)*smoothstep(1.,.93,x)*smoothstep(430.,560.,y);
 tone+=vec3(42.,34.,26.)*edge*(.35+.8*rough+.3*fine);
 // Section joints.
 tone*=1.-.45*smoothstep(1.6,.4,abs(mod(y-20.,118.)-59.))*step(400.,y);
 gl_FragColor=vec4(linear(tone/255.),1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`,
  })
  return mat
}

// The assembly halls three kilometres up the road: one wide block with a lower step, a narrow one
// standing apart, and the low works along their feet. x from, x to, height, z, tone.
function horizon(base) {
  const g = group(base)
  g.matrixAutoUpdate = false
  const flat = (tone) =>
    new T.MeshBasicMaterial({
      color: new T.Color().setRGB(...tone.map((t) => t / 255), T.SRGBColorSpace),
      fog: false,
    })
  // Sheds, tanks and parked stages in a ragged row, some of them white.
  let seed = 71
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  const works = Array.from({ length: 62 }, (_, i) => {
    const x = -520 + rnd() * 930,
      pale = i % 6 === 0
    return [
      x,
      x + 12 + rnd() * 55,
      (pale ? 3 + rnd() * 4 : 7 + rnd() ** 2 * 17) * (x < -330 ? 0.5 : 1),
      2560 + rnd() * 250,
      (pale ? [128, 138, 144] : [56, 68, 78]).map((t) => t + ((i * 13) % 11) - 5),
    ]
  })
  for (const [x0, x1, high, z, tone] of [
    [204, 360, 122, 2850, [70, 85, 97]],
    [160, 205, 111, 2856, [66, 80, 92]],
    [46, 101, 116, 2850, [68, 82, 94]],
    [10, 400, 26, 2820, [57, 70, 81]],
    // One dark row of sheds joins them all.
    [-440, 60, 5, 2830, [58, 70, 80]],
    [-225, -78, 16, 2800, [55, 68, 78]],
    ...works,
  ]) {
    const o = new T.Mesh(new T.BoxGeometry(x1 - x0, high, 40), flat(tone))
    o.position.set((x0 + x1) / 2, high / 2, z)
    g.add(o)
  }
  // Faint uprights on the wide block.
  for (const x of [238, 270, 304, 334]) {
    const o = new T.Mesh(new T.BoxGeometry(3, 112, 4), flat([66, 82, 94]))
    o.position.set(x, 57, 2828)
    g.add(o)
  }
  return g
}

export function lateHead(base) {
  const top = group(base)
  top.matrixAutoUpdate = false
  const s = sheet()
  tower(s)
  crown(s)
  hoist(s)
  arm(s)
  // The nose flap, and the face of it that catches the sky.
  s.plate(
    [
      [278, 254],
      [297, 272],
      [325, 311],
      [322, 335],
      [308, 331],
      [296, 300],
    ],
    1.5,
    0.5,
    BLACK,
  )
  // A strut under the skirt.
  s.beam([229, 900, 0], [230, 921, 0], 4, BLACK)
  s.plate(
    [
      [284, 266],
      [299, 281],
      [314, 318],
      [305, 320],
    ],
    1.6,
    0.1,
    [15, 22, 25],
  )
  const steel = new T.Mesh(
    mergeGeometries(s.parts),
    new T.MeshBasicMaterial({ vertexColors: true, fog: false }),
  )
  const hull = ship(skin())
  for (const o of [steel, hull]) {
    o.castShadow = true
    o.frustumCulled = false
    top.add(o)
  }
  const far = horizon(base)
  // Vapour drifts off the clamp in thin rags, down behind the arm's long strut.
  const map = puff(),
    wisps = Array.from({ length: 18 }, (_, i) => {
      const o = new T.Sprite(
        new T.SpriteMaterial({ map, color: 0x8a96a0, transparent: true, depthWrite: false, fog: false }),
      )
      o.material.rotation = -0.9 + Math.sin(i * 5.1) * 0.5
      top.add(o)
      return o
    }),
    start = seen(312, 446, 1.5),
    end = seen(446, 588, -1)
  const right = AHEAD.clone().cross(new T.Vector3(0, 1, 0)),
    shift = new T.Vector3(),
    world = new T.Matrix4()
  return (v, on) => {
    top.visible = far.visible = on
    if (!on) return
    let i = 1
    while (i < DRIFT.length - 1 && v > DRIFT[i][0]) i++
    const [t0, x0, y0] = DRIFT[i - 1],
      [t1, x1, y1] = DRIFT[i],
      u = T.MathUtils.clamp((v - t0) / (t1 - t0), 0, 1)
    shift.copy(right).multiplyScalar((x0 + (x1 - x0) * u) * UNIT)
    shift.y -= (y0 + (y1 - y0) * u) * UNIT
    base.updateWorldMatrix(true, false)
    far.matrix.copy(world.copy(base.matrixWorld).invert())
    top.matrix.makeTranslation(shift).premultiply(world)
    wisps.forEach((o, i) => {
      const u = (v * 0.13 + i * 0.618) % 1,
        sway = Math.sin(i * 7.7 + v * 0.5)
      o.position.lerpVectors(start, end, u)
      o.position.y += sway * 0.7 * (0.4 + u)
      o.position.addScaledVector(right, Math.cos(i * 4.3) * 1.9)
      o.scale.set(4 + u * 5 + sway, 1.6 + u * 1.9, 1)
      o.material.opacity = 0.55 * Math.sin(Math.PI * u) * (0.55 + 0.45 * Math.sin(i * 3.1))
    })
  }
}
