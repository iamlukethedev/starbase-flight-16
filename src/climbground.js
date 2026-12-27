import * as T from 'three'
import { develop, exposure } from './hullview'
import { H, paintings, W, X, Y } from './climbpaint'
import { read } from './shots'

// The country under the ship's own camera on the way up, in the programme's 1280 by 720 pixels.
// It is painted twice, as that camera had it low down and again three kilometres up, and each
// painting is carried along by the plane projection that keeps its landmarks where the broadcast
// has them.
// Landmarks, one row to a moment. Low: a white roof, the tanks, a blue roof, a looped creek and
// two points of the surf line.
const LOW = [
  [43.31, 874, 288, 1064, 435, 1159, 388, 923, 235, 1231, 109, 1263, 431],
  [43.6, 873, 288, 1060, 420, 1150, 378, 915, 235, 1215, 110, 1258, 430],
  [45, 866, 289, 1053, 390, 1130, 342, 898, 235, 1165, 112, 1240, 425],
  [46, 860, 288, 1045, 342, 1105, 288, 880, 235, 1122, 115, 1222, 420],
  [47.5, 843, 262, 1015, 285, 1055, 225, 850, 228, 1085, 105, 1215, 330],
]
// High: a round pond, the oval lake, the end of the mangroves, then the white building and the
// road's corner, which are out of the picture until late.
const HIGH = [
  [53, 1045, 255, null, null, 1235, 420],
  [55, 955, 188, 1215, 560, 1215, 350],
  [56, 915, 182, 1195, 515, 1190, 325],
  [58, 843, 178, 1180, 378, 1105, 232, 1085, 655, 990, 625],
  [60, 795, 187, 1140, 295, 1040, 160, 1115, 572, 1015, 552],
  [61, 775, 195, 1120, 265, 1012, 145, 1118, 545, 1015, 530],
  [64, 737, 208, 1055, 225, 950, 125, 1090, 465, 1012, 478],
]
// Two points of the surf line at each of those moments.
const COAST = [
  [400, -31, 1280, 221],
  [520, 130, 1280, 48],
  [550, 165, 1280, 12],
  [640, 200, 945, 0],
  [625, 222, 870, 5],
  [622, 232, 845, 8],
  [615, 248, 778, 0],
]
// The launch cloud's shadow once the camera has turned: up to six lobes a moment, each with
// centre, half width, half height and strength.
const SHADE = [
  [
    47.6,
    [700, 140, 70, 110, 0],
    [650, 230, 50, 60, 0],
    [690, 60, 60, 60, 0],
    [930, 110, 70, 90, 0],
    [1040, 70, 60, 80, 0],
    [860, 150, 60, 70, 0],
  ],
  [
    48.8,
    [665, 165, 84, 139, 1],
    [630, 240, 56, 68, 1],
    [712, 92, 64, 62, 1],
    [935, 118, 89, 99, 0.8],
    [1045, 75, 77, 105, 1],
    [885, 170, 74, 74, 0.7],
  ],
  [
    50.6,
    [650, 160, 82, 89, 1],
    [635, 235, 57, 62, 1],
    [700, 215, 45, 62, 1],
    [850, 105, 84, 77, 1],
    [930, 55, 82, 72, 1],
    [975, 110, 50, 68, 0.8],
  ],
  [
    51.6,
    [635, 175, 77, 84, 1],
    [620, 240, 55, 57, 1],
    [690, 220, 42, 60, 1],
    [820, 110, 82, 82, 1],
    [890, 40, 87, 64, 1],
    [940, 85, 45, 62, 0.8],
  ],
  [
    53,
    [605, 210, 52, 62, 1],
    [635, 265, 34, 44, 1],
    [775, 75, 62, 82, 1],
    [820, 25, 62, 48, 1],
    [835, 130, 40, 50, 1],
    [720, 45, 30, 40, 0.5],
  ],
  [
    55.5,
    [690, 205, 58, 66, 1],
    [712, 262, 30, 38, 1],
    [712, 95, 82, 68, 1],
    [668, 60, 52, 46, 1],
    [760, 160, 45, 62, 1],
    [730, 222, 36, 44, 1],
  ],
  [
    58,
    [690, 242, 40, 50, 0.9],
    [715, 280, 22, 28, 0.9],
    [615, 185, 56, 62, 1],
    [592, 150, 34, 34, 1],
    [640, 232, 34, 40, 1],
    [665, 262, 26, 30, 0.9],
  ],
  [
    61,
    [690, 270, 30, 40, 0.9],
    [700, 295, 16, 20, 0.9],
    [648, 248, 40, 34, 0.9],
    [625, 232, 24, 22, 0.9],
    [670, 262, 24, 28, 0.9],
    [680, 285, 18, 20, 0.9],
  ],
  [
    65,
    [700, 290, 26, 34, 0.9],
    [706, 312, 14, 18, 0.9],
    [662, 266, 36, 28, 0.9],
    [642, 252, 20, 18, 0.9],
    [682, 280, 20, 24, 0.9],
    [690, 300, 16, 18, 0.9],
  ],
].map(([t, ...lobes]) => [t, ...lobes.flat()])

// The high painting's exposure: the camera is still stopped down for the bright cloud.
const TONE = [
  [48.8, 0.84, 0.84, 0.89],
  [50.6, 0.87, 0.88, 0.92],
  [53, 0.93, 0.92, 0.93],
  [55.5, 1, 1, 1],
]

// The low painting's: the camera closes down on the cloud as it leaves the pad.
const LOW_TONE = [
  [43.6, 0.62, 0.71, 0.86],
  [45, 0.68, 0.77, 0.9],
  [46, 0.77, 0.86, 0.98],
  [47.5, 0.9, 0.97, 1.08],
]

// Solve a small linear system in place.
function solve(a, b) {
  const n = b.length
  for (let i = 0; i < n; i++) {
    let p = i
    for (let r = i + 1; r < n; r++) if (Math.abs(a[r][i]) > Math.abs(a[p][i])) p = r
    ;[a[i], a[p]] = [a[p], a[i]]
    ;[b[i], b[p]] = [b[p], b[i]]
    for (let r = 0; r < n; r++) {
      if (r === i) continue
      const k = a[r][i] / a[i][i]
      for (let c = i; c < n; c++) a[r][c] -= k * a[i][c]
      b[r] -= k * b[i]
    }
  }
  return b.map((v, i) => v / a[i][i])
}
// Least squares over the unknowns of the rows given.
function fit(rows, values) {
  const n = rows[0].length
  const a = Array.from({ length: n }, (_, i) =>
      Array.from({ length: n }, (_, j) => rows.reduce((s, r) => s + r[i] * r[j], 0)),
    ),
    b = Array.from({ length: n }, (_, i) => rows.reduce((s, r, k) => s + r[i] * values[k], 0))
  return solve(a, b)
}
// The plane projection taking screen points onto painted ones, about the picture's middle.
const near = ([x, y]) => [(x - 640) / 640, (y - 360) / 640]
function projection(from, to, out, tilt = true) {
  const rows = [],
    values = []
  from.forEach((p, i) => {
    const [x, y] = near(p),
      [u, v] = near(to[i])
    const a = tilt ? [-u * x, -u * y] : [],
      b = tilt ? [-v * x, -v * y] : []
    rows.push([x, y, 1, 0, 0, 0, ...a], [0, 0, 0, x, y, 1, ...b])
    values.push(u, v)
  })
  const h = fit(rows, values)
  return out.set(h[0], h[1], h[2], h[3], h[4], h[5], h[6] ?? 0, h[7] ?? 0, 1)
}
const pairs = (row) => {
  const out = []
  for (let i = 0; i < row.length; i += 2) out.push(row[i] === null ? null : [row[i], row[i + 1]])
  return out
}
// The point of the surf line nearest a landmark.
function foot([px, py], [x0, y0, x1, y1]) {
  const dx = x1 - x0,
    dy = y1 - y0,
    u = ((px - x0) * dx + (py - y0) * dy) / (dx * dx + dy * dy)
  return [x0 + dx * u, y0 + dy * u]
}
// Every moment of the high painting gets the same seven landmarks; those out of the picture are
// placed by the affine map that best fits the ones seen.
function highTable() {
  const full = HIGH.map(([t, ...row], k) => {
    const [r, p, m, w, c] = pairs(row)
    return [t, [r, p, foot(r, COAST[k]), foot(m, COAST[k]), m, w, c]]
  })
  const paint = full[4][1]
  for (const [, at] of full) {
    const seen = at.map((q, i) => (q ? i : -1)).filter((i) => i >= 0)
    const rows = seen.map((i) => [...near(paint[i]), 1])
    const h = [0, 1].map((j) =>
      fit(
        rows,
        seen.map((i) => near(at[i])[j]),
      ),
    )
    at.forEach((q, i) => {
      if (q) return
      const [x, y] = near(paint[i])
      at[i] = h.map((c, j) => (c[0] * x + c[1] * y + c[2]) * 640 + (j ? 360 : 640))
    })
  }
  return full.map(([t, at]) => [t, ...at.flat()])
}
// From the change of painting to the first high moment the camera swings round and draws off.
// Read off the broadcast: time, where the round pond stands, how the surf line lies (degrees),
// and how much larger the land is than at 53.
const SWING = [
  [47.5, 1158, 577, 54, 1.68],
  [48.8, 1145, 495, 46, 1.52],
  [49.7, 1135, 435, 43, 1.38],
  [50.6, 1115, 372, 37, 1.28],
  [51.6, 1093, 337, 28, 1.19],
]
const FIRST = 14.4
function swung(high) {
  const first = pairs(high[0].slice(1)),
    about = first[0]
  // The map taking the screen at 53 to the screen at a moment of the swing.
  const carry = ([, px, py, turn, k]) => {
    const a = ((turn - FIRST) * Math.PI) / 180,
      c = Math.cos(a) * k,
      n = Math.sin(a) * k
    return {
      to: ([x, y]) => [
        px + c * (x - about[0]) - n * (y - about[1]),
        py + n * (x - about[0]) + c * (y - about[1]),
      ],
      from: ([x, y]) => {
        const dx = (x - px) / k / k,
          dy = (y - py) / k / k
        return [about[0] + c * dx + n * dy, about[1] - n * dx + c * dy]
      },
    }
  }
  const row = (t, marks) => [t, ...marks.flat()]
  // The low painting is carried through the change by the same motion, so the two lie together.
  const last = LOW[LOW.length - 1],
    marks = pairs(last.slice(1)),
    start = carry(SWING[0]),
    held = marks.map(start.from)
  return {
    low: [...LOW, ...SWING.slice(1, 3).map((key) => row(key[0], held.map(carry(key).to)))],
    // The last row carries the drift on to the cut, so the land never comes to rest.
    high: [
      ...SWING.map((key) => row(key[0], first.map(carry(key).to))),
      ...high,
      high.at(-1).map((v, i) => v + ((v - high.at(-2)[i]) * 2) / 3),
    ],
  }
}

const fragment = `precision highp float;
uniform sampler2D mapA,mapB;uniform mat3 ha,hb;uniform float blend;uniform vec3 tone,dim;uniform vec2 size;
uniform vec4 oval[6];uniform float shade[6];varying vec2 at;
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f*=f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
}
${develop}
vec2 spot(mat3 h){
 vec3 r=h*vec3((at-vec2(640.,360.))/640.,1.);
 return r.xy/max(r.z,.2)*640.+vec2(640.,360.);
}
vec3 layer(sampler2D map,vec2 q){return texture2D(map,vec2((q.x-(${X}.))/${W}.,1.-(q.y-(${Y}.))/${H}.)).rgb;}
void main(){
 vec2 qa=spot(ha),qb=spot(hb);
 vec3 c=blend<=0.?layer(mapA,qa)*dim:blend>=1.?layer(mapB,qb)*tone:mix(layer(mapA,qa)*dim,layer(mapB,qb)*tone,blend);
 // The shadow of the launch cloud after the turn: overlapping lobes that run together, their
 // edges broken along the ground they lie on.
 float fray=(noise(qb*.022)-.5)*.62+(noise(qb*.075+9.)-.5)*.34+(noise(qb*.23)-.5)*.16;
 float cast_=0.;
 for(int i=0;i<6;i++){
  if(shade[i]<=0.)continue;
  vec2 d=(at-oval[i].xy)/oval[i].zw;
  cast_=max(cast_,shade[i]*smoothstep(1.32,.70,length(d)+fray));
 }
 c*=mix(vec3(1.),vec3(.25,.41,.80),cast_);
 // A little sensor noise over everything.
 c*=1.+(hash(at*1.7)-.5)*.045;
 gl_FragColor=vec4(develop(c,vec2(at.x/1280.,1.-at.y/720.)),1.);
}`

export function climbGround(scene) {
  const lowMarks = pairs(LOW[3].slice(1)),
    { low: down, high: tall } = swung(highTable()),
    highMarks = pairs(tall.find((row) => row[0] === 60).slice(1))
  const lens = exposure()
  const u = {
    ...lens,
    mapA: { value: null },
    mapB: { value: null },
    ha: { value: new T.Matrix3() },
    hb: { value: new T.Matrix3() },
    blend: { value: 0 },
    tone: { value: new T.Vector3(1, 1, 1) },
    dim: { value: new T.Vector3(1, 1, 1) },
    size: { value: new T.Vector2(1, 1) },
    oval: { value: Array.from({ length: 6 }, () => new T.Vector4()) },
    shade: { value: [0, 0, 0, 0, 0, 0] },
  }
  const card = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      // Far behind the vehicle and its smoke, in place of the modelled country.
      vertexShader: `uniform vec2 size;varying vec2 at;
void main(){
 at=vec2(640.+position.x*360.*size.x/size.y,360.-position.y*360.);
 vec4 c=projectionMatrix*vec4(0.,0.,-600.,1.);
 gl_Position=vec4(position.xy,c.z/c.w,1.);
}`,
      fragmentShader: fragment,
      side: T.DoubleSide,
    }),
  )
  card.frustumCulled = false
  card.castShadow = card.receiveShadow = false
  card.renderOrder = 39
  scene.add(card)
  let painting
  return (s, renderer, early) => {
    const v = s.v
    // Painted once, from the title screen or the first frame the programme shows, long before it is wanted.
    if (!painting && (s.cast || early)) {
      painting = paintings(renderer)
      ;[u.mapA.value, u.mapB.value] = painting.textures
    }
    card.visible = s.cast?.kind === 'aft' && v < 64.97
    if (!card.visible) return
    painting.finish()
    lens.set(s)
    renderer.getDrawingBufferSize(u.size.value)
    u.blend.value = T.MathUtils.smoothstep(v, 47.5, 48.8)
    projection(pairs(read(down, v)), lowMarks, u.ha.value, false)
    projection(pairs(read(tall, v)), highMarks, u.hb.value)
    u.tone.value.fromArray(read(TONE, v))
    u.dim.value.fromArray(read(LOW_TONE, v))
    const shade = read(SHADE, v)
    for (let i = 0; i < 6; i++) {
      const [x, y, rx, ry, k] = shade.slice(i * 5, i * 5 + 5)
      u.oval.value[i].set(x, y, Math.max(1, rx), Math.max(1, ry))
      u.shade.value[i] = k
    }
  }
}
