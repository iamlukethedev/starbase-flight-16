import * as T from 'three'
import { develop, exposure } from './hullview'
import { later, warm } from './later'
import { read } from './shots'

// The Earth and the sky beside the grid-fin camera. One lens and one path through the air were
// solved from the limb and from thirty places on the ground (channel, ponds, lakes, passes) that
// can be followed through the descent, so the country lies where it lay in every frame and slides
// as it did between them. Ground positions are kilometres east and north of the pad. Colours are
// the picture's own, by distance from the limb; the grade is undone last.
const table = (text) => text.split(/[|\n]/).map((row) => row.trim().split(/\s+/).map(Number))

// Time, the lens's angle off straight down and which way down lies on screen, its heading, place
// east and north, height, and how high in the air the limb is seen.
const path = table(
  '222.6 109.85 186.7 196.2 68.8 -31.3 89 11.5|224 108.23 188.62 195.2 68.12 -31.2 89.1 11.5|229 102.51 195.93 191.4 65.82 -30.7 89.6 11.5|233 97.63 200.93 188.8 63.98 -30.3 89.8 11.5|236 93.97 204.35 186.9 62.6 -30 89.8 11.5|242 86.29 210.74 183 59.84 -29.4 89.7 11.5|246 80.61 214.18 180 58 -29 89.4 11.5|249.7 75.5 216.9 177.4 56.3 -28.6 89 11.5|309.5 50.2 157.3 327 28.7 -12.4 66.8 9.4|312 53.62 157.6 323.23 27.57 -11.74 64.75 9.4|320 63.39 158.74 311.88 24.07 -9.66 57.08 11.7|325 66.5 161.99 307.47 21.86 -9.04 52.88 11|337 68.26 170.71 295.04 17 -6.7 41.99 14|338.8 67.09 172.13 293.67 15.93 -6.61 40.26 11.9|345 67.05 171.75 294.31 14.53 -6.18 35.71 13.3|351 64.61 173.39 296.33 10.65 -4.53 28.54 11.4|356 59.44 171.78 303.51 9.13 -4.1 23.75 13.7|362 61.58 171.67 301.75 6.93 -2.95 17.33 11.8|366 63.29 173.38 300.2 5.51 -2.87 13.57 11.6|368 63.9 174.2 299.6 4.7 -2.8 11.7 11.4',
)
// Focal length (pixels), its two bends and the picture's true centre.
const LENS = [692.7938, -0.1019, 0.2286, 685.4761, 366.6879]

// One tile of cloud relief, drawn once by the graphics card: light on heaped tops, their height,
// a slow unevenness and drawn-out fibres. Every part repeats without a seam.
const relief = `precision highp float;varying vec2 v;
vec2 h2(vec2 p,float n){p=mod(p,n);vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973));a+=dot(a,a.yzx+33.33);return fract((a.xx+a.yz)*a.zy);}
float value(vec2 p,vec2 n){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
 #define A(o) h2(mod(i+o,n)+17.,9999.).x
 return mix(mix(A(vec2(0.,0.)),A(vec2(1.,0.)),f.x),mix(A(vec2(0.,1.)),A(vec2(1.,1.)),f.x),f.y);}
// Round heads of uneven size, the taller standing in front of the lower.
float heap(vec2 p,float n){p*=n;vec2 i=floor(p),f=p-i;float top=0.;
 for(int x=-1;x<2;x++)for(int y=-1;y<2;y++){vec2 o=vec2(x,y),c=h2(i+o,n),z=h2(i+o+41.,n);vec2 r=o+.15+.7*c-f;
  top=max(top,(.45+.55*z.x)*sqrt(max(0.,1.-dot(r,r)/(.30+.62*z.y))));}
 return top;}
float slow(vec2 p){float s=0.,a=.5,n=4.;for(int i=0;i<7;i++){s+=a*value(p*n+float(i)*3.7,vec2(n));a*=.56;n*=2.;}return s;}
float tops(vec2 p){
 p+=(vec2(value(p*30.,vec2(30.)),value(p*30.+5.3,vec2(30.)))-.5)*.012;
 return heap(p,34.)*.44+heap(p+.13,75.)*.33+heap(p+.37,160.)*.23;}
void main(){
 float a=tops(v),b=tops(v+vec2(-.0022,.0031)),s=slow(v);
 float f=value(v*vec2(6.,40.),vec2(6.,40.))*.45+value(v*vec2(14.,90.)+3.,vec2(14.,90.))*.33+value(v*vec2(40.,220.)+7.,vec2(40.,220.))*.22;
 gl_FragColor=vec4(clamp(.5+(a-b)*1.5,0.,1.),a,clamp((s-.24)*1.75,0.,1.),f);
}`
function tile(renderer) {
  const target = new T.WebGLRenderTarget(1024, 1024, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
    wrapS: T.RepeatWrapping,
    wrapT: T.RepeatWrapping,
    anisotropy: 8,
  })
  const quad = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: relief,
      depthTest: false,
      depthWrite: false,
    }),
  )
  quad.frustumCulled = false
  const stage = new T.Scene().add(quad),
    before = renderer.getRenderTarget()
  renderer.setRenderTarget(target)
  renderer.render(stage, new T.Camera())
  renderer.setRenderTarget(before)
  quad.geometry.dispose()
  quad.material.dispose()
  return target.texture
}

// Colours across the limb, at these distances in picture pixels: ground, limb, space.
const STOPS = [
  -700, -540, -400, -290, -200, -130, -80, -45, -24, -11, -4, 2, 9, 18, 32, 55, 100, 190, 330, 520,
]
const air = table(
  `224 242 254 253 242 254 253 242 254 253 242 254 253 242 254 253 242 254 253 242 254 253 255 254 254 250 255 254 226 255 254 139 223 255 63 142 244 30 72 176 10 34 87 5 18 41 3 10 22 2 3 15 0 0 0 0 0 0 0 0 0
229 177 219 248 177 219 248 177 219 248 177 219 248 177 219 248 208 241 250 198 239 250 199 241 251 193 240 253 177 239 251 131 213 255 64 140 244 35 82 194 18 48 122 10 33 88 6 24 66 4 17 46 2 6 21 0 0 1 0 0 0
233 162 191 237 162 191 237 162 191 237 162 191 237 166 203 240 186 220 245 173 215 247 168 212 248 165 213 251 150 212 248 107 184 255 51 113 230 21 55 147 7 25 64 4 12 28 2 4 15 0 0 5 0 0 0 0 0 0 0 0 0
236 176 203 236 176 203 236 176 203 236 176 203 236 173 203 237 174 207 241 156 197 242 156 198 245 155 201 248 141 198 248 101 179 254 46 104 231 18 47 135 5 19 53 3 10 24 1 1 12 0 0 0 0 0 0 0 0 0 0 0 0
242 157 181 220 157 181 220 157 181 220 151 180 221 149 179 220 149 183 225 138 178 231 140 181 237 142 185 243 128 181 246 95 166 253 42 95 222 15 40 122 4 15 40 2 2 14 0 0 3 0 0 0 0 0 0 0 0 0 0 0 0
246 146 174 212 146 174 212 146 174 212 152 179 214 137 168 209 141 175 218 129 169 224 134 175 232 139 180 240 123 177 244 91 155 251 38 87 207 11 36 115 4 12 34 2 2 11 0 0 3 0 0 0 0 0 0 0 0 0 0 0 0
312 22 54 142 24 60 142 30 70 151 49 97 179 60 111 197 74 129 218 78 136 226 89 153 242 99 166 246 110 175 248 84 152 252 43 99 236 18 52 175 6 22 82 2 6 26 1 0 8 0 0 0 0 0 0 0 0 0 0 0 0
320 29 66 145 29 66 145 37 78 158 55 99 175 72 120 199 79 133 220 82 143 233 92 156 244 106 175 246 123 184 248 89 161 248 48 109 238 24 60 181 9 28 99 3 11 35 1 1 13 0 0 0 0 0 0 0 0 0 0 0 0
325 44 81 149 44 81 149 40 82 161 53 97 171 75 124 200 81 137 220 88 149 237 96 160 244 113 179 246 125 189 249 88 160 250 48 108 235 23 60 176 8 29 97 3 11 36 1 2 15 0 0 1 0 0 0 0 0 0 0 0 0
337 40 74 144 40 74 144 47 86 158 60 102 174 84 130 199 91 144 218 100 159 234 110 172 245 124 184 246 129 191 249 89 161 250 53 116 236 27 69 186 12 38 115 4 17 52 1 5 20 0 0 6 0 0 0 0 0 0 0 0 0
345 40 72 143 40 72 143 45 84 160 61 104 180 84 130 202 94 148 224 104 161 239 114 175 246 132 189 247 125 187 249 86 159 248 55 120 243 32 78 206 18 49 147 7 25 89 2 11 36 1 0 13 0 0 0 0 0 0 0 0 0
351 42 74 144 42 74 144 46 86 159 64 108 182 86 133 203 99 153 226 110 167 241 123 181 247 145 196 248 118 183 249 85 155 249 59 124 243 38 91 216 24 60 172 13 38 119 5 20 68 1 8 27 1 0 5 0 0 0 0 0 0
356 37 69 138 44 75 143 50 89 160 64 108 181 86 132 203 102 152 225 116 168 240 143 190 245 152 198 248 117 179 249 89 155 248 67 131 243 47 104 227 32 78 201 19 53 158 9 31 108 4 17 58 1 4 23 1 2 10 0 1 6
362 38 69 135 44 74 140 55 90 158 65 107 179 86 132 200 106 153 221 122 172 238 139 187 244 166 206 248 145 198 250 124 184 250 106 169 249 88 152 246 69 129 236 48 103 212 28 71 177 15 43 131 5 23 80 2 15 43 1 9 30
366 38 66 125 47 73 133 59 91 152 67 107 174 86 131 196 105 152 219 127 173 235 146 189 243 167 206 246 145 197 248 127 186 248 114 175 248 100 162 247 83 145 244 66 124 229 45 95 204 25 65 168 11 37 116 5 22 76 3 15 58`,
)
// Glow in the lens: x, y, size and strength, then its level streak.
const lens = table(
  '222.6 484 230 62 1 0|224 487 232 62 1 .1|226.5 494 214 56 1 .5|229 500 205 52 1 1|230 498 238 50 .8 1|233 592 214 44 .45 .35|236 620 220 44 .2 0|240 900 270 34 .1 0|246 934 280 32 .5 0|249.7 950 284 32 .4 0|309.5 930 240 50 .1 0|312 936 250 50 .15 0|320 953 273 50 .75 0|325 946 285 50 .8 0|337 946 305 52 .9 0|345 966 274 50 .6 0|351 960 274 50 .15 0|368 940 274 50 0 0',
)
// How much of the cloud's contrast is left before the exposure has settled.
const burn = table('222.6 1.1|224 1|226 .8|229 .20|233 .06|236 0|242 0|368 0')

// The bank inland thins out as the haze takes it.
const dims = table('309 1|320 1|337 .95|345 .75|351 .5|356 .3|362 .14|368 .05')
// Seen edge on it stays a slim white strip inside the limb: how wide, its upper end, how strong.
const sliver = table(
  '344 62 520 0|348 62 490 .4|351 62 455 .62|356 52 385 .7|362 47 370 .68|366 45 390 .4|370 43 400 0',
)

// The deck of the coast phase, laid out by hand: place, half lengths (km), what it adds to the
// cover and to the heaping. First the holes, then smooth veils, then heaped fields.
const shapes = table(
  '83 -150 7 12 -0.42 0|61 -138 5 6 -0.42 0|95 -194 6 9 -0.42 0|86 -253 6 16 -0.42 0|32 -257 10 22 -0.42 0|15 -244 7 5 -0.42 0|3 -278 12 8 -0.42 0|63 -323 9 28 -0.42 0|40 -346 10 10 -0.42 0|-24 -350 16 15 -0.42 0|-62 -257 11 13 -0.42 0|-62 -311 12 14 -0.42 0|-37 -332 8 8 -0.42 0|63 -398 16 12 -0.42 0|95 -386 10 22 -0.42 0|-49 -432 20 13 -0.42 0|-28 -465 14 8 -0.42 0|-112 -428 16 22 -0.42 0|-128 -394 10 12 -0.42 0|-153 -578 30 40 -0.42 0|97 -490 8 30 -0.42 0|-124 -519 18 20 -0.42 0|-87 -461 8 12 -0.42 0|43 -198 18 28 0.12 -0.8|55 -236 12 14 0.12 -0.8|-45 -286 22 15 0.12 -0.8|-28 -311 15 12 0.12 -0.8|-58 -386 22 25 0.12 -0.8|30 -307 8 14 0.12 -0.8|38 -478 40 45 0.12 -0.8|-3 -561 60 40 0.12 -0.8|-87 -340 15 15 0.12 -0.8|74 -117 12 10 0.2 0.45|59 -165 22 10 0.2 0.45|78 -207 8 14 0.2 0.45|-3 -236 22 20 0.2 0.45|-20 -273 15 15 0.2 0.45|5 -303 10 16 0.2 0.45|9 -357 10 28 0.2 0.45|18 -394 14 22 0.2 0.45|76 -298 8 14 0.2 0.45|-70 -428 8 20 0.2 0.45|-95 -498 10 25 0.2 0.45|-66 -561 14 45 0.2 0.45|-45 -457 10 12 0.2 0.45|38 -236 6 10 0.2 0.45|72 -365 9 12 0.2 0.45|2 -172 22 17 .55 -.1|56 -122 17 21 .32 .3',
)
// Those shapes summed once on a coarse map, west to east and south to north (km).
const PLAN = [-420, 140, -720, -20]
function plan() {
  const w = 140,
    h = 175,
    data = new Uint16Array(w * h * 4),
    sums = new Float32Array(w * h * 2),
    [x0, x1, y0, y1] = PLAN,
    sx = (x1 - x0) / w,
    sy = (y1 - y0) / h
  for (const [x, y, a, b, cover, kind] of shapes) {
    const from = Math.max(0, Math.floor((x - 3 * a - x0) / sx)),
      to = Math.min(w - 1, Math.ceil((x + 3 * a - x0) / sx))
    for (
      let j = Math.max(0, Math.floor((y - 3 * b - y0) / sy));
      j <= Math.min(h - 1, (y + 3 * b - y0) / sy);
      j++
    )
      for (let i = from; i <= to; i++) {
        const p = (x0 + (i + 0.5) * sx - x) / a,
          q = (y0 + (j + 0.5) * sy - y) / b,
          g = Math.exp(-p * p - q * q)
        sums[(j * w + i) * 2] += cover * g
        sums[(j * w + i) * 2 + 1] += kind * g
      }
  }
  for (let i = 0; i < w * h; i++) {
    data[i * 4] = T.DataUtils.toHalfFloat(sums[i * 2])
    data[i * 4 + 1] = T.DataUtils.toHalfFloat(sums[i * 2 + 1])
  }
  const map = new T.DataTexture(data, w, h, T.RGBAFormat, T.HalfFloatType)
  map.minFilter = map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}
// The bank of cloud inland, on the ground.
const bank =
  '-246,263 -226,229 -219,200 -226,175 -203,161 -184,172 -168,168 -159,150 -141,139 -112,146 -94,154 -84,170 -66,179 -53,184 -46,207 -48,229 -73,234 -98,246 -116,263 -137,293 -162,304 -176,282 -212,264'
    .split(' ')
    .map((p) => p.split(',').map(Number))
// The beach, from the river to the bay past the bend: north, east.
const beach = table(
  '-30 -2.6|-20 -.4|-12 .5|-4.5 .8|0 .24|7.4 .3|15 -1.4|22.5 -2.5|32 -4.7|41 -6.1|55.7 -9.8|62.8 -11.7|78 -16.1|94 -19.4|111 -21.5|128 -21.8|144 -18.8|161 -13.3|178 -4.9|203 10.4|233 32|261 72|288 118|325 181|380 240',
)
const list = (rows) => rows.map((r) => `vec${r.length}(${r.map((n) => n.toFixed(3)).join(',')})`).join(',')
const F = (n) => n.toFixed(5)

const fragment = `precision highp float;
uniform sampler2D relief,deltaMap,plan;uniform highp sampler3D field;
uniform float late,burnt;uniform vec2 size;uniform vec3 tone[${STOPS.length}],down,ahead,aside;uniform vec4 stand;uniform vec4 glow;uniform float streak,limbAt,shown;uniform vec3 sliver;
varying vec2 at;
${develop}
const float R=6371.,D=57.29578;
const vec2 outline[${bank.length}]=vec2[${bank.length}](${list(bank)});
const vec2 shoreline[${beach.length}]=vec2[${beach.length}](${list(beach)});
mat2 turn(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
vec2 bend(vec2 q){return vec2(sin(q.y*.071+1.3*sin(q.x*.043))+.5*sin(q.y*.19+q.x*.11),sin(q.x*.083+1.1*sin(q.y*.037)+2.)+.5*sin(q.x*.17-q.y*.13));}
float mist(vec2 p,float z){return texture(field,vec3(p,z)).r;}
vec3 rim(float s){
 vec3 c=tone[0];
 ${STOPS.slice(1)
   .map(
     (x, i) =>
       `c=mix(c,tone[${i + 1}],clamp((s-(${STOPS[i].toFixed(1)}))/${(x - STOPS[i]).toFixed(1)},0.,1.));`,
   )
   .join('\n ')}
 return c;
}
vec3 plot(vec2 p){
 vec2 i=floor(p),f=p-i,id=vec2(0.);float d=9.,e=9.;
 for(int x=-1;x<2;x++)for(int y=-1;y<2;y++){vec2 o=vec2(x,y),z=fract(sin(vec2(dot(i+o,vec2(12.7,31.17)),dot(i+o,vec2(26.95,18.33))))*4375.85);
  vec2 r=abs(o+.2+.6*z-f);float m=max(r.x,r.y)+.25*min(r.x,r.y);if(m<d){e=d;d=m;id=z;}else e=min(e,m);}
 return vec3(id,e-d);
}
float coast(float n){
 float e=shoreline[0].y;
 for(int i=1;i<${beach.length};i++){vec2 a=shoreline[i-1],b=shoreline[i];float t=clamp((n-a.x)/(b.x-a.x),0.,1.);e+=(b.y-a.y)*t;}
 return e;
}
// Clouds of the coast: big holes and veils first, then streets of heads, then the heads' own light.
vec3 deck(vec2 q,float s){
 vec4 big=texture2D(relief,turn(.5)*q/420.+.31);
 vec2 w=q+bend(q*.8)*3.+(vec2(big.b,texture2D(relief,q/310.+.6).b)-.56)*44.;
 vec4 laid=texture2D(plan,(w-vec2(${PLAN[0]}.,${PLAN[2]}.))/vec2(${PLAN[1] - PLAN[0]}.,${PLAN[3] - PLAN[2]}.));
 float cover=laid.r,kind=.5+laid.g,near=smoothstep(-330.,-30.,s);
 vec4 mid=texture2D(relief,turn(2.2)*w/170.+.13),a=texture2D(relief,turn(.7)*w/390.),b=texture2D(relief,turn(-.5)*(q+bend(q)*1.2)/210.+.4),e=texture2D(relief,turn(1.7)*q/108.+.1),f=texture2D(relief,turn(1.1)*w/64.+.77);
 float strand=texture2D(relief,turn(.42)*w/150.+.2).a*.6+texture2D(relief,turn(.3)*q/60.+.7).a*.4-.5;
 float wave=(big.b-.56)*.55+(mid.b-.56)*.75+(f.b-.56)*.42;
 kind=clamp(kind+(mid.g-.42)*.6+(big.b-.56)*1.4,0.,1.);
 float lumps=(a.g-.42)*.8+(b.g-.42)*.8+(e.g-.42)*.45;
 float open=.605+cover*.47+wave*1.0+strand*mix(.75,1.15,near);
 float dense=open+lumps*mix(.16,1.12,kind);
 float veil=smoothstep(.20,.62,dense),body=smoothstep(.40,.72,dense)*mix(.15,1.,kind);
 float light=(a.r-.5)*3.2+(b.r-.5)*3.+(e.r-.5)*1.9;
 vec3 air=rim(s);
 // The camera's own middle tone here, and what a gap and a lit head are beside it.
 vec3 hole=air*mix(vec3(.40,.60,.92),vec3(.62,.83,1.01),near);
 vec3 thin=air*(vec3(1.02,.99,.97)+(strand*.62+wave*.42+light*.15*(.3+kind))*vec3(1.25,1.,.45));
 vec3 c=mix(hole*(1.+light*.09),thin,veil);
 float lit=light*.75+lumps*.75+wave*.35;
 vec3 head=mix(air*vec3(1.02,1.,.98),vec3(246.,252.,250.),smoothstep(.0,.92,lit)*mix(1.,.8,near));
 head=mix(head,mix(air*vec3(.72,.81,.94),hole,smoothstep(.60,.44,open)),smoothstep(.05,-.75,lit)*.9);
 c=mix(c,head,body);
 c=mix(c,air,burnt*.86*(1.-.35*smoothstep(-90.,-200.,s)));
 return mix(c,air,smoothstep(-62.,-9.,s)*.9);
}
float edge(vec2 p){
 float d=dot(p-outline[0],p-outline[0]),s=1.;
 for(int i=0,j=${bank.length - 1};i<${bank.length};j=i,i++){
  vec2 e=outline[j]-outline[i],w=p-outline[i],b=w-e*clamp(dot(w,e)/dot(e,e),0.,1.);
  d=min(d,dot(b,b));
  bvec3 c=bvec3(p.y>=outline[i].y,p.y<outline[j].y,e.x*w.y>e.y*w.x);
  if(all(c)||all(not(c)))s=-s;
 }
 return -s*sqrt(d);
}
// South Texas as the map has it, and past the map's edge as it was seen: plots, lagoon, sand, beach.
vec3 country(vec2 q,float px){
 vec4 a=texture2D(relief,turn(.35)*q/52.),b=texture2D(relief,turn(-.42)*q/21.+.3),d=texture2D(relief,turn(1.2)*q/190.+.1);
 vec3 m=vec3(26.,42.,50.)*(.6+.75*d.b)+(a.r-.5)*60.*smoothstep(3.,.4,px)+(b.g-.42)*44.;
 // Fields stop short along a straight line at the big ranch.
 float farm=smoothstep(-43.,-43.6,q.x)*smoothstep(63.,62.4,q.y);
 farm=max(farm,smoothstep(-26.,-28.,q.x)*smoothstep(50.5,49.,q.y))*smoothstep(-140.,-70.,q.x+(d.b-.5)*60.);
 vec2 g=turn(-.06)*q;
 vec3 large=plot(g/vec2(1.9,1.5)),small=plot(g/vec2(.95,.8)+9.);
 float yes=smoothstep(.02,.12,farm*(.18+1.1*smoothstep(.36,.62,mist(q/29.,.6)*.6+mist(q/11.,.2)*.4))-mix(large.x,small.x,step(.5,mist(q/15.,.9)))*.8);
 m=mix(m,vec3(140.,120.,70.)*(.6+.75*large.y),yes*farm*.8);
 float off=q.x-coast(q.y)+(mist(vec2(q.y/60.,.2),.5)-.5)*.8;
 float silt=texture2D(relief,turn(.35)*(q+bend(q*3.1)*.9)*vec2(1.,.45)/27.).b;
 // The lagoon narrows north of the pass and gives way to the sand flats.
 float inner=mix(-12.5,-10.,smoothstep(40.,70.,q.y))+(mist(q/8.,.3)-.5)*3.;
 float wet=smoothstep(-.6,.6,off-inner)*smoothstep(118.,100.,q.y);
 m=mix(m,vec3(8.,28.,34.)+silt*vec3(26.,44.,46.),wet);
 float flats=smoothstep(63.2,65.,q.y)*smoothstep(106.,88.,q.y);
 vec2 o=vec2((off+4.6+(silt-.5)*3.)/mix(1.6,3.1,flats),1.);
 float sand=exp(-o.x*o.x*o.x*o.x)*max(flats,smoothstep(40.,47.,q.y)*smoothstep(62.4,61.,q.y)*.85);
 m=mix(m,vec3(262.,196.,96.)*(.62+.6*silt),sand);
 sand=exp(-pow((off+1.4)/1.1,2.))*(.35+.65*smoothstep(.4,.62,mist(vec2(q.y/45.,.3),.4)));
 m=mix(m,vec3(170.,150.,110.),sand*smoothstep(170.,60.,q.y));
 m=mix(m,vec3(150.,140.,110.),smoothstep(.60,.75,mist(q/6.,.5))*exp(-pow((q.y-100.)/12.,2.)-pow((off+9.)/6.,2.)));
 return m;
}
vec3 shore(vec2 q,float s,float px){
 vec2 uv=vec2(.69995,.5)+q/81.92,in_=min(uv,1.-uv);
 float known=smoothstep(.002,.02+.02*mist(q/9.,.3),min(in_.x,in_.y));
 vec3 m=vec3(0.);
 float off=q.x-coast(q.y);
 if(known<1.)m=country(q,px);
 if(known>0.){
  vec3 pic=texture2D(deltaMap,uv,.15).rgb*255.,wide=texture2D(deltaMap,uv,2.4).rgb*255.;
  // Shallow water is milkier through the air than the map has it.
  float pool=smoothstep(4.,22.,pic.b-pic.r);
  pic=max(pic+(pic-wide)*.25,0.);
  m=mix(m,pic+pool*vec3(22.,30.,60.),known);
 }
 float sea=smoothstep(-px*.4-.04,px*.4+.04,off);
 // Open water shows the air's own blue; the camera hardly sees the silt in it.
 m=mix(m,mix(vec3(20.,44.,92.),m*.75,.4*known),sea*smoothstep(-.1,.6,off));
 float surf=exp(-pow((off-.02)/(.07+px*.38),2.))*(.45+.75*mist(vec2(q.y/3.1,.1),.2));
 vec3 gain=vec3(.37,.33,.20)*(.12+.92*smoothstep(-62.,-420.,s));
 vec3 c=rim(s)+gain*(m-vec3(12.,14.,38.));
 c+=vec3(74.,74.,58.)*surf*smoothstep(-90.,-330.,s)*smoothstep(210.,90.,q.y);
 // A scatter of tiny bright clouds over the ranch.
 float speck=smoothstep(.74,.84,texture2D(relief,q/47.).g*.6+mist(q/3.1,.9)*.55)*exp(-dot((q-vec2(-31.,79.))/vec2(7.,12.),(q-vec2(-31.,79.))/vec2(7.,12.)));
 c=mix(c,vec3(186.,206.,240.),speck*.8);
 // The bank inland, torn along its edge, breaking up into crumbs toward the sea.
 if(shown>.01&&q.x<70.&&q.x>-420.&&q.y>105.&&q.y<620.){
  vec2 w=q+bend(q*.9)*2.;
  float lump=texture2D(relief,w/190.+.4).b,rows=texture2D(relief,turn(.6)*w/120.+.1).g,fine=texture2D(relief,turn(-.3)*w/64.+.6).g;
  float e=edge(w)+(lump-.5)*16.+(rows-.42)*20.+(fine-.42)*13.+5.;
  float full=smoothstep(-7.,5.+px,e);
  float crumbs=smoothstep(.66,.80,texture2D(relief,w/330.+.2,-1.6).g*.72+texture2D(relief,w/170.+.5,-1.6).g*.5+(lump-.56)*.4)*smoothstep(-120.,-85.,q.x+(q.y-190.)*.2)*smoothstep(-5.,-30.,q.x-(q.y-190.)*.12)*smoothstep(168.,190.,q.y)*smoothstep(420.,300.,q.y);
  float strands=smoothstep(.42,.72,texture2D(relief,vec2(dot(w,vec2(.94,.34))/90.,dot(w,vec2(-.34,.94))/420.)).b*.7+lump*.4)*smoothstep(235.,300.,q.y)*smoothstep(-250.,-180.,q.x)*smoothstep(-10.,-50.,q.x);
  float white=max(full,max(crumbs*.9,strands*.45));
  vec3 pale=mix(vec3(138.,182.,240.),vec3(190.,221.,248.),smoothstep(.26,.66,lump*.6+rows*.3+fine*.2)*smoothstep(-2.,34.,e+white*8.));
  c=mix(c,pale,white*smoothstep(-6.,-34.,s)*.92*shown);
 }
 return c;
}
void main(){
 vec2 o=at-vec2(${LENS[3].toFixed(2)},${LENS[4].toFixed(2)});
 float r=max(length(o),1e-4),u=r/${LENS[0].toFixed(3)},u2=u*u,th=u*(1.+u2*(${F(LENS[1])}+u2*${F(LENS[2])}));
 vec3 d=vec3(o/r*sin(th),cos(th));
 float dn=dot(d,down),fw=dot(d,ahead),sd=dot(d,aside),h=stand.w;
 float s=(atan(length(vec2(fw,sd)),dn)-limbAt)*${LENS[0].toFixed(3)};
 vec3 c=rim(s);
 float b=(R+h)*dn,k=h*(h+2.*R),disc=b*b-k;
 if(dn>0.&&disc>0.){
  float t=k/(b+sqrt(disc)),psi=asin(clamp(t*length(vec2(fw,sd))/R,0.,1.)),m=1./max(1e-6,length(vec2(fw,sd)));
  float ch=cos(stand.z),sh=sin(stand.z),north=(fw*ch-sd*sh)*m,east=(fw*sh+sd*ch)*m;
  float la0=(25.9971+stand.y/110.8)/D,sp=sin(psi),cp=cos(psi);
  float la=asin(sin(la0)*cp+cos(la0)*sp*north),lo=atan(east*sp,cos(la0)*cp-sin(la0)*sp*north);
  vec2 q=vec2((lo*D+stand.x/(111.32*cos(la0)))*111.32*cos(la),(la*D-25.9971)*110.8);
  float px=t/${LENS[0].toFixed(1)}/max(.06,(b-t)/R);
  if(s<-3.)c=mix(c,late>.5?shore(q,s,px):deck(q,s),smoothstep(-3.,-12.,s));
 }
 if(sliver.z>.001&&s<0.&&at.y>sliver.y-60.){
  float torn=(texture2D(relief,vec2(at.y/800.,.3)).g-.45)*34.+(texture2D(relief,vec2(at.y/300.,.7)).g-.45)*12.;
  float grown=smoothstep(-10.,130.,at.y-sliver.y),wide=sliver.x*mix(.62,1.,grown)+torn*mix(.8,.2,grown);
  float a=smoothstep(-wide-3.,-wide+4.,s)*smoothstep(-10.,-46.,s)*smoothstep(-20.,110.,at.y-sliver.y);
  c=mix(c,vec3(212.,226.,247.),a*sliver.z);
 }
 // Light loose in the lens.
 float out_=smoothstep(-6.,20.,s);
 vec2 g=at-glow.xy;
 c+=vec3(13.,24.,54.)*glow.w*exp(-pow(dot(g,g)/(glow.z*glow.z),1.4))*mix(.3,1.,out_);
 vec2 f=vec2(at.x-560.,at.y-296.+(at.x-560.)*.075);
 c+=vec3(3.,11.,36.)*streak*out_*exp(-f.y*f.y/170.)*smoothstep(-200.,-60.,f.x)*smoothstep(330.,20.,f.x);
 c+=vec3(2.,8.,30.)*streak*out_*.6*exp(-s/80.)*smoothstep(160.,460.,at.y);
 gl_FragColor=vec4(develop(clamp(c/255.,0.,1.),gl_FragCoord.xy/size),1.);
}`

export function finEarth(renderer, scene, field, deltaMap) {
  const v3 = () => new T.Vector3(),
    shared = exposure()
  const u = {
    ...shared,
    relief: { value: tile(renderer) },
    deltaMap: { value: deltaMap },
    plan: { value: plan() },
    field: { value: field },
    late: { value: 0 },
    burnt: { value: 0 },
    streak: { value: 0 },
    limbAt: { value: 0 },
    shown: { value: 1 },
    sliver: { value: v3() },
    size: { value: new T.Vector2(1, 1) },
    tone: { value: STOPS.map(v3) },
    down: { value: v3() },
    ahead: { value: v3() },
    aside: { value: v3() },
    stand: { value: new T.Vector4() },
    glow: { value: new T.Vector4() },
  }
  const o = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: u,
      depthWrite: false,
      vertexShader: `varying vec2 at;uniform vec2 size;
void main(){
 vec2 e=position.xy+vec2(projectionMatrix[2][0],projectionMatrix[2][1]);
 at=vec2(640.+e.x*size.x/size.y*360.,360.-e.y*360.);
 gl_Position=vec4(position.xy,1.,1.);
}`,
      fragmentShader: fragment,
    }),
  )
  o.frustumCulled = false
  o.castShadow = o.receiveShadow = false
  o.renderOrder = -98
  o.visible = false
  scene.add(o)
  later(() => warm(renderer, o, scene))
  let last = null
  const flow = Array.from({ length: 6 }, () => new T.Vector2())
  // Gives back how the picture moved since the last frame, for the lens's memory to follow.
  return (s) => {
    o.visible = !!s
    if (!s) {
      last = null
      return
    }
    const v = s.v
    shared.set(s)
    renderer.getDrawingBufferSize(u.size.value)
    const [off, side, heading, east, north, high, haze] = read(path, v)
    const pose = stood(off, side, heading, east, north, high)
    u.down.value.copy(pose.down)
    u.ahead.value.copy(pose.ahead)
    u.aside.value.copy(pose.aside)
    u.stand.value.set(east, north, heading * rad, high)
    const q = (6371 + haze) / (6371 + high)
    u.limbAt.value = q < 1 ? Math.asin(q) : Math.PI / 2 + (q - 1) * 5
    u.late.value = v > 300 ? 1 : 0
    u.burnt.value = read(burn, v)[0]
    const [x, y, wide, power, level] = read(lens, v)
    u.glow.value.set(x, y, wide, power)
    u.streak.value = level
    u.shown.value = read(dims, v)[0]
    u.sliver.value.fromArray(v > 344 && v < 370 ? read(sliver, v) : [0, 0, 0])
    const now = read(air, v)
    u.tone.value.forEach((t, i) => t.fromArray(now, i * 3))
    follow(pose, last ?? pose, flow)
    last = pose
    return flow
  }
}
// The same lens and globe once more in plain numbers.
const rad = Math.PI / 180,
  R = 6371,
  far = new T.Vector3()
const bent = (q) => q * (1 + q * q * (LENS[1] + q * q * LENS[2]))
function stood(off, side, heading, east, north, high) {
  const down = new T.Vector3(
      Math.sin(off * rad) * Math.cos(side * rad),
      Math.sin(off * rad) * Math.sin(side * rad),
      Math.cos(off * rad),
    ),
    ahead = new T.Vector3(0, 0, 1).addScaledVector(down, -down.z).normalize(),
    aside = new T.Vector3().crossVectors(down, ahead)
  const la = (25.9971 + north / 110.8) * rad,
    lo = (east / (111.32 * Math.cos(la))) * rad,
    up = new T.Vector3(Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)),
    e = new T.Vector3(-Math.sin(lo), Math.cos(lo), 0),
    n = new T.Vector3().crossVectors(up, e)
  const c = Math.cos(heading * rad),
    s = Math.sin(heading * rad)
  return {
    down,
    ahead,
    aside,
    eye: up.clone().multiplyScalar(R + high),
    under: up.clone().negate(),
    front: n.clone().multiplyScalar(c).addScaledVector(e, s),
    wing: e.clone().multiplyScalar(c).addScaledVector(n, -s),
  }
}
// Where a point of the picture was one frame ago, or nothing where it shows the sky.
function was(x, y, now, then) {
  x -= LENS[3]
  y -= LENS[4]
  const r = Math.hypot(x, y) || 1e-6,
    th = bent(r / LENS[0]),
    k = Math.sin(th) / r
  far.set(x * k, y * k, Math.cos(th))
  const a = far.dot(now.down),
    b = far.dot(now.ahead),
    c = far.dot(now.aside)
  far.set(0, 0, 0).addScaledVector(now.under, a).addScaledVector(now.front, b).addScaledVector(now.wing, c)
  const m = far.dot(now.eye),
    disc = m * m - (now.eye.lengthSq() - R * R)
  if (m >= 0 || disc < 0) return
  far
    .multiplyScalar(-m - Math.sqrt(disc))
    .add(now.eye)
    .sub(then.eye)
    .normalize()
  const d = far.dot(then.under),
    f = far.dot(then.front),
    g = far.dot(then.wing)
  far.set(0, 0, 0).addScaledVector(then.down, d).addScaledVector(then.ahead, f).addScaledVector(then.aside, g)
  const t = Math.acos(Math.min(1, Math.max(-1, far.z)))
  let q = t
  for (let i = 0; i < 6; i++) q -= (bent(q) - t) / (1 + q * q * (3 * LENS[1] + 5 * q * q * LENS[2]))
  const z = (q * LENS[0]) / (Math.hypot(far.x, far.y) || 1e-9)
  return [far.x * z - x, far.y * z - y]
}
// The motion between two frames as a gentle surface: 1, x, y, xx, xy, yy in units of half a picture height.
function follow(now, then, out) {
  const A = Array.from({ length: 6 }, (_, i) => Array.from({ length: 8 }, (_, j) => (i === j ? 1e-5 : 0)))
  for (let j = 0; j < 8; j++)
    for (let i = 0; i < 16; i++) {
      const x = 310 + i * 58,
        y = 20 + j * 95,
        d = was(x, y, now, then)
      if (!d) continue
      const p = (x - 640) / 360,
        q = (y - 360) / 360,
        row = [1, p, q, p * p, p * q, q * q]
      for (let a = 0; a < 6; a++) {
        for (let b = 0; b < 6; b++) A[a][b] += row[a] * row[b]
        A[a][6] += (row[a] * d[0]) / 360
        A[a][7] += (row[a] * d[1]) / 360
      }
    }
  for (let i = 0; i < 6; i++)
    for (let j = 0; j < 6; j++) {
      if (i === j) continue
      const k = A[j][i] / A[i][i]
      for (let c = i; c < 8; c++) A[j][c] -= k * A[i][c]
    }
  A.forEach((r, i) => out[i].set(r[6] / r[i], r[7] / r[i]))
}
