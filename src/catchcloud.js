import * as T from 'three'
import { smoothNoise } from './column'
const late = new T.Vector4()
// Torn gas the wind drags off a catch; `catchmist.js` sums it along the view.
export const gasAt = (count) => `
// Optical depth per metre of the torn gas.
float gasAt(vec3 p,out vec3 lum){
 float total=0.;lum=vec3(0.);
 vec3 q=p-wind*clockC*1.6;q.y-=clockC*rise*.7;
 float n=-1.;
 for(int i=0;i<${count};i++){
  if(hue[i].w<=0.)continue;
  vec3 ab=ends[i].xyz-gas[i].xyz,ap=p-gas[i].xyz;
  float u=clamp(dot(ap,ab)/max(.01,dot(ab,ab)),0.,1.),r=mix(gas[i].w,ends[i].w,u);
  float s=1.-length(ap-ab*u)/r;
  if(s<-.45)continue;
  if(n<0.){
   // Drawn out along the wind.
   vec3 a=normalize(wind+vec3(1e-4)),w=q-a*dot(q,a)*.45;
   n=texture(field,w*.0062+.2).r*.60+texture(field,w*.0165+.6).r*.28+texture(field,w*.041+.1).g*.12-.5;
  }
  float d=smoothstep(0.,.75,s+n*1.35);
  d*=hue[i].w;
  lum+=d*hue[i].rgb*(.62+n*.7);total+=d;
 }
 lum/=max(total,1e-5);
 return total*smoothstep(-.5,3.,p.y);
}`
// The steam of a catch from the last post, painted in the picture's own pixels: soft bodies that
// melt into one another, lit from the upper left, with thin air over all of it. What stands near
// (tower and booster) takes less of it than the country behind.
const N = 22,
  THIN = 9
export const catchCloud = `
varying vec2 uv0;
uniform float clockC;
// Bodies: centre, radius, strength; the first ${N - THIN} are thick smoke, the rest wisps.
uniform vec4 body[${N}],sky[9],air[9],smoke[9];
${smoothNoise}float roll(vec2 p,float z){
 float s=0.,a=.5;vec3 q=vec3(p,z);
 for(int i=0;i<5;i++){s+=a*grad(q);q=vec3(mat2(1.6,1.2,-1.2,1.6)*q.xy+7.3,q.z*1.3+3.1);a*=.54;}
 return s*1.5;
}
void main(){
 vec3 way=reach(uv0);
 float D=length(way),t=clockC;
 vec2 p=vec2((uv0.x-.5)*size.x/size.y*720.+640.,(1.-uv0.y)*720.);
 vec2 g=clamp(p/vec2(1280.,720.),0.,1.)*2.;
 vec3 a=vec3((g.x-1.)*(g.x-2.)*.5,g.x*(2.-g.x),g.x*(g.x-1.)*.5),b=vec3((g.y-1.)*(g.y-2.)*.5,g.y*(2.-g.y),g.y*(g.y-1.)*.5);
 vec4 near=vec4(0.),far=vec4(0.),lit=vec4(0.);
 for(int i=0;i<9;i++){float k=a[i%3]*b[i/3];near+=air[i]*k;far+=sky[i]*k;lit+=smoke[i]*k;}
 near=max(near,0.);far=max(far,0.);
 lit=max(lit,0.);
 // The smoke climbs slowly and leans with the wind.
 vec2 q=p+vec2(3.,7.)*t;
 float n=roll(q*vec2(.0034,.0040),t*.03),m=roll(q*.0092+n*.7,t*.06+4.),f=roll(q*.031+m*.5,t*.12+9.);
 vec2 w=p+vec2(n,-n)*56.+vec2(m,m)*40.+f*5.;
 float gap=1.,wisp=1.;
 for(int i=0;i<${N};i++){
  vec2 e=(w-body[i].xy)/body[i].z;float k=body[i].w*exp(-1.4*pow(dot(e,e),1.35));
  if(i<${N - THIN})gap*=1.-min(k,.995);else wisp*=1.-min(k*(1.+1.2*m+.6*f),.95);
 }
 float thick=smoothstep(.10,.92,1.-gap+(.12*m+.03*f)*4.*gap*(1.-gap));
 // Folds: the side of each swell that turns to the light is brighter.
 float n2=roll((q+vec2(34.,40.))*vec2(.0034,.0040),t*.03),m2=roll((q+vec2(13.,16.))*.0092+n*.7,t*.06+4.);
 float relief=clamp((n-n2)*.85+(m-m2)*.26+f*.03+n*.10,-.4,.4);
 // A warm glow where the sun comes through.
 vec2 sunny=(p-vec2(430.,130.))/vec2(230.,170.);
 lit.rgb*=1.+vec3(.08,0.,-.09)*exp(-dot(sunny,sunny));
 vec3 tone=lit.rgb*(1.+relief*.95)*(1.-.10*(1.-thick));
 // Thin wisps are lit right through.
 tone=mix(max(tone,vec3(.215,.22,.215)),tone,thick);
 float beyond=max(smoothstep(330.,520.,D),smoothstep(9.,4.,eye.y+way.y));
 near*=1.+.30*n+.25*m;
 // Tower and booster stand before the smoke; only its wisps drift past them.
 float over=mix(1.-wisp,1.-(1.-thick)*wisp,beyond);
 vec4 o=mix(near,far,beyond);
 o=vec4(tone*over+o.rgb*(1.-over),over+o.a*(1.-over));
 o.a=min(o.a,1.);
 if(o.a<.002)discard;
 gl_FragColor=o;
}`
// The air above the caught booster, thrown over the picture as three veils: one in front of the
// metal, one in front of the ground far below, and the vapour the booster vents behind the ring.
// The veils are broad gradients (three by three values); slow noise breathes in them.
export const ringHaze = `
varying vec2 uv0;
uniform float clockC;uniform vec4 front[9],back[9],plume,lit,puff;
${smoothNoise}float roll(vec2 p,float z){
 float s=0.,a=.5;vec3 q=vec3(p,z);
 for(int i=0;i<5;i++){s+=a*grad(q);q=vec3(mat2(1.6,1.2,-1.2,1.6)*q.xy+7.3,q.z*1.3+3.1);a*=.52;}
 return s*1.5;
}
void main(){
 float D=length(reach(uv0)),t=clockC;
 vec2 p=vec2((uv0.x-.5)*size.x/size.y*720.+640.,(1.-uv0.y)*720.);
 vec2 g=clamp(p/vec2(1280.,720.),0.,1.)*2.;
 vec3 a=vec3((g.x-1.)*(g.x-2.)*.5,g.x*(2.-g.x),g.x*(g.x-1.)*.5),b=vec3((g.y-1.)*(g.y-2.)*.5,g.y*(2.-g.y),g.y*(g.y-1.)*.5);
 vec4 near=vec4(0.),far=vec4(0.);
 for(int i=0;i<9;i++){float k=a[i%3]*b[i/3];near+=front[i]*k;far+=back[i]*k;}
 float n=roll(p*vec2(.0036,.0042)+vec2(-t*.05,t*.10),t*.06),m=roll(p*vec2(.0085,.0070)+vec2(n*.6,t*.22),t*.10+5.);
 near=max(near,0.);far=max(far,0.);
 near*=1.+.30*n+.12*m;
 far*=1.+(.16*n+.10*m)*(1.-far.a*.5);
 // Vented vapour: a column that leans and widens as it climbs, its edge torn by the wind.
 float axis=plume.x+(plume.w-p.y)*.10-34.*n-14.*m;
 float body=1.-smoothstep(.25,1.,abs(p.x-axis)/(plume.y*(1.+(plume.w-p.y)*.0012)*(1.+.5*m)));
 body*=1.-smoothstep(plume.z,1.,p.y/plume.w+.22*n);
 vec2 q=(p-puff.xy+vec2(60.*n+24.*m,40.*m))/(puff.z*vec2(1.,.8));
 body=1.-(1.-clamp(body,0.,1.))*(1.-puff.w*exp(-1.6*dot(q,q)));
 body=clamp(body*lit.a*(1.+.35*m),0.,1.);
 far=vec4(lit.rgb*body*(1.+.3*m)+far.rgb*(1.-body),body+far.a*(1.-body));
 vec4 o=mix(near,far,smoothstep(45.,80.,D));
 o.a=min(o.a,1.);
 if(max(o.a,max(o.r,max(o.g,o.b)))<.0005)discard;
 gl_FragColor=o;
}`
export const ringUniforms = (vec4) => {
  const nine = () => ({ value: Array.from({ length: 9 }, vec4) })
  return {
    clockC: { value: 0 },
    front: nine(),
    back: nine(),
    plume: { value: vec4() },
    lit: { value: vec4() },
    puff: { value: vec4() },
  }
}
// Time, then light and opacity of each veil from the upper left to the lower right, then the column:
// its foot, half width, softness and how far down it reaches, its light and opacity, and last a puff
// beside it: centre, radius, strength.
const AIRS = [
  [
    435,
    '.059 .056 .054 0 | .06 .069 .072 .035 | .009 .018 .024 .006 | .003 0 0 0 | .008 .009 .008 .228 | 0 0 0 .007 | 0 0 0 .007 | .034 .034 .033 0 | .068 .066 .065 0',
    '.102 .131 .156 .478 | .237 .269 .286 .707 | .242 .315 .289 .143 | .123 .145 .168 .344 | .133 .134 .112 .671 | 0 0 0 0 | .082 .088 .092 .461 | .137 .146 .153 .767 | .185 .201 .209 1',
    '490 95 .365 168 | .677 .933 .978 .802 | 959 504 210 0',
  ],
  [
    438,
    '.041 .039 .036 0 | .07 .076 .077 .033 | .031 .035 .039 .003 | .009 .012 .011 .056 | .021 .022 .02 .336 | .021 .024 .022 0 | .005 .005 .005 .007 | .034 .034 .034 0 | .044 .043 .043 0',
    '.083 .103 .128 .824 | .216 .254 .268 .546 | .171 .211 .197 .282 | .133 .151 .162 .517 | .073 .081 .077 .4 | 0 0 0 0 | 0 0 0 .614 | .123 .128 .132 .361 | .127 .135 .138 .913',
    '490 95 .142 184 | .887 1.096 .975 .689 | 1067 120 165 .69',
  ],
  [
    441,
    '.083 .083 .084 .183 | .102 .104 .102 .222 | .103 .107 .112 .179 | .095 .104 .107 .269 | .03 .03 .027 .546 | .089 .098 .098 .154 | .078 .079 .081 .185 | .041 .042 .041 .174 | .048 .047 .046 .175',
    '.156 .192 .22 1 | .188 .214 .227 .711 | .394 .48 .481 .613 | .17 .193 .2 1 | .097 .106 .107 .463 | 0 0 0 .188 | .055 .054 .055 1 | .104 .107 .107 1 | .207 .219 .222 1',
    '550 74 .05 205 | .938 1.218 1.071 .681 | 862 287 175 .814',
  ],
  [
    446,
    '.154 .163 .171 .606 | .138 .139 .131 .64 | .097 .097 .097 .599 | .059 .065 .067 .667 | .056 .055 .05 .836 | .077 .086 .084 .582 | .063 .062 .061 .6 | .019 .019 .019 .6 | .085 .086 .086 .6',
    '.13 .155 .165 1 | .2 .222 .228 .895 | .397 .491 .54 .947 | .081 .092 .092 .925 | .145 .139 .137 1 | .14 .163 .174 .676 | .026 .025 .024 .868 | .077 .081 .08 1 | .115 .121 .121 1',
    '927 320 .056 497 | 1.827 1.984 1.584 .246 | 1019 120 69 .562',
  ],
  [
    448,
    '.014 .022 .039 .422 | .171 .17 .166 .444 | .169 .17 .168 .406 | .048 .057 .062 .53 | .074 .075 .071 .747 | .111 .12 .117 .38 | .078 .077 .076 .411 | .029 .03 .03 .416 | .088 .088 .088 .412',
    '.164 .193 .205 1 | .265 .3 .295 .896 | .41 .389 .266 .788 | .116 .13 .128 .922 | .148 .141 .143 .857 | .065 .086 .093 .29 | .083 .085 .087 1 | .104 .107 .105 1 | .175 .168 .152 1',
    '873 320 .05 367 | 1.163 1.333 1.027 .581 | 829 243 274 .642',
  ],
  [
    451,
    '.005 .021 .041 .574 | .133 .125 .111 .601 | .143 .136 .129 .553 | .025 .029 .032 .656 | .051 .05 .043 .844 | .136 .137 .128 .528 | .029 .028 .027 .553 | .044 .043 .042 .549 | .081 .081 .08 .56',
    '.161 .185 .193 1 | .219 .252 .24 .733 | .324 .364 .282 .797 | .121 .129 .118 .868 | .066 .072 .094 .878 | .098 .129 .142 .269 | .036 .039 .043 1 | .139 .136 .127 1 | .134 .124 .105 .787',
    '887 254 .094 602 | 1.358 1.342 .857 .512 | 768 468 60 .525',
  ],
].map(([v, ...texts]) => {
  const [front, back, column] = texts.map((t) => t.replaceAll('| ', '').split(' ').map(Number))
  return { v, front, back, plume: column.slice(0, 4), lit: column.slice(4, 8), puff: column.slice(8) }
})
export const hazeAt = (v, u) => {
  u.clockC.value = v - 432
  const at = AIRS.findLastIndex((a) => v >= a.v),
    a = AIRS[Math.max(0, at)],
    b = AIRS[Math.min(at + 1, AIRS.length - 1)]
  const k = b.v > a.v ? Math.min(1, Math.max(0, (v - a.v) / (b.v - a.v))) : 0
  for (const name of ['front', 'back'])
    u[name].value.forEach((o, i) => o.fromArray(a[name], i * 4).lerp(late.fromArray(b[name], i * 4), k))
  for (const name of ['plume', 'lit', 'puff'])
    u[name].value.fromArray(a[name]).lerp(late.fromArray(b[name]), k)
}
// Smoke from the last post: x, y, radius and strength in the picture. Thick bodies first.
const BODIES = [
  '60 250 230 1',
  '230 150 200 1',
  '330 380 230 1',
  '500 200 185 1',
  '560 60 170 1',
  '760 40 170 1',
  '925 55 118 .97',
  '968 172 72 .9',
  '590 330 105 .95',
  '90 560 260 1',
  '340 580 230 1',
  '550 500 150 1',
  '590 640 130 .6',
  // Wisps before tower and booster, and right of the tower.
  '800 150 92 1',
  '812 250 62 .65',
  '715 190 70 .9',
  '615 268 84 1',
  '694 262 58 .9',
  '890 330 62 .7',
  '925 415 44 .6',
  '860 260 60 .5',
  '60 720 190 1',
].map((l) => l.split(' ').map(Number))
// Light and opacity of the air before the country, of that before tower and booster, and the
// light on the smoke, each from the upper left to the lower right.
const list = (text) => text.replaceAll('| ', '').split(' ').map(Number)
const POST = {
  sky: list(
    '0.061 0.038 0 0.563 | 0.031 0.046 0.037 0.283 | 0 0.018 0.05 0.277 | 0.074 0.065 0.042 0.389 | 0.056 0.065 0.059 0.477 | 0.02 0.024 0.019 0.448 | 0.091 0.09 0.086 0.324 | 0 0 0 0.577 | 0 0 0 0.705',
  ),
  air: list(
    '0.054 0.055 0.056 0.12 | 0.03 0.032 0.041 0.119 | 0 0 0 0.12 | 0.074 0.073 0.073 0.12 | 0.047 0.056 0.056 0.165 | 0 0 0 0.128 | 0.053 0.052 0.052 0.121 | 0 0 0 0.139 | 0 0 0 0.124',
  ),
  smoke: list(
    '0.798 0.911 0.847 0 | 0.304 0.332 0.316 0 | 0.299 0.329 0.315 0 | 0.397 0.422 0.389 0 | 0.152 0.155 0.138 0 | 0.144 0.15 0.136 0 | 0 0 0 0 | 0.187 0.215 0.217 0 | 0.189 0.215 0.217 0',
  ),
}
// Fills the uniforms of the pass for running time `v`.
export function catchAt(v, u) {
  const past = v - 455.5
  BODIES.forEach(([x, y, r, k], i) =>
    u.body.value[i].set(x - 5 * past, y - 3 * past, r * (1 + 0.01 * past), k),
  )
  for (const name of ['sky', 'air', 'smoke']) u[name].value.forEach((o, i) => o.fromArray(POST[name], i * 4))
  u.clockC.value = v - 400
}
export const catchUniforms = (vec3, vec4) => {
  const many = (n) => ({ value: Array.from({ length: n }, vec4) })
  return { body: many(N), sky: many(9), air: many(9), smoke: many(9), clockC: { value: 0 } }
}
