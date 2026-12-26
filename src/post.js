import { smooth } from './mission'
import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
const vs = 'varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}'
const samplePass = `
 varying vec2 v;uniform sampler2D source; uniform vec2 stepUV;
 void main(){
 vec3 col=vec3(0.);
 for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
  vec3 c=texture2D(source,v+vec2(x,y)*stepUV*1.27).rgb;
  col+=min(c,vec3(12.))*(x==0?2.:1.)*(y==0?2.:1.);
 }
 gl_FragColor=vec4(col/16.,1.);
 }`
const temporal = `
 varying vec2 v;uniform sampler2D source,depth,prev,smoke; uniform bool hasSmoke;uniform vec2 stepUV;
 uniform mat4 invVP,lastVP,toOld,local; // all relative to the current camera
 uniform float history,len,shutter;uniform vec2 nf;
 uniform vec4 planet; // height km, change in height, ground travel km, active
 float distanceAt(vec2 p){
  float z=texture2D(depth,p).x;
  return nf.x*nf.y/(nf.y-z*(nf.y-nf.x));
 }
 // Catmull-Rom history lookup, which avoids the blur of repeated bilinear reads.
 vec3 sharp(vec2 p){
  vec2 size=1./stepUV,at=p*size,c=floor(at-.5)+.5,f=at-c;
  vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w12=w1+w2;
  vec2 a=(c-1.)*stepUV,b=(c+w2/w12)*stepUV,d=(c+2.)*stepUV;
  vec4 s=vec4(0.);
  s+=vec4(texture2D(prev,vec2(b.x,a.y)).rgb,1.)*w12.x*w0.y;
  s+=vec4(texture2D(prev,vec2(a.x,b.y)).rgb,1.)*w0.x*w12.y;
  s+=vec4(texture2D(prev,b).rgb,1.)*w12.x*w12.y;
  s+=vec4(texture2D(prev,vec2(d.x,b.y)).rgb,1.)*w3.x*w12.y;
  s+=vec4(texture2D(prev,vec2(b.x,d.y)).rgb,1.)*w12.x*w3.y;
  return s.rgb/s.a;
 }
 void main(){
  float z=texture2D(depth,v).r;
  vec4 w=invVP*vec4(v*2.-1.,z*2.-1.,1.);
  w/=w.w;
  vec3 p=(local*w).xyz;
  vec4 clip=(p.y>0.&&p.y<len&&length(p.xz)<8.8)?toOld*w:lastVP*w;
  // The planet turns under a backdrop that has no depth, so follow the ground point itself.
  if(planet.w>.5&&z>.99999){
   vec3 d=normalize(w.xyz);
   float r=6371.+planet.x,b=r*d.y,q=b*b-(r*r-6371.*6371.);
   if(d.y<0.&&q>0.){
    float hit=-b-sqrt(q);
    vec2 a=d.xz*hit/6371.,m=a+vec2(.40,-.9165)*planet.z/6371.;
    float drop=(dot(a,a)-dot(m,m))/(sqrt(max(0.,1.-dot(m,m)))+sqrt(max(0.,1.-dot(a,a))));
    vec3 was=d*hit+vec3((m-a).x,drop,(m-a).y)*6371.+vec3(0.,planet.y,0.);
    clip=lastVP*vec4(normalize(was)*length(w.xyz),1.);
   }
  }
  vec2 old=(clip.xy/clip.w)*.5+.5;
  vec2 vel=v-old;
  float speed=length(vel/stepUV);
  vec3 c=texture2D(source,v).rgb;
  if(!(c.r+c.g+c.b<60000.))c=vec3(0.);
  vec4 fog=vec4(0.);
  if(hasSmoke) {
   vec2 size=vec2(textureSize(smoke,0));
   // A 3x3 spline gather. It averages one full period of the march dither, which hides its grain.
   vec2 texel=v*size,corner=floor(texel),blend=fract(texel);
   vec2 lo=.5*(1.-blend)*(1.-blend),hi=.5*blend*blend,mid=1.-lo-hi;
   float weight=0.;
   for(int x=-1;x<2;x++)for(int y=-1;y<2;y++){
    vec2 cell=(corner+vec2(x,y)+.5)/size;
    vec2 k=vec2(x<0?lo.x:x>0?hi.x:mid.x,y<0?lo.y:y>0?hi.y:mid.y);
    float diff=abs(texture2D(depth,cell).r-z);
    float w=k.x*k.y/(.001+diff*55.);
    fog+=texture2D(smoke,cell)*w;
    weight+=w;
   }
   fog/=max(.00001,weight);
   c=c*(1.-fog.a)+fog.rgb;
  }
  if(!(c.r+c.g+c.b<60000.))c=vec3(0.);
  vec3 mn=c,mx=c;
  float d=distanceAt(v),ao=0.;
  for(int i=0;i<8;i++){
   vec2 dir=vec2(cos(float(i)*.785398),sin(float(i)*.785398));
   vec3 nei=texture2D(source,v+dir*stepUV*1.1).rgb;
   if(hasSmoke){vec4 plume=texture2D(smoke,v+dir*stepUV*2.);nei=nei*(1.-plume.a)+plume.rgb;}mn=min(mn,nei);mx=max(mx,nei);
   float delta=d-distanceAt(v+dir*stepUV*(2.+float(i%3)*2.));
   ao+=smoothstep(.0008,.005,delta/d)*(1.-smoothstep(.012,.045,delta/d));
  }
  c*=1.-ao*.050;
  vec3 before=max(vec3(0.),sharp(old));
  if(!(before.r+before.g+before.b<60000.))before=c;
  float mixIn=history*mix(1.,.62,smoothstep(1.,14.,speed));
  vec3 pad=(mx-mn)*.14+.008;
  if(any(greaterThan(abs(old-.5),vec2(.5))))mixIn=0.;
  c=mix(c,clamp(before,mn-pad,mx+pad),mixIn);
  if(speed>2.&&shutter>0.&&fog.a<.06){
   vec2 extent=vel*min(shutter,12./speed);
   vec3 blur=c*2.;
   for(int i=1;i<=4;i++)blur+=texture2D(source,v-extent*float(i)*.25).rgb;
   c=mix(c,blur/6.,smoothstep(2.,14.,speed)*.67);
  }
  gl_FragColor=vec4(c,1.);
 }`
const grade = `
 varying vec2 v;uniform sampler2D source,b1,b2,b3;uniform vec4 look,mist;uniform vec3 tint;uniform float drift,soft;
 float cell(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec4 h=fract(sin(vec4(dot(i,vec2(12.9,78.2)),dot(i+vec2(1.,0.),vec2(12.9,78.2)),dot(i+vec2(0.,1.),vec2(12.9,78.2)),dot(i+vec2(1.),vec2(12.9,78.2))))*4375.5);return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);}
 float rnd(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
 void main(){
  vec3 col=texture2D(source,v).rgb;
  vec2 px=1./vec2(textureSize(source,0));
  vec3 avg=(texture2D(source,v+px).rgb+texture2D(source,v-px).rgb+texture2D(source,v+vec2(px.x,-px.y)).rgb+texture2D(source,v+vec2(-px.x,px.y)).rgb)*.25;
  col=max(vec3(0.),col+mix(clamp((col-avg)*.35,-.034,.055),(avg-col)*.72,min(soft,1.)));
  vec3 glow=texture2D(b1,v).rgb*.25+texture2D(b2,v).rgb*.4+texture2D(b3,v).rgb*.35;
  col+=max(vec3(0.),glow-.29)*.149;
  if(mist.a>.002){
   // Steam drifting across the lens itself.
   vec2 q=vec2(v.x*1.78,v.y)*2.2+vec2(drift*.22,-drift*.16);
   float n=cell(q)*.5+cell(q*2.1+3.)*.28+cell(q*4.3+7.)*.14+cell(q*8.9)*.08;
   float hold=mist.a*mix(1.,mix(1.35,.35,smoothstep(.0,.70,v.x)),clamp(soft-1.,0.,1.));
   float k=clamp(hold*1.7-(1.-n)*1.15*(1.-min(hold,1.)),0.,1.);k=k*k*(3.-2.*k);
   col=mix(col,mist.rgb*(.72+.5*n)*(.8+.35*v.y+.18*v.x),min(k,.97));
  }
  col*=1.0-look.w*dot(v-.5,v-.5);
  col*=1.12*look.x*tint;
  col=clamp((col*(2.51*col+.03))/(col*(2.43*col+.59)+.14),0.,1.);
  col=mix(vec3(dot(col,vec3(.2126,.7152,.0722))),col,look.z);
  col=pow(max(col,vec3(0.)),vec3(look.y));
  col+=vec3(.003,.012,.023)*(1.-col);
  gl_FragColor=vec4(col+(rnd(gl_FragCoord.xy)-.5)/210.,1.);
 }`
function pass(fragmentShader, uniforms) {
  return new FullScreenQuad(
    new T.ShaderMaterial({
      vertexShader: vs,
      fragmentShader,
      uniforms,
      depthTest: false,
      depthWrite: false,
    }),
  )
}
const halton = [
  [0.5, 1 / 3],
  [0.25, 2 / 3],
  [0.75, 1 / 9],
  [0.125, 4 / 9],
  [0.625, 7 / 9],
  [0.375, 2 / 9],
  [0.875, 5 / 9],
  [0.0625, 8 / 9],
]
export function pipeline(renderer, vol) {
  const type =
    renderer.extensions.has('EXT_color_buffer_float') ||
    renderer.extensions.has('EXT_color_buffer_half_float')
      ? T.HalfFloatType
      : T.UnsignedByteType
  const make = () => new T.WebGLRenderTarget(1, 1, { type, depthBuffer: false })
  const rt = make()
  rt.depthBuffer = true
  // Moving silhouettes outrun the temporal filter, so geometry is also multisampled.
  rt.samples = matchMedia('(pointer:coarse)').matches ? 0 : 4
  rt.depthTexture = new T.DepthTexture(1, 1, T.UnsignedIntType)
  let prev = make(),
    next = make(),
    frame = 0,
    settled = 0
  const bloom = [make(), make(), make()],
    val = (value) => ({ value }),
    matrix = () => val(new T.Matrix4())
  const px = val(new T.Vector2()),
    src = val(null),
    u = {
      source: val(rt.texture),
      smoke: val(null),
      hasSmoke: val(false),
      prev: val(null),
      depth: val(rt.depthTexture),
      stepUV: px,
      invVP: matrix(),
      lastVP: matrix(),
      toOld: matrix(),
      local: matrix(),
      len: val(71),
      nf: val(new T.Vector2()),
      history: val(0),
      shutter: val(0.24),
      planet: val(new T.Vector4()),
    }
  const taa = pass(temporal, u),
    down = pass(samplePass, { stepUV: px, source: src })
  const output = pass(grade, {
    source: src,
    b1: val(bloom[0].texture),
    b2: val(bloom[1].texture),
    b3: val(bloom[2].texture),
    look: val(new T.Vector4(1, 0.47, 1.03, 0.42)),
    tint: val(new T.Vector3(1, 1, 1)),
    mist: val(new T.Vector4()),
    drift: val(0),
    soft: val(0),
  })
  let lastKm = 0,
    lastDay = 0
  const old = new T.Matrix4(),
    vp = new T.Matrix4(),
    at = new T.Matrix4(),
    inv = new T.Matrix4(),
    lastFull = new T.Matrix4()
  return (scene, camera, vehicle, height, reset, blur = true, s, high, sun, clock, alt, day) => {
    const w = renderer.domElement.width,
      h = renderer.domElement.height
    if (rt.width !== w || rt.height !== h) {
      for (const r of [rt, prev, next]) r.setSize(w, h)
      bloom.forEach((r, i) => r.setSize(Math.max(1, w >> (2 + i)), Math.max(1, h >> (2 + i))))
      reset = true
    }
    camera.updateMatrixWorld()
    vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    const j = halton[frame++ % 8],
      proj = camera.projectionMatrix
    proj.elements[8] += ((j[0] - 0.5) * 2) / w
    proj.elements[9] += ((j[1] - 0.5) * 2) / h
    camera.projectionMatrixInverse.copy(proj).invert()
    renderer.setRenderTarget(rt)
    renderer.render(scene, camera)

    u.smoke.value = vol.render(renderer, camera, rt, s, high, sun, clock)
    u.hasSmoke.value = true
    // Positions kilometres from the origin lose sub-pixel precision in 32-bit shaders,
    // so every reprojection matrix is composed here, relative to the eye.
    at.makeTranslation(camera.position.x, camera.position.y, camera.position.z)
    if (reset) {
      lastFull.copy(vp)
      old.copy(vehicle.matrixWorld)
    }
    u.invVP.value.multiplyMatrices(vp, at).invert()
    u.lastVP.value.multiplyMatrices(lastFull, at)
    u.nf.value.set(camera.near, camera.far)
    inv.copy(vehicle.matrixWorld).invert()
    u.local.value.multiplyMatrices(inv, at)
    u.toOld.value.multiplyMatrices(lastFull, old).multiply(u.local.value)
    u.len.value = height
    const km = Math.max(0.03, alt * 0.001)
    u.planet.value.set(km, reset ? 0 : km - lastKm, reset ? 0 : (day - lastDay) * 40000, km > 14 ? 1 : 0)
    lastKm = km
    lastDay = day
    settled = reset ? 0 : settled + 1
    // A running mean converges quickly after a cut, then settles into a short window.
    u.history.value = 1 - 1 / Math.min(settled + 1, 12)
    u.shutter.value = reset || !blur ? 0 : 0.27
    u.prev.value = prev.texture
    px.value.set(1 / w, 1 / h)
    renderer.setRenderTarget(next)
    taa.render(renderer)
    lastFull.copy(vp)
    old.copy(vehicle.matrixWorld)
    ;[prev, next] = [next, prev]
    let from = prev
    for (const to of bloom) {
      src.value = from.texture
      px.value.set(1 / from.width, 1 / from.height)
      renderer.setRenderTarget(to)
      down.render(renderer)
      from = to
    }
    const grade = s.cast?.look
    if (grade) output.material.uniforms.look.value.fromArray(grade)
    else output.material.uniforms.look.value.set(1, 0.47, 1.03, 0.42)
    if (grade && s.cast.tint) output.material.uniforms.tint.value.fromArray(s.cast.tint)
    else output.material.uniforms.tint.value.set(1, 1, 1)
    // The programme reached its viewers softened by long lenses and video compression.
    output.material.uniforms.soft.value = s.cast
      ? 1 + (s.cast.id === 'ring' ? smooth(442.5, 438.5, s.v) : 0)
      : 0
    const fog = grade && s.cast.mistAt?.(s.v)
    if (fog) output.material.uniforms.mist.value.fromArray(fog)
    else output.material.uniforms.mist.value.set(0, 0, 0, 0)
    output.material.uniforms.drift.value = s.cast ? s.v : 0
    src.value = prev.texture
    renderer.setRenderTarget(null)
    output.render(renderer)
  }
}
