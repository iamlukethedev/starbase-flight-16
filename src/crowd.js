// The left picture of the last split screen: a packed hall, the shore crowd and a control room.
// Invented low-poly people in small scenes of their own, finished to look like soft video.
import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { soften } from './flats'
import { MEN, WOMEN, PRE, CLAPS, RISES, LAG, loadModels, crowdModel } from './people'

export const CUTS = [597.9, 602.3]
export const picture = (v) => (v < CUTS[0] ? 'hall' : v < CUTS[1] ? 'shore' : 'room')

const W = 640,
  H = 360,
  UP = new T.Vector3(0, 1, 0),
  DOWN = new T.Vector3(0, -1, 0)
const smooth = (a, b, x) => {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return u * u * (3 - 2 * u)
}
function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ---- body parts -------------------------------------------------------------------------------

// Rings are [y, half width, half depth, z offset, x offset], bottom to top; `square` flattens them.
function loft(rings, seg, square = 2) {
  const pos = [],
    index = []
  for (const [y, rx, rz, cz = 0, cx = 0] of rings)
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2,
        c = Math.cos(a),
        s = Math.sin(a)
      pos.push(
        cx + rx * Math.sign(s) * Math.abs(s) ** (2 / square),
        y,
        cz + rz * Math.sign(c) * Math.abs(c) ** (2 / square),
      )
    }
  for (let j = 0; j < rings.length - 1; j++)
    for (let i = 0; i < seg; i++) {
      const a = j * seg + i,
        b = j * seg + ((i + 1) % seg)
      index.push(a, b, a + seg, b, b + seg, a + seg)
    }
  for (const [j, flip] of [
    [0, 1],
    [rings.length - 1, 0],
  ]) {
    const [y, , , cz = 0, cx = 0] = rings[j],
      mid = pos.length / 3
    pos.push(cx, y, cz)
    for (let i = 0; i < seg; i++) {
      const a = j * seg + i,
        b = j * seg + ((i + 1) % seg)
      index.push(...(flip ? [mid, b, a] : [mid, a, b]))
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}
function ball(x, y, z, a, b, c, seg = 8) {
  const g = new T.SphereGeometry(1, seg, Math.max(4, seg - 2))
  g.deleteAttribute('uv')
  return g.scale(a, b, c).translate(x, y, z)
}
// Creases: long slanting waves pressed into cloth.
function rumple(g, depth) {
  if (!depth) return g
  const p = g.attributes.position,
    n = g.attributes.normal
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      a = Math.atan2(x, z),
      k =
        depth *
        (Math.sin(y * 31 + a * 3 + 1.3 * Math.sin(a * 2 + 1)) + 0.7 * Math.sin(y * 57 - a * 5 + 2)) *
        smooth(1.5, 1.3, y)
    p.setXYZ(i, x + n.getX(i) * k, y, z + n.getZ(i) * k)
  }
  g.computeVertexNormals()
  return g
}
const speck = (x, y, z) => {
  const s = Math.sin(x * 613.1 + y * 1721.7 + z * 997.3) * 43758.5453
  return s - Math.floor(s)
}
// Part of an ellipsoid: `keep` picks the triangles, and `ragged` breaks up the outline.
function shell(a, b, c, keep, seg, lump = 0, ragged = 0) {
  const g = new T.SphereGeometry(1, seg, seg - 3),
    p = g.attributes.position,
    index = []
  const old = g.index.array
  for (let i = 0; i < old.length; i += 3) {
    let x = 0,
      y = 0,
      z = 0
    for (let k = 0; k < 3; k++) {
      x += p.getX(old[i + k]) / 3
      y += p.getY(old[i + k]) / 3
      z += p.getZ(old[i + k]) / 3
    }
    if (keep(x, y, z)) index.push(old[i], old[i + 1], old[i + 2])
  }
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      k =
        1 +
        lump * Math.sin(9 * x + 2) * Math.sin(11 * y) * Math.sin(10 * z + 1) +
        ragged * (speck(Math.round(x * 40), Math.round(y * 40), Math.round(z * 40)) - 0.5)
    p.setXYZ(i, x * a * k, y * b * k, z * c * k)
  }
  g.deleteAttribute('uv')
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}
const join = (list) =>
  mergeGeometries(
    list.map((g) => {
      g.deleteAttribute('uv')
      return g
    }),
  )

// The skull, with hair, beard and face painted on its vertices, so that hair hugs it and the ears
// and hairline stay. `paint` holds the weights of hair, beard and dark features.
const SKULL = [
  [-0.118, 0.022, 0.024, 0.05],
  [-0.108, 0.04, 0.05, 0.036],
  [-0.085, 0.058, 0.076, 0.014],
  [-0.05, 0.07, 0.09, 0.003],
  [-0.005, 0.077, 0.097, -0.002],
  [0.045, 0.077, 0.096, -0.006],
  [0.085, 0.065, 0.082, -0.01],
  [0.108, 0.044, 0.056, -0.012],
  [0.119, 0.012, 0.016, -0.012],
]
const CUT = {
  crop: { front: 0.066, side: 0.012, back: -0.05, sides: 1 },
  fade: { front: 0.07, side: 0.052, back: 0.02, sides: 0.45 },
  thin: { front: 0.104, side: 0.02, back: -0.035, sides: 0.8 },
  bald: { front: 1, side: 1, back: 1, sides: 0 },
}
const near = (x, y, z, px, py, pz, r) => 1 - smooth(r * 0.5, r, Math.hypot(x - px, y - py, z - pz))
function skull(seg, rows, cut) {
  const rings = []
  for (let j = 0; j <= rows; j++) {
    const y = -0.118 + 0.237 * (j / rows)
    let i = 0
    while (i < SKULL.length - 2 && y > SKULL[i + 1][0]) i++
    const u = (y - SKULL[i][0]) / (SKULL[i + 1][0] - SKULL[i][0])
    rings.push([y, ...[1, 2, 3].map((k) => SKULL[i][k] + u * (SKULL[i + 1][k] - SKULL[i][k]))])
  }
  const g = loft(rings, seg),
    p = g.attributes.position,
    n = g.attributes.normal,
    paint = []
  const { front, side, back, sides } = CUT[cut]
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const line =
      (z > 0 ? side + (front - side) * smooth(0.02, 0.078, z) : side + (back - side) * smooth(0, -0.07, z)) +
      0.014 * (speck(x, y, z) - 0.5)
    let hair = smooth(line - 0.008, line + 0.008, y)
    // Short sides and nape, with stubble below the line.
    hair = Math.max(
      hair * (y > 0.055 ? 1 : 0.55 + 0.45 * sides),
      z < 0.01 && y > line - 0.04 ? 0.3 * sides : 0,
    )
    if (cut === 'bald') hair = y > -0.03 && z < 0.02 ? 0.16 : 0
    const beard = z > 0.01 ? smooth(-0.04, -0.062, y) : 0
    const ink = Math.min(
      1,
      0.95 * near(x, y, z, -0.03, 0.002, 0.091, 0.017) +
        0.95 * near(x, y, z, 0.03, 0.002, 0.091, 0.017) +
        0.5 * near(x, y, z, -0.031, 0.022, 0.093, 0.02) +
        0.5 * near(x, y, z, 0.031, 0.022, 0.093, 0.02) +
        0.8 * near(x, y, z, 0, -0.063, 0.087, 0.022),
    )
    paint.push(hair, beard, ink)
    const lift = hair > 0.5 ? 0.004 + 0.006 * speck(z, x, y) * smooth(0.04, 0.1, y) : 0
    p.setXYZ(i, x + n.getX(i) * lift, y + n.getY(i) * lift, z + n.getZ(i) * lift)
  }
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    if (z < 0.03) continue
    const socket = near(x, y, 0, -0.03, 0, 0, 0.022) + near(x, y, 0, 0.03, 0, 0, 0.022)
    const ridge = near(x * 0.45, y, 0, 0, 0.024, 0, 0.02)
    const chin = near(x, y, 0, 0, -0.092, 0, 0.026)
    p.setZ(i, z - 0.012 * socket + 0.007 * ridge + 0.007 * chin)
  }
  g.setAttribute('paint', new T.Float32BufferAttribute(paint, 3))
  g.computeVertexNormals()
  return g
}
// Nose and ears, to join a skull: they take the skin colour.
function bits(seg) {
  const list = [
    ball(0, -0.025, 0.093, 0.014, 0.027, 0.023, seg),
    ball(-0.079, -0.006, -0.006, 0.01, 0.027, 0.017, seg),
    ball(0.079, -0.006, -0.006, 0.01, 0.027, 0.017, seg),
  ]
  for (const g of list)
    g.setAttribute(
      'paint',
      new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3),
    )
  return list
}

const FORE = [
  [-0.262, 0.019, 0.014],
  [-0.2, 0.019, 0.016],
  [-0.09, 0.031, 0.028],
  [-0.035, 0.033, 0.032],
  [0.008, 0.025, 0.025],
]
// A forearm with dark patches in the skin.
function tattooed(seg) {
  const rings = []
  for (let i = 0; i < FORE.length - 1; i++)
    for (let k = 0; k < 4; k++) rings.push(FORE[i].map((v, j) => v + (k / 4) * (FORE[i + 1][j] - v)))
  rings.push(FORE.at(-1))
  const g = loft(rings, seg + 5),
    p = g.attributes.position,
    colors = []
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i),
      mark = y > -0.2 && y < -0.02 && speck(p.getX(i), y, p.getZ(i)) < 0.55
    colors.push(mark ? 0.22 : 1, mark ? 0.3 : 1, mark ? 0.38 : 1)
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  return g
}

// A flat tongue of cloth that sticks out from the front of a cap and droops a little at the sides.
function brim(seg) {
  const g = new T.CylinderGeometry(1, 1, 1, seg + 3, 1, false, -Math.PI / 2, Math.PI)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i)
    p.setXYZ(i, x * 0.074, p.getY(i) * 0.008 + 0.052 - 0.016 * x * x - 0.008 * z, 0.092 + z * 0.072)
  }
  g.computeVertexNormals()
  return g
}

// One person stands on y = 0, faces +z and is 1.76 tall. Head parts are centred on the head.
function parts(level) {
  const hi = level !== 'lo',
    big = level === 'near'
  const n = big ? 26 : hi ? 15 : 7,
    m = big ? 14 : hi ? 9 : 5,
    sh = big ? 48 : hi ? 18 : 9
  const limb = (rings) => loft(rings, m)
  const heads = {}
  for (const cut of Object.keys(CUT)) {
    const g = skull(big ? 40 : hi ? 22 : 10, big ? 32 : hi ? 18 : 8, cut)
    heads['head_' + cut] = hi ? join([g, ...bits(big ? 10 : 6)]) : g
  }
  const stripe = (y, h) =>
    loft(
      [
        [y, 0.176 + (y - 1.12) * 0.19, 0.134, 0],
        [y + h, 0.176 + (y + h - 1.12) * 0.19, 0.137, 0],
      ],
      n,
      2.7,
    )
  const braces = [-0.095, 0.095].flatMap((x) => [
    new T.BoxGeometry(0.038, 0.2, 0.008).rotateX(-0.17).translate(x, 1.35, 0.133),
    new T.BoxGeometry(0.038, 0.2, 0.008).rotateX(0.12).translate(x, 1.35, -0.127),
  ])
  const fingers = (hi ? [-0.026, -0.0087, 0.0087, 0.026] : []).map((x) =>
    loft(
      [
        [-0.15 + Math.abs(x) * 0.6, 0.0058, 0.005, 0, x * 1.4],
        [-0.065, 0.0085, 0.0065, 0, x],
      ],
      5,
    ),
  )
  return {
    ...heads,
    torso: join([
      loft(
        [
          [0.9, 0.152, 0.102],
          [1.02, 0.132, 0.096],
          [1.17, 0.152, 0.112],
          [1.3, 0.178, 0.126, 0.008],
          [1.4, 0.198, 0.11],
          [1.46, 0.168, 0.086, -0.006],
          [1.5, 0.09, 0.064, -0.008],
          [1.53, 0.05, 0.05],
        ],
        n,
        2.6,
      ),
      ball(-0.18, 1.395, -0.004, 0.064, 0.056, 0.062, m),
      ball(0.18, 1.395, -0.004, 0.064, 0.056, 0.062, m),
    ]),
    legs: join(
      [-1, 1].flatMap((s) => [
        limb([
          [0.03, 0.05, 0.055, 0.01, s * 0.11],
          [0.45, 0.058, 0.06, 0, s * 0.1],
          [0.75, 0.072, 0.078, 0, s * 0.09],
          [0.95, 0.085, 0.095, 0, s * 0.072],
        ]),
        ball(s * 0.11, 0.035, 0.05, 0.055, 0.04, 0.11, 6),
      ]),
    ),
    neck: loft(
      [
        [1.47, 0.054, 0.054, -0.004],
        [1.53, 0.045, 0.047, 0.002],
        [1.61, 0.046, 0.05, 0.01],
      ],
      m,
    ),
    mid: shell(0.091, 0.134, 0.112, (x, y, z) => y > 0.6 * z - 0.2 - 0.12 * Math.abs(x), sh, 0.05, 0.11),
    long: join([
      shell(0.092, 0.135, 0.113, (x, y, z) => y > 0.72 * z - 0.22, sh, 0.04, 0.1),
      loft(
        [
          [-0.23, 0.052, 0.018, -0.072],
          [-0.15, 0.085, 0.036, -0.064],
          [-0.01, 0.084, 0.048, -0.05],
        ],
        m,
      ),
    ]),
    curly: shell(0.104, 0.141, 0.121, (x, y, z) => y > 0.66 * z - 0.1, sh, 0.1, 0.2),
    tail: join([
      ball(0, 0.035, -0.118, 0.034, 0.038, 0.036, m),
      loft(
        [
          [-0.13, 0.008, 0.008, -0.125],
          [-0.06, 0.03, 0.024, -0.128],
          [0.035, 0.022, 0.02, -0.12],
        ],
        m,
      ),
    ]),
    cap: join([shell(0.096, 0.14, 0.124, (x, y, z) => y > 0.36 + 0.14 * z, sh), brim(m)]),
    hoodie: join([
      ball(0, 1.425, -0.105, 0.13, 0.085, 0.055, m),
      ball(0, 1.48, -0.07, 0.085, 0.045, 0.055, m),
    ]),
    hood: shell(0.11, 0.143, 0.125, (x, y, z) => z < 0.4 && y > -0.6, sh, 0.05),
    collar: loft(
      [
        [1.445, 0.135, 0.088, -0.008],
        [1.522, 0.058, 0.058, -0.006],
      ],
      n,
    ),
    vest: loft(
      [
        [1.03, 0.153, 0.117],
        [1.17, 0.167, 0.127],
        [1.3, 0.19, 0.139, 0.008],
        [1.4, 0.207, 0.122],
        [1.462, 0.16, 0.098, -0.006],
      ],
      n,
      2.7,
    ),
    stripe: join([stripe(1.135, 0.026), stripe(1.235, 0.012)]),
    band: join([stripe(1.161, 0.03), stripe(1.205, 0.03), ...braces]),
    // A loose shirt, creased where it hangs, and its wide short sleeve.
    tee: rumple(
      loft(
        [
          [0.86, 0.182, 0.135, 0.004],
          [0.93, 0.186, 0.138, 0.004],
          [1.0, 0.18, 0.136, 0.006],
          [1.08, 0.178, 0.136, 0.008],
          [1.16, 0.182, 0.138, 0.01],
          [1.24, 0.19, 0.138, 0.01],
          [1.32, 0.202, 0.134, 0.006],
          [1.38, 0.214, 0.12],
          [1.43, 0.196, 0.1, -0.004],
          [1.475, 0.138, 0.082, -0.008],
          [1.51, 0.082, 0.064, -0.008],
          [1.53, 0.05, 0.05],
        ],
        big ? 34 : hi ? 20 : 9,
        2.5,
      ),
      hi ? 0.011 : 0,
    ),
    teesleeve: rumple(
      loft(
        [
          [-0.2, 0.066, 0.062],
          [-0.12, 0.068, 0.066],
          [-0.04, 0.069, 0.07],
          [0.025, 0.056, 0.058],
          [0.05, 0.026, 0.026],
        ],
        m,
      ),
      hi ? 0.005 : 0,
    ),
    // Arm segments hang down -y from their joint.
    sleeve: limb([
      [-0.16, 0.044, 0.044],
      [-0.06, 0.056, 0.055],
      [0.015, 0.053, 0.052],
      [0.04, 0.024, 0.024],
    ]),
    upper: join([
      limb([
        [-0.29, 0.027, 0.027],
        [-0.2, 0.031, 0.031],
        [-0.1, 0.039, 0.038],
        [0.012, 0.038, 0.038],
      ]),
      ball(0, -0.288, 0, 0.025, 0.025, 0.025, m),
    ]),
    long_upper: join([
      limb([
        [-0.29, 0.034, 0.034],
        [-0.2, 0.039, 0.038],
        [-0.05, 0.05, 0.049],
        [0.035, 0.03, 0.03],
      ]),
      ball(0, -0.288, 0, 0.035, 0.035, 0.035, m),
    ]),
    fore: limb(FORE),
    ...(hi && { fore_ink: tattooed(m) }),
    wrist: limb([
      [-0.232, 0.023, 0.019],
      [-0.206, 0.025, 0.022],
    ]),
    long_fore: limb([
      [-0.235, 0.024, 0.022],
      [-0.1, 0.035, 0.033],
      [0.012, 0.035, 0.035],
    ]),
    fist: join([
      loft(
        [
          [-0.062, 0.028, 0.019],
          [-0.05, 0.033, 0.026],
          [-0.018, 0.03, 0.024],
          [0.008, 0.018, 0.015],
        ],
        m,
        3,
      ),
      // Curled fingers side by side, and the thumb across them.
      ...(hi
        ? [-0.025, -0.0084, 0.0084, 0.025].map((x) =>
            ball(x, -0.064 + Math.abs(x) * 0.25, 0.008, 0.0082, 0.015, 0.024, 6),
          )
        : []),
      ball(0.012, -0.035, 0.026, 0.026, 0.01, 0.009, 6),
    ]),
    palm: join([
      ball(0, -0.042, 0, hi ? 0.035 : 0.034, hi ? 0.046 : 0.07, 0.012, m),
      ball(0.043, -0.045, 0.004, 0.009, 0.034, 0.009, 6),
      ...fingers,
    ]),
    phone: new T.BoxGeometry(0.075, 0.15, 0.012).translate(0, -0.09, 0),
  }
}

// ---- materials --------------------------------------------------------------------------------

// Brows, eyes, mouth, glasses, hairline and beard, drawn on the head in its own coordinates, so
// that they stay sharp at any size. `vFace` is beard, how wide the mouth is open and glasses.
const FACE = `
  float ragged=grit(hp*150.)-.5;
  float hair=smoothstep(.35,.65,vPaint.x+ragged*.75*step(.02,vPaint.x));
  float beard=smoothstep(.3,.7,vPaint.y*step(.01,vFace.x)+ragged*.6*step(.02,vPaint.y))*vFace.x;
  float front=smoothstep(.045,.068,hp.z), open=vFace.y;
  vec2 e=vec2(abs(hp.x)-.03,hp.y);
  diffuseColor.rgb=mix(diffuseColor.rgb,vHair,max(hair,beard*.9));
  float dusk=.4*blot(e,vec2(.023,.014))+.65*blot(e-vec2(.002,.019),vec2(.025,.0065))
    +.45*blot(vec2(hp.x,hp.y+.044),vec2(.018,.006));
  diffuseColor.rgb*=1.-front*min(dusk,.75);
  float mouth=blot(vec2(hp.x,hp.y+.063+.005*open),vec2(.021+.005*open,.004+.017*open));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.014,.006,.005),front*max(.85*blot(e,vec2(.012,.0058)),mouth));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.38,.33),front*mouth*smoothstep(.45,.8,open)*step(-.057,hp.y));
  float frame=(1.-smoothstep(.0015,.0035,abs(length(e/vec2(1.3,1.))-.0165)))*front;
  frame=max(frame,(1.-smoothstep(.002,.004,abs(hp.y-.004)))*step(.058,abs(hp.x))*step(-.005,hp.z));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.006),vFace.z*frame);`

// Lambert with darkness pooling below the shoulders, weave and fold in the colour, the ceiling's
// light on what faces up and a rim from behind on what turns away. Heads also carry their paint.
function figure(light, kind, extra = {}) {
  const m = new T.MeshLambertMaterial(extra)
  const head = kind === 'head'
  m.customProgramCacheKey = () => 'crowd-' + head
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      shade: light.shade,
      topLight: { value: light.top[kind] },
      rimLight: { value: light.rim },
      gloss: { value: light.gloss?.[kind] ?? 0 },
      fold: { value: kind === 'cloth' ? (light.fold ?? 0) : 0 },
      mottle: { value: kind === 'skin' || head ? (light.mottle ?? 0) : 0 },
    })
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 wp; varying vec3 lp;
        ${head ? 'attribute vec3 paint; attribute vec3 aHair; attribute vec3 aFace; varying vec3 vPaint; varying vec3 vHair; varying vec3 vFace; varying vec3 hp;' : ''}`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 q=vec4(transformed,1.);
        lp=transformed;
        #ifdef USE_INSTANCING
        q=instanceMatrix*q;
        lp+=instanceMatrix[3].xyz*.37;
        #endif
        wp=(modelMatrix*q).xyz;
        ${head ? 'vPaint=paint;vHair=aHair;vFace=aFace;hp=transformed;' : ''}`,
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 wp; varying vec3 lp; uniform vec3 shade,topLight,rimLight; uniform float gloss,fold,mottle;
        ${head ? 'varying vec3 vPaint; varying vec3 vHair; varying vec3 vFace; varying vec3 hp;' : ''}
        float grit(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
          float n=dot(i,vec3(1.,57.,113.));
          vec4 a=fract(sin(vec4(n,n+1.,n+57.,n+58.))*43758.5),b=fract(sin(vec4(n,n+1.,n+57.,n+58.)+113.)*43758.5);
          vec4 c=mix(a,b,f.z);vec2 d=mix(c.xz,c.yw,f.x);return mix(d.x,d.y,f.y);}
        float blot(vec2 p,vec2 r){return 1.-smoothstep(.65,1.15,length(p/r));}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // Blood shows through in places, and nobody is one colour all over.
        float flush=smoothstep(.4,.75,grit(lp*31.+7.)), patchy=grit(lp*11.)-.5;
        diffuseColor.rgb*=mix(vec3(1.),vec3(1.06,.84,.78)*(1.+.35*patchy),mottle*flush);
        ${head ? FACE : ''}
        ${head ? 'diffuseColor.rgb*=1.+mottle*.9*max(hair,beard)*(grit(hp*vec3(340.,120.,340.))-.5);' : ''}
        float low=mix(shade.z,1.,smoothstep(shade.x,shade.y,wp.y));
        // Pale cloth shows any mottling as camouflage, so where there are folds it is kept plain.
        float plain=.85*step(.001,fold)*smoothstep(.07,.3,dot(diffuseColor.rgb,vec3(.3,.59,.11)));
        diffuseColor.rgb*=low*mix(.74+.34*grit(lp*vec3(23.,13.,23.))+.18*grit(lp*61.),1.,plain);
        diffuseColor.rgb*=1.+fold*(1.-plain)*(smoothstep(.3,.7,grit(lp*vec3(17.,7.,17.)+grit(lp*9.)*2.))-.45);`,
      )
      .replace(
        '#include <opaque_fragment>',
        `vec3 upward=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);
        vec3 behind=normalize((viewMatrix*vec4(.3,.65,-.7,0.)).xyz);
        vec3 eyeward=normalize(vViewPosition);
        float up=dot(normal,upward), lit=max(up,0.);
        float edge=1.-abs(dot(normal,eyeward));
        outgoingLight*=1.-.45*max(-up,0.);
        outgoingLight+=diffuseColor.rgb*topLight*lit*lit*low;
        // Only what turns to the lamps behind catches them: tops of hair, shoulders, raised arms.
        outgoingLight+=rimLight*edge*edge*low*smoothstep(-.1,.75,dot(normal,behind));
        float shine=pow(max(dot(normal,normalize(eyeward+normalize(upward+behind*.5))),0.),22.);
        outgoingLight+=vec3(1.,.93,.85)*gloss*shine*low;
        #include <opaque_fragment>`,
      )
  }
  return m
}
function materials(light) {
  return {
    cloth: figure(light, 'cloth'),
    skin: figure(light, 'skin'),
    ink: figure(light, 'skin', { vertexColors: true }),
    head: figure(light, 'head'),
    // A trailing second drawing of a fast arm, half covered, stands in for motion blur.
    ghost: figure(light, 'skin', { opacity: 0.45, alphaToCoverage: true }),
    sheen: new T.MeshLambertMaterial({ emissive: 0x1c1c1c }),
    flat: new T.MeshLambertMaterial(),
  }
}

// ---- people -----------------------------------------------------------------------------------

const SKIN = [0xe3b9a0, 0xd4a58a, 0xc49479, 0xa67a62, 0x815c4a, 0x5a4034, 0xdcae94, 0xcb9d83]
const HAIR = [0x0b0908, 0x0b0908, 0x130e0b, 0x1d140e, 0x2a1b10, 0x3f2b19, 0x5c4228]
const DARK = [0x151619, 0x1a1b1e, 0x0f1012, 0x222327, 0x2b2d32, 0x1c2230, 0x202822, 0x2e2a28]
const MID = [0x4a4f57, 0x6b6e73, 0x55604a, 0x34435e, 0x5c2a2c, 0x7a6b55, 0x6e3f49, 0x8b8d8f]
const PALE = [0xd9d9d4, 0xc6c9cc, 0xb9c3d1, 0xcfc4b0]
const CAPS = [0x0c0c0e, 0x0c0c0e, 0x101114, 0x14203a, 0x17181b]
const PANTS = [0x1d2430, 0x17181b, 0x28303f, 0x3a362f, 0x46566e]
const pick = (r, list) => list[Math.floor(r() * list.length)]
const shadeHex = (hex, k) => new T.Color(hex).multiplyScalar(k).getHex()

// `mix` gives a set's clothes, hats and hair; `acts` the chances of each arm habit.
function person(r, x, z, yaw, mix, acts) {
  const u = r()
  const shirt =
    u < mix.pale
      ? pick(r, mix.pales ?? PALE)
      : u < mix.pale + mix.mid
        ? pick(r, mix.mids ?? MID)
        : shadeHex(pick(r, DARK), mix.dim ?? 1)
  const h = r()
  let style = null,
    s = r()
  for (const [name, chance] of Object.entries(mix.styles)) {
    if ((s -= chance) < 0) {
      style = name
      break
    }
  }
  const cut = h < mix.bald ? 'bald' : h < mix.bald + 0.14 ? 'fade' : h < mix.bald + 0.22 ? 'thin' : 'crop'
  let act = 0,
    t = r()
  while (act < acts.length - 1 && (t -= acts[act]) > 0) act++
  const hat = r()
  const phase = r() * 6.283
  const roll = (k) => {
    const s = Math.sin(phase * 91.7 + k * 47.3) * 43758.5453
    return s - Math.floor(s)
  }
  const jit = () => [(r() - 0.5) * 0.5, (r() - 0.5) * 0.3, (r() - 0.5) * 0.5]
  return {
    x,
    z,
    y: 0,
    yaw,
    act,
    cut,
    style: cut === 'bald' ? null : style,
    cap: hat < mix.cap,
    hood: hat > 1 - mix.hood,
    beard: r() < 0.3 ? 0.5 + 0.5 * r() : 0,
    vest: r() < mix.vest,
    long: r() < (mix.long ?? 0.3),
    height: 0.9 + 0.16 * r() + (r() < 0.06 ? 0.05 : 0),
    build: 0.88 + 0.34 * r() ** 1.5,
    skin: pick(r, SKIN),
    shirt,
    pants: pick(r, PANTS),
    hairColor: pick(r, mix.hair ?? HAIR),
    capColor: pick(r, mix.caps ?? CAPS),
    phase,
    glasses: roll(1) < 0.13 ? 1 : 0,
    wrist: roll(2) < 0.22 ? [0x08080a, 0x08080a, 0xd8d8d0, 0x2b4a80, 0x8a2a20][Math.floor(roll(5) * 5)] : 0,
    tattoo: [roll(3) < 0.1, roll(4) < 0.1],
    cheer: 0.25 + 0.75 * roll(6),
    mouth: 0,
    high: (mix.high ?? 0) * roll(8),
    up: (mix.up ?? 0) * roll(7),
    limb: mix.limb ?? 1,
    rate: 0.8 + 0.85 * r(),
    slow: 0.23 + 0.5 * r(),
    turn: (r() - 0.5) * 0.7,
    lift: (r() - 0.5) * 0.3,
    reach: r(),
    side: r() < 0.5 ? -1 : 1,
    open: [r() < 0.32, r() < 0.32],
    jit: [jit(), jit()],
    calm: 0,
  }
}

// Arm directions [upper, fore] for a right arm (+x); the left is mirrored.
const REST = [
  [0.14, -1, 0.02],
  [0.02, -1, 0.16],
]
const FOLD = [
  [0.22, -1, 0.14],
  [-0.9, -0.05, 0.5],
]
const T3 = new T.Vector3(),
  passing = [new T.Vector3(), new T.Vector3()]
const blend = (a, b, k, out) =>
  out.map((v, i) =>
    v
      .set(...a[i])
      .lerp(T3.set(...b[i]), k)
      .normalize(),
  )

// What one arm does at time t. Returns the hand or 'phone'; directions are written into `dir`.
function gesture(p, side, t, dir) {
  if (p.goes === undefined) return habit(p, p.act, side, t, dir)
  // Somebody whose arms go up at a moment of their own.
  const k = smooth(p.goes, p.goes + 0.75, t)
  if (k === 0) return habit(p, p.act, side, t, dir)
  if (k === 1) return habit(p, p.after, side, t, dir)
  const before = habit(p, p.act, side, t, passing)
  const hand = habit(p, p.after, side, t, dir)
  dir.forEach((v, i) => v.lerp(passing[i], 1 - k).normalize())
  // The hand turns over half way up, while the arm is moving fastest.
  return k < 0.5 ? before : hand
}
// Hands that meet in front of the chest: the elbows stay by the ribs, and the forearm is aimed so
// that the wrists come together whatever the width of the shoulders.
function clap(p, side, t, dir) {
  const own = side < 0 ? p.reach * 0.5 : 0,
    beat = Math.abs(Math.sin(t * p.rate * 8 + p.phase + own * 0.3)),
    // Loose: some strokes are wide, some barely part, and now and then the hands rest.
    wide = 0.55 + 0.45 * Math.sin(t * p.slow * 2.1 + p.phase * 4),
    apart = beat ** 0.7 * wide,
    k = p.height * p.limb,
    out = 0.1 - (p.build - 1) * 0.45
  dir[0].set(out + 0.07 * p.lift, -0.8, 0.5 + 0.3 * p.reach).normalize()
  const elbow = 0.195 * p.build * p.height + 0.285 * k * dir[0].x
  const x = Math.max(-0.93, (0.022 + 0.12 * apart - elbow) / (0.255 * k)),
    up = 0.6 + 1.2 * p.reach + 0.4 * p.lift,
    rest = Math.sqrt(1 - x * x) / Math.hypot(up, 0.75)
  dir[1].set(x, up * rest, 0.75 * rest)
  return 'clap'
}
// Both hands joined above the head, shaken now and then.
function clasp(p, t, dir) {
  const k = p.height * p.limb
  dir[0].set(0.12 + 0.2 * p.lift, 0.93, 0.34).normalize()
  const elbow = 0.195 * p.build * p.height + 0.285 * k * dir[0].x,
    x = Math.max(-0.82, (0.05 - elbow) / (0.255 * k)),
    rest = Math.sqrt(1 - x * x),
    lean = 0.05 + 0.12 * Math.sin(t * p.rate * 6 + p.phase)
  dir[1].set(x, rest * Math.cos(lean), rest * Math.sin(lean))
  return 'fist'
}
function habit(p, act, side, t, dir) {
  const w = t * p.rate * 6.283 + p.phase,
    pump = 0.5 + 0.5 * Math.sin(w + (side < 0 ? p.reach * 1.3 : 0)),
    beat = p.high + (1 - p.high) * pump,
    mood = Math.sin(t * p.slow + p.phase * 3) + 0.6 * Math.sin(t * p.slow * 1.71 + p.phase)
  const one = side === p.side
  const hand = p.open[side < 0 ? 0 : 1] ? 'palm' : 'fist'
  // Raised arms never match: each has its own slant.
  const slant = () => dir.forEach((v) => v.add(T3.set(...p.jit[side < 0 ? 0 : 1])).normalize())
  switch (act) {
    case 1: // both arms pumping
    case 2: {
      // one arm
      if (act === 2 && !one) {
        blend(REST, FOLD, 0.5 + 0.2 * beat, dir)
        return 'fist'
      }
      const out = 0.12 + 0.8 * p.reach
      // Many hold the elbows bent and wide, not two straight sticks.
      if (p.tee && p.reach < 0.65) {
        dir[0].set(0.75, 0.2 + 0.3 * beat + p.lift, 0.55).normalize()
        dir[1].set(-0.35 - 0.3 * p.reach, 0.95, 0.15 + 0.2 * beat).normalize()
        const up = p.high ? 1 : smooth(-1.7, -0.9, mood)
        dir.forEach((v, i) => v.lerp(T3.set(...FOLD[i]), 1 - up).normalize())
        return hand
      }
      blend(
        [
          [out + 0.3, 0.05, 0.65],
          [-0.2 - 0.5 * p.lift, 1, 0.3],
        ],
        [
          [out, 0.9, 0.4],
          [-0.3 - 0.9 * p.lift, 0.95, 0.1],
        ],
        beat,
        dir,
      )
      slant()
      const up = p.high ? 1 : smooth(-1.7, -0.9, mood)
      dir.forEach((v, i) => v.lerp(T3.set(...FOLD[i]), 1 - up).normalize())
      return hand
    }
    case 3: {
      // clapping at the chest or in front of the face
      if (p.tee) return clap(p, side, t, dir)
      const open = 0.5 + 0.5 * Math.sin(w * 2),
        high = p.reach
      blend(
        [
          [0.3, -0.75 + 0.9 * high, 0.65],
          [-0.62, 0.4 + 0.45 * high, 0.55],
        ],
        [
          [0.34, -0.75 + 0.9 * high, 0.65],
          [-0.3, 0.45 + 0.45 * high, 0.65],
        ],
        open,
        dir,
      )
      return 'palm'
    }
    case 4: // clapping overhead
      if (p.tee) return clasp(p, t, dir)
      blend(
        [
          [0.55, 0.8, 0.25],
          [-0.55, 0.85, 0.1],
        ],
        [
          [0.45, 0.85, 0.25],
          [-0.2, 1, 0.1],
        ],
        0.5 + 0.5 * Math.sin(w * 1.6),
        dir,
      )
      slant()
      return hand
    case 5: {
      // hands on the head
      blend(
        [
          [0.85, 0.35, 0.2],
          [-0.82, 0.5, -0.12],
        ],
        [
          [0.9, 0.45, 0.15],
          [-0.82, 0.45, -0.2],
        ],
        0.5 + 0.3 * Math.sin(t * p.slow + p.phase),
        dir,
      )
      return 'palm'
    }
    case 6: {
      // a phone held up
      if (!one) {
        blend(REST, REST, 0, dir)
        return 'fist'
      }
      blend(
        [
          [0.35, 0.05, 0.9],
          [-0.3, 0.85, 0.35],
        ],
        [
          [0.3, 0.3, 0.85],
          [-0.25, 0.95, 0.2],
        ],
        0.5 + 0.25 * Math.sin(t * p.slow * 2 + p.phase),
        dir,
      )
      return 'phone'
    }
    case 7: {
      // an arm that goes up now and then
      const k = one ? smooth(0.1, 1.1, mood) : 0
      blend(
        REST,
        [
          [0.45, 0.8, 0.35],
          [-0.15, 1, 0.1],
        ],
        k,
        dir,
      )
      return 'fist'
    }
    case 8: // folded or held in front
      blend(REST, FOLD, 0.85, dir)
      return 'fist'
    default:
      blend(REST, FOLD, 0.12 + 0.05 * Math.sin(t * p.slow + p.phase), dir)
      return 'palm'
  }
}

const M = new T.Matrix4(),
  BASE = new T.Matrix4(),
  Q = new T.Quaternion(),
  Q2 = new T.Quaternion(),
  EU = new T.Euler(),
  P = new T.Vector3(),
  S = new T.Vector3(),
  SH = new T.Vector3(),
  EL = new T.Vector3(),
  HA = new T.Vector3(),
  dirs = [new T.Vector3(), new T.Vector3()],
  AX = new T.Vector3(),
  AY = new T.Vector3(),
  AZ = new T.Vector3()
const HEAD = /^head_/,
  SKINNED = /^(neck|upper|fore|fist|palm)$/

// All the people of one set, one instanced mesh for each body part and level of detail.
function troupe(scene, geo, material, people, { shadows, trail, lean }) {
  const meshes = {}
  const count = people.length
  const make = (name, lod, ghost) => {
    let g = geo[lod][name]
    const head = HEAD.test(name)
    if (head) {
      g = g.clone()
      g.setAttribute('aHair', new T.InstancedBufferAttribute(new Float32Array(count * 3), 3))
      g.setAttribute('aFace', new T.InstancedBufferAttribute(new Float32Array(count * 3), 3))
    }
    const kind = head
      ? 'head'
      : ghost
        ? 'ghost'
        : name === 'fore_ink'
          ? 'ink'
          : SKINNED.test(name)
            ? 'skin'
            : name === 'stripe' || name === 'band'
              ? 'sheen'
              : name === 'phone'
                ? 'flat'
                : 'cloth'
    const mesh = new T.InstancedMesh(g, material[kind], count * 2)
    mesh.frustumCulled = false
    mesh.castShadow = shadows && !ghost
    mesh.receiveShadow = shadows
    mesh.count = 0
    scene.add(mesh)
    return mesh
  }
  const color = new T.Color()
  const put = (p, name, matrix, hex, ghost = '') => {
    const key = name + p.lod + ghost
    const mesh = (meshes[key] ??= make(name, p.lod, ghost))
    if (HEAD.test(name)) {
      color.setHex(p.hairColor).toArray(mesh.geometry.attributes.aHair.array, mesh.count * 3)
      mesh.geometry.attributes.aFace.array.set([p.beard, p.mouth, p.glasses], mesh.count * 3)
    }
    mesh.setColorAt(mesh.count, color.setHex(hex))
    mesh.setMatrixAt(mesh.count++, matrix)
  }
  // One arm at time t; a ghost draws only the forearm and hand.
  const arm = (p, side, t, ghost) => {
    const hand = gesture(p, side, t, dirs)
    // Clapping hands stay crisp.
    if (ghost && hand === 'clap') return
    for (const d of dirs) {
      d.x *= side
      d.applyQuaternion(Q)
    }
    SH.set(side * 0.195, 1.42, -0.005).applyMatrix4(BASE)
    const k = p.height * p.limb
    S.set(k * Math.sqrt(p.build), k, k * Math.sqrt(p.build))
    M.compose(SH, Q2.setFromUnitVectors(DOWN, dirs[0]), S)
    if (!ghost) {
      if (p.long) put(p, 'long_upper', M, p.shirt)
      else {
        put(p, 'upper', M, p.skin)
        put(p, p.tee ? 'teesleeve' : 'sleeve', M, p.shirt)
      }
    }
    EL.copy(SH).addScaledVector(dirs[0], 0.285 * k)
    M.compose(EL, Q2.setFromUnitVectors(DOWN, dirs[1]), S)
    if (p.long) put(p, 'long_fore', M, p.shirt, ghost)
    else
      put(p, p.tattoo[side < 0 ? 0 : 1] && p.lod !== 'lo' && !ghost ? 'fore_ink' : 'fore', M, p.skin, ghost)
    if (p.wrist && side === p.side && !ghost && p.lod !== 'lo') put(p, 'wrist', M, p.wrist)
    HA.copy(EL).addScaledVector(dirs[1], 0.255 * k)
    if (hand === 'clap') {
      // Flat faces toward each other, fingers up and forward.
      AY.set(-side * 0.12, -0.72, -0.62)
        .normalize()
        .applyQuaternion(Q)
      AZ.set(side, 0, 0).applyQuaternion(Q)
      AZ.addScaledVector(AY, -AZ.dot(AY)).normalize()
      AX.crossVectors(AY, AZ)
      M.makeBasis(AX, AY, AZ)
        .scale(S.set(k * 1.14, k * 1.08, k * 1.14))
        .setPosition(HA)
    } else M.compose(HA, Q2, S.multiplyScalar(p.tee && hand === 'fist' ? 0.9 : 1.05))
    put(p, hand === 'phone' ? 'fist' : hand === 'clap' ? 'palm' : hand, M, p.skin, ghost)
    if (hand === 'phone' && !ghost) {
      Q2.setFromAxisAngle(UP, p.yaw)
      M.compose(HA.addScaledVector(dirs[1], 0.02), Q2, S.set(1, -1, 1))
      put(p, 'phone', M, 0x0c0d10)
    }
  }
  return function update(t) {
    for (const mesh of Object.values(meshes)) mesh.count = 0
    for (const p of people) {
      const lively = 1 - p.calm
      const w = t * p.rate * 6.283 + p.phase
      const bob = lively * 0.028 * p.reach * Math.abs(Math.sin(w * 0.5))
      const sway =
        Math.sin(t * p.slow * 2.3 + p.phase) * (0.012 + 0.035 * lively) +
        lively * 0.02 * Math.sin(w * 0.5 + 1)
      EU.set(
        lively * (0.3 * p.lift + 0.06 + 0.03 * Math.sin(w * 0.5)),
        p.yaw + 0.12 * Math.sin(t * p.slow + p.phase * 2),
        sway + lively * 0.2 * (p.reach - 0.5),
        'YXZ',
      )
      Q.setFromEuler(EU)
      BASE.compose(P.set(p.x, p.y + bob, p.z), Q, S.set(p.build * p.height, p.height, p.build * p.height))
      if (p.deep) BASE.scale(S.set(1, 1, p.deep))
      put(p, p.tee ? 'tee' : 'torso', BASE, p.shirt)
      // Far back, legs and collars are behind other people, and a trailing arm is too small to see.
      const far = lean && p.lod === 'lo'
      if (!far || lean === 'arms') put(p, 'legs', BASE, p.pants)
      if (p.hoodie && !far) put(p, 'hoodie', BASE, p.shirt)
      put(p, 'neck', BASE, p.skin)
      if (!far) put(p, 'collar', BASE, p.hood ? p.capColor : p.shirt)
      p.mouth = p.calm > 0.5 ? 0.08 : p.cheer * smooth(-0.6, 0.7, Math.sin(t * p.slow * 4 + p.phase * 7))
      if (p.vest) {
        // Over a loose shirt it has to be wider.
        if (p.tee) M.copy(BASE).scale(S.set(1.11, 1, 1.12))
        const on = p.tee ? M : BASE
        put(p, 'vest', on, p.amber ? 0xd89a28 : p.tee ? 0xb2c534 : 0xd2f224)
        put(p, 'stripe', on, 0xc4c9c6)
        put(p, 'band', on, 0xff6a12)
      }
      // The head turns and nods on the neck.
      EU.set(
        -p.lift * 0.6 - 0.1 * lively - p.up + 0.05 * Math.sin(t * p.slow * 3 + p.phase),
        p.turn + 0.18 * Math.sin(t * p.slow * 1.3 + p.phase * 5),
        p.turn * 0.2,
        'YXZ',
      )
      const big = p.head ?? 1.06
      M.compose(
        P.set(0, p.neck ?? 1.662, 0.014),
        Q2.setFromEuler(EU),
        S.set(big, big * 0.99, big / (p.deep ?? 1)),
      ).premultiply(BASE)
      put(p, 'head_' + p.cut, M, p.skin)
      if (p.hood) put(p, 'hood', M, p.capColor)
      else {
        if (p.cap) put(p, 'cap', M, p.capColor)
        if (p.style && (!p.cap || p.style === 'long' || p.style === 'tail')) put(p, p.style, M, p.hairColor)
      }
      for (const side of [-1, 1]) {
        arm(p, side, t, '')
        if (trail && !far && p.act > 0 && p.act < 5) arm(p, side, t - 0.04, '_g')
      }
    }
    for (const mesh of Object.values(meshes)) {
      mesh.instanceMatrix.needsUpdate = true
      mesh.instanceColor.needsUpdate = true
      const { aHair, aFace } = mesh.geometry.attributes
      if (aHair) aHair.needsUpdate = aFace.needsUpdate = true
    }
  }
}

// The far rows move at half the picture rate, which does not show: each frame moves one half of them,
// so that every frame costs the same.
function crowdOf(scene, geo, material, people, options) {
  const back = people.filter((p) => p.lod === 'lo')
  const near = troupe(
      scene,
      geo,
      material,
      people.filter((p) => p.lod !== 'lo'),
      options,
    ),
    far = [0, 1].map((k) =>
      troupe(
        scene,
        geo,
        material,
        back.filter((p, i) => i % 2 === k),
        options,
      ),
    )
  let last
  return (t) => {
    near(t)
    const tick = Math.floor(t * 30 + 0.01)
    if (tick === last) return
    // After a jump both halves are out of date.
    if (!(tick - last === 1)) far[(tick + 1) & 1]((tick - 1) / 30)
    far[tick & 1](tick / 30)
    last = tick
  }
}

// ---- sets -------------------------------------------------------------------------------------

// Merges a set's still, opaque, unlit blocks into one mesh for each kind, coloured by vertex.
function bake(scene) {
  const kinds = new Map()
  for (const o of [...scene.children]) {
    const m = o.material
    if (!o.isMesh || o.isInstancedMesh || !m.isMeshBasicMaterial || m.map || m.transparent || m.vertexColors)
      continue
    o.updateMatrix()
    const g = o.geometry.clone().applyMatrix4(o.matrix)
    g.deleteAttribute('uv')
    const colors = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < colors.length; i += 3) m.color.toArray(colors, i)
    g.setAttribute('color', new T.BufferAttribute(colors, 3))
    if (!kinds.has(m.fog)) kinds.set(m.fog, [])
    kinds.get(m.fog).push(g)
    o.geometry.dispose()
    scene.remove(o)
  }
  for (const [fog, list] of kinds) {
    scene.add(new T.Mesh(mergeGeometries(list), new T.MeshBasicMaterial({ vertexColors: true, fog })))
    for (const g of list) g.dispose()
  }
}

const flat = (hex, extra = {}) => new T.MeshBasicMaterial({ color: hex, ...extra })
function slab(scene, material, w, h, d, x, y, z) {
  const m = new T.Mesh(new T.BoxGeometry(w, h, d), material)
  m.position.set(x, y, z)
  scene.add(m)
  return m
}
// A camera at (0, eye, 0) looking down -z, with its horizon at picture row `row`. `at` turns a
// picture point at a distance into a place, and `box` hangs a flat block there.
function stage(fov, eye, row) {
  const scene = new T.Scene()
  const cam = new T.PerspectiveCamera(fov, W / H, 0.5, 200)
  cam.position.set(0, eye, 0)
  const f = H / 2 / Math.tan((fov * Math.PI) / 360)
  const at = (px, py, d) => new T.Vector3(((px - W / 2) / f) * d, eye - ((py - row) / f) * d, -d)
  const box = (material, x0, y0, x1, y1, d, thick = 0.1) => {
    const p = at((x0 + x1) / 2, (y0 + y1) / 2, d)
    return slab(scene, material, ((x1 - x0) / f) * d, ((y1 - y0) / f) * d, thick, p.x, p.y, p.z)
  }
  const view = (dx = 0, dy = 0) => cam.setViewOffset(W, H, dx, H / 2 - row + dy, W, H)
  view()
  return { scene, cam, f, eye, row, at, box, view }
}
let soft
function glow(scene, pos, size, hex, opacity = 1) {
  if (!soft) {
    const c = document.createElement('canvas')
    c.width = c.height = 64
    const g = c.getContext('2d'),
      fill = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    fill.addColorStop(0, 'rgba(255,255,255,1)')
    fill.addColorStop(0.25, 'rgba(255,255,255,.45)')
    fill.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = fill
    g.fillRect(0, 0, 64, 64)
    soft = new T.CanvasTexture(c)
  }
  const s = new T.Sprite(
    new T.SpriteMaterial({
      map: soft,
      color: hex,
      opacity,
      blending: T.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    }),
  )
  s.position.copy(pos)
  s.scale.set(size, size, 1)
  scene.add(s)
  return s
}
const LEVELS = ['near', 'hi', 'lo']

// What the finish below makes of a colour, undone: paint in the tones the picture should show.
const curves = new Map()
function curveOf({ exposure, gamma, black }) {
  const key = `${exposure} ${gamma} ${black}`
  if (!curves.has(key))
    curves.set(
      key,
      Float32Array.from({ length: 1021 }, (_, i) => {
        const lit = ((i / 1020) ** (1 / gamma) * (1 - black) + black) ** 2.2
        return 255 * Math.min(1, lit / exposure) ** (1 / 2.2)
      }),
    )
  return curves.get(key)
}
// Works on a run of rgba values, in place.
function unfilm(d, look, from = 0, to = d.length) {
  const curve = curveOf(look),
    { sat } = look
  for (let i = from; i < to; i += 4) {
    const grey = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]
    for (let j = i; j < i + 3; j++) {
      const v = Math.round(((d[j] - grey) / sat + grey) * 4)
      d[j] = curve[v < 0 ? 0 : v > 1020 ? 1020 : v]
    }
  }
  return d
}
// The same in strips, for one canvas, with a rest after each.
function* develop(c, g, look) {
  for (let y = 0; y < c.height; y += 110) {
    const im = g.getImageData(0, y, c.width, Math.min(110, c.height - y))
    unfilm(im.data, look)
    g.putImageData(im, 0, y)
    yield
  }
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  return map
}
// Painted ahead of the set they hang in, a little a step; `painting` finishes what is left.
const paintings = new Map()
function paintOn(make) {
  if (!paintings.has(make)) paintings.set(make, { work: make(), map: null })
  const p = paintings.get(make)
  if (!p.map) {
    const { done, value } = p.work.next()
    if (done) p.map = value
  }
  return p.map
}
function painting(make) {
  let map
  while (!(map = paintOn(make)));
  return map
}
const HALL = {
  exposure: 1.88,
  lift: 0,
  black: 0.03,
  gamma: 1.34,
  sat: 0.86,
  blur: 0.72,
  grain: 0.02,
  contact: 0.16,
  outline: 0,
  wide: 7,
  bloom: 0,
}

// The back of the hall, painted once: a pale ceiling panel that runs in from the left, black gaps,
// the fascia with its pools of light, dim shop fronts, a lit shelf and screens of dashes. Nothing
// is readable. Coordinates are picture points; the canvas covers x -40..680, y -30..130.
function* hallRoom() {
  const c = document.createElement('canvas')
  c.width = 1440
  c.height = 320
  const g = c.getContext('2d', { willReadFrequently: true }),
    r = random(29)
  g.scale(2, 2)
  g.translate(40, 30)
  const area = (color, ...points) => {
    g.fillStyle = color
    g.beginPath()
    for (const p of points) g.lineTo(...p)
    g.fill()
  }
  const rect = (color, x0, y0, x1, y1) => area(color, [x0, y0], [x1, y0], [x1, y1], [x0, y1])
  // A colour that changes along x, given as places and tones.
  const along = (stops) => {
    const x0 = stops[0][0],
      x1 = stops.at(-1)[0],
      fill = g.createLinearGradient(x0, 0, x1, 0)
    for (const [x, color] of stops) fill.addColorStop((x - x0) / (x1 - x0), `rgb(${color})`)
    return fill
  }
  rect('#15140f', -40, -30, 680, 130)
  // Things and people too far off to tell apart.
  rect('#4a4037', 100, 68, 680, 130)
  for (let i = 0; i < 520; i++) {
    // At the far right, where few stand in front, the flecks are small: large ones read as blocks.
    const x = 60 + r() * 600,
      y = 70 + r() * 28,
      k = r(),
      fine = x > 590 ? 0.35 : 1
    rect(
      k < 0.45 ? '#1c1815' : k < 0.75 ? '#5d4a3f' : k < 0.93 ? '#8a7365' : '#b9a58f',
      x,
      y,
      x + (1 + r() * 4) * fine,
      y + (1.5 + r() * 4) * fine,
    )
  }
  // The lit shelf, menus and shop fronts.
  rect('#9d9179', 102, 45, 167, 67)
  for (const x of [113, 131, 149]) {
    rect('#b8a484', x - 1, 45, x + 1.6, 67)
    rect('#d9cdb0', x + 5, 49, x + 14, 56)
  }
  rect('#6d6252', 103, 57, 167, 60.5)
  for (const [x0, y0, x1, y1] of [
    [167, 47, 229, 66],
    [247, 48, 269, 64],
    [286, 48, 363, 64],
    [447, 49, 457, 65],
  ]) {
    rect('#0d1a22', x0, y0, x1, y1)
    for (let y = y0 + 1.5; y < y1 - 1; y += 1.5)
      for (let x = x0 + 2; x < x1 - 3; x += 2.6 + r() * 4)
        rect(
          ['#2f6a80', '#4d8ba0', '#1d4252', '#17303c'][Math.floor(r() * 4)],
          x,
          y,
          x + 0.8 + r() * 2.8,
          y + 0.5,
        )
    // The lines of figures that are lit.
    for (let y = y0 + 3; y < y1 - 2; y += 3)
      for (let x = x0 + 3; x < x1 - 3; x += 4 + r() * 9) rect('#a9c8d3', x, y, x + 0.5 + r() * 1.6, y + 0.5)
  }
  for (const [x0, x1, y] of [
    [167, 175, 48],
    [188, 198, 50.5],
    [248, 258, 49],
    [307, 314, 49],
    [337, 343, 49],
  ])
    rect('#a9c3cb', x0, y, x1, y + 1.2)
  rect('#1b1916', 229, 47, 247, 76)
  rect('#d3c6af', 363, 46, 373, 58)
  rect('#8c8474', 363, 58, 373, 76)
  rect('#d8ccb4', 373, 47, 385, 100)
  rect('#1a1511', 385, 47, 394, 100)
  rect('#6f716f', 394, 58, 410, 78)
  rect('#2b2924', 394, 47, 410, 58)
  rect('#5b5648', 410, 47, 424, 100)
  rect('#b3ad97', 457, 49, 513, 80)
  rect('#6f675b', 444, 70, 498, 80)
  rect('#c7c2b0', 513, 48, 530, 76)
  rect('#181a1c', 516, 58, 527, 73)
  rect('#1d2025', 530, 49, 606, 76)
  soften(g, 5, () => {
    g.fillStyle = '#2c3450'
    g.beginPath()
    g.ellipse(566, 66, 26, 7, 0, 0, 7)
    g.fill()
  })
  rect('#bdb8a4', 606, 49, 622, 74)
  rect('#8d8773', 622, 52, 680, 80)
  rect('#b8b5a9', 532, 75.5, 556, 76.6)
  // The counter under the shelf, warm lamps over it.
  for (let i = 0; i < 40; i++) {
    const x = 138 + r() * 44,
      y = 69 + r() * 9
    rect(r() < 0.5 ? '#d9a75e' : '#8a6236', x, y, x + 1 + r() * 4, y + 1)
  }
  rect('#cfd2c6', 138, 70, 151, 71.4)
  rect('#cfd2c6', 160, 69, 181, 70)
  rect('#9fa7a4', 83, 66, 98, 75)
  // The dark side room at the far left with one pale post.
  area('#5e5f58', [-40, 48], [36, 46], [40, 78], [31, 78], [26, 56], [-40, 58])
  area('#9a9b92', [27, 47], [36, 46], [41, 78], [32, 78])
  area('#4c4d47', [-40, 58], [6, 58], [14, 96], [-40, 96])
  area('#0b0b0a', [7, 58], [25, 58], [32, 92], [14, 92])
  area('#33342f', [40, 46], [48, 46], [53, 80], [44, 90])
  // The fascia, with pools of light from above.
  area(
    along([
      [44, '26,26,23'],
      [100, '80,81,76'],
      [130, '150,151,142'],
      [160, '222,224,212'],
      [190, '178,179,166'],
      [235, '136,137,123'],
      [270, '122,122,108'],
    ]),
    [44, 34],
    [60, 27],
    [104, 28],
    [118, 24],
    [270, 28],
    [270, 47],
    [46, 45.5],
  )
  area(
    along([
      [268, '172,171,158'],
      [300, '160,161,149'],
      [325, '148,150,140'],
      [382, '178,180,168'],
      [420, '158,160,150'],
      [448, '184,187,176'],
    ]),
    [268, 24],
    [448, 26],
    [448, 48],
    [268, 45],
  )
  area(
    along([
      [447, '214,215,201'],
      [478, '172,173,158'],
      [512, '140,141,127'],
      [540, '176,178,166'],
      [562, '112,115,108'],
      [600, '126,129,118'],
      [680, '150,153,143'],
    ]),
    [447, 29],
    [540, 28],
    [680, 38],
    [680, 52],
    [600, 49],
    [447, 48.5],
  )
  area('#8e6f58', [286, 44.6], [373, 45], [373, 46], [286, 45.6])
  area('#17181a', [585, 35], [607, 35], [604, 50], [582, 49])
  yield
  // Black gap, and above it the great pale panel.
  area(
    '#0a0a09',
    [-40, 6],
    [270, 20],
    [447, 24],
    [580, 26],
    [680, 38],
    [680, 41],
    [560, 28.5],
    [447, 28],
    [268, 25],
    [268, 29],
    [180, 26],
    [118, 24],
    [102, 28],
    [60, 28],
    [40, 38],
    [44, 47],
    [-40, 48],
  )
  for (let x = 150; x < 266; x += 4 + r() * 8) rect('#4a4a43', x, 22 + (x - 150) * 0.02, x + 1, 25 + r() * 2)
  rect('#c9ccc4', 219, 22, 221.6, 24.4)
  area(
    along([
      [-40, '84,92,90'],
      [5, '97,105,103'],
      [60, '121,127,125'],
      [150, '148,154,152'],
      [270, '166,175,173'],
      [420, '162,168,166'],
      [560, '170,176,174'],
      [680, '164,173,173'],
    ]),
    [-40, -30],
    [680, -30],
    [680, 38.5],
    [580, 25.5],
    [447, 23.4],
    [270, 20.4],
    [130, 17],
    [-40, 6.6],
  )
  area('#d5dad6', [522, 0], [590, 13], [588, 14.4], [516, 0.4])
  // Black tracks slung under it at the upper right.
  area('#0b0c0c', [522, -30], [680, -30], [680, 13], [588, 12.4], [577, 7.6], [522, -2])
  area('#8d9794', [574, -4], [680, -4], [680, 3], [590, 8], [580, 6])
  area('#a4aeac', [588, 12.6], [680, 11], [680, 22], [622, 18])
  area('#0b0c0c', [624, 16], [680, 13], [680, 22], [622, 21])
  soften(g, 2, () => {
    g.fillStyle = '#4a0f16'
    g.beginPath()
    g.rect(21, 17, 15, 9)
    g.fill()
  })
  rect('#d02a3c', 24.6, 20, 32.4, 24.4)
  yield
  return yield* develop(c, g, HALL)
}

// The front of the hall's crowd: column, row of the head, what it wears, whether the arms go up
// later on, and how tall it is. The rest is chance, so that nobody is anybody.
const STAGE = [
  [348, 284, 'black', 1],
  [104, 271, 'black', 0],
  [421, 260, 'coal', 0],
  [10, 235, 'black', 1],
  [526, 240, 'black', 1, 1.04],
  [277, 222, 'black', 0],
  [402, 231, 'black', 1],
  [172, 210, 'vest', 1, 1.03],
  [478, 217, 'black', 0],
  [595, 207, 'black', 1],
  [117, 210, 'olive', 1],
  [68, 198, 'grey', 1],
  [228, 182, 'black', 0],
  [626, 221, 'vest', 1],
  [280, 174, 'white', 1],
  [153, 176, 'pink', 1],
  [339, 168, 'coal', 1, 1.04],
  [77, 181, 'black', 0],
  [372, 168, 'coal', 1],
  [419, 169, 'slate', 0],
  [458, 176, 'pale', 1],
  [524, 183, 'vest', 1],
  [54, 160, 'olive', 0],
  [201, 162, 'grey', 0],
  [248, 158, 'black', 0],
  [603, 176, 'brown', 1],
  [571, 168, 'black', 0],
  [638, 162, 'white', 0],
  [118, 149, 'vest', 0],
  [309, 154, 'black', 0],
  [21, 168, 'orange', 1],
]
const FLUSH = [0xe0ac92, 0xcf997e, 0xe4b59c, 0xbd8a70, 0xd6a188, 0xab755a, 0xc8947c, 0x8c5f49, 0x60443a]
const WEAR = {
  black: [0x070708, 0x09090b, 0x0c0c0e, 0x060608],
  coal: [0x181c1e, 0x141718, 0x1d1f21],
  olive: [0x6d7354, 0x4d5238],
  grey: [0x767a78, 0x8f918e, 0x5d6264],
  slate: [0x4a5a66],
  pale: [0x9fabb8],
  white: [0xb0b1af, 0xa0a3a6],
  pink: [0x9c5a6c],
  brown: [0x2c2521, 0x3a2f28],
  vest: [0x08080a, 0x141518],
  orange: [0x0a0a0c],
}
// Levels of detail by distance from the camera: full to here, then fewer triangles, then very few.
const LOD_NEAR = 4.6,
  LOD_MID = 9
const PEOPLE = `${import.meta.env.BASE_URL}people/`
// Hair colours; where there is none the avatar keeps its own.
const DYE = [
  null,
  null,
  null,
  [0.006, 0.0045, 0.0035],
  [0.018, 0.01, 0.006],
  [0.05, 0.027, 0.012],
  [0.12, 0.07, 0.032],
  [0.075, 0.012, 0.008],
  [0.16, 0.055, 0.022],
  [0.17, 0.165, 0.155],
]
const TROUSERS = [
  [0.22, 0.24, 0.3],
  [0.09, 0.09, 0.1],
  [0.45, 0.48, 0.56],
  [0.24, 0.19, 0.13],
  [0.15, 0.18, 0.26],
]
// The ten nearest the camera are dressed by hand, so that no two are alike. Nobody is anybody: these
// are kinds of people. worn: 1 vest, 2 cap, 8 bald, 16 glasses.
const FRONT = [
  { id: 'm001', worn: 2, beard: 0.55, broad: 1.26, print: 0.3, clap: 1 },
  { id: 'm006', worn: 2, beard: 0.25, broad: 1.22, clap: 0 },
  { id: 'f008', worn: 1, beard: 0, dye: 4 },
  { id: 'm019', worn: 8 + 16, beard: 0.45, broad: 1.16, dye: 5 },
  { id: 'm027', worn: 0, beard: 0.8, broad: 1.05, dye: 3 },
  { id: 'f001', worn: 0, beard: 0, dye: 7, print: 0.6 },
  { id: 'm002', worn: 16, beard: 0.2, broad: 1.02, dye: 6, print: 0.8 },
  { id: 'm022', worn: 2, beard: 0, broad: 1.1 },
  { id: 'm017', worn: 2, beard: 0.9, broad: 1.12, dye: 4 },
  { id: 'f019', worn: 1 + 2, beard: 0, dye: 8 },
]
// Gives each modelled person an avatar, a movement and what tells it from the others. Nobody has a
// neighbour with the same body and face.
function dress(people) {
  const order = [...people].sort((a, b) => b.z - a.z || a.x - b.x)
  const placed = [],
    used = new Map([...MEN, ...WOMEN].map((id) => [id, 0]))
  const staged = order.filter((p) => p.staged).slice(0, FRONT.length)
  let clashes = 0
  for (const p of order) {
    const roll = (k) => {
      const v = Math.sin(p.phase * 77.7 + p.x * 3.1 + k * 19.19) * 24634.6345
      return v - Math.floor(v)
    }
    const d = -p.z,
      set = FRONT[staged.indexOf(p)]
    const beside = placed.filter((o) => Math.hypot(o.x - p.x, o.z - p.z) < (d < 6 ? 1.15 : 0.85))
    const taken = new Set(beside.map((o) => o.id))
    // Women stand here and there; jackets keep to the back; a vest goes over a shirt, not a jacket.
    const woman = roll(1) < 0.2
    let pool = (woman ? WOMEN : MEN).filter((id) => !(d < 6.5 && (id === 'm013' || id === 'f005')))
    if (p.vest) pool = pool.filter((id) => !['m013', 'm022', 'm027', 'f005'].includes(id))
    let free = pool.filter((id) => !taken.has(id))
    if (!free.length) free = [...MEN, ...WOMEN].filter((id) => !taken.has(id))
    if (!free.length) ((free = pool), clashes++)
    free.sort((a, b) => used.get(a) - used.get(b) || roll(2 + a.charCodeAt(3)) - roll(2 + b.charCodeAt(3)))
    const id = set?.id ?? free[Math.floor(roll(3) * Math.min(3, free.length))]
    used.set(id, used.get(id) + 1)
    const female = id[0] === 'f',
      shaved = !female && ['m001', 'm013', 'm019', 'm017'].includes(id) && roll(4) < 0.22
    let worn = set?.worn
    if (worn === undefined) {
      const capped = !female && id !== 'm006' && roll(5) < (d < 9 ? 0.4 : 0.3)
      worn = (p.vest ? 1 : 0) + (capped ? 2 : 0) + (shaved ? 8 : 0) + (roll(6) < 0.12 ? 16 : 0)
      // A tail of hair, rarely and never near.
      if (id === 'm017' && d > 7.5 && !shaved && roll(7) < 0.2) worn += 4
    }
    // One avatar's rows of braids read as streaks at this size: it wears a cap, or is shaved.
    if (id === 'm006' && !(worn & 10)) worn += roll(26) < 0.65 ? 2 : 8
    const rises = Number.isFinite(p.goes)
    // Few throw up one arm only.
    const rise =
      roll(8) < 0.14
        ? roll(9) < 0.5
          ? 4
          : 5
        : [0, 1, 2, 3, 0, 1, 2, 3, 6, 7, 8, 2, 6, 2, 6][Math.floor(roll(9) * 15)]
    const speed = 0.88 + 0.24 * roll(10)
    // They watch something up and to the left: near ones are seen from behind, in three quarters.
    const face =
      d < 9
        ? Math.max(-2.75, Math.min(-1.5, (d < 6 ? -2.3 : -2) + 0.2 * p.x + (roll(11) - 0.5) * 0.7))
        : p.yaw
    const tone = [1.04, 1, 0.95, 0.88, 0.8][Math.floor(roll(12) * 5)]
    const dye = DYE[set?.dye ?? Math.floor(roll(13) * (roll(27) < 0.85 ? 7 : DYE.length))]
    placed.push({
      ...p,
      id,
      worn,
      face,
      stretch: set?.clap ?? (rises ? CLAPS.length + rise : [0, 1, 2, 3, 2, 3][Math.floor(roll(14) * 6)]),
      // A rising stretch is timed from the person's own moment; clapping starts anywhere.
      from: rises && set?.clap === undefined ? p.goes - PRE / speed : CUTS[0] - 8.7 - 1.4 * roll(15),
      speed,
      lookTurn: (d < 9 ? 0.12 : p.turn) + 0.45 * (roll(16) - 0.5),
      lookUp: 0.12 + 0.2 * roll(17),
      amber: p.amber ? 1 : 0,
      // Nothing is printed on a jacket.
      print: ['m006', 'm013', 'f005'].includes(id)
        ? 0
        : set
          ? (set.print ?? 0)
          : roll(18) < 0.22
            ? 0.05 + 0.95 * roll(19)
            : 0,
      beard: female ? 0 : (set?.beard ?? (roll(20) < 0.45 ? 0.2 + 0.75 * roll(21) : 0)),
      mouth: roll(22) < 0.18 ? 0.22 : roll(22) < 0.4 ? 0.07 : 0,
      tan: [tone, tone, tone * (0.99 + 0.02 * roll(23))],
      dye,
      trousers: TROUSERS[Math.floor(roll(24) * TROUSERS.length)],
      broad: set?.broad ?? (female ? 0.98 : 1 + 0.14 * roll(25) ** 2),
      dim: (1 - 0.1 * smooth(7, 11, d)) * (p.x < -1 && d > 6 ? 0.88 : 1),
    })
  }
  const groups = new Map()
  for (const p of placed) {
    const level = -p.z < LOD_NEAR ? 0 : -p.z < LOD_MID ? 1 : 2,
      key = p.id + level
    if (!groups.has(key)) groups.set(key, { id: p.id, level, list: [] })
    groups.get(key).list.push(p)
  }
  if (import.meta.env.DEV) globalThis.crowdDressed = { placed, clashes }
  return [...groups.values()]
}
// The modelled people of one picture. `arrange` dresses the list, once the files are in, into groups
// of one avatar at one level of detail. The hand-made figures, built into `standIn`, show only if the
// files cannot be had when the picture comes into view; that is decided there, once, and never changes
// in view.
function modelledCast(scene, people, arrange) {
  const standIn = new T.Group(),
    modelled = new T.Group()
  scene.add(standIn, modelled)
  const now = { value: 0 },
    before = { value: 0 }
  let loaded = null,
    textures = null,
    built = false,
    settled = false,
    last,
    still,
    chosen
  loadModels(PEOPLE)
    .then((files) => {
      loaded = files
      textures = [...files.textures]
    })
    .catch((e) => console.error(e))
    .finally(() => (settled = true))
  const build = (light) => {
    built = true
    for (const { id, level, list } of arrange(people)) {
      const model = loaded.models[id]
      modelled.add(crowdModel(model, level, light, list, now))
      if (level < 2) modelled.add(crowdModel(model, level, light, list, before, { ghost: true }))
    }
  }
  return {
    standIn,
    ready: () => settled,
    // One texture a call, ahead of the cut.
    upload(renderer) {
      if (!textures?.length) return true
      renderer.initTexture(textures.shift())
      return false
    },
    // True while the hand-made ones are showing.
    pick(v, light) {
      if (loaded && !built) build(light)
      // A new view, after a cut or a jump. While time stands still nothing moves in view, so what
      // arrives late may still be put in.
      if (last === undefined || Math.abs(v - last) > 0.5) ((chosen = null), (still = true))
      else if (v !== last) still = false
      last = v
      if (!chosen || (chosen === standIn && still)) chosen = built ? modelled : standIn
      standIn.visible = chosen === standIn
      modelled.visible = chosen === modelled
      now.value = v
      before.value = v - LAG
      return chosen === standIn
    },
  }
}

function hall(geo) {
  const s = stage(47, 2.98, 52),
    { scene, box, at } = s,
    r = random(11)
  scene.background = new T.Color(0x070708)
  scene.fog = new T.Fog(0x3b322b, 8, 34)
  scene.add(new T.HemisphereLight(0xe6ecf4, 0x342a24, 1.3))
  // Cool light from the ceiling, a little from the camera's side, and the lamps at the back.
  const key = new T.DirectionalLight(0xf4f6ff, 2.1)
  key.position.set(-5, 13, -5)
  key.target.position.set(0, 0, -8)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  Object.assign(key.shadow.camera, {
    left: -15,
    right: 15,
    top: 12,
    bottom: -12,
    near: 1,
    far: 36,
  })
  key.shadow.bias = -0.0015
  key.shadow.normalBias = 0.02
  key.shadow.radius = 3
  const front = new T.DirectionalLight(0xfff1e6, 1.7)
  front.position.set(-7, 5, 3)
  const back = new T.DirectionalLight(0xffffff, 0.9)
  back.position.set(5, 5, -18)
  scene.add(key, key.target, front, back)

  const floor = new T.Mesh(new T.PlaneGeometry(60, 60), new T.MeshLambertMaterial({ color: 0x1b1b19 }))
  floor.rotation.x = -Math.PI / 2
  floor.position.z = -20
  floor.receiveShadow = true
  scene.add(floor)

  const shown = (r, g, b) =>
    new T.Color().setRGB(
      ...unfilm([r, g, b, 1], HALL)
        .slice(0, 3)
        .map((v) => v / 255),
      T.SRGBColorSpace,
    )
  const D = 22.5
  box(new T.MeshBasicMaterial({ map: painting(hallRoom), fog: false }), -40, -30, 680, 130, D, 0.02)
  for (const [x0, x1, y0, tone] of [
    [270, 286.5, 27, [178, 174, 160]],
    [424, 434, 47, [128, 123, 103]],
    [434, 447.5, 27, [186, 190, 178]],
  ])
    box(flat(shown(...tone), { fog: false }), x0, y0, x1, 150, 13)
  // The long white table across the left of the hall, with a wooden side and nobody close behind.
  const TABLE = [
    [16, 135],
    [100, 121.5],
    [372, 110.5],
  ]
  const level = (x) => {
    const [a, b, c] = TABLE,
      [p, q] = x < b[0] ? [a, b] : [b, c]
    return p[1] + ((x - p[0]) / (q[0] - p[0])) * (q[1] - p[1])
  }
  for (let x = 16; x < 372; x += 8) {
    const y = level(x + 4)
    box(flat(shown(158, 140, 112)), x, y, x + 8.3, y + 3.2, 7.7)
    box(flat(shown(132, 108, 78)), x, y + 3.2, x + 8.3, y + 14, 7.72)
  }

  const people = []
  const mix = {
    pale: 0.12,
    mid: 0.27,
    dim: 0.5,
    mids: [0x3a3f46, 0x5b5e63, 0x56603f, 0x26334a, 0x4c2224, 0x6a5c49, 0x8a5363, 0x7d8083],
    pales: [0xd2d3cf, 0x9fb2c8, 0xb9c3d1, 0xbdb6a6, 0x8fa6c0],
    cap: 0.24,
    hood: 0.02,
    vest: 0,
    long: 0.2,
    bald: 0.07,
    limb: 1,
    styles: { mid: 0.14, long: 0.1, curly: 0.08, tail: 0.07 },
  }
  // Everybody claps at first. From about 591 s on arms go up here and there, and by 596 s most are.
  const acts = [0.1, 0, 0, 0.8, 0, 0, 0.02, 0, 0.08]
  const settle = (p, rises) => {
    const chance = (k) => {
      const v = Math.sin(p.phase * 53.9 + k * 31.7) * 9631.77
      return v - Math.floor(v)
    }
    p.calm = 0.25
    p.reach = 0.3 + 0.55 * chance(1)
    p.deep = 1.06 + 0.16 * chance(2)
    p.build = 0.96 + 0.24 * chance(3) ** 1.4
    p.after = chance(4) < 0.42 ? 1 : chance(4) < 0.76 ? 2 : 4
    // A few arms early on; most go up together from 593 on.
    p.goes = !rises ? Infinity : chance(8) < 0.09 ? 590.8 + 1.8 * chance(5) : 593.3 + 2.3 * chance(5)
    p.high = 0.55 + 0.4 * chance(6)
    p.tee = true
    p.head = 1
    p.neck = 1.645
    p.hoodie = p.long && chance(9) < 0.5
    p.glasses = chance(10) < 0.22 ? 1 : 0
    // They look up at the screens.
    p.up = 0.1 + 0.22 * chance(11)
    // Under these lights most skin comes out pale and pink.
    p.skin = FLUSH[Math.floor(chance(7) * FLUSH.length)]
    p.cheer *= 0.6
    return p
  }
  // They watch something up and off to the left, so those on the left show their backs; a few talk to
  // a neighbour.
  const facing = (u, v, x) =>
    u < 0.86
      ? Math.max(-2.35, Math.min(-0.95, -1.62 + 0.26 * x)) + (v - 0.5) * 0.85
      : u < 0.95
        ? -0.6 + (v - 0.5)
        : 1.3
  for (const [px, py, wear, rises, tall = 1] of STAGE) {
    const d = ((s.eye - 1.69 * tall) * s.f) / (py - s.row),
      p = person(r, at(px, 0, d).x, -d, 0, { ...mix, bald: 0.05 }, acts)
    settle(p, rises)
    const list = WEAR[wear]
    Object.assign(p, {
      act: 3,
      yaw: facing(0.5, p.phase / 6.283, p.x),
      lod: d < 3.4 ? 'near' : 'hi',
      height: tall,
      shirt: list[Math.floor(p.phase * 97) % list.length],
      vest: wear === 'vest' || wear === 'orange',
      amber: wear === 'orange',
      long: wear === 'slate' || wear === 'pale' || p.phase % 1 < 0.1,
    })
    p.staged = true
    people.push(p)
  }
  const staged = people.slice()
  const clump = (a, b) => {
    const k = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
    return k - Math.floor(k)
  }
  let row = 0
  for (let d = 3.1; d < 19.5; d += 0.42 + d * 0.012, row++) {
    const half = d * 0.6 + 1.3,
      step = 0.54 + 0.02 * Math.max(0, d - 8)
    for (let x = -half + (row % 2) * 0.25; x < half; x += step) {
      const px = x + (r() - 0.5) * 0.26,
        far = d + (r() - 0.5) * 0.3
      const column = 320 + (px / far) * s.f
      if (
        // Gaps, where the floor and people's legs show, most of all at the lower left.
        r() < (far > 9 ? 0.04 : column < 240 && far < 5 ? 0.3 : 0.11) ||
        // The floor shows at the lower middle, and the table on the left stays free.
        (far < 3.9 && column > 205 && column < 262) ||
        (column < 372 && far > 7.1 && far < 8.1 + (column < 100 ? 0.8 : 0)) ||
        staged.some((o) => Math.hypot(o.x - px, (o.z + far) * 0.8) < 0.42)
      )
        continue
      const p = person(r, px, -far, facing(r(), r(), px), mix, acts)
      settle(p, p.phase % 1 < (d < 9 ? 0.72 : 0.7))
      // The far end of the hall is dim, most of all on the left.
      p.skin = shadeHex(p.skin, (1 - 0.12 * smooth(8, 13, far)) * (1 - 0.3 * smooth(170, 40, column)))
      p.lod = d < 8.5 ? 'hi' : 'lo'
      if (d > 8) p.build *= 1.12
      p.vest = clump(Math.floor(px / 1.1), Math.floor(far / 1.3)) < 0.2 && p.phase % 1 < 0.8
      p.amber = p.vest && p.phase % 0.1 < 0.03
      people.push(p)
    }
  }
  const light = {
    shade: { value: new T.Vector3(0.55, 1.65, 0.22) },
    fold: 0.75,
    mottle: 1,
    gloss: { cloth: 0, skin: 0.015, head: 0.01 },
    top: {
      cloth: new T.Vector3(0.24, 0.25, 0.26),
      skin: new T.Vector3(0.55, 0.52, 0.5),
      head: new T.Vector3(0.46, 0.43, 0.41),
    },
    rim: new T.Vector3(0.08, 0.08, 0.08),
  }
  // Everybody is a modelled person. The hand-made figures stand in only if those cannot be had when
  // the hall comes into view; which it is gets decided there, once, and never changes in view.
  const cast = modelledCast(scene, people, dress)
  const move = crowdOf(cast.standIn, geo, materials(light), people, {
    shadows: true,
    trail: true,
    lean: 'arms',
  })
  // A wooden counter cuts into the lower right corner, nearer than anybody.
  const board = (tone, d, points) => {
    const shape = new T.Shape(points.map(([px, py]) => new T.Vector2(at(px, py, d).x, at(px, py, d).y)))
    const m = new T.Mesh(new T.ShapeGeometry(shape), flat(shown(...tone), { fog: false, side: T.DoubleSide }))
    m.position.z = -d
    scene.add(m)
  }
  board([124, 98, 66], 1.4, [
    [640, 268],
    [690, 200],
    [690, 380],
    [560, 380],
  ])
  board([70, 55, 38], 1.39, [
    [640, 268],
    [560, 380],
    [568, 380],
    [644, 272],
  ])
  const bottle = new T.Mesh(
    new T.CylinderGeometry(0.02, 0.02, 0.13, 10),
    new T.MeshLambertMaterial({ color: 0x10170f }),
  )
  bottle.position.copy(at(634, 332, 1.38))
  scene.add(bottle)
  for (const [px, py, w, h] of [
    [361, 86, 9.4, 13.5],
    [476.5, 88, 18, 17],
    [511, 88.5, 17, 16],
  ]) {
    const d = 5.4
    box(
      flat(new T.Color(5, 5, 5.2), { fog: false }),
      px - w * 0.36,
      py - h * 0.36,
      px + w * 0.36,
      py + h * 0.36,
      d,
    )
    glow(scene, at(px, py, d - 0.2), w > 10 ? 0.6 : 0.36, 0xf6f4ff, 0.3)
    box(flat(0x101012), px - 0.7, py + h / 2, px + 0.7, py + 50, d + 0.1)
  }
  return {
    ...s,
    shadows: true,
    look: HALL,
    ready: cast.ready,
    upload: cast.upload,
    update(v) {
      if (cast.pick(v, light)) move(v)
      // The camera stands on something firm: hardly a tremor, in picture pixels.
      s.view(0.4 * Math.sin(v * 0.9) + 0.15 * Math.sin(v * 2.3), 0.3 * Math.sin(v * 1.2 + 2))
    },
  }
}

// The crowd on the near bank; the sky, the water and the marsh behind it are drawn here too,
// and the game's own towers go in between.
function shore(geo) {
  const fov = 22,
    f = H / 2 / Math.tan((fov * Math.PI) / 360),
    pitch = 4.32,
    row = H / 2 + f * Math.tan((pitch * Math.PI) / 180),
    eye = 2.62
  const s = stage(fov, eye, row),
    { scene, at } = s,
    r = random(23)
  const behind = new T.Scene()
  const uniforms = { row: { value: 1 - row / H } }
  const sky = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `
      varying vec2 v;uniform float row;
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1)),f.x),f.y);}
      float fbm(vec2 p){return n(p)*.55+n(p*2.3)*.3+n(p*5.1)*.15;}
      vec3 lin(float r,float g,float b){return pow(vec3(r,g,b)/255.,vec3(2.2));}
      void main(){
        vec2 p=vec2(v.x*640.,(1.-v.y)*360.);
        float hz=(1.-row)*360.;
        float up=clamp((hz-p.y)/hz,0.,1.);
        vec3 c=mix(lin(121.,149.,161.),lin(130.,166.,185.),smoothstep(0.,.3,up));
        c=mix(c,lin(134.,175.,198.),smoothstep(.35,1.,up));
        // One faint round puff with a fainter one beside it.
        vec2 wisp=(vec2(fbm(p*.09),fbm(p*.09+5.))-.5)*9.;
        vec2 q=(p+wisp-vec2(282.,107.))/vec2(15.,9.5),q2=(p+wisp-vec2(246.,106.))/vec2(22.,9.);
        float puff=.75*exp(-dot(q,q))+.3*exp(-dot(q2,q2));
        c=mix(c,lin(174.,189.,200.),puff*.55);
        c*=.86*(1.+(fbm(p*vec2(.008,.03))-.5)*.04);
        // The sky darkens away from the sun, which stands off to the left.
        c*=mix(.97,.79,smoothstep(0.,.85,v.x));
        float below=p.y-hz;
        if(below>-4.){
          float ragged=(n(vec2(p.x*.22,3.))*.7+n(vec2(p.x*.6,9.))*.3)*4.-.6;
          vec3 marsh=mix(lin(94.,104.,99.),lin(114.,121.,112.),fbm(p*vec2(.05,.5)));
          vec3 water=mix(lin(123.,134.,137.),lin(111.,119.,121.),smoothstep(10.,45.,below));
          water*=1.+(fbm(p*vec2(.025,.7))-.5)*.16;
          vec3 land=mix(marsh,water,smoothstep(6.,8.5,below+(n(vec2(p.x*.05,1.))-.5)*3.));
          land=mix(land,lin(94.,94.,82.),smoothstep(46.,66.,below+fbm(p*.07)*12.));
          c=mix(c,land,smoothstep(-.6,.6,below+ragged));
        }
        gl_FragColor=vec4(c,1.);
      }`,
    }),
  )
  sky.frustumCulled = false
  behind.add(sky)
  // Small things on the far shore.
  const far = new T.Scene()
  const thing = (hex, x0, y0, x1, y1) => {
    const d = 100,
      p = at((x0 + x1) / 2, (y0 + y1) / 2, d)
    slab(far, flat(hex), ((x1 - x0) / f) * d, ((y1 - y0) / f) * d, 0.01, p.x, p.y, p.z)
  }
  thing(0xc9cccb, 166.2, 229, 167.2, 258)
  for (const [x, top, w] of [
    [289, 237, 4],
    [296, 241, 3],
    [338, 238, 4.5],
    [350, 245, 8],
    [362, 246, 11],
    [374, 228, 2.4],
    [378, 242, 5],
  ])
    thing(0xc3c6c4, x, top, x + w, row + 1)
  for (let i = 0; i < 24; i++) {
    const x = 285 + r() * 110
    thing(r() < 0.5 ? 0x9da19e : 0x727a7a, x, row - 1 - r() * 2.5, x + 2 + r() * 7, row + 1)
  }
  for (let i = 0; i < 9; i++)
    thing(0x8f918c, 317 + i * 1.6, row - 9 + Math.abs(i - 4) * 2, 320 + i * 1.6, row + 1)
  // A crane right of the bare tower.
  for (let i = 0; i < 12; i++) thing(0x525c62, 441 + i * 0.6, 248 - i * 1.6, 442.3 + i * 0.6, 250 - i * 1.6)

  scene.add(new T.HemisphereLight(0xb6cbe4, 0x342f29, 0.78))
  const sun = new T.DirectionalLight(0xfff0dc, 2.7)
  sun.position.set(-6, 7.5, 3.5)
  scene.add(sun)
  const people = []
  const mix = {
    pale: 0.11,
    mid: 0.22,
    dim: 0.45,
    pales: [0xf4f4ee, 0xe6e6e0, 0xc6c9cc, 0x9fb7da, 0xcfc4b0],
    mids: [
      0x2a3550, 0x55595f, 0x777b80, 0x9a9c9e, 0x444b3a, 0x4f2a2c, 0x5c5040, 0x34435e, 0x55595f, 0x777b80,
      0x3a3e44, 0x444b3a, 0x2a3550, 0x26282c, 0x6d6656, 0x8a8c88, 0x2f5fb0, 0x9a3428,
    ],
    cap: 0.6,
    hood: 0.14,
    vest: 0.006,
    long: 0.2,
    bald: 0.015,
    styles: { mid: 0.12, long: 0.07, curly: 0.07, tail: 0.07 },
    caps: [0x0c0c0e, 0x0c0c0e, 0x0c0c0e, 0x14203a, 0x17181b, 0x1c2018, 0xc9c9c4, 0x77797c, 0x2a2c30],
  }
  const acts = [0.53, 0, 0.02, 0.06, 0, 0.1, 0.12, 0.05, 0.12]
  let line = 0
  // Loose knots of people with water showing between them, more of it far off and to the right.
  const knot = (x, d) => {
    const s = Math.sin(Math.floor(x / 1.5 + d * 0.13) * 12.9898 + Math.floor(d / 2.6) * 78.233) * 43758.5453
    return s - Math.floor(s)
  }
  for (let d = 9.2; d < 44; d += 0.58 + d * 0.028, line++) {
    const half = (d * 340) / f + 0.6
    for (let x = -half + (line % 2) * 0.3; x < half; x += 0.68 + 0.009 * d) {
      // The back of the crowd is ragged.
      if (r() < 0.07 + smooth(30, 44, d) * 0.45) continue
      if (d > 14 && knot(x, d) < (x > 0 ? 0.15 : 0.05)) continue
      const yaw = Math.PI + (r() < 0.24 ? (r() - 0.5) * 4.4 : (r() - 0.5) * 1.3)
      const p = person(r, x + (r() - 0.5) * 0.6, -d - (r() - 0.5) * 0.8, yaw, mix, acts)
      p.lod = d < 19 ? 'hi' : 'lo'
      p.calm = 0.8
      p.height *= 0.88 + 0.24 * r()
      p.build *= 0.95 + 0.18 * r()
      p.hoodie = p.long && !p.hood && p.phase % 1 < 0.6
      // The ground rises a little towards the water.
      p.y = 0.3 * smooth(16, 44, d)
      // In the row the frame cuts all face the pad, and many hold a phone up or their heads.
      if (d < 11.5) {
        p.yaw = Math.PI + p.turn
        const u = p.phase % 1
        if (u < 0.24) p.act = u < 0.08 ? 6 : 5
      }
      // A few stand on something higher, or are just tall: the top edge is uneven.
      if (r() < 0.055 && d > 18) p.y += 0.2 + 0.3 * r()
      people.push(p)
    }
  }
  const light = {
    shade: { value: new T.Vector3(-0.6, 1.7, 0.35) },
    top: {
      cloth: new T.Vector3(0.7, 0.74, 0.8),
      skin: new T.Vector3(0.55, 0.5, 0.45),
      head: new T.Vector3(0.3, 0.27, 0.24),
    },
    rim: new T.Vector3(0.3, 0.27, 0.23),
  }
  const move = crowdOf(scene, geo, materials(light), people, { shadows: false, trail: false, lean: true })
  return {
    ...s,
    behind,
    far,
    look: {
      exposure: 1.42,
      lift: 0.002,
      black: 0,
      gamma: 1.05,
      sat: 0.86,
      blur: 0.7,
      grain: 0.006,
      contact: 0.25,
      wide: 5,
      bloom: 0.016,
    },
    update(v) {
      move(v)
      s.view(0.5 * Math.sin(v * 0.9) + 0.2 * Math.sin(v * 3.1), 0.35 * Math.sin(v * 1.4 + 1))
    },
  }
}

const ROOM = {
  exposure: 1,
  lift: 0,
  black: 0.006,
  gamma: 1.14,
  sat: 0.9,
  blur: 0.75,
  grain: 0.008,
  contact: 0.2,
  outline: 0.1,
  wide: 13,
  bloom: 0.05,
}
// A canvas in picture points: `x0, y0` is its corner, two pixels to a point.
function easel(x0, y0, w, h) {
  const c = document.createElement('canvas')
  c.width = w * 2
  c.height = h * 2
  const g = c.getContext('2d', { willReadFrequently: true })
  g.scale(2, 2)
  g.translate(-x0, -y0)
  const area = (color, ...points) => {
    g.fillStyle = color
    g.beginPath()
    for (const p of points) g.lineTo(...p)
    g.fill()
  }
  const rect = (color, a, b, c, d) => area(color, [a, b], [c, b], [c, d], [a, d])
  const line = (color, width, ...points) => {
    g.strokeStyle = color
    g.lineWidth = width
    g.beginPath()
    for (const p of points) g.lineTo(...p)
    g.stroke()
  }
  const fade = (a, b, c, d, ...stops) => {
    const f = g.createLinearGradient(a, b, c, d)
    stops.forEach((color, i) => f.addColorStop(i / (stops.length - 1), color))
    return f
  }
  const finish = (look) => develop(c, g, look)
  return { g, area, rect, line, fade, finish }
}

// The atrium behind the glass: a white gallery front, a dim room below it, tall panes full of
// greenish daylight, steelwork on the right and the dark open shell of a capsule hanging in it.
function* atrium() {
  const { g, area, rect, line, fade, finish } = easel(-40, -20, 720, 210),
    r = random(31)
  const some = (list) => list[Math.floor(r() * list.length)]
  rect('#cbd5cb', -40, -20, 680, 190)
  // Upper floor.
  rect('#3d5a58', 130, -20, 360, 36)
  for (let i = 0; i < 90; i++) {
    const x = 145 + r() * 140
    rect(
      some(['#1b2422', '#56706c', '#8ea39d', '#2f4442', '#dfe9e4']),
      x,
      r() * 22 - 4,
      x + 2 + r() * 8,
      8 + r() * 22,
    )
  }
  rect('#e9f1ec', 214, -5, 236, 9)
  rect('#eef5f0', 268, -20, 282, 28)
  rect('#c98f58', 298, -20, 328, 18)
  for (let i = 0; i < 60; i++) {
    const x = 298 + r() * 34,
      y = r() * 18 - 4
    rect(some(['#ffe3b0', '#8a5a30', '#e8b070', '#4a3320']), x, y, x + 1.6, y + 1.6)
  }
  rect('#141b1a', 290, 17, 322, 36)
  rect('#8fb0a5', 330, -20, 348, 34)
  for (let x = 150; x < 340; x += 9) rect('#20302e', x, 6 + (x - 100) * 0.08, x + 0.8, 36)
  area('#444643', [-40, -20], [150, -20], [146, 8], [110, 17], [95, 17], [-40, 36])
  area('#0a0d0c', [13, -20], [23, -20], [23, 34], [13, 36])
  // The gallery front: a lighter upper face, a shaded lower one.
  const upper = [
    [-40, 40],
    [0, 33],
    [48, 25],
    [100, 16.5],
    [172, 22],
    [285, 31],
    [348, 36],
  ]
  area(
    fade(-40, 0, 350, 0, '#6e7164', '#a9aca2', '#c3c5b8', '#cfd2c2', '#d2d9ca'),
    ...upper,
    [348, 90],
    [-40, 90],
  )
  area(
    fade(-40, 0, 350, 0, '#565a4c', '#8c8e82', '#a3a498', '#c3c1b2', '#cdd3c5'),
    [-40, 42],
    [50, 38],
    [130, 42],
    [200, 46],
    [300, 52],
    [348, 54],
    [348, 84],
    [-40, 84],
  )
  line('#141c1a', 1.4, [172, 21.5], [285, 30.5], [348, 35.4])
  // Reflections that lie on it, without a shape.
  soften(g, 9, () => {
    g.fillStyle = 'rgba(110,112,100,.3)'
    g.fillRect(152, 50, 62, 8)
    g.fillRect(172, 62, 30, 5)
  })
  soften(g, 14, () => {
    g.fillStyle = 'rgba(236,240,228,.5)'
    g.fillRect(205, 34, 135, 20)
    g.fillStyle = 'rgba(70,74,64,.35)'
    g.fillRect(-30, 56, 110, 24)
  })
  // The dim room, its ceiling lamps, a lit picture and a blue screen.
  rect('#4d4a3c', -40, 80, 190, 90)
  area('#97a39e', [148, 70], [204, 71], [196, 84], [148, 84])
  rect(fade(0, 90, 0, 150, '#1b211e', '#46504b'), -40, 90, 172, 175)
  rect(fade(110, 0, 150, 0, '#3a453f', '#262f2b'), 110, 92, 150, 160)
  rect('#2c666c', 148, 90, 169, 134)
  soften(g, 9, () => {
    g.fillStyle = 'rgba(110,125,128,.55)'
    g.beginPath()
    g.ellipse(84, 112, 18, 20, 0, 0, 7)
    g.fill()
  })
  for (let i = 0; i < 34; i++) {
    const x = 52 + r() * 66,
      y = 108 + r() * 38
    rect(some(['#151a18', '#5c6964', '#2a322f', '#8b9894']), x, y, x + 2 + r() * 7, y + 5 + r() * 12)
  }
  soften(g, 4, () => {
    g.fillStyle = 'rgba(174,189,183,.7)'
    g.fillRect(80, 134, 17, 11)
  })
  rect('#8b7c4e', 36, 86, 41, 150)
  rect('#a49a68', 51, 84, 57, 124)
  rect('#0d1211', -40, 90, 34, 134)
  rect('#6d7468', 26, 40, 40, 92)
  rect('#eef3ee', 18, 135, 30, 152)
  rect('#b2ad92', 124, 111, 146, 130)
  rect('#0c1417', 126, 130, 146, 143)
  soften(g, 2, () => {
    g.fillStyle = '#2f7fd0'
    g.fillRect(129, 132, 15, 8)
  })
  rect('#eaf4f3', 152, 132, 169, 160)
  for (const x of [82, 105, 128, 153]) {
    rect('#fff3c8', x - 2, 82.5, x + 2, 85.6)
    rect('rgba(255,236,170,.3)', x - 6, 81, x + 6, 87)
  }
  // Panes and pillars of the middle bay.
  rect('#f0f8f3', 172, 85, 190, 175)
  rect('#aebcb6', 175, 85, 180, 175)
  rect('#6d7472', 189, 78, 204, 175)
  rect('#cfccbf', 203, 68, 215, 175)
  rect('#dcebe3', 215, 85, 240, 175)
  for (const [a, b, c, d] of [
    [218, 89, 228, 111],
    [231, 89, 239, 111],
    [218, 114, 228, 140],
    [231, 114, 239, 140],
    [220, 146, 238, 158],
  ])
    for (let i = 0; i < 26; i++) {
      const x = a + r() * (c - a - 2),
        y = b + r() * (d - b - 3)
      rect(some(['#7f918b', '#a9bab3', '#5b7572', '#c4d2cb']), x, y, Math.min(c, x + 5), Math.min(d, y + 6))
    }
  rect(fade(240, 0, 268, 0, '#b3b9a8', '#c6d3cb'), 240, 85, 268, 175)
  rect('#dbe7df', 268, 85, 318, 175)
  for (const x of [269, 300]) rect('#f8fdf9', x, 85, x + 2.4, 175)
  rect('#f8fdf9', 270, 111, 318, 113)
  for (let i = 0; i < 9; i++) line('#9fb3ab', 0.8, [272 + i * 2.4, 88 + r() * 20], [274 + i * 2, 140])
  rect('#f4fbff', 303, 96, 315, 109)
  rect('#474e4a', 303, 115, 313, 123)
  rect('#1a201e', 302, 127, 312, 152)
  rect('#6d6a55', 318, 80, 331, 175)
  rect('#8d8768', 319, 95, 330, 175)
  rect('#dbe2d5', 331, 74, 359, 175)
  // Doors under the shell, a cream pillar and the brightest wall.
  rect('#c2cfc9', 358, 95, 436, 175)
  for (let i = 0; i < 26; i++) {
    const x = 360 + r() * 68,
      y = 114 + r() * 28
    rect(
      some(['#53605c', '#9fb0a9', '#e8f2ec', '#75857f', '#2a3230']),
      x,
      y,
      x + 3 + r() * 7,
      y + 6 + r() * 14,
    )
  }
  rect('#f1f8f3', 358, 112, 436, 114.5)
  for (const x of [374, 398, 412, 421]) rect('#f4faf5', x, 112, x + 2.4, 160)
  rect('#a18f62', 434, 100, 449, 175)
  rect('#f5fbf5', 448, 95, 478, 175)
  // Steelwork on the right, with a blue rail.
  rect('#e6eee8', 478, -20, 680, 175)
  rect('#8d9a93', 545, -20, 680, 32)
  for (let i = 0; i < 70; i++) {
    const x = 548 + r() * 110,
      y = -10 + r() * 38
    rect(
      some(['#5d6b65', '#c9d6cf', '#eef6f1', '#3f4b47', '#a5b4ad']),
      x,
      y,
      x + 5 + r() * 18,
      y + 1.5 + r() * 2.5,
    )
  }
  rect('#c4c5ad', 478, 90, 498, 175)
  rect('#7d8578', 498, 80, 560, 117)
  area('#59604f', [522, 84], [582, 80], [596, 108], [596, 117], [522, 117])
  area('#c7d2ca', [548, 68], [584, 68], [584, 92])
  rect('#4a5450', 510, 124, 580, 142)
  rect('#9aa79f', 582, 112, 680, 175)
  for (let i = 0; i < 60; i++) {
    const x = 588 + r() * 70,
      y = 98 + r() * 60
    rect(some(['#4f5b56', '#dbe6df', '#76847e', '#2e3835']), x, y, x + 3 + r() * 12, y + 1.4 + r() * 5)
  }
  for (let y = 142; y < 172; y += 4.5) rect('#dfe9e2', 586, y, 640, y + 1.6)
  // Small things in front of the flat walls: fittings, frames, papers, a rail.
  for (const [x0, y0, x1, y1] of [
    [40, 100, 140, 160],
    [222, 92, 300, 160],
    [358, 112, 436, 160],
    [480, 60, 680, 140],
  ]) {
    for (let i = 0; i < (x1 - x0) * 0.9; i++) {
      const x = x0 + r() * (x1 - x0),
        y = y0 + r() * (y1 - y0),
        tall = r() < 0.5
      rect(
        some(['rgba(20,28,26,.55)', 'rgba(60,72,68,.45)', 'rgba(250,255,250,.6)', 'rgba(150,120,80,.4)']),
        x,
        y,
        x + (tall ? 0.8 : 1.5 + r() * 4),
        y + (tall ? 2 + r() * 6 : 0.8),
      )
    }
  }
  rect('#cfd9cd', 500, 139, 552, 146)
  rect('#29456f', 478, 118, 612, 123.5)
  rect('#b9c9cb', 478, 115.5, 680, 118)
  rect('#a14c40', 541, 135, 552, 144)
  for (const [x, w] of [
    [498, 4],
    [528, 5],
    [562, 4.6],
    [598, 5],
  ]) {
    rect('#f0f7f2', x, 34, x + w, 160)
    rect('#a9b7b0', x + w * 0.42, 34, x + w * 0.6, 160)
  }
  rect('#a6c9d6', 601.5, 20, 603, 130)
  line('#56625d', 0.9, [630, 34], [627, 100])
  line('#56625d', 0.9, [634, 34], [632, 100])
  yield
  // The shell. Its rim, cut by the picture's top edge, climbs to the right.
  const rim = () => {
    g.beginPath()
    g.moveTo(345, -20)
    g.bezierCurveTo(344, 10, 344, 45, 346, 62)
    g.bezierCurveTo(350, 92, 372, 108, 408, 109)
    g.bezierCurveTo(440, 109, 478, 98, 505, 85)
    g.bezierCurveTo(545, 64, 572, 30, 570, -20)
    g.closePath()
  }
  g.save()
  rim()
  g.clip()
  rect(
    fade(345, 0, 572, 0, '#1b201e', '#272d2b', '#343c39', '#4d5652', '#6a746e', '#747e77'),
    340,
    -20,
    580,
    115,
  )
  // What shows through: window bars, landings and bright slits, most of it to the right.
  for (let i = 0; i < 170; i++) {
    const x = 378 + r() * 170,
      y = -5 + r() * 105,
      k = (x - 370) / 200
    rect(
      `rgba(${some(['12,16,15', '12,16,15', '120,135,127', '170,184,176'])},${0.16 + 0.34 * k * r()})`,
      x,
      y,
      x + 2 + r() * 9,
      y + 6 + r() * 20,
    )
  }
  for (const [x, y, w, h] of [
    [405, 43, 8, 26],
    [422, 34, 13, 34],
    [403, 12, 9, 14],
    [421, 12, 14, 14],
    [467, 42, 17, 27],
    [454, 7, 28, 20],
  ])
    rect('rgba(140,150,143,.5)', x, y, x + w, y + h)
  for (const x of [376, 414, 446, 484, 522]) rect('rgba(8,12,11,.62)', x, -20, x + 4, 100)
  for (const y of [28, 40, 71, 78]) rect('rgba(10,14,13,.5)', 398, y, 492, y + 1.4)
  area('#111716', [345, -20], [500, -20], [470, 2], [398, 12], [345, 18])
  area('rgba(96,62,36,.55)', [345, -20], [382, -20], [366, 20], [350, 52], [345, 52])
  g.lineCap = 'round'
  for (const [a, b, c, d] of [
    [450, 34, 460, 8],
    [500, 44, 522, 0],
    [522, 38, 544, 0],
    [502, 56, 526, 38],
    [508, 64, 546, 40],
    [510, 72, 552, 48],
    [548, 33, 566, 15],
    [478, 22, 490, 10],
    [548, 33, 556, 42],
  ])
    line('rgba(176,188,180,.62)', 0.8, [a, b], [c, d])
  line('rgba(120,112,92,.4)', 1, [349, 55], [356, 38], [372, 18], [384, 0])
  g.restore()
  // A ragged edge with light on its right side.
  for (let i = 0; i < 46; i++) {
    const t = i / 45,
      x = 402 + t * 160,
      y = 109 - 26 * t - 66 * t ** 2.6 - (t < 0.4 ? 8 * t : 3.2)
    rect('rgba(40,47,44,.8)', x, y - 1, x + 1 + r() * 4, y + r() * 2.4)
  }
  g.strokeStyle = 'rgba(150,163,155,.45)'
  g.lineWidth = 0.9
  rim()
  g.stroke()
  // Faint upright reflections in the glass.
  for (let i = 0; i < 46; i++) {
    const x = -30 + r() * 690
    rect(r() < 0.6 ? 'rgba(12,20,18,.07)' : 'rgba(240,250,244,.07)', x, -20, x + 2 + r() * 14, 190)
  }
  yield
  return yield* finish({ ...ROOM, exposure: 0.84 })
}

// This room's desks: two long pale ledges climbing to the right, with curved screens seen from
// behind, dark, with light on the ends that turn towards the glass.
function* desks() {
  const { g, area, line, fade, finish } = easel(-40, 240, 720, 140)
  const bank = (points, dark, light) => {
    const low = points.at(-1)[1]
    area(
      '#050807',
      [points[0][0], points[0][1] + 5],
      ...points.map(([x, y, h]) => [x, y + h * 0.7]),
      [points.at(-1)[0] - 6, low + 24],
      [points[0][0], points[0][1] + points[0][2] + 11],
    )
    for (let i = 0; i < points.length - 1; i++) {
      const [x0, y0, h0, k = 0] = points[i],
        [x1, y1, h1] = points[i + 1]
      area(
        fade(x0, 0, x1, 0, k ? light[0] : dark[0], k ? light[1] : dark[1]),
        [x0, y0],
        [x1 - 1, y1],
        [x1 - 1, y1 + h1],
        [x0, y0 + h0],
      )
      // Darker towards its foot.
      area(
        fade(0, Math.min(y0, y1), 0, y0 + h0, 'rgba(6,10,10,0)', 'rgba(6,10,10,.25)', 'rgba(6,10,10,.75)'),
        [x0, y0],
        [x1 - 1, y1],
        [x1 - 1, y1 + h1],
        [x0, y0 + h0],
      )
      line(k ? '#a3b0ad' : '#46504e', 0.8, [x0, y0], [x1 - 1, y1])
      area(
        '#060908',
        [(x0 + x1) / 2 - 7, (y0 + y1) / 2 + h0 - 3],
        [(x0 + x1) / 2 + 7, (y0 + y1) / 2 + h0 - 3],
        [(x0 + x1) / 2 + 12, (y0 + y1) / 2 + h0 + 7],
        [(x0 + x1) / 2 - 12, (y0 + y1) / 2 + h0 + 7],
      )
    }
  }
  area('#040706', [-40, 302], [680, 268], [680, 300], [-40, 330])
  area(
    fade(-40, 0, 680, 0, '#3f7079', '#56757a', '#6d7575', '#747a79', '#7f8482'),
    [-40, 325],
    [300, 303],
    [680, 279],
    [680, 330],
    [-40, 380],
  )
  line('#93a09e', 1, [-40, 325], [300, 303], [680, 279])
  bank(
    [
      [-20, 290, 14],
      [40, 288, 14, 1],
      [112, 285, 14, 1],
      [157, 278, 14],
    ],
    ['#36474a', '#2f3b3c'],
    ['#465659', '#8f9b98'],
  )
  bank(
    [
      [182, 277, 16],
      [250, 276, 16, 1],
      [313, 273, 16, 1],
      [348, 266, 15],
    ],
    ['#1d2424', '#252d2c'],
    ['#515d5d', '#8d9895'],
  )
  bank(
    [
      [376, 268, 15],
      [442, 265, 15, 1],
      [500, 262, 14, 1],
      [525, 254, 13],
    ],
    ['#1a2020', '#232a29'],
    ['#5a6666', '#929d99'],
  )
  bank(
    [
      [540, 256, 15],
      [606, 255, 14, 1],
      [680, 252, 14],
    ],
    ['#1b2221', '#262e2d'],
    ['#66716f', '#8b9592'],
  )
  area('#070b0b', [-40, 372], [300, 342], [680, 318], [680, 350], [-40, 390])
  area(
    fade(-40, 0, 680, 0, '#315f68', '#4b666a', '#646e6e', '#727a79'),
    [-40, 384],
    [420, 356],
    [680, 334],
    [680, 390],
    [-40, 390],
  )
  bank(
    [
      [38, 342, 24],
      [130, 340, 24, 1],
      [222, 335, 24, 1],
      [258, 323, 24],
    ],
    ['#28484e', '#2d4448'],
    ['#4d6468', '#8d9b99'],
  )
  bank(
    [
      [300, 320, 25],
      [386, 320, 25, 1],
      [465, 316, 24, 1],
      [488, 306, 22],
    ],
    ['#202a2a', '#28312f'],
    ['#586767', '#96a19e'],
  )
  bank(
    [
      [528, 305, 25],
      [616, 306, 25, 1],
      [680, 299, 24],
    ],
    ['#1c2322', '#262d2c'],
    ['#616d6b', '#8f9996'],
  )
  yield
  return yield* finish(ROOM)
}

function room(geo) {
  const s = stage(36, 2.45, 128),
    { scene, box, at, f } = s,
    r = random(37)
  scene.background = new T.Color(0x9da3a2)
  scene.add(new T.HemisphereLight(0xaebcc8, 0x0e0c0a, 0.38))
  // Daylight from the atrium comes from behind the crowd; little comes from this side.
  const inside = new T.DirectionalLight(0xfff4e4, 2.2)
  inside.position.set(3, 6, -9)
  const front = new T.DirectionalLight(0xe0dccc, 1)
  front.position.set(-5, 4, 6)
  scene.add(inside, front)

  const BACK = 19
  const paint = (hex, x0, y0, x1, y1, d = BACK) => box(flat(hex), x0, y0, x1, y1, d)
  const veil = (x0, y0, x1, y1, d, hex, opacity, extra = {}) =>
    box(flat(hex, { transparent: true, opacity, depthWrite: false, ...extra }), x0, y0, x1, y1, d, 0.001)
  const light = (x0, y0, x1, y1, opacity, hex = 0xbfd8dc, d = 7.9) =>
    veil(x0, y0, x1, y1, d, hex, opacity, { blending: T.AdditiveBlending })
  box(new T.MeshBasicMaterial({ map: painting(atrium) }), -40, -20, 680, 190, BACK, 0.02)
  // The wall behind the crowd's legs.
  paint(0x0c0f0f, -20, 186, 660, 345, 15.2)
  veil(-20, 206, 660, 300, 8.2, 0x020404, 0.35)
  veil(-20, 236, 660, 300, 8.15, 0x020404, 0.5)

  const people = []
  const mix = {
    pale: 0.1,
    mid: 0.28,
    dim: 0.8,
    pales: [0xf4f4ee, 0xdfe6f0, 0xe8dcc4],
    cap: 0.05,
    hood: 0,
    vest: 0,
    long: 0.7,
    bald: 0.05,
    styles: { mid: 0.2, long: 0.24, curly: 0.07, tail: 0.06 },
  }
  const acts = [0.44, 0, 0, 0.18, 0, 0, 0.06, 0, 0.32]
  let line = 0
  for (let d = 8.6; d < 14.5; d += 0.6, line++) {
    const half = (d * 345) / f
    for (let x = -half + (line % 2) * 0.25; x < half; x += 0.47) {
      if (r() < 0.1) continue
      const p = person(r, x + (r() - 0.5) * 0.3, -d - (r() - 0.5) * 0.3, (r() - 0.5) * 2.2, mix, acts)
      // Light from the atrium catches a few of them; the rest are nearly black.
      const roll = Math.sin(p.phase * 77.7) * 5371.3,
        u = roll - Math.floor(roll),
        k = u < 0.34 ? 1.5 : 0.34
      if (u < 0.15) p.shirt = u < 0.1 ? 0xe6e6da : u < 0.125 ? 0xc3d0dc : 0xb4a58c
      for (const part of ['skin', 'shirt', 'pants', 'hairColor']) p[part] = shadeHex(p[part], k)
      // Faces take the light more than cloth does.
      if (u < 0.34) p.skin = shadeHex(p.skin, 1.06)
      p.lod = d < 10 ? 'hi' : 'lo'
      p.calm = 0.93
      p.rate = 0.7 + r() * 0.5
      // Heads at all heights: some are tall, a few stand on a step.
      p.height *= 0.9 + 0.17 * r()
      if (d > 11 && r() < 0.1) p.y = 0.1 + 0.22 * r()
      people.push(p)
    }
  }
  const lamp = {
    shade: { value: new T.Vector3(0.7, 1.7, 0.3) },
    top: {
      cloth: new T.Vector3(0.3, 0.29, 0.27),
      skin: new T.Vector3(0.45, 0.36, 0.3),
      head: new T.Vector3(0.6, 0.52, 0.42),
    },
    rim: new T.Vector3(0.34, 0.33, 0.3),
  }
  const move = crowdOf(scene, geo, materials(lamp), people, {
    shadows: false,
    trail: false,
  })

  // Desks among the crowd, with lit strips.
  for (let i = 0; i < 44; i++) {
    const x = 50 + r() * 520,
      y = 186 + Math.floor(r() * 4) * 16,
      d = 8.4 + r() * 2
    paint(pick(r, [0x06080a, 0x0b0e10, 0x151a1c]), x, y, x + 18 + r() * 22, y + 13 + r() * 16, d)
    if (r() < 0.65) paint(0x8d9a9c, x + 2, y - 1.1, x + 22, y, d - 0.01)
  }

  // Glass: a dark tint, the room's own reflections, the frames and the sill.
  veil(-40, -40, 700, 340, 8, 0x07100f, 0.16)
  for (const [x0, x1, o] of [
    [0, 16, 0.035],
    [58, 92, 0.014],
    [196, 206, 0.022],
    [404, 448, 0.012],
    [545, 560, 0.018],
  ])
    light(x0, 0, x1, 290, o)
  for (const [x0, x1, y] of [
    [58, 112, 196],
    [126, 180, 216],
    [184, 236, 186],
    [210, 270, 206],
    [292, 340, 184],
    [398, 452, 194],
    [500, 560, 200],
  ])
    light(x0, y, x1, y + 1.3, 0.5)
  // Ghosts of this room's own lamps and screens.
  for (let i = 0; i < 9; i++) {
    const x = 60 + i * 66 + r() * 20
    glow(scene, at(x, 26 + r() * 9 + i * 0.6, 7.85), 0.07, 0xdfeaf0, 0.5)
  }
  const frame = flat(0x080c0c),
    edge = flat(0x565d5a)
  for (const [x, low] of [
    [41, 300],
    [167, 306],
    [283, 276],
    [390, 268],
    [488, 264],
    [581, 256],
  ]) {
    box(frame, x + 0.8, -20, x + 7, low, 7.7)
    box(edge, x + 5.4, -20, x + 8.6, low, 7.62, 0.02)
  }
  box(new T.MeshBasicMaterial({ map: painting(desks), transparent: true }), -40, 240, 680, 380, 7, 0.001)
  return {
    ...s,
    look: ROOM,
    update(v) {
      move(v)
      s.view(0.3 * Math.sin(v * 0.7), 0.2 * Math.sin(v * 1.1))
    },
  }
}

// ---- finish -----------------------------------------------------------------------------------

// Soft focus that grows with distance, a video tone curve, grain that changes each frame.
const video = `
 varying vec2 v;uniform sampler2D source,depth;uniform float blur,exposure,lift,gamma,sat,grain,frame,soften,black,wide,bloom,contact,outline;
 uniform vec2 nf;
 float h(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
 vec3 tone(vec3 c){
  c=min(c*exposure,vec3(4.));
  // Straight up to the shoulder, then rolls off.
  c=mix(c,.7+.3*(1.-exp(-(c-.7)/.3)),step(.7,c));
  return pow(c,vec3(1./2.2));
 }
 float far(vec2 u){return nf.x*nf.y/(nf.y-texture2D(depth,u).x*(nf.y-nf.x));}
 void main(){
  float d=far(v);
  float r=blur*(1.+soften*smoothstep(9.,26.,d));
  vec2 px=r/vec2(640.,360.);
  vec3 c=tone(texture2D(source,v).rgb)*2.;
  float total=2.;
  for(int i=0;i<8;i++){
   float a=float(i)*.7854+.39;
   float k=i%2==0?1.2:.7;
   c+=tone(texture2D(source,v+vec2(cos(a),sin(a))*px*k).rgb);
   total+=1.;
  }
  c/=total;
  if(contact+outline>0.&&d<22.){
   // What stands just in front shades what is behind it.
   float reach=clamp(34./d,3.5,13.), occ=0.;
   for(int i=0;i<8;i++){
    float a=float(i)*.7854, k=i%2==0?1.:.5;
    float gap=d-far(v+vec2(cos(a),sin(a))*reach*k/vec2(640.,360.));
    occ+=smoothstep(.05,.3,gap)*(1.-.6*smoothstep(1.,3.,gap));
   }
   c*=1.-contact*smoothstep(0.,.65,occ/8.);
   // Where something farther shows just above, the lamps behind catch the edge.
   float rim=smoothstep(.2,.7,far(v+vec2(0.,1.7/360.))-d);
   rim=max(rim,.55*smoothstep(.25,.8,far(v+vec2(1.6/640.,.6/360.))-d));
   c+=outline*rim*(c*1.1+.05)*vec3(1.,.95,.88)*(1.-smoothstep(9.,19.,d));
  }
  // Lamps and bright windows bleed a little.
  vec3 glare=vec3(0.);
  for(int i=0;i<16;i++){
   float a=float(i)*.3927*3.;
   glare+=max(texture2D(source,v+vec2(cos(a),sin(a))*wide*(i<8?1.:.5)/vec2(640.,360.)).rgb-1.,0.);
  }
  c+=min(glare*bloom*.5,vec3(.25));
  c=max(c-black,0.)/(1.-black);
  c=pow(max(c,0.),vec3(gamma));
  c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,sat);
  c=c*(1.-lift)+lift;
  vec2 q=v-.5;
  c*=1.-.2*dot(q,q);
  // Grain in picture pixels, coarser in colour, as compression leaves it.
  vec2 cell=floor(v*vec2(640.,360.));
  float n=h(vec3(cell,frame))+h(vec3(cell+17.,frame))-1.;
  vec3 chroma=vec3(h(vec3(floor(cell/2.),frame+3.)),h(vec3(floor(cell/2.),frame+5.)),h(vec3(floor(cell/2.),frame+9.)))-.5;
  c+=(n*.75+chroma*.35)*grain*(.55+.45*(1.-dot(c,vec3(.333))));
  gl_FragColor=vec4(c,1.);
 }`

// The hall is darker and softer: patches of even tone, as strong compression leaves them.
const patches = video.replace(
  'c/=total;',
  `c/=total;
  vec3 sum=vec3(0.);float all=0.;
  for(int s=0;s<4;s++){
   vec2 way=vec2(s%2==0?1.:-1.,s<2?1.:-1.)/vec2(640.,360.);
   vec3 mean=vec3(0.);float square=0.;
   for(int i=0;i<9;i++){
    vec3 t=tone(texture2D(source,v+way*vec2(float(i%3),float(i/3))*1.15).rgb);
    float l=dot(t,vec3(.3,.59,.11));mean+=t;square+=l*l;
   }
   mean/=9.;float l=dot(mean,vec3(.3,.59,.11)),w=1./(.0006+max(0.,square/9.-l*l));
   w*=w;sum+=mean*w;all+=w;
  }
  c=mix(c,sum/all,.07);`,
)

export function crowd(renderer) {
  const target = new T.WebGLRenderTarget(960, 540, {
    type: T.HalfFloatType,
    samples: 4,
  })
  target.depthTexture = new T.DepthTexture(960, 540, T.UnsignedIntType)
  const uniforms = {
    source: { value: target.texture },
    depth: { value: target.depthTexture },
    nf: { value: new T.Vector2() },
  }
  for (const k of [
    'blur',
    'exposure',
    'lift',
    'gamma',
    'sat',
    'grain',
    'frame',
    'soften',
    'black',
    'wide',
    'bloom',
    'contact',
    'outline',
  ])
    uniforms[k] = { value: 0 }
  const [plain, patched] = [video, patches].map(
    (fragmentShader) =>
      new T.ShaderMaterial({
        uniforms,
        vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader,
        depthTest: false,
        depthWrite: false,
      }),
  )
  const quad = new FullScreenQuad(plain)
  const builders = { hall, shore, room },
    built = {}
  const geo = {}
  const get = (name) => {
    for (const level of LEVELS) geo[level] ??= parts(level)
    if (!built[name]) {
      const set = (built[name] = builders[name](geo))
      for (const scene of [set.scene, set.far]) if (scene) bake(scene)
    }
    return built[name]
  }
  // Shows nothing of the programme's scene but the towers, the ship and their light, for one call.
  function onlyTowers({ scene, keep, show }, call) {
    const hidden = scene.children.filter((o) => o.visible && !keep.includes(o)),
      shown = show.map((o) => o.visible),
      fog = scene.fog.density
    for (const o of hidden) o.visible = false
    for (const o of show) o.visible = true
    scene.fog.density = 0.00022
    call()
    scene.fog.density = fog
    for (const o of hidden) o.visible = true
    show.forEach((o, i) => (o.visible = shown[i]))
  }
  // Draws one picture to the canvas. `game` is the programme's scene, for the towers on the shore.
  function draw(name, v, game) {
    const set = get(name)
    set.update(v)
    const { autoClear, shadowMap } = renderer,
      update = shadowMap.autoUpdate
    renderer.autoClear = false
    shadowMap.autoUpdate = true
    renderer.setRenderTarget(target)
    renderer.clear()
    if (set.behind) {
      renderer.render(set.behind, set.cam)
      renderer.render(set.far, set.cam)
      if (game) {
        shadowMap.autoUpdate = false
        onlyTowers(game, () => renderer.render(game.scene, game.cam))
        shadowMap.autoUpdate = true
      }
      renderer.clearDepth()
    }
    renderer.render(set.scene, set.cam)
    uniforms.contact.value = uniforms.outline.value = 0
    for (const [k, x] of Object.entries(set.look)) uniforms[k].value = x
    uniforms.frame.value = Math.floor(v * 30 + 0.01) % 997
    uniforms.soften.value = name === 'hall' ? 0.3 : 0
    uniforms.nf.value.set(set.cam.near, set.cam.far)
    renderer.setRenderTarget(null)
    quad.material = name === 'hall' ? patched : plain
    quad.render(renderer)
    renderer.autoClear = autoClear
    shadowMap.autoUpdate = update
  }
  // One small step a call, a few frames apart, so the cut finds everything ready and nothing stalls:
  // the body parts, then for each picture its set, its shaders and a first unseen drawing.
  const pieces = (list, size, work) =>
    Array.from({ length: Math.ceil(list.length / size) }, (_, i) => () => {
      work(list.slice(i * size, (i + 1) * size))
    })
  const steps = [
    ...LEVELS.map((level) => () => (geo[level] ??= parts(level))),
    ...[hallRoom, atrium, desks].flatMap((make) => [
      ...Array.from({ length: 8 }, () => () => paintOn(make)),
      () => renderer.initTexture(painting(make)),
    ]),
    ...Object.keys(builders).flatMap((name) => [
      () => get(name),
      // The hall's models arrive by themselves; what follows needs them. Not for ever: the other
      // pictures must be ready too.
      function wait() {
        if (get(name).ready?.() === false && waited++ < 80) return [wait]
      },
      function upload() {
        if (get(name).upload?.(renderer) === false) return [upload]
      },
      // Once with the arms up, so what only raised arms use is built before the cut too.
      () => get(name).update(name === 'hall' ? 596 : 589.57),
      () => get(name).update(589.57),
      // All the shaders, the shadows' too, built beside the main thread where the browser can, and
      // waited for before anything is drawn with them.
      () => {
        const { scene, cam } = get(name),
          shadows = new T.Scene()
        scene.traverse((o) => {
          if (!o.customDepthMaterial) return
          const twin = o.clone()
          twin.material = o.customDepthMaterial
          shadows.add(twin)
        })
        let left = 0
        renderer.setRenderTarget(target)
        for (const [what, into] of [[scene], [shadows, scene]]) {
          left++
          renderer.compileAsync(what, cam, into).finally(() => left--)
        }
        renderer.setRenderTarget(null)
        return [
          function linked() {
            if (left) return [linked]
          },
        ]
      },
      // Then a few things at a time.
      () => {
        const { scene, cam } = get(name),
          all = []
        scene.traverse((o) => o.isMesh && o.visible && all.push(o))
        // Plain meshes eight at a time; modelled people one group at a time, since each has its own
        // buffers and the first of a kind its own shaders.
        const sets = [],
          plain = all.filter((o) => !o.material.userData.people)
        for (let i = 0; i < plain.length; i += 8) sets.push(plain.slice(i, i + 8))
        for (const o of all) if (o.material.userData.people) sets.push([o])
        return pieces(sets, 1, ([some]) => {
          for (const o of all) o.layers.mask = 0
          for (const o of some) o.layers.mask = 1
          const update = renderer.shadowMap.autoUpdate
          renderer.shadowMap.autoUpdate = true
          renderer.setRenderTarget(target)
          renderer.render(scene, cam)
          renderer.setRenderTarget(null)
          renderer.shadowMap.autoUpdate = update
          for (const o of all) o.layers.mask = 1
        })
      },
      // Drawn to the canvas, which the programme paints over in the same frame. The programme's camera
      // looks elsewhere now, so nothing of the towers is culled: their shaders must compile here.
      (game) => {
        // The hall's figures have all been drawn by now; only its own finishing shader is left.
        if (name === 'hall') return readyFinish()
        if (name !== 'shore') return draw(name, 589.57)
        const culled = []
        for (const o of [...game.keep, ...game.show]) o.traverse((c) => c.frustumCulled && culled.push(c))
        for (const o of culled) o.frustumCulled = false
        draw(name, 589.57, game)
        for (const o of culled) o.frustumCulled = true
      },
    ]),
  ]
  // Built beside the main thread, then run once over a single point of the canvas.
  const readyFinish = () => {
    const scene = new T.Scene(),
      cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    scene.add(new T.Mesh(new T.PlaneGeometry(2, 2), patched))
    let done = false
    renderer.compileAsync(scene, cam).finally(() => (done = true))
    return [
      function linked() {
        if (!done) return [linked]
        const { x, y, z, w } = renderer.getScissor(new T.Vector4()),
          test = renderer.getScissorTest()
        renderer.setScissor(0, 0, 1, 1)
        renderer.setScissorTest(true)
        renderer.render(scene, cam)
        renderer.setScissor(x, y, z, w)
        renderer.setScissorTest(test)
      },
    ]
  }
  let calls = 0,
    waited = 0
  // The first drawings of the whole hall at once hold the picture up, however ready its parts are. So
  // it is rehearsed unseen in every frame of the last four seconds before the cut, for the first two
  // with a few more of its people each time. Drawing it only now and then does not help.
  const TURNS = 120
  let turn = 0,
    all = null
  const rehearse = () => {
    turn++
    if (!all) get('hall').scene.traverse((o) => o.isMesh && (all ??= []).push(o))
    all.forEach((o, k) => (o.layers.mask = k < (all.length * turn) / TURNS ? 1 : 0))
    draw('hall', 589.57)
    for (const o of all) o.layers.mask = 1
  }
  const warm = (game, v) => {
    if (!steps.length && v > 585.4) return rehearse()
    if (calls++ % 3) return
    // A step may turn out to be several.
    if (steps.length) {
      const more = steps.shift()(game)
      if (typeof more?.[0] === 'function') steps.unshift(...more)
    }
  }
  // The hall's people, fetched well ahead of their shot.
  const fetchPeople = () => loadModels(PEOPLE).catch(() => {})
  return { draw, warm, fetchPeople }
}
