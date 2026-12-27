import * as T from 'three'
import { develop, exposure, random } from './hullview'
import { smoothNoise } from './column'
import { read, fallTele, burnTele } from './shots'
import { table } from './broadcast'
import { smooth } from './mission'
import { later } from './later'

// The falling booster through the long lens on the ground: first a dim barrel far up in the dusk
// blue, then bare steel at the landing burn. Its hull is laid out in metres and painted in the
// colours seen in the picture, in a small picture of its own, so that the air can soften all of
// it at once: outline, bells and boxes. The exhaust is one stream drawn along the hull's axis.
const R = 4.57,
  LONG = 69.6,
  HIGH = 720
const ink = (r, g, b, a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`

// Paint that belongs to the hull: x runs round the barrel (degrees from the lens, up is
// positive), y in metres from the engines. Everything here lies over the steel's reflections.
function sheet(w, h, from, to, draw) {
  const c = document.createElement('canvas').getContext('2d')
  c.canvas.width = w
  c.canvas.height = h
  c.scale(w / 180, -h / (to - from))
  c.translate(90, -to)
  c.lineCap = 'round'
  draw(c)
  const map = new T.CanvasTexture(c.canvas)
  map.anisotropy = 8
  map.premultiplyAlpha = true
  return map
}
// A soft-edged daub; the canvas is far from square, so its size is given both ways.
const dab = (c, x, y, a, b, tone, k) => {
  c.save()
  c.translate(x, y)
  c.scale(a, b)
  const q = c.createRadialGradient(0, 0, 0, 0, 0, 1)
  q.addColorStop(0, ink(...tone, k))
  q.addColorStop(0.55, ink(...tone, k * 0.6))
  q.addColorStop(1, ink(...tone, 0))
  c.fillStyle = q
  c.fillRect(-1, -1, 2, 2)
  c.restore()
}
const patch = (c, list, tone) => {
  c.fillStyle = tone
  c.beginPath()
  list.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
  c.closePath()
  c.fill()
}

// The landing burn: 0 to 48 m.
function scorched(c) {
  const rnd = random(311)
  // Brushed streaks and dull clouds along the steel.
  for (let i = 0; i < 520; i++) {
    c.fillStyle = rnd() > 0.5 ? ink(190, 180, 160, rnd() * 0.07) : ink(20, 22, 30, rnd() * 0.12)
    c.fillRect(-90 + rnd() * 180, 6 + rnd() * 42, 0.3 + rnd() * 1.6, 0.8 + rnd() * rnd() * 9)
  }
  for (let i = 0; i < 30; i++)
    dab(
      c,
      -60 + rnd() * 130,
      9 + rnd() * rnd() * 22,
      5 + rnd() * 12,
      0.6 + rnd() * 2,
      rnd() > 0.6 ? [150, 142, 126] : [40, 42, 52],
      0.05 + rnd() * 0.1,
    )
  // Weld seams glint only where they come near the bright line, each a different length.
  for (let y = 10.7, i = 0; y < 48; y += 1.72, i++) {
    c.fillStyle = ink(24, 24, 30, 0.2)
    c.fillRect(-34, y - 0.05, 120, 0.07)
    const mid = 6 + rnd() * 12,
      up = 6 + rnd() * 30,
      down = 5 + rnd() * 24
    for (const [reach, way] of [
      [up, 1],
      [down, -1],
    ]) {
      const q = c.createLinearGradient(mid, 0, mid + way * reach, 0)
      q.addColorStop(0, ink(224, 214, 194, 0.55 * (0.4 + rnd() * 0.6)))
      q.addColorStop(1, ink(200, 190, 170, 0))
      c.fillStyle = q
      c.fillRect(Math.min(mid, mid + way * reach), y, reach, 0.11)
    }
  }
  // A curved strut runs down from the upper fairing.
  c.strokeStyle = ink(140, 130, 112, 0.7)
  c.lineWidth = 0.32
  c.beginPath()
  c.moveTo(64, 17.4)
  c.quadraticCurveTo(48, 18, 34, 20.6)
  c.stroke()
  // Soot lies over the steel ahead of the pale patch.
  for (let i = 0; i < 26; i++)
    dab(
      c,
      -26 + rnd() * 80,
      9 + rnd() * 7,
      4 + rnd() * 9,
      0.4 + rnd() * 1.3,
      rnd() > 0.5 ? [176, 166, 144] : [44, 42, 46],
      0.08 + rnd() * 0.13,
    )
  // Bare scorched metal behind the skirt, pale and matt, with a rounded upper corner.
  const rim = []
  for (let x = -14; x <= 62; x += 1.5)
    rim.push([
      x,
      9.15 + 0.05 * Math.sin(x * 0.23) + rnd() * 0.05 - 2.2 * smooth(46, 64, x) - 0.5 * smooth(-4, -14, x),
    ])
  patch(c, [[-14, 5.3], ...rim, [62, 5.3]], ink(176, 166, 146, 0.96))
  for (let i = 0; i < 40; i++)
    dab(
      c,
      -12 + rnd() * 70,
      5.4 + rnd() * 3.6,
      3 + rnd() * 9,
      0.2 + rnd() * 0.6,
      rnd() > 0.45 ? [196, 186, 166] : [146, 136, 118],
      0.2 + rnd() * 0.25,
    )
  // Black marks on it: one large blot above, stencilled letters below.
  patch(
    c,
    [
      [38, 5.3],
      [36, 6.6],
      [45, 7.2],
      [58, 7.2],
      [60, 5.3],
    ],
    ink(44, 40, 46, 0.92),
  )
  for (const [x, y, w, h] of [
    [21, 7.8, 4, 0.5],
    [4, 7, 5, 0.42],
    [10, 6.2, 3.4, 0.4],
    [-1, 6.3, 4, 0.3],
    [27, 5.9, 4.4, 0.4],
    [16, 5.7, 5, 0.36],
  ]) {
    dab(c, x, y, w, h, [112, 103, 92], 0.6)
    dab(c, x + 2, y + 0.1, w * 0.6, h * 0.6, [92, 84, 77], 0.55)
  }
  // The scorch goes on under the lower fairing.
  patch(
    c,
    [
      [-90, 4.6],
      [-90, 8],
      [-36, 8.2],
      [-34, 4.6],
    ],
    ink(150, 140, 120, 0.9),
  )
  // Boot: grey-brown sleeve streaked with soot, a worn hoop, then ribs down to the bells.
  c.fillStyle = ink(92, 86, 76)
  c.fillRect(-90, 4.1, 180, 1.35)
  for (let i = 0; i < 300; i++) {
    const t = rnd() * 60
    c.fillStyle = rnd() > 0.55 ? ink(150 - t, 142 - t, 124 - t, 0.5) : ink(28, 26, 28, 0.2 + rnd() * 0.5)
    c.fillRect(-90 + rnd() * 180, 4.1 + rnd() * 1.1, 0.6 + rnd() * 2.6, 0.15 + rnd() * 0.8)
  }
  c.fillStyle = ink(34, 31, 33, 0.9)
  for (let x = -90; x < 90; x += 2) c.fillRect(x, 4.1 + rnd() * 0.12, 2, 0.24 + rnd() * 0.2)
  c.fillStyle = ink(38, 35, 37)
  c.fillRect(-90, 0, 180, 4.1)
  for (let x = -90; x < 90;) {
    const w = 3 + rnd() * 5,
      t = 62 + rnd() * 48
    dab(c, x + w / 2, 2.55 + rnd() * 0.3, w * 0.75, 0.85 + rnd() * 0.5, [t, t * 0.94, t * 0.86], 1)
    dab(c, x + w + 1.4, 2.4, 1.9, 1.4, [16, 15, 21], 0.95)
    x += w + 2.6 + rnd() * 2
  }
  // Studs, clamps and pipe ends.
  for (let i = 0; i < 170; i++) {
    const t = 60 + rnd() * rnd() * 130
    c.fillStyle = rnd() > 0.4 ? ink(t, t * 0.95, t * 0.86, 0.8) : ink(18, 17, 22, 0.75)
    c.fillRect(-90 + rnd() * 180, 1.1 + rnd() * 2.4, 0.6 + rnd() * 2, 0.08 + rnd() * 0.32)
  }
  for (let x = -90; x < 90; x += 1.6) {
    const t = 150 + rnd() * 52,
      y = 3.62 + rnd() * 0.12
    c.fillStyle = ink(t, t * 0.94, t * 0.82, 0.95)
    c.fillRect(x, y, 1.7, 0.36 + rnd() * 0.2)
    if (rnd() > 0.8) {
      c.fillStyle = ink(70, 64, 58, 0.8)
      c.fillRect(x, y, 0.8, 0.5)
    }
  }
}

// Coming down out of the dusk: 0 to 70 m.
function dim(c) {
  const rnd = random(907)
  for (let i = 0; i < 240; i++) {
    c.fillStyle = rnd() > 0.5 ? ink(74, 74, 88, rnd() * 0.16) : ink(16, 19, 34, rnd() * 0.2)
    c.fillRect(-90 + rnd() * 180, 6 + rnd() * 62, 0.4 + rnd() * 1.4, 2 + rnd() * rnd() * 20)
  }
  // Fine spikes leave the bright line wherever a seam crosses it.
  for (let y = 12; y < 67; y += 1.05) {
    const u = 3 + rnd() * 6,
      d = 2 + rnd() * 5
    c.fillStyle = ink(150, 147, 134, 0.16 + rnd() * 0.22)
    c.fillRect(21 - d, y, u + d, 0.24)
  }
  c.fillStyle = ink(92, 94, 104, 0.55)
  c.fillRect(-22, 13.3, 38, 0.35)
  c.fillStyle = ink(80, 82, 96, 0.4)
  c.fillRect(-50, 45, 40, 0.3)
  // The scorched patch: cream, with a combed edge toward the nose.
  for (let x = -20; x < 58; x += 2.2) {
    const top = 6.6 + 4.4 * smooth(-16, 6, x) + 0.8 * smooth(20, 50, x)
    c.fillStyle = ink(136, 135, 122, 0.97)
    c.fillRect(x, 3.9, 2.3, top - 3.9)
    c.fillStyle = ink(132, 131, 119, 0.8)
    c.fillRect(x, top, 1.1, 0.5 + rnd() * 1.1)
  }
  for (let i = 0; i < 24; i++)
    dab(
      c,
      -18 + rnd() * 70,
      3 + rnd() * 7,
      5 + rnd() * 9,
      1 + rnd() * 2,
      rnd() > 0.5 ? [158, 156, 140] : [108, 107, 100],
      0.3,
    )
  // Comb-toothed ring two thirds of the way up.
  for (let x = -14; x < 74; x += 2.5) {
    const lit = 0.45 + 0.55 * smooth(74, 40, x),
      long = x < 30 ? 1.4 + 2.4 * smooth(-14, 2, x) : 1
    c.fillStyle = ink(124, 122, 112, lit)
    c.fillRect(x, 45.4, 2.6, 1.7)
    c.fillStyle = ink(120, 118, 109, lit * 0.8)
    c.fillRect(x, 47, 1.2, long)
    c.fillRect(x + 0.4, 44.7, 1, 0.8)
  }
  c.fillStyle = ink(140, 138, 126, 0.9)
  c.fillRect(7, 50.4, 1.4, 2.6)
  c.fillRect(4.6, 52.6, 6.2, 0.6)
  // Dark open crown with a broken bright lip.
  c.fillStyle = ink(24, 27, 42, 0.55)
  c.fillRect(-90, 64, 180, 6)
  for (let i = 0; i < 130; i++) {
    const t = 70 + rnd() * 90
    c.fillStyle = ink(t, t, t * 1.02, 0.7)
    c.fillRect(-90 + rnd() * 180, 64.6 + rnd() * 4, 0.8 + rnd() * 2, 0.3 + rnd() * 0.6)
  }
  for (let x = -90; x < 90; x += 4 + rnd() * 5) {
    const t = 120 + rnd() * 60
    c.fillStyle = ink(t, t, t, 0.9)
    c.fillRect(x, 68.7, 2 + rnd() * 5, 0.9)
  }
  // Bright bits along the two edges.
  for (const [x, y, h] of [
    [72, 38, 4],
    [76, 57, 2],
    [-60, 57, 6],
  ]) {
    c.fillStyle = ink(128, 128, 134, 0.8)
    c.fillRect(x, y, 6, h)
  }
  for (let i = 0; i < 9; i++) dab(c, -47 + rnd() * 7, 5 + rnd() * 2, 3, 0.7, [150, 156, 158], 0.9)
  // Skirt hoop: two worn lips with a string of beads between them.
  c.fillStyle = ink(30, 31, 42, 0.95)
  c.fillRect(-90, 0, 180, 3.6)
  c.fillStyle = ink(128, 126, 118, 0.85)
  c.fillRect(-62, 3.3, 140, 0.45)
  for (let x = -62; x < 80; x += 3.6) {
    const t = 130 + rnd() * 70
    c.fillStyle = ink(t, t * 0.98, t * 0.92, 0.95)
    c.fillRect(x, 1.7 + rnd() * 0.3, 2.5, 1)
  }
}

// What the round steel mirrors, across the barrel from -1 (low) to 1 (high in the picture).
const mirror = {
  burn: [
    '-1 40 39 40|-.6 46 48 51|-.5 60 65 71|-.3 60 64 71|-.2 58 60 62|-.12 72 70 68|-.05 104 100 91|.01 150 143 130|.045 206 198 182|.1 196 188 172|.15 156 149 135|.2 112 107 99|.28 84 83 86|.4 68 70 79|.55 58 65 78|.75 60 67 78|1 68 78 90',
    '-1 50 48 46|-.6 66 63 60|-.5 82 79 75|-.42 88 88 89|-.26 85 86 89|-.15 62 62 64|-.06 74 74 71|.02 98 95 84|.09 150 144 128|.17 226 220 204|.235 255 252 240|.29 214 208 190|.36 148 143 127|.45 112 107 99|.55 95 93 91|.7 82 84 88|.85 70 75 82|1 72 82 92',
  ].map(table),
  fall: [
    '-1 42 46 62|-.9 72 74 88|-.82 60 61 76|-.72 34 37 53|-.5 31 34 49|-.2 34 37 52|.05 39 41 55|.2 47 48 58|.29 58 59 65|.345 118 116 107|.385 124 121 110|.42 74 74 77|.47 48 50 61|.56 38 41 54|.8 32 36 50|.93 34 38 52|1 86 89 97',
  ].map(table),
}
function mirrored(rows) {
  const W = 512,
    out = new Uint8Array(W * rows.length * 4)
  rows.forEach((row, j) => {
    for (let i = 0; i < W; i++)
      out.set([...read(row, ((i + 0.5) / W) * 2 - 1).map((n) => Math.max(0, n)), 255], (j * W + i) * 4)
  })
  const map = new T.DataTexture(out, W, rows.length)
  map.minFilter = map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

const noise2 = `float hash1(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float soft(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash1(i),hash1(i+vec2(1.,0.)),f.x),mix(hash1(i+vec2(0.,1.)),hash1(i+1.),f.x),f.y);}`
const place =
  'varying vec3 at;varying vec2 v;void main(){at=position;v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}'

function barrel(u, map, glass, from, to) {
  const o = new T.Mesh(
    new T.CylinderGeometry(R, R, LONG, 120, 1, true).translate(0, LONG / 2, 0),
    new T.ShaderMaterial({
      uniforms: { ...u, map: { value: map }, glass: { value: glass } },
      vertexShader: place,
      fragmentShader: `varying vec3 at;uniform sampler2D map,glass;uniform float late;
${noise2}
void main(){
 float a=atan(at.x,at.z),side=sin(a);
 // Each barrel section is a little out of true, so the reflections step and shiver.
 float ring=floor(at.y/1.72);
 side+=(hash1(vec2(ring,3.))-.5)*.010+(soft(vec2(at.y*1.3,a*5.))-.5)*.014;
 vec3 c=texture2D(glass,vec2(side*.5+.5,${glass.image.height > 1 ? 'mix(.25,.75,late)' : '.5'})).rgb;
 c*=.94+.12*soft(vec2(a*16.,at.y*.35));
 if(at.y<${to.toFixed(1)}){
  vec4 t=texture2D(map,vec2(a/3.14159265+.5,(at.y-${from.toFixed(1)})/${(to - from).toFixed(1)}));
  // Even matt paint falls away toward the edges of the barrel.
  t.rgb*=mix(1.,.72,smoothstep(.55,1.,abs(side)));
  c=c*(1.-t.a)+t.rgb;
 }
 gl_FragColor=vec4(c,1.);
}`,
    }),
  )
  return o
}

// A long fairing standing off the barrel. Its cross-section is a box: `turn` round the hull,
// half as wide as `half_`, from radius `low` to `top`; the nose end tapers onto the barrel.
function fairing(u, turn, half_, low, top, y0, y1, tip, paint) {
  const a = (turn * Math.PI) / 180,
    out = [Math.sin(a), Math.cos(a)],
    side = [Math.cos(a), -Math.sin(a)],
    // The face that looks at the lens is the one on the near side.
    near = side[1] > 0 ? 1 : -1
  const P = (r, w, y) => [out[0] * r + side[0] * w * near, y, out[1] * r + side[1] * w * near]
  const pos = [],
    uv = [],
    face = []
  const quad = (list, kind) => {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      pos.push(...list[i][0])
      uv.push(...list[i][1])
      face.push(kind)
    }
  }
  // v: metres along the hull, and across the face from the barrel outward.
  quad(
    [
      [P(low, half_, y0), [y0, 0]],
      [P(low, half_, tip), [tip, 0]],
      [P(top, half_, y1), [y1, 1]],
      [P(top, half_, y0), [y0, 1]],
    ],
    0,
  )
  quad(
    [
      [P(top, half_, y0), [y0, 0]],
      [P(top, half_, y1), [y1, 0]],
      [P(top, -half_, y1), [y1, 1]],
      [P(top, -half_, y0), [y0, 1]],
    ],
    1,
  )
  quad(
    [
      [P(top, half_, y1), [y1, 0]],
      [P(low, half_, tip), [tip, 0]],
      [P(low, -half_, tip), [tip, 1]],
      [P(top, -half_, y1), [y1, 1]],
    ],
    1,
  )
  quad(
    [
      [P(low, half_, y0), [y0, 0]],
      [P(top, half_, y0), [y0, 0]],
      [P(top, -half_, y0), [y0, 1]],
      [P(low, -half_, y0), [y0, 1]],
    ],
    2,
  )
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('face', new T.Float32BufferAttribute(face, 1))
  return new T.Mesh(
    g,
    new T.ShaderMaterial({
      uniforms: u,
      side: T.DoubleSide,
      vertexShader:
        'attribute float face;varying float kind;varying vec2 v;void main(){v=uv;kind=face;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying float kind;varying vec2 v;uniform float late;
${noise2}
// Uneven frames under the skin: distance to the nearest, and a value for each.
vec2 frames(float y){float n=y/1.66,i=floor(n+.5),o=(hash1(vec2(i,7.))-.5)*.34;return vec2(abs(n-i-o)*1.66,hash1(vec2(i,2.)));}
void main(){
 float y=v.x,x=v.y;vec2 f=frames(y);
 vec3 c;
 ${paint}
 gl_FragColor=vec4(c,1.);
}`,
    }),
  )
}
const FLAT = (u, body, head = '') =>
  new T.ShaderMaterial({
    uniforms: u,
    side: T.DoubleSide,
    vertexShader: place,
    fragmentShader: `varying vec3 at;varying vec2 v;uniform float late;${head}
void main(){vec3 c;${body}gl_FragColor=vec4(c,1.);}`,
  })

// Thirteen lit throats; the fourth of the inner three stayed cold.
const RINGS = [
  ...[0.35, 2.45, 4.5].map((a, i) => [1.05, a, i === 2 ? 0 : 1]),
  ...Array.from({ length: 10 }, (_, i) => [2.72, (i / 10) * 6.2832 + 0.2, 1]),
]
function burning(u) {
  const g = new T.Group(),
    rnd = random(5)
  g.add(barrel(u, sheet(2048, 2048, 0, 48, scorched), mirrored(mirror.burn), 0, 48))
  // Upper fairing: dark panels between pale frames, later all of it in the sun.
  g.add(
    fairing(
      u,
      90,
      1.9,
      3.9,
      5.4,
      6.2,
      25.2,
      27.6,
      `if(kind<.5){
  float fine=soft(vec2(y*7.,x*2.)),wear=soft(vec2(y*1.1,x*3.+4.));
  vec3 a=mix(vec3(.275,.265,.262),vec3(.345,.330,.315),fine);
  a=mix(a,vec3(.86,.83,.75)*(.80+.3*f.y),smoothstep(.19,.10,f.x));
  a=mix(a,vec3(.48,.45,.40),smoothstep(.10,.0,x)*.7+smoothstep(.93,1.,x)*.8);
  vec3 b=mix(vec3(.71,.68,.60),vec3(.90,.87,.79),smoothstep(.25,.75,soft(vec2(y*2.3,x*.8))*.6+wear*.4));
  b=mix(b,vec3(.95,.92,.85),smoothstep(.14,.05,f.x)*.7*f.y);b*=.90+.16*fine;
  c=mix(a,b,late);
  c=mix(c,vec3(.56,.52,.45),smoothstep(7.2,5.9,y)*(1.-late)*.8);
 }else c=mix(vec3(.42,.40,.36),vec3(.70,.67,.60),late)*(.8+.3*soft(vec2(y*4.,x*2.)));`,
    ),
  )
  // Lower fairing: its near side catches the light only along the edge.
  g.add(
    fairing(
      u,
      -58,
      1.7,
      4.15,
      5.55,
      5.5,
      40,
      42,
      `float fine=soft(vec2(y*6.,x*3.));
 if(kind<.5){
  vec3 a=mix(vec3(.180,.180,.185),vec3(.40,.365,.315),smoothstep(.25,.75,x));
  a=mix(a,vec3(.62,.585,.505)*(.72+.4*fine),smoothstep(.80,.90,x));
  vec3 b=mix(vec3(.30,.29,.28),vec3(.40,.38,.34),smoothstep(.1,.6,x));
  b=mix(b,vec3(.80,.755,.66)*(.82+.24*fine),smoothstep(.84,.92,x));
  // Small dark clips sit just above the lit edge.
  b=mix(b,vec3(.17,.15,.12),smoothstep(.12,.06,f.x)*step(.70,x)*step(x,.86));
  c=mix(a,b,late);
  c=mix(c,vec3(.60,.565,.49)*(.85+.3*fine),smoothstep(8.6,8.2,y)*smoothstep(.05,.3,x));
 }else if(kind<1.5){
  vec3 a=mix(vec3(.225,.225,.235),vec3(.27,.262,.255),fine);
  a=mix(a,vec3(.36,.35,.35),smoothstep(.12,.05,f.x)*.7*f.y);
  float cut=step(.80,hash1(vec2(floor(y*7.),1.)))*step(abs(x-.45-.3*hash1(vec2(floor(y*7.),4.))),.10+.26*hash1(vec2(floor(y*7.),8.)));
  vec3 b=mix(vec3(.28,.27,.26),vec3(.345,.335,.32),fine)+cut*vec3(.34,.33,.30)*(.3+.7*fine);
  c=mix(a,b,late);
  c=mix(c,mix(vec3(.38,.36,.32),vec3(.50,.47,.41),fine),smoothstep(9.4,6.,y)*.7);
 }else c=vec3(.15,.145,.15);`,
    ),
  )
  // Bells round the rim, each a little different.
  for (let i = 0; i < 20; i++) {
    const a = ((i + 0.3 + rnd() * 0.4) / 20) * Math.PI * 2,
      r = 0.7 + rnd() * 0.12,
      m = new T.Mesh(
        new T.CylinderGeometry(r * 0.74, r, 1.5 + rnd() * 0.5, 14).translate(0, 0.62 + rnd() * 0.2, 0),
        FLAT(
          u,
          `float w=at.y*.5;c=mix(vec3(.10,.105,.135),vec3(.17,.165,.175),smoothstep(.3,1.,w)*(.5+.5*sin(v.x*37.)))*${(0.8 + rnd() * 0.45).toFixed(2)};c=mix(c,vec3(.17,.15,.23),.35*glow*smoothstep(.2,-.1,w));`,
          'uniform float glow;',
        ),
      )
    m.position.set(Math.sin(a) * 4.36, 0, Math.cos(a) * 4.36)
    g.add(m)
  }
  const spots = RINGS.map(
    ([r, a, on]) => new T.Vector4(Math.sin(a) * r, Math.cos(a) * r, on, 0.72 + rnd() * 0.42),
  )
  const face = new T.Mesh(
    new T.CircleGeometry(4.5, 48).rotateX(Math.PI / 2),
    FLAT(
      { ...u, spots: { value: spots } },
      `vec2 p=at.xz;float r=length(p);
 float n=soft(p*2.1+3.)*.6+soft(p*5.7)*.4;
 c=mix(vec3(.085,.095,.13),vec3(.155,.14,.185),n);
 c=mix(c,vec3(.20,.165,.27),glow*smoothstep(3.6,1.,r)*.3);
 for(int i=0;i<13;i++){
  // The throats lie deep, so their openings look rounder than the plate they sit in.
  vec2 o=p-spots[i].xy*vec2(1.,1.18);o.y*=.80;
  float d=length(o),on=spots[i].z*spots[i].w*(float(i)<lit?1.:.0);
  float disc=smoothstep(.76,.64,d);
  vec3 cold=mix(vec3(.12,.11,.14),vec3(.23,.21,.22),smoothstep(.45,.68,d));
  vec3 hot=mix(vec3(.845,.775,.60),vec3(.70,.61,.44),smoothstep(.25,.75,length(o+vec2(.16,.10))));
  c=mix(c,mix(cold,hot*(.62+.38*on),smoothstep(0.,.4,on)*heat),disc);
 }`,
      `uniform float glow,lit,heat;uniform vec4 spots[13];${noise2}`,
    ),
  )
  face.position.y = -0.12
  g.add(face)
  return g
}
function falling(u) {
  // Here the nose points right, so what was up on the barrel is now down.
  const g = new T.Group(),
    rnd = random(63)
  g.add(barrel(u, sheet(2048, 2048, 0, LONG, dim), mirrored(mirror.fall), 0, LONG))
  // Two flat covers over the pipes, no more than an outline against the dark.
  const cover = `float e=min(min(v.y,1.-v.y)*1.3,min(abs(y-lim.x),abs(lim.y-y))*.35);
 c=mix(vec3(.128,.138,.200),vec3(.150,.158,.215),soft(vec2(y*.4,x*2.)));c=mix(c,vec3(.225,.230,.290),smoothstep(.14,.04,e)*(kind<.5?1.:.3));if(kind>1.5)c=vec3(.115,.125,.185);`
  g.add(
    fairing(u, 88, 1.1, 4.5, 5.6, 8.4, 34, 35.4, cover.replaceAll('lim.x', '8.4').replaceAll('lim.y', '34.')),
  )
  g.add(
    fairing(
      u,
      -26,
      1.1,
      4.4,
      5.1,
      3.6,
      25.4,
      26,
      cover.replaceAll('lim.x', '3.6').replaceAll('lim.y', '25.4'),
    ),
  )
  for (let i = 0; i < 20; i++) {
    const a = ((i + 0.35 + rnd() * 0.3) / 20) * Math.PI * 2,
      r = 0.68 + rnd() * 0.1,
      m = new T.Mesh(
        new T.CylinderGeometry(r * 0.8, r, 1.8, 14).translate(0, 0.7, 0),
        FLAT(
          u,
          `c=mix(vec3(.082,.090,.130),vec3(.100,.105,.142),.5+.5*sin(v.x*9.))*${(0.92 + rnd() * 0.2).toFixed(2)};`,
        ),
      )
    m.position.set(Math.sin(a) * 4.32, 0, Math.cos(a) * 4.32)
    g.add(m)
  }
  const face = new T.Mesh(
    new T.CircleGeometry(4.6, 48).rotateX(Math.PI / 2),
    FLAT(
      u,
      `vec2 p=at.xz;float r=length(p),a=atan(p.x,p.y);
 c=vec3(.074,.082,.118);
 // Unlit bells in three rings, hardly there, and a few pipes that catch the light.
 float cell=length(vec2((fract(a*1.5915+.5)-.5)*r*.62,r-2.5));
 c+=vec3(.014,.014,.016)*smoothstep(.62,.45,cell);
 float bit=step(.93,hash1(floor(p*vec2(3.1,5.3)+20.)))*smoothstep(.35,.0,abs(fract(p.x*3.1)-.5))*smoothstep(.5,.1,abs(fract(p.y*5.3)-.5));
 c+=vec3(.15,.14,.14)*bit*smoothstep(4.2,3.6,r)*.6;`,
      noise2,
    ),
  )
  face.position.y = -0.1
  g.add(face)
  // Grid fins at the far end: thin bent wires round a barely darker blade.
  const wire = FLAT(u, 'c=vec3(.215,.225,.285);'),
    blade = new T.ShaderMaterial({
      transparent: true,
      side: T.DoubleSide,
      vertexShader: place,
      fragmentShader: 'void main(){gl_FragColor=vec4(.085,.095,.150,.42);}',
    })
  for (const [line, fill] of [
    [
      [
        [2.6, 6.4],
        [1.7, 7.5],
        [-0.3, 7.9],
      ],
      [
        [3.4, 3.1],
        [2.6, 6.4],
        [1.7, 7.5],
        [-0.3, 7.9],
        [-1.4, 4.3],
      ],
    ],
    [
      [
        [-4.5, 1],
        [-5.4, 2],
        [-7.5, 2.2],
      ],
      [
        [-4.4, -1.4],
        [-4.5, 1],
        [-5.4, 2],
        [-7.5, 2.2],
        [-7.4, -0.8],
      ],
    ],
  ]) {
    for (let i = 0; i < line.length - 1; i++) {
      const a = new T.Vector3(line[i][0], 63, line[i][1]),
        b = new T.Vector3(line[i + 1][0], 63, line[i + 1][1]),
        d = b.clone().sub(a)
      const m = new T.Mesh(new T.CylinderGeometry(0.055, 0.055, d.length(), 5), wire)
      m.position.copy(a).addScaledVector(d, 0.5)
      m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize())
      g.add(m)
    }
    const shape = new T.Shape(fill.map(([x, z]) => new T.Vector2(x, z)))
    const m = new T.Mesh(new T.ShapeGeometry(shape).rotateX(Math.PI / 2), blade)
    m.position.y = 62.9
    g.add(m)
  }
  return g
}

// Everything that leaves the engines, in picture pixels along the axis (t) and across it (q).
// green: the steady burn; ball: the relight's one cloud of fire and its smoke; thin: three jets.
const fire = `varying vec2 at;uniform vec2 view,from,way;uniform float size,now,green,thin,power;uniform vec4 ball;uniform float smoke,shed;uniform vec4 tone;
${smoothNoise}
${develop}
float fold(vec3 p){return grad(p)+.5*grad(p*2.03+7.)+.25*grad(p*4.1+3.);}
void lay(inout vec4 o,vec3 c,float a){a=clamp(a,0.,1.);o=vec4(c*a+o.rgb*(1.-a),a+o.a*(1.-a));}
void main(){
 vec2 uv=gl_FragCoord.xy/view;uv.x=(uv.x-.5)*min(1.,view.x/view.y*.5625)+.5;
 vec2 p=(gl_FragCoord.xy-view*.5)*720./view.y;p=vec2(p.x+640.,360.-p.y)-from;
 float t=dot(p,way)/size,q=dot(p,vec2(way.y,-way.x))/size;
 vec4 o=vec4(0.);
 if(t<-6.)discard;
 float start=smoothstep(-4.,10.,t);
 if(green>.003){
  float torn=smoothstep(140.,640.,t),run=t-now*820.;
  // Slow swells carry finer ones; both are drawn out along the stream near the engines.
  vec2 w=vec2(run,q);
  float a1=grad(vec3(w*vec2(.0042,.0105),now*1.0)),a2=grad(vec3(w*vec2(.0085,.026)+a1*.45,now*1.9+4.)),a3=grad(vec3(w*vec2(.018,.054)+a2*.5,now*3.3+9.)),a4=grad(vec3(w*vec2(.040,.105)+a3*.4,now*5.));
  float bend=q-14.+.050*t-(a1*34.+a2*12.)*torn;
  float half_=4.+36.*smoothstep(10.,240.,t)+.080*max(0.,t-240.);
  float m=a1*.50+a2*.58+a3*.34+a4*.16;
  float edge=1.-abs(bend)/half_;
  float core=smoothstep(-.62,.95,edge+m*mix(.55,1.05,torn))*smoothstep(2.3,1.3,abs(bend)/half_)*mix(.93,.90,torn);
  // The wind curls loose wisps off the upper side.
  vec2 u=vec2(t*.92+q*.75-now*640.,q-t*.30)+vec2(a1,a2)*46.;
  float th=grad(vec3(u*vec2(.0105,.0125),now*1.5+2.))+.55*grad(vec3(u*vec2(.024,.029)+a2*.6,now*2.4))+.28*grad(vec3(u*vec2(.055,.062),now*3.6));
  float loft=smoothstep(-.05,.62,th)*smoothstep(-.1,.7,bend/half_)*smoothstep(half_+15.+100.*torn,half_*.6,bend+a2*40.)*torn;
  float veil=smoothstep(1.15,.25,abs(q-4.+.03*t)/(88.+.035*t)+a2*.26)*(.66+.40*a1+.30*a3)*smoothstep(740.,300.,t+q*.9);
  vec3 lilac=mix(vec3(.535,.500,.545),vec3(.610,.575,.645),clamp(.5+a2,0.,1.));
  vec3 cream=mix(vec3(.805,.800,.705),vec3(.745,.825,.685),smoothstep(-.12,.45,a1*.8+a2*.6)*.7);
  cream=mix(cream,vec3(.860,.900,.835),smoothstep(420.,800.,t)*(.70+.6*a2));
  cream=mix(cream,vec3(.74,.84,.66),smoothstep(170.,40.,t)*.7);
  cream=mix(cream,tone.rgb,tone.a*(1.-.35*smoothstep(-.2,.4,a2)));
  cream*=1.+.12*a3+.10*a2;
  float begin=smoothstep(26.,52.,t+abs(q)*.2);
  lay(o,lilac,veil*smoothstep(20.,70.,t+abs(q)*.55)*green);
  lay(o,mix(vec3(.60,.65,.59),cream,.55),loft*.70*green);
  lay(o,cream,core*begin*green);
 }
 if(thin>.003){
  float run=t-now*1050.,wide=15.+.035*t;
  float a1=grad(vec3(run*.0045,q*.012,now*1.4)),a2=grad(vec3(run*.012,q*.030,now*2.6)),a3=grad(vec3(run*.027,q*.060,now*4.));
  float bend=q-a1*24.*smoothstep(80.,600.,t);
  // Three jets side by side melt into one within a few lengths of the skirt.
  float apart=smoothstep(190.,20.,t),lane=abs(abs(abs(bend)-5.5)-5.5);
  float body=smoothstep(1.35,-.10,abs(bend)/wide+a2*.45+a3*.28)*mix(1.,smoothstep(5.,.5,lane+a3*2.),apart*.55);
  float veil=smoothstep(3.4,.2,abs(bend)/wide+a2*.9)*.26;
  // Shock cells near the engines, fading as the stream slows.
  float beat=1.+.16*cos(t*.118+a2)*smoothstep(420.,60.,t);
  float a=(body*.66*beat*(.80+.65*a2+.4*a3)+veil)*start*mix(1.,.42,smoothstep(120.,800.,t));
  lay(o,mix(mix(vec3(.690,.680,.810),vec3(.780,.745,.830),smoothstep(100.,600.,t)),vec3(.905,.895,.955),body*smoothstep(330.,0.,t)*(.6+a2)),a*thin);
 }
 if(ball.w>.003){
  // The cloud is one parcel of gas, so its eddies ride along with it.
  vec2 w=vec2(t-ball.x,q);
  float z=now*1.5;
  float a1=grad(vec3(w*.0095,z)),a2=grad(vec3(w*.0195+a1*.45,z*1.5+3.)),a3=grad(vec3(w*.041+a2*.45,z*2.2+8.)),a4=grad(vec3(w*.088+a3*.3,z*3.));
  float l1=grad(vec3((w+vec2(-7.,13.))*.0195+a1*.45,z*1.5+3.)),l2=grad(vec3((w+vec2(-4.,7.))*.041+a2*.45,z*2.2+8.));
  float m=a1*.9+a2*.66+a3*.28+a4*.10,up=(l1-a2)*1.0+(l2-a3)*.5;
  // Violet smoke goes ahead of the fire and spreads.
  float s=t-ball.x-ball.y*.2;
  float wide=74.+.085*max(0.,s)+22.*smoothstep(0.,200.,s);
  float sm=1.-abs(q+10.+.05*max(0.,s))/wide+m*.85;
  float sa=smoothstep(-.12,.70,sm)*smoothstep(-.35,.5,s/ball.y)*smoothstep(1.,.75,(s-m*60.)/max(1.,smoke));
  lay(o,mix(vec3(.500,.475,.535),vec3(.725,.685,.725),clamp(.52+m*.5-up*.75,0.,1.)),sa*.90*ball.w);
  // Two lobes on a broad stem that still reaches back to the engines.
  vec2 k=vec2(w.x/ball.y,q/ball.z);
  float d=1.-length(k*vec2(1.,1.18));
  d=max(d,.72-length((k-vec2(-.38,.52))*vec2(1.9,1.55)));
  d=max(d,.72-length((k-vec2(-.10,-.52))*vec2(1.5,1.65)));
  float stem=1.-abs(q)/(64.+.05*t),back=smoothstep(ball.x+60.,ball.x-60.,t);
  float body=d+m*.55;
  float fa=max(smoothstep(-.14,.55,body),smoothstep(-.12,.75,stem+m*.55)*back*(.70+.5*a2)*smoothstep(2.4,1.6,abs(q)/64.));
  float heat=clamp(.42+max(d*.62,stem*back*.42*smoothstep(-20.,120.,t))+m*.42-up*.8-.18*k.x,0.,1.);
  vec3 c=mix(vec3(.760,.615,.500),vec3(.880,.725,.520),smoothstep(.05,.40,heat));
  c=mix(c,vec3(.940,.860,.670),smoothstep(.36,.80,heat));
  c=mix(c,vec3(.965,.915,.775),smoothstep(.80,1.,heat));
  // Its front cools into the smoke.
  float cool=smoothstep(.30,1.05,k.x+m*.5);
  lay(o,mix(c,vec3(.70,.615,.62),cool*.8),fa*(1.-cool*.75)*smoothstep(shed-20.,shed+20.+.25*max(0.,shed),t+a2*26.+a1*.3*shed)*ball.w);
 }
 o.a*=power;o.rgb*=power;
 if(o.a<.004)discard;
 o.rgb/=o.a;
 // The film's curve lifts thin veils; thin them out again first.
 float a=pow(o.a,1.25);
 gl_FragColor=vec4(develop(o.rgb,uv)*a,a);
}`

// How far the two mirrors have changed over, haze over the hull, and softness in pixels.
const airs = table(
  '367.8 0 .52 1.5|370 0 .24 1.3|372 0 .06 1.2|381.1 0 .02 1.2|381.2 0 .10 1.5|383 0 .06 1.5|386 0 .04 1.5|387 .45 .04 1.4|388 1 .03 1.3|396 1 .05 1.3',
)
// The relight: how far along the axis its middle is, half length, half width, strength; smoke.
const cloud = table(
  '387.62 20 24 26 0 40|387.7 50 44 40 .9 70|387.8 110 96 66 1 200|388 282 202 100 1 800|388.25 430 240 112 1 1000|388.5 610 290 122 .85 1200|388.8 830 330 130 .4 1400|389.1 1040 360 136 0 1600',
)
const green = table('382.4 0|382.55 .8|382.8 1|387.65 1|388 0|396 0')
// Where the last of the fire has left the engines, and the stream's colour before it turns green.
const shed = table('387.6 32|388.15 32|388.35 170|388.7 560|389.1 1020')
const tone = table(
  '382.4 .84 .66 .66 1|382.9 .88 .73 .71 1|383.7 .94 .87 .74 1|384.6 .92 .90 .79 .75|385.6 .85 .87 .74 .25|386 .82 .85 .72 0|386.6 .82 .82 .78 .2|387.3 .80 .77 .82 .75|396 .8 .77 .82 .75',
)
const thin = table('387.9 0|388.3 .5|388.8 1|396 1')

const FLIP = new T.Matrix4().makeScale(-1, 1, 1)
export function fallView(root, renderer, view) {
  const stage = new T.Scene(),
    u = {
      late: { value: 0 },
      glow: { value: 0 },
      lit: { value: 13 },
      heat: { value: 1 },
    }
  const burn = burning(u),
    fall = falling(u)
  stage.add(burn, fall)
  stage.matrixWorldAutoUpdate = true
  const rt = new T.WebGLRenderTarget(1280, HIGH, { samples: 4 })
  const shared = exposure()
  const over = {
    ...shared,
    picture: { value: rt.texture },
    texel: { value: new T.Vector2() },
    air: { value: new T.Vector3() },
    view,
    now: { value: 0 },
    mottle: { value: 0 },
  }
  const screen = 'varying vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,.99999,1.);}'
  const quad = (uniforms, fragmentShader, order) => {
    const o = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms,
        transparent: true,
        premultipliedAlpha: true,
        depthTest: false,
        depthWrite: false,
        vertexShader: screen,
        fragmentShader,
      }),
    )
    o.frustumCulled = false
    o.renderOrder = order
    o.visible = false
    root.add(o)
    return o
  }
  // The hull's picture, a little out of focus. Haze lets the sky through it.
  const hull = quad(
    over,
    `varying vec2 at;uniform sampler2D picture;uniform vec2 texel,view;uniform vec3 air;uniform float mottle;
${noise2}
${develop}
void main(){
 vec2 uv=gl_FragCoord.xy/view;uv.x=(uv.x-.5)*min(1.,view.x/view.y*.5625)+.5;
 vec4 c=texture2D(picture,at)*.24;vec2 e=texel*air.z;
 for(int i=0;i<4;i++){
  vec2 d=vec2(i<2?1.:-1.,i%2==0?1.:-1.);
  c+=texture2D(picture,at+e*d*.75)*.12+texture2D(picture,at+e*(i%2==0?vec2(d.x,0.):vec2(0.,d.x))*1.7)*.07;
 }
 c*=vec4(vec3(1.),1.-air.y);c.rgb*=1.-air.y;
 vec4 o=vec4(develop(c.rgb/max(c.a,.001),uv)*c.a,c.a);
 if(mottle>0.&&o.a<.99){
  // Old smoke gives the sky broad, faint patches of grey-green and grey-violet.
  vec2 p=uv*vec2(1.78,1.);
  float n=soft(p*2.3+1.7)*.6+soft(p*5.1+8.)*.28+soft(p*11.)*.12,g=soft(p*1.7+13.);
  float a=mottle*smoothstep(.40,.78,n)*(1.-o.a);
  o+=vec4(develop(mix(vec3(.470,.450,.450),vec3(.400,.415,.475),g),uv)*a,a);
 }
 if(o.a<.002)discard;
 gl_FragColor=o;
}`,
    20,
  )
  const plume = {
    ...shared,
    view,
    from: { value: new T.Vector2() },
    way: { value: new T.Vector2() },
    size: { value: 1 },
    now: over.now,
    green: { value: 0 },
    thin: { value: 0 },
    power: { value: 1 },
    ball: { value: new T.Vector4() },
    smoke: { value: 0 },
    shed: { value: 0 },
    tone: { value: new T.Vector4() },
  }
  const jet = quad(plume, fire, 58)
  // Ready before the first cut to them.
  later(() => {
    const before = renderer.getRenderTarget()
    renderer.setRenderTarget(rt)
    for (const o of [stage, hull, jet]) renderer.compile(o, new T.Camera(), o === stage ? stage : root)
    renderer.setRenderTarget(before)
  })
  const kept = new T.Color()
  const update = (s, cam, booster) => {
    const keys = s.cast?.keys,
      on = keys === 'fallTele' || keys === 'burnTele'
    hull.visible = on
    jet.visible = false
    if (!on) return
    const v = s.v,
      hot = keys === 'burnTele'
    booster.p.visible = false
    shared.set(s)
    const [late, haze, soft] = read(airs, v)
    u.late.value = late
    over.air.value.set(late, haze, soft)
    over.now.value = v
    over.mottle.value = hot ? 0.3 * smooth(383.4, 385, v) : 0
    burn.visible = hot
    fall.visible = !hot
    const now = hot ? burn : fall
    booster.p.updateWorldMatrix(true, false)
    now.matrixAutoUpdate = false
    now.matrix.copy(booster.p.matrixWorld)
    if (!hot) now.matrix.multiply(FLIP)
    now.matrixWorldNeedsUpdate = true
    // Thirteen light for the start of the landing burn, then three carry the booster on.
    u.lit.value = v < 382.5 ? 0 : v < 388.7 ? 13 : 3
    u.heat.value = v < 388.7 ? 1 - 0.78 * smooth(387.45, 387.75, v) : 0.22 + 0.68 * smooth(388.7, 388.9, v)
    u.glow.value = hot ? smooth(382.5, 383, v) : 0
    const wide = Math.max(2, Math.round((HIGH * view.value.x) / view.value.y))
    if (rt.width !== wide) rt.setSize(wide, HIGH)
    over.texel.value.set(1 / wide, 1 / HIGH)
    const target = renderer.getRenderTarget(),
      alpha = renderer.getClearAlpha()
    renderer.getClearColor(kept)
    renderer.setRenderTarget(rt)
    renderer.setClearColor(0x000000, 0)
    renderer.clear()
    const shadows = renderer.shadowMap.autoUpdate
    renderer.shadowMap.autoUpdate = false
    renderer.render(stage, cam)
    renderer.shadowMap.autoUpdate = shadows
    renderer.setRenderTarget(target)
    renderer.setClearColor(kept, alpha)
    if (!hot || v < 382.4) return
    const [x, y, angle, tail, scale] = read(burnTele, v),
      a = (angle * Math.PI) / 180
    plume.from.value.set(x, y)
    plume.way.value.set(-Math.cos(a), Math.sin(a))
    plume.size.value = (scale / 19.5) * (0.93 + 0.07 * Math.cos((tail * Math.PI) / 180))
    plume.green.value = read(green, v)[0]
    plume.thin.value = read(thin, v)[0]
    const [bx, bl, bw, bk, bs] = read(cloud, v)
    plume.ball.value.set(bx, bl, bw, v > 387.62 && v < 389.1 ? bk : 0)
    plume.smoke.value = bs
    plume.shed.value = read(shed, v)[0]
    plume.tone.value.fromArray(read(tone, v))
    jet.visible = true
  }
  update.stage = stage
  return update
}
