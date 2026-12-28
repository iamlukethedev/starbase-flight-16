import * as T from 'three'
import { smooth } from './mission'
import { medium, over } from './steam'
// What is left of a vehicle the tower did not catch: a fireball that runs up the falling hull, rolls over into
// a column of black smoke, and throws steel, burning scraps and sparks across the pad. Everything is worked
// out from the seconds since impact, so it looks the same at any frame rate.
const blast = `
 uniform float age,girth,tall;
 uniform vec3 axis,foot;
 // Distance into the cloud (0 at its skin, 1 at its heart) and how far up the fireball a point stands.
 float bulk(vec3 p,out float high){
  float grow=1.-exp(-age*3.4);
  // The hull burns along its whole length first, then the fire gathers into one ball and rises.
  float run=tall*exp(-age*1.5);
  vec3 a=foot+axis*(tall*.42-run*.42),b=a+axis*run;
  float rise=30.*(1.-exp(-age*.8))+4.2*age;
  a.y=max(a.y,9.)+rise*.75;b.y+=rise;
  vec3 drift=vec3(-1.6,0.,1.1)*age*smoothstep(0.,60.,p.y);
  vec3 q=p-drift-a,d=b-a;
  float h=clamp(dot(q,d)/max(dot(d,d),.01),0.,1.);
  float R=(39.*grow+2.6*age)*girth*mix(1.,.86,h);
  q-=d*h;
  // A rolling ball is wider than it is tall, and hollow underneath.
  q.y*=1.+.18*smoothstep(.8,3.,age);
  float ball=1.-length(q)/R;
  ball-=.42*smoothstep(1.2,3.6,age)*smoothstep(-.1,-.9,q.y/R)*smoothstep(.75,.1,length(q.xz)/R);
  // The stem it draws up behind it.
  float r=length(p.xz-drift.xz-foot.xz),top=max(a.y,1.);
  float stem=1.-r/((10.+8.*grow+12.*smoothstep(26.,0.,p.y))*girth)-2.*(1.-smoothstep(.15,1.1,age)*smoothstep(top+14.,top-12.,p.y));
  // Dust and smoke pushed out over the concrete.
  float reachOut=(24.+58.*(1.-exp(-age*1.5)))*girth;
  float skirt=min(1.-p.y/((6.+5.*grow)*(.55+.7*smoothstep(.3,1.,r/reachOut))),(1.-r/reachOut)*4.)*.8-1.5*smoothstep(.25,0.,age);
  high=ball;
  return max(ball,max(stem*.62,skirt*.7));
 }
 vec2 cloud(vec3 p,bool fine){
  float high,d=bulk(p,high);
  if(d<-.75)return vec2(0.);
  // Billows climb faster than the cloud and turn over as they go.
  vec3 q=p;q.y-=age*9.+5.*(1.-exp(-age*3.));
  float turn=.32*sin(p.y*.035-age*.9);
  q.xz=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*q.xz;
  float n=texture(field,q*.0092+vec3(.13,.4,.7)).r-.5,m=texture(field,q*.024+vec3(.6,-.02*age,.2)).r-.5;
  float e=d*1.35+n*1.6+m*1.05;
  float g=0.;
  if(fine){g=texture(field,q*.066+vec3(0.,-.05*age,.4)).g-.5;e+=g*.46+(texture(field,q*.17).g-.5)*.22;}
  float dense=smoothstep(.0,mix(.16,.5,smoothstep(2.,7.,age)),e-.12);
  // Fire lives where the cloud is deep and turbulent, and dies from the skin inwards.
  float hot=high*.8+n*1.7+m*1.9+g*1.3+.30-mix(-.12,1.02,smoothstep(.05,3.6,age))-.26*max(0.,age-2.9);
  return vec2(dense,hot);
 }
 vec3 burn(float h){
  vec3 c=mix(vec3(.55,.045,.004),vec3(3.2,.50,.035),smoothstep(0.,.42,h));
  c=mix(c,vec3(5.4,1.45,.16),smoothstep(.36,1.05,h));
  return mix(c,vec3(9.,4.9,1.7),smoothstep(1.05,1.75,h));
 }
 void main(){
  vec3 ray;float a,b;
  if(!span(ray,a,b))discard;
  float ds=(b-a)/STEPS;
  vec3 p=origin+ray*(a+ds*dither());
  vec3 sum=vec3(0.);float tr=1.;
  float mu=dot(ray,sunLocal),phase=.6+.2*hg(mu,.4);
  vec3 heart=foot+vec3(0.,14.+24.*(1.-exp(-age*.8)),0.);
  float glow=exp(-age*.75);
  for(int i=0;i<int(STEPS);i++){
   vec2 c=cloud(p,true);
   if(c.x>.004){
    float shade=cloud(p+sunLocal*4.,false).x*4.+cloud(p+sunLocal*12.,false).x*9.+cloud(p+sunLocal*27.,false).x*16.;
    float low=smoothstep(16.,1.,p.y);
    vec3 soot=mix(mix(vec3(.085,.072,.066),vec3(.20,.18,.168),smoothstep(2.,9.,age)),vec3(.62,.54,.45),low*.75);
    vec3 lum=soot*(vec3(1.2,1.1,.98)*phase*(exp(-shade*.16)*.85+exp(-shade*.03)*.2)+vec3(.13,.16,.21)*(.5+.5*smoothstep(0.,70.,p.y)));
    // Smoke beside the fire is lit by it.
    lum+=soot*vec3(9.,2.6,.5)*glow*exp(-length(p-heart)*.036);
    float f=smoothstep(-.02,.14,c.y);
    lum=mix(lum,burn(c.y)*mix(.62,.75,smoothstep(0.,2.5,age)),f);
    float alpha=1.-exp(-c.x*ds*mix(.36,.2,smoothstep(2.,9.,age)));
    sum+=tr*lum*alpha;tr*=1.-alpha;
    if(tr<.012)break;
   }
   p+=ray*ds;
  }
  // The first instant outshines the lens.
  float flash=exp(-age*16.);
  vec3 near=origin+ray*clamp(dot(heart-origin,ray),a,b);
  sum+=vec3(9.,7.2,5.)*flash*exp(-length(near-heart)*.085);
  gl_FragColor=vec4(sum,1.-tr);
 }`
// Burning scraps with their smoke, and sparks: soft discs along paths thrown from the impact.
const scrapVertex = `
 attribute vec4 way;attribute vec4 kind; // velocity and birth; lag, seed, spark, size
 uniform float age,girth;uniform vec3 foot;
 varying vec2 at;varying vec4 look;
 vec3 path(float t){
  vec3 v=way.xyz*girth;float drag=mix(.32,.75,kind.z);
  vec3 p=foot+vec3(0.,9.,0.)+v*(1.-exp(-t*drag))/drag;
  p.y-=(9.81/drag)*(t-(1.-exp(-t*drag))/drag);
  return p;
 }
 void main(){
  at=position.xy*2.;
  float t=age-way.w-kind.x*mix(1.,.06,kind.z);
  vec3 p=path(max(t,0.)),q=path(max(t-.02,0.));
  float down=step(p.y,.4);p.y=max(p.y,.4);
  float old=kind.x; // seconds behind the head of the trail
  p+=vec3(-1.2,1.8,.8)*old*(1.-kind.z);
  float r=mix(.55+old*2.3,.16,kind.z)*kind.w;
  float alive=step(0.,t)*mix(smoothstep(6.4,3.2,age),smoothstep(1.7,.5,age),kind.z)*(1.-down*.8*(1.-step(old,.02)));
  look=vec4(old,kind.y,kind.z,alive);
  vec4 eye4=viewMatrix*vec4(p,1.);
  vec2 side=(viewMatrix*vec4(p-q,0.)).xy;
  // Sparks are drawn out along their flight.
  float pull=clamp(length(side)*1.4,0.,3.2)*kind.z;
  vec2 along=normalize(side+vec2(1e-5,0.));
  eye4.xy+=mat2(along,vec2(-along.y,along.x))*(position.xy*2.*r*vec2(1.+pull/max(r,.05)*.5,1.));
  gl_Position=projectionMatrix*eye4;
 }`
const scrapFragment = `
 uniform float age;varying vec2 at;varying vec4 look;
 void main(){
  if(look.w<.01)discard;
  float r=length(at);
  if(r>1.)discard;
  float far=length(reach(gl_FragCoord.xy/size));
  vec4 here=inverseCamera*vec4(gl_FragCoord.xy/size*2.-1.,gl_FragCoord.z*2.-1.,1.);
  if(length(here.xyz/here.w)>far+1.)discard;
  if(look.z>.5){gl_FragColor=vec4(vec3(9.,3.6,.9)*(1.-r)*look.w,0.);return;}
  float hot=smoothstep(.38,.0,look.x);
  float n=texture(field,vec3(at*.11+look.y,look.y*3.+look.x*.3)).r;
  float a=smoothstep(1.,.15,r+(n-.5)*1.3)*mix(.42*smoothstep(1.5,.2,look.x)*smoothstep(1.3,2.4,age),.95,hot)*look.w;
  vec3 c=mix(vec3(.17,.155,.145),mix(vec3(3.8,.8,.08),vec3(9.,4.8,1.4),1.-r),hot);
  gl_FragColor=vec4(c*a,a);
 }`
function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export function explosion(scene, m, vol, compact, volume) {
  const val = (value) => ({ value })
  const shared = { age: val(0), girth: val(1), foot: val(new T.Vector3()) }
  const place = new T.Group()
  scene.add(place)
  const fire = volume(
    vol,
    blast,
    { ...shared, tall: val(71), axis: val(new T.Vector3(0, 1, 0)) },
    compact ? 34 : 72,
  )
  fire.o.visible = false
  const r = random(41)
  // Scraps: a head and the smoke behind it. Then sparks.
  const way = [],
    kind = [],
    trails = compact ? 12 : 22,
    beads = compact ? 14 : 22
  const thrown = (fast, up) => {
    const a = r() * Math.PI * 2,
      v = fast * (0.35 + 0.65 * r())
    return [Math.cos(a) * v, up * (0.35 + 0.65 * r()), Math.sin(a) * v]
  }
  for (let i = 0; i < trails; i++) {
    const v = thrown(38, 46),
      seed = r(),
      wide = 0.7 + r() * 0.9
    for (let k = beads - 1; k >= 0; k--) {
      way.push(...v, 0.05)
      kind.push((k / beads) * 1.5, seed, 0, wide)
    }
  }
  for (let i = 0; i < (compact ? 90 : 220); i++) {
    way.push(...thrown(78, 62), r() * 0.25)
    kind.push(0, r(), 1, 0.7 + r())
  }
  const quads = new T.InstancedBufferGeometry()
  const flat = new T.PlaneGeometry(1, 1)
  quads.index = flat.index
  quads.setAttribute('position', flat.attributes.position)
  quads.setAttribute('way', new T.InstancedBufferAttribute(new Float32Array(way), 4))
  quads.setAttribute('kind', new T.InstancedBufferAttribute(new Float32Array(kind), 4))
  quads.instanceCount = way.length / 4
  const scraps = new T.Mesh(
    quads,
    new T.ShaderMaterial({
      uniforms: { ...vol.uniforms, ...shared },
      vertexShader: scrapVertex,
      fragmentShader: medium + scrapFragment,
      side: T.DoubleSide,
      ...over,
    }),
  )
  scraps.frustumCulled = scraps.visible = false
  vol.local.add(scraps)
  // Torn plates of the hull, a few of them large.
  const plates = [1.1, 0.7, 0.4].map((arc, k) => {
    const long = [9, 5, 2.4][k],
      g = new T.CylinderGeometry(4.5, 4.5, long, 10, 3, true, 0, arc * 1.6),
      p = g.attributes.position
    g.translate(0, 0, -4.1)
    // Crumpled, with a ragged edge.
    for (let i = 0; i < p.count; i++) {
      const w = Math.sin(p.getX(i) * 2.3 + p.getY(i) * 1.7 + k) * 0.34
      p.setXYZ(i, p.getX(i) + w, p.getY(i) + (r() - 0.5) * long * 0.16, p.getZ(i) + w * 1.3)
    }
    g.computeVertexNormals()
    const count = [7, 16, 40][k]
    const o = new T.InstancedMesh(
      g,
      new T.MeshStandardMaterial({ color: 0x6b6764, metalness: 0.7, roughness: 0.5, side: T.DoubleSide }),
      count,
    )
    o.castShadow = o.receiveShadow = true
    o.frustumCulled = o.visible = false
    o.userData.paths = Array.from({ length: count }, () => ({
      v: thrown([22, 34, 48][k], [26, 38, 46][k]),
      from: r() * 0.8,
      spin: new T.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(),
      rate: (2 + r() * 6) * (r() < 0.5 ? -1 : 1),
      scale: 0.7 + r() * 0.6,
    }))
    place.add(o)
    return o
  })
  const at = new T.Vector3(),
    q = new T.Quaternion(),
    one = new T.Vector3(),
    matrix = new T.Matrix4()
  const parts = [fire.o, scraps, ...plates]
  let warmed = false
  return {
    // Built during the approach, so that the first explosion does not hold the picture up.
    warm(renderer, cam) {
      if (warmed) return
      warmed = true
      for (const o of parts)
        renderer.compileAsync(o, cam, o.parent === place ? scene : vol.local).catch(() => {})
    },
    set(crash, clock) {
      const on = !!crash && crash.boom !== null
      for (const o of parts) o.visible = on
      if (!on) return 0
      const age = crash.t - crash.boom + 1e-3,
        size = crash.ship ? 0.86 : 1
      const lean = Math.hypot(...crash.lean),
        [lx, lz] = crash.lean.map((x) => (lean ? x / lean : 0))
      shared.age.value = age
      shared.girth.value = size
      shared.foot.value.set(crash.x, crash.y, crash.z)
      const axis = fire.u.axis.value.set(Math.sin(lean) * lx, Math.cos(lean), Math.sin(lean) * lz)
      fire.u.tall.value = crash.height
      const wide = (62 + 30 * smooth(0, 3, age) + 5 * age) * size + 12
      fire.u.low.value.set(crash.x - wide, 0.05, crash.z - wide)
      fire.u.top.value.set(crash.x + wide, Math.max(crash.height + 45, 95) + 11 * age, crash.z + wide)
      fire.place(place, clock)
      for (const o of plates) {
        o.userData.paths.forEach((f, i) => {
          const drag = 0.22,
            flight = (1 - Math.exp(-age * drag)) / drag
          at.copy(axis)
            .multiplyScalar(f.from * crash.height)
            .add(shared.foot.value)
          at.x += f.v[0] * flight * size
          at.z += f.v[2] * flight * size
          const start = at.y
          at.y += f.v[1] * flight - 4.9 * age * age
          // Where it comes down it stays.
          let turned = age
          if (at.y < 0.7) {
            at.y = 0.7
            turned = (f.v[1] + Math.sqrt(f.v[1] ** 2 + 19.6 * start)) / 9.8
          }
          q.setFromAxisAngle(f.spin, f.rate * Math.min(age, turned) + i)
          o.setMatrixAt(i, matrix.compose(at, q, one.setScalar(f.scale * smooth(0.02, 0.2, age))))
        })
        o.instanceMatrix.needsUpdate = true
      }
      return age
    },
  }
}
