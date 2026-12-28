import { lean } from './lean'
import * as T from 'three'
import { smoothNoise } from './column'
import { develop, exposure } from './hullview'
import { table } from './broadcast'
import { read } from './shots'
import { smooth } from './mission'
import { later, warm } from './later'

// The small fair-weather clouds behind the ship's return. Each kind is a real little volume,
// built from a few lobes on a soft flat base and lit through its own depth. It is rendered once
// into a sheet; after that a cloud in the picture costs no more than a card.
const COLS = 4,
  ROWS = 3,
  WIDE = lean ? 320 : 640,
  HIGH = lean ? 200 : 400
const ALOFT = [0.25, 0.85, 0.5],
  BEHIND = [-0.42, 0.8, -0.28]
// A kind: base height, how torn, density, seed, sun; then lobes of x, y, half width, half height.
// A sheet cell reaches from -1 to 1 across and from -.625 to .625 upward.
const kinds = {
  heap: [
    -0.4,
    0.9,
    1,
    1,
    ALOFT,
    [-0.42, 0.04, 0.2, 0.19],
    [-0.16, 0.06, 0.2, 0.21],
    [-0.7, -0.17, 0.22, 0.12],
    [0.14, -0.03, 0.22, 0.19],
    [0.36, -0.06, 0.18, 0.17],
    [-0.2, -0.16, 0.5, 0.15],
    [0.66, 0.06, 0.17, 0.17],
    [0.54, -0.04, 0.14, 0.12],
  ],
  wedge: [
    -0.44,
    0.75,
    1,
    2,
    ALOFT,
    [0.08, 0.04, 0.3, 0.24],
    [-0.2, -0.1, 0.32, 0.2],
    [-0.5, -0.26, 0.28, 0.15],
    [0.34, -0.06, 0.28, 0.17],
    [0.68, -0.14, 0.18, 0.13],
    [0.0, -0.2, 0.44, 0.18],
    [0.0, 0.34, 0.2, 0.1],
    [0.42, 0.47, 0.26, 0.1],
  ],
  tail: [
    -0.34,
    0.9,
    1.05,
    3,
    ALOFT,
    [-0.44, 0.08, 0.36, 0.28],
    [-0.1, -0.02, 0.3, 0.24],
    [0.2, -0.12, 0.28, 0.14],
    [0.46, 0.0, 0.22, 0.08],
    [0.68, 0.1, 0.2, 0.05],
    [-0.62, 0.36, 0.12, 0.1],
  ],
  lean: [
    -0.6,
    0.9,
    1,
    4,
    ALOFT,
    [0.52, 0.3, 0.24, 0.2],
    [0.34, 0.14, 0.26, 0.21],
    [0.62, 0.14, 0.18, 0.18],
    [0.46, -0.02, 0.24, 0.14],
    [0.0, -0.14, 0.24, 0.13],
    [-0.34, -0.26, 0.26, 0.1],
    [-0.58, -0.14, 0.14, 0.15],
    [0.16, -0.02, 0.22, 0.16],
  ],
  bank: [
    -0.44,
    0.6,
    1.15,
    5,
    ALOFT,
    [-0.02, 0.06, 0.32, 0.3],
    [0.32, 0.12, 0.34, 0.32],
    [-0.32, -0.1, 0.3, 0.24],
    [-0.6, -0.28, 0.24, 0.14],
    [0.62, 0.06, 0.26, 0.26],
    [0.1, -0.16, 0.6, 0.2],
  ],
  puff: [
    -0.55,
    0.8,
    0.95,
    6,
    ALOFT,
    [0.06, 0.02, 0.34, 0.28],
    [-0.26, -0.12, 0.3, 0.2],
    [0.3, -0.12, 0.28, 0.2],
  ],
  rag: [
    -0.5,
    1.5,
    0.62,
    7,
    ALOFT,
    [-0.24, 0.16, 0.3, 0.22],
    [0.2, 0.02, 0.34, 0.24],
    [-0.1, -0.22, 0.3, 0.16],
    [0.46, -0.2, 0.22, 0.14],
    [-0.5, 0.0, 0.2, 0.13],
  ],
  pair: [
    -0.26,
    0.75,
    0.95,
    8,
    ALOFT,
    [-0.3, 0.06, 0.24, 0.28],
    [-0.56, -0.12, 0.26, 0.15],
    [0.08, -0.1, 0.26, 0.17],
    [0.42, -0.07, 0.26, 0.18],
    [0.7, -0.14, 0.18, 0.12],
    [0.0, -0.18, 0.66, 0.09],
  ],
  cap: [
    -0.16,
    0.5,
    0.85,
    9,
    BEHIND,
    [0.02, -0.04, 0.4, 0.22],
    [-0.34, -0.09, 0.32, 0.14],
    [0.4, -0.08, 0.32, 0.15],
    [-0.66, -0.12, 0.22, 0.07],
    [0.72, -0.12, 0.2, 0.08],
  ],
  slope: [
    -0.56,
    0.9,
    0.85,
    10,
    BEHIND,
    [0.52, 0.3, 0.3, 0.2],
    [0.24, 0.14, 0.32, 0.2],
    [-0.06, -0.06, 0.28, 0.17],
    [-0.32, -0.2, 0.28, 0.16],
    [-0.62, -0.36, 0.28, 0.12],
    [0.74, 0.42, 0.2, 0.14],
  ],
  scrap: [
    -0.6,
    1,
    0.8,
    11,
    BEHIND,
    [-0.12, -0.08, 0.36, 0.26],
    [0.2, 0.1, 0.32, 0.27],
    [0.4, 0.24, 0.22, 0.17],
    [-0.42, -0.24, 0.26, 0.13],
  ],
  veil: [
    -0.5,
    1.9,
    0.3,
    12,
    ALOFT,
    [-0.3, -0.12, 0.44, 0.16],
    [0.14, 0.04, 0.46, 0.17],
    [0.5, 0.16, 0.34, 0.12],
  ],
}
const names = Object.keys(kinds)
const LOBES = 8
const bake = `precision highp float;precision highp sampler3D;
varying vec2 at;uniform vec4 lobe[${LOBES}],nature;uniform vec3 sun;
${smoothNoise}
float mass(vec3 p){
 // Lobes add up, so neighbours flow into one body instead of standing side by side.
 float d=0.;
 for(int i=0;i<${LOBES};i++){
  vec4 b=lobe[i];
  if(b.z<.01)continue;
  vec3 q=(p-vec3(b.xy,(fract(float(i)*.618)-.5)*.14))/vec3(b.zw,b.w*1.3);
  d+=exp(-1.25*dot(q,q));
 }
 return min(d,1.25)-.42;
}
float density(vec3 p,bool fine){
 vec3 w=p+nature.w*vec3(3.7,1.9,5.3);
 vec3 sway=vec3(grad(w*2.3),grad(w*2.3+9.),0.);
 float d=mass(p+sway*vec3(.16,.10,0.)*(.6+.4*nature.y)),whole=d;
 if(d<-.36)return 0.;
 // Round heads: folded noise swells outward and creases inward.
 float n=(.40-abs(grad(w*4.6+sway*.6))*2.)*.40+(.40-abs(grad(w*9.7+7.))*2.)*.24;
 if(fine)n+=grad(w*19.)*.20+grad(w*41.)*.13;
 // The rim is torn by the wind, more so on thin clouds.
 vec3 t=w+sway*.10;
 float torn=grad(t*vec3(3.1,5.4,4.)+11.)*.8+grad(t*vec3(7.,12.,8.)+5.)*.55+(fine?grad(t*vec3(15.,26.,16.))*.35:0.);
 float rim=smoothstep(.62,-.15,d);
 d=d*.8+n*mix(1.25,1.0,rim)+torn*.95*nature.y*rim;
 float low=nature.x+sway.x*.10;
 d-=.55*smoothstep(-.10,-.34,whole);
 d*=smoothstep(low-.16,low+.24,p.y);
 d=max(0.,d);
 return d*d/(d*d+.22)*1.3*nature.z;
}
void main(){
 vec2 q=(at-.5)*vec2(2.,1.25);
 vec4 sum=vec4(0.);float clear=1.;
 const float N=44.;
 float dz=1.1/N;
 for(float i=0.;i<N;i++){
  vec3 p=vec3(q,.55-(i+.5)*dz);
  float d=density(p,true);
  if(d<.004)continue;
  float depth=0.,step_=.035;vec3 l=p;
  for(int j=0;j<6;j++){l+=sun*step_;depth+=density(l,j<2)*step_;step_*=1.45;}
  float up=smoothstep(nature.x-.02,nature.x+.52,p.y);
  // Direct sun, sun scattered many times inside, and the sky from above.
  float light=.56*exp(-depth*13.)+.26*exp(-depth*3.5)+.18*up;
  float a=1.-exp(-d*dz*4.6);
  sum+=clear*a*vec4(light,up,0.,1.);
  clear*=1.-a;
  if(clear<.01)break;
 }
 // Nothing may touch the edge of its cell.
 vec2 rim=smoothstep(vec2(0.),vec2(.05,.07),at)*smoothstep(vec2(0.),vec2(.05,.07),1.-at);
 gl_FragColor=sum*rim.x*rim.y;
}`

function sheet(renderer) {
  const target = new T.WebGLRenderTarget(COLS * WIDE, ROWS * HIGH, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
    anisotropy: 4,
  })
  const lobe = Array.from({ length: LOBES }, () => new T.Vector4()),
    nature = new T.Vector4(),
    sun = new T.Vector3()
  const material = new T.ShaderMaterial({
    uniforms: { lobe: { value: lobe }, nature: { value: nature }, sun: { value: sun } },
    vertexShader: 'varying vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: bake,
    depthTest: false,
    depthWrite: false,
    blending: T.NoBlending,
  })
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), material),
    stage = new T.Scene(),
    eye = new T.Camera()
  quad.frustumCulled = false
  stage.add(quad)
  const auto = renderer.autoClear,
    held = renderer.getRenderTarget()
  renderer.autoClear = false
  names.forEach((name, i) => {
    const [base, torn, thick, seed, beam, ...lobes] = kinds[name]
    lobe.forEach((o, j) => o.set(...(lobes[j] ?? [0, 0, 0, 0])))
    nature.set(base, torn, thick, seed)
    sun.set(...beam).normalize()
    const x = (i % COLS) * WIDE,
      y = Math.floor(i / COLS) * HIGH
    target.viewport.set(x, y, WIDE, HIGH)
    target.scissor.set(x, y, WIDE, HIGH)
    target.scissorTest = true
    // The small mip levels only need to be right once, after the last cell.
    target.texture.generateMipmaps = i === names.length - 1
    renderer.setRenderTarget(target)
    renderer.render(stage, eye)
  })
  renderer.setRenderTarget(held)
  renderer.autoClear = auto
  quad.geometry.dispose()
  material.dispose()
  return target.texture
}

// A cloud: kind, middle, half width of its cell, turn in degrees (up to the right), strength,
// sunlit and shaded colour as seen, then drift per second. Negative widths face the other way.
const PALE = [
    [208, 214, 224],
    [170, 188, 212],
  ],
  SOFT = [
    [214, 214, 208],
    [172, 186, 198],
  ],
  WHITE = [
    [251, 252, 251],
    [210, 224, 228],
  ],
  CREAM = [
    [182, 186, 180],
    [138, 157, 163],
  ],
  NOON = [
    [213, 212, 217],
    [164, 177, 200],
  ],
  FAR = [
    [196, 198, 207],
    [160, 174, 196],
  ],
  GLARE = [
    [224, 222, 220],
    [168, 180, 200],
  ],
  DIM = [
    [212, 216, 221],
    [178, 189, 203],
  ],
  FAIR = [
    [214, 219, 228],
    [168, 184, 207],
  ]
const views = {
  // Places as at 557 s; the lens follows the ship, so they slide by `pan`.
  flip: {
    at: 557,
    move: table(
      '538.8 -232 312|540 -213 313|543 -175 316|545 -152 304|548 -109 262|551 -64 208|554 -31 102|557 0 0|561.9 17 -10',
    ),
    clouds: [
      ['veil', 1046, 314, 58, -22, 0.95, PALE],
      ['veil', 1106, 296, 78, -8, 0.5, PALE],
      ['veil', 1118, 336, 62, -46, 0.34, PALE],
      ['heap', 282, 546, 98, 4, 0.55, PALE],
      ['veil', 246, 572, 100, 6, 0.72, PALE],
      ['veil', 352, 551, 34, 0, 0.4, PALE],
      ['rag', 355, 606, 48, 0, 0.45, PALE],
      ['puff', 478, 622, 72, 0, 0.95, SOFT],
      ['veil', 78, 597, 52, 0, 0.14, PALE],
    ],
  },
  ground: {
    at: 565,
    clouds: [
      ['tail', 30, 362, 124, 0, 1, WHITE, 14.2, -0.8],
      ['heap', 147, 470, 164, 0, 1, WHITE, 11.3, 0],
      ['rag', 520, 386, 65, -28, 0.75, WHITE, 12, 0],
      ['rag', 412, 440, 27, 0, 0.6, WHITE, 12.6, -0.4],
      ['veil', 990, 341, 90, 10, 0.55, CREAM, 13, -1],
      ['lean', 1186, 404, 132, 0, 0.94, CREAM, 7, 0.8],
      ['bank', 1198, 503, 149, 14, 1, CREAM, 8, 0.6],
      ['rag', 992, 477, 27, 0, 0.35, CREAM, 11.5, 0],
      ['tail', -60, 490, 63, 0, 0.8, WHITE, 11, 0],
    ],
  },
  flats: {
    at: 578,
    clouds: [
      ['wedge', 755, 70, 182, 9, 1.12, NOON, 23.4, 0.1],
      ['puff', 738, 214, 50, 0, 0.88, FAIR, 20.4, 0.3],
      ['bank', 862, 236, 89, 0, 0.77, FAIR, 19.8, 0],
      ['veil', 930, 218, 91, 14, 0.54, FAIR, 19.8, 0],
      ['pair', 1024, 232, 105, 0, 0.77, FAIR, 21.6, 0],
      ['bank', 1088, 163, 57, 0, 0.88, FAIR, 22, 0.2],
      ['rag', 1128, 150, 46, 18, 0.77, FAIR, 22, 0.2],
      ['bank', 1244, 160, 84, 0, 0.77, FAIR, 22, 0.2],
      ['cap', 512, 250, 59, 0, 0.71, FAIR, 19.4, 0],
      ['puff', 570, 236, 43, 0, 0.68, FAIR, 19.4, 0],
      ['bank', 604, 254, 62, 0, 0.59, FAIR, 19.4, 0],
      ['pair', 316, 262, 80, 0, 0.59, FAIR, 19, 0],
      ['rag', 290, 244, 26, 0, 0.65, FAIR, 19, 0],
      ['veil', -60, 268, 70, 4, 0.65, FAIR, 19, 0],
      ['rag', 1175, 212, 30, -12, 0.59, FAIR, 21, 0],
    ],
  },
  split: {
    at: 600,
    clouds: [
      ['cap', 300, 60, 150, 0, 0.35, DIM, 2, 0],
      ['scrap', 900, 74, 120, 0, 0.4, DIM, 2.4, 0],
      ['cap', 1130, 118, 110, 0, 0.3, DIM, 2.4, 0],
    ],
  },
  // Places as at 607 s; here the whole sky swings with the lens.
  arms: {
    at: 607,
    move: table(
      '605.45 -72 8|606 -45 5|607 0 0|608 13 -19|609.5 49 -59|610 63 -73|611 87 -97|612 101 -113|613 100 -124|614 93 -132|615 82 -139|616 76 -147|617 43 -149|618 12 -153|619 -20 -158|619.8 -48 -163',
    ),
    clouds: [
      ['cap', 764, 188, 132, 0, 1.12, GLARE],
      ['scrap', 516, 200, 60, 0, 0.62, GLARE],
      ['lean', 842, 52, 178, -4, 0.85, GLARE],
      ['veil', 800, 84, 130, -18, 0.8, GLARE],
      ['pair', 664, 36, 80, 0, 0.72, GLARE],
      ['cap', 8, 158, 77, 0, 0.85, GLARE],
      ['veil', 348, 236, 70, 4, 0.8, DIM],
      ['veil', 186, 250, 60, 0, 0.6, DIM],
      ['veil', 462, 24, 73, -14, 0.6, GLARE],
      ['veil', 1120, 238, 80, 4, 0.8, DIM],
      ['veil', 1180, 6, 120, 4, 0.7, GLARE],
      ['veil', 960, 200, 170, 6, 0.45, DIM],
    ],
  },
}
const MOST = Math.max(...Object.values(views).map((o) => o.clouds.length))

export function cumulus(root, renderer, view) {
  const shared = exposure()
  const g = new T.InstancedBufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  const list = (n) =>
    new T.InstancedBufferAttribute(new Float32Array(MOST * n), n).setUsage(T.DynamicDrawUsage)
  const place = list(4),
    kind = list(3),
    lit = list(3),
    shade = list(3)
  Object.entries({ place, kind, lit, shade }).forEach(([k, o]) => g.setAttribute(k, o))
  const sky = new T.Mesh(
    g,
    new T.ShaderMaterial({
      uniforms: { ...shared, sheet: { value: null }, view },
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
      vertexShader: `attribute vec4 place;attribute vec3 kind,lit,shade;uniform vec2 view;
varying vec2 at,scr;varying vec3 a_,b_;varying float thick;
void main(){
 vec2 q=position.xy*vec2(1.,.625)*place.z;
 float c=cos(place.w),s=sin(place.w);
 vec2 px=place.xy+vec2(c*q.x-s*q.y,-(s*q.x+c*q.y));
 scr=vec2(px.x/1280.,1.-px.y/720.);
 at=(vec2(mod(kind.x,${COLS}.),floor(kind.x/${COLS}.))+position.xy*vec2(kind.z,1.)*.5+.5)/vec2(${COLS}.,${ROWS}.);
 a_=lit;b_=shade;thick=kind.y;
 gl_Position=vec4((scr.x-.5)*2./min(1.,view.x/view.y*.5625),scr.y*2.-1.,.99999,1.);
}`,
      fragmentShader: `varying vec2 at,scr;varying vec3 a_,b_;varying float thick;uniform sampler2D sheet;
${develop}
void main(){
 vec4 t=texture2D(sheet,at,2.2*max(0.,1.-thick)+.7);
 float a=min(1.,t.a*thick);
 if(a<.004)discard;
 float l=smoothstep(.10,.80,t.r/t.a);
 // Light adds up before the film's curve, which would push the soft rims outward; draw them back.
 a=pow(a,1.9);
 gl_FragColor=vec4(develop(mix(b_,a_,l),scr)*a,a);
}`,
    }),
  )
  sky.frustumCulled = false
  sky.renderOrder = -98
  sky.visible = false
  root.add(sky)
  // Ready before the first cut to it.
  const ready = later(() => {
    sky.material.uniforms.sheet.value = sheet(renderer)
    warm(renderer, sky, root)
  })
  return (s) => {
    const id = s.cast?.id,
      now = views[id] ? id : id && s.v > 589.5 && s.v < 605.43 && s.cast.paint ? 'split' : null
    sky.visible = !!now
    if (!sky.visible) return
    ready()
    shared.set(s)
    const { at, move, clouds } = views[now],
      [dx, dy] = move ? read(move, s.v) : [0, 0],
      // A shot that tilts down to this view carries its clouds along.
      tilt = s.real ? 989 * (Math.tan((read(s.cast.path, s.real)[4] * Math.PI) / 180) + 0.0323) : 0,
      rise = now === 'flip' ? 0.3 + 0.7 * smooth(541, 549, s.v) : 1
    let n = 0
    for (const [name, x, y, w, turn, strength, [sunny, dull], vx = 0, vy = 0] of clouds) {
      const px = x + dx + vx * (s.v - at),
        r = Math.abs(w)
      if (px + r < 0 || px - r > 1280) continue
      place.setXYZW(n, px, y + dy + tilt + vy * (s.v - at), r, (turn * Math.PI) / 180)
      kind.setXYZ(n, names.indexOf(name), strength * rise, Math.sign(w))
      lit.setXYZ(n, ...sunny.map((c) => c / 255))
      shade.setXYZ(n, ...dull.map((c) => c / 255))
      n++
    }
    g.instanceCount = n
    sky.visible = n > 0
    for (const o of [place, kind, lit, shade]) o.needsUpdate = true
  }
}
