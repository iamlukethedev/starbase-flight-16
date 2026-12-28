import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { smooth } from './mission'
import { launchCloud, cloudAt, cloudUniforms } from './launchcloud'
import { catchCloud, catchAt, catchUniforms, ringHaze, ringUniforms, hazeAt } from './catchcloud'
import { openMist, openUniforms } from './openview'
import { padCloud, padUniforms } from './padcloud'
import { catchPaint, paintUniforms } from './catchpaint'
import { catchMist, mistUniforms } from './catchmist'
import { puffNoise, puffGlsl } from './puffs'
import { exposure } from './hullview'

const vertex = 'varying vec2 uv0;void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}'
// Shared by every participating medium: ray setup, dithering and the depth-limited segment.
export const medium = `
 precision highp sampler3D;
 uniform sampler3D field;
 uniform sampler2D depth;
 uniform mat4 inverseCamera;
 uniform vec3 eye,sun;
 uniform float jitter;
 uniform vec2 size;
 float dither(){return fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+jitter);}
 vec3 reach(vec2 v){
  float z=texture2D(depth,v).r;
  vec4 hit=inverseCamera*vec4(v*2.-1.,z*2.-1.,1.);
  return hit.xyz/hit.w; // relative to the eye
 }
 float hg(float mu,float g){return (1.-g*g)/pow(1.+g*g-2.*g*mu,1.5);}
`
export const over = {
  transparent: true,
  depthTest: false,
  depthWrite: false,
  blending: T.CustomBlending,
  blendSrc: T.OneFactor,
  blendDst: T.OneMinusSrcAlphaFactor,
  blendSrcAlpha: T.OneFactor,
  blendDstAlpha: T.OneMinusSrcAlphaFactor,
}
// The deluge cloud. Two wings leave the flame trench, climb and roll outward.
const billow = `
varying vec2 uv0;
uniform float age,power,strength,fire,steps,turn,lens;
float shape(vec3 q,out float dist){
 float t=age;
 q.x-=.5*t;q.z+=t*.55;
 dist=abs(q.x);
 float front=min(24.+t*34.,300.);
 float u=dist/front;
 // Height profile: low at the pad, tallest just behind the rolling front.
 float crest=(9.+min(t,9.)*11.5)*smoothstep(-.12,.78,u)*(1.-smoothstep(.86,1.08,u))+4.+.7*t;
 float halfWidth=(15.+t*3.4)*(.62+.72*smoothstep(0.,.7,u));
 float lift=max(0.,t-11.)*2.4;
 float y=(q.y-lift*.55)/max(4.,crest);
 float z=q.z/halfWidth;
 float body=1.-sqrt(y*y*1.02+z*z);
 return min(body,(front*1.04-dist)/34.);
}
float density(vec3 p,bool fine){
 vec3 q=p/power;
 q.xz=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*q.xz;
 float dist;
 float body=shape(q,dist);
 if(body<-.62)return 0.;
 float t=age,side=sign(q.x);
 vec3 f=q;
 f.x-=side*t*6.8;f.y-=t*4.4;
 // Curl the lookup around the wing so lobes tumble instead of sliding.
 float a=.22*sin(q.y*.03+t*.25)+.16*sin(dist*.021-t*.4);
 f.yz=mat2(cos(a),sin(a),-sin(a),cos(a))*f.yz;
 vec4 n=vec4(texture(field,f*.0043+vec3(.21,.47,.83)).r,texture(field,f*.0109+vec3(.5,-.006*t,.1)).r,0.,0.);
 float d=body*1.62+(n.x-.5)*1.72+(n.y-.5)*1.02;
 if(fine){
  float g=texture(field,f*.031+vec3(0.,-.01*t,.3)).g;
  d+=(g-.5)*.40+(texture(field,f*.083).g-.5)*.20;
 }
 float soft=mix(.055,.55,smoothstep(9.,26.,t));
 return smoothstep(0.,soft,d-.10)*smoothstep(-.5,1.5,p.y);
}
void main(){
 vec3 delta=reach(uv0);
 vec3 ray=normalize(delta);
 vec3 hi=vec3(min(345.,age*36.+60.),165.,mix(min(150.,48.+age*8.),min(345.,age*36.+60.),step(.01,turn)))*power;
 vec3 lo=vec3(-hi.x,.05,-hi.z);
 vec3 a=(lo-eye)/ray,b=(hi-eye)/ray,near=min(a,b),far=max(a,b);
 float begin=max(0.,max(near.x,max(near.y,near.z)));
 float end=min(length(delta),min(far.x,min(far.y,far.z)));
 if(begin>=end)discard;
 float ds=(end-begin)/steps;
 vec3 pos=eye+ray*(begin+ds*dither());
 float mu=dot(ray,sun),phase=.62+.20*hg(mu,.42)+.10*hg(mu,-.25);
 vec3 sum=vec3(0.);
 float tr=1.;
 for(int i=0;i<90;i++){
  if(float(i)>=steps||tr<.012)break;
  // Steam thins out right at the lens, so a view from inside the cloud keeps its subject.
  float d=density(pos,true)*smoothstep(lens*.3,lens,distance(pos,eye)+.01);
  if(d>.004){
   float s=power;
   float occ=density(pos+sun*2.2*s,true)*4.4+density(pos+sun*8.*s,false)*6.5+density(pos+sun*18.*s,false)*11.+density(pos+sun*36.*s,false)*17.;
   occ*=strength;
   float direct=exp(-occ*.23)*.86+exp(-occ*.040)*.18;
   vec3 q=pos/power;
   float open=density(pos+vec3(0.,9.*s,0.),false);
   vec3 ambient=mix(vec3(.090,.112,.145),vec3(.10,.082,.064)*.55,open)*(.55+.45*smoothstep(0.,50.,q.y));
   // Dust and shredded concrete tint the recesses close to the ground.
   float dirt=smoothstep(.35,.95,texture(field,q*.0058+vec3(.3,.1,-.01*age)).r)*(1.-smoothstep(14.,72.,q.y));
   vec3 tint=mix(vec3(.98,.985,1.),vec3(.80,.68,.54),dirt*.85);
   vec3 lum=tint*(ambient+vec3(1.06,.985,.885)*direct*phase);
   vec3 f=q-vec3(sign(q.x)*(26.+max(0.,age-2.)*3.),5.,0.);
   float ember=exp(-dot(f*vec3(.024,.080,.05),f*vec3(.024,.080,.05)));
   float lick=smoothstep(.36,.86,texture(field,vec3(q.x*.011-sign(q.x)*age*.33,q.y*.016-age*.13,q.z*.013)).r);
   lick*=lick*(3.-2.*lick);
   lum+=fire*vec3(7.5,1.75,.10)*ember*(.02+lick*lick*1.7);
   lum+=fire*vec3(1.5,.46,.08)*exp(-length(q*vec3(.9,1.2,1.))*.034)*.62;
   float alpha=1.-exp(-d*ds*.155*strength/power);
   sum+=lum*(alpha*tr);
   tr*=1.-alpha;
  }
  pos+=ray*ds;
 }
 gl_FragColor=vec4(sum,1.-tr);
}`
// Fair-weather cumulus between 1.1 and 2 km. The game flies past them on both legs.
const cumulus = `
varying vec2 uv0;
uniform float steps,base,shift,clock,quiet;
#define steps0 (84./steps)
uniform sampler2D skyView;
float cloud(vec3 p,bool fine){
 float h=(p.y-1150.)/620.;
 if(h<0.||h>1.)return 0.;
 vec3 q=p;q.x+=clock*4.+shift;
 float place=texture(field,vec3(q.xz/14800.,.37)).r;
 float cell=texture(field,vec3(q.xz/5600.,.11)).r;
 float clear=smoothstep(900.,2600.,length(p.xz))*.5+.5;
 float d=(cell*.50+place*.66)*clear-.68-quiet;
 // Flat bases and rounded tops.
 d-=.36*h*h;
 if(d<-.16)return 0.;
 d+=(texture(field,q/900.).r-.5)*.30*(.35+h);
 if(fine)d+=((texture(field,q/310.).r-.5)*.13+(texture(field,q/118.).g-.5)*.055)*(.4+h);
 return smoothstep(0.,.13,d)*smoothstep(0.,.05,h);
}
void main(){
 vec3 delta=reach(uv0);
 vec3 ray=normalize(delta);
 vec3 at=eye;at.y+=base;
 float a=(1150.-at.y)/ray.y,b=(1770.-at.y)/ray.y;
 float begin=max(0.,min(a,b)),end=min(max(a,b),length(delta));
 if(length(delta)>120000.)end=max(a,b);
 end=min(end,min(begin+9000.,46000.));
 if(begin>=end||begin>42000.)discard;
 // Long strides through clear air, short ones inside a cloud.
 float t=begin+clamp(begin*.012,34.,380.)*2.*dither();
 float mu=dot(ray,sun),phase=.55+.24*hg(mu,.55)+.08*hg(mu,-.2);
 vec3 sum=vec3(0.);
 float tr=1.;
 for(int i=0;i<84;i++){
  if(float(i)>=steps||tr<.02||t>end)break;
  float ds=clamp(t*.012,34.,380.)*steps0;
  vec3 p=at+ray*t;
  float d=cloud(p,true);
  if(d>.003){
   float occ=cloud(p+sun*70.,true)*70.+cloud(p+sun*190.,false)*130.+cloud(p+sun*420.,false)*240.;
   float direct=exp(-occ*.016)*.72+exp(-occ*.0035)*.28;
   float h=(p.y-1150.)/620.;
   vec3 lum=vec3(1.18,1.10,1.0)*direct*phase+mix(vec3(.17,.20,.24),vec3(.19,.25,.34),h);
   float alpha=1.-exp(-d*ds*.017);
   sum+=lum*alpha*tr;
   tr*=1.-alpha;
  }
  else ds*=1.9;
  t+=ds;
 }
 float haze=exp(-begin*.000034);
 float edge=1.-smoothstep(26000.,42000.,begin);
 vec2 uv=vec2(atan(ray.z,ray.x)/6.2831853+.5,.5+.5*sign(ray.y)*sqrt(abs(asin(clamp(ray.y,-1.,1.))/1.5708)));
 vec3 sky=textureLod(skyView,uv,0.).rgb;
 float cover=(1.-tr)*edge;
 gl_FragColor=vec4(mix(sky*(1.-tr),sum,haze)*edge,cover);
}`
export function volumes(manager, compact) {
  const field = new T.Data3DTexture(null, 96, 96, 96)
  field.format = T.RGFormat
  field.wrapS = field.wrapT = field.wrapR = T.RepeatWrapping
  field.minFilter = field.magFilter = T.LinearFilter
  field.unpackAlignment = 1
  new T.FileLoader(manager).setResponseType('arraybuffer').load('/billow.bin', (bytes) => {
    field.image.data = new Uint8Array(bytes)
    field.needsUpdate = true
  })
  const target = new T.WebGLRenderTarget(1, 1, {
    depthBuffer: false,
    type: T.HalfFloatType,
  })
  const val = (value) => ({ value })
  const uniforms = {
    field: val(field),
    depth: val(null),
    eye: val(new T.Vector3()),
    sun: val(new T.Vector3()),
    inverseCamera: val(new T.Matrix4()),
    size: val(new T.Vector2()),
    jitter: val(0),
    skyView: val(null),
  }
  const pass = (fragmentShader, extra) =>
    new FullScreenQuad(
      new T.ShaderMaterial({
        uniforms: { ...uniforms, ...extra },
        vertexShader: vertex,
        fragmentShader: medium + fragmentShader,
        ...over,
      }),
    )
  const plumeU = {
    age: val(0),
    power: val(1),
    strength: val(1),
    fire: val(0),
    turn: val(0),
    lens: val(0),
    steps: val(compact ? 26 : 80),
  }
  const cloudU = {
    base: val(0),
    shift: val(0),
    clock: val(0),
    quiet: val(0),
    steps: val(compact ? 24 : 76),
  }
  const puffs = val(puffNoise())
  const castU = {
    puffs,
    T: val(0),
    thin: val(1),
    steps: val(compact ? 70 : 170),
    ...cloudUniforms(
      () => new T.Vector3(),
      () => new T.Vector4(),
      () => new T.Vector2(),
    ),
  }
  const steam = pass(billow, plumeU),
    lens = exposure(),
    castSteam = pass(puffGlsl + launchCloud, { ...castU, ...lens }),
    padU = padUniforms(castU),
    padSteam = pass(puffGlsl + padCloud, padU),
    caughtU = {
      puffs,
      steps: val(compact ? 56 : 110),
      ...catchUniforms(
        () => new T.Vector3(),
        () => new T.Vector4(),
      ),
    },
    mistU = mistUniforms(
      () => new T.Vector3(),
      () => new T.Vector4(),
      { puffs, steps: val(compact ? 60 : 120) },
    ),
    caught = pass(puffGlsl + catchMist, mistU),
    thinned = pass(puffGlsl + catchCloud, caughtU),
    ghostU = paintUniforms(
      () => new T.Vector3(),
      () => new T.Vector4(),
      puffs,
    ),
    ghosted = pass(puffGlsl + catchPaint, ghostU),
    openU = openUniforms({ puffs }),
    opened = pass(puffGlsl + openMist, openU),
    ringU = ringUniforms(() => new T.Vector4()),
    ringed = pass(ringHaze, ringU),
    clouds = pass(cumulus, cloudU)
  // Exhaust, frost and plasma volumes are boxes attached to the vehicles.
  const local = new T.Scene()
  let index = 0,
    ready,
    launched
  const quad = new T.PlaneGeometry(2, 2)
  const clear = new T.Color(0)
  // The passes of the later shots, to be got ready ahead of their cuts.
  const ahead = new T.Scene()
  for (const p of [steam, castSteam, padSteam, caught, thinned, opened, ringed, clouds, ghosted])
    ahead.add(new T.Mesh(quad, p.material))
  // The launch cloud is in the very next shot.
  const launchPass = ahead.children[1]
  return {
    ahead,
    launchPass,
    uniforms,
    local,
    field,
    puffs: puffs.value,
    turn: 1.05,
    render(renderer, camera, sceneTarget, s, high, sun, clock) {
      const caughtNow = s.cast && s.v > 401.5 && s.v < 458.5 && s.cast.id !== 'ring'
      const scale = compact
        ? 0.42
        : Math.min(
            0.75,
            (caughtNow ? (s.v < 418.65 ? 720 : s.v < 432.22 ? 1200 : s.v < 440 ? 720 : 960) : 1200) /
              sceneTarget.width,
          )
      const w = Math.ceil(sceneTarget.width * scale),
        h = Math.ceil(sceneTarget.height * scale)
      target.setSize(w, h)
      uniforms.size.value.set(w, h)
      uniforms.depth.value = sceneTarget.depthTexture
      uniforms.eye.value.copy(camera.position)
      uniforms.sun.value.copy(sun)
      uniforms.inverseCamera.value
        .copy(camera.matrixWorld)
        .setPosition(0, 0, 0)
        .multiply(camera.projectionMatrixInverse)
      uniforms.jitter.value = (++index * 0.61803399) % 1
      renderer.setRenderTarget(target)
      renderer.setClearColor(clear, 0)
      renderer.clear()
      const auto = renderer.autoClear
      renderer.autoClear = false
      if (s.alt < 14000) {
        cloudU.base.value = high
        cloudU.clock.value = clock
        cloudU.shift.value = s.ship ? 5200 : 0
        cloudU.quiet.value = s.ship ? 0.13 : 0.195
        if (!s.cast) clouds.render(renderer)
      }
      if (s.cast && s.v < 43.3) {
        castU.T.value = s.mission
        cloudAt(s.v, castU)
        castU.thin.value = smooth(110, 34, s.v) * smooth(33, 30.5, s.v)
        uniforms.eye.value.y += high
        if (s.cast.id === 'pad') {
          // Water thrown to the left stays in front of the smoke, the rest behind it.
          openU.set(s)
          openU.side.value = 0
          opened.render(renderer)
          padU.set(s)
          if (s.v > 5.4) padSteam.render(renderer)
          openU.side.value = 1
          if (Math.fround(s.v) >= Math.fround(14.305)) opened.render(renderer)
          // The next shot is a cut away: have its smoke ready.
          if (s.v > 1) launched ??= renderer.compileAsync(new T.Mesh(quad, castSteam.material), camera)
        } else {
          lens.set(s)
          castSteam.render(renderer)
        }
        uniforms.eye.value.y -= high
      }
      if (caughtNow) {
        if (s.v >= 418.65 && s.v < 432.22) {
          ghostU.set(s)
          ghosted.render(renderer)
        } else if (s.v < 440) {
          mistU.set(s)
          caught.render(renderer)
        } else {
          catchAt(s.v, caughtU)
          thinned.render(renderer)
        }
      }
      if (s.cast?.id === 'ring' && s.v < 458.5) {
        hazeAt(s.v, ringU)
        ringed.render(renderer)
      }
      const launch = s.t < 32
      const a = launch ? s.t + 3 : 6.5 + s.t - s.end + (s.crash?.t ?? 0)
      if (!(s.cast && launch) && a > 0 && a < (launch ? 34 : 24) && s.alt < 6000 && !s.cast) {
        plumeU.age.value = a
        plumeU.strength.value = launch
          ? smooth(0, 0.8, a) * smooth(35, 13, a)
          : smooth(0, 3, a) * smooth(24, 9, a) * (s.ship ? 0.6 : 0.8)
        plumeU.power.value = launch ? 1 : s.ship ? 0.36 : 0.54
        plumeU.turn.value = launch ? 0 : this.turn
        plumeU.lens.value = launch ? 0 : 55
        if (compact) plumeU.steps.value = launch ? 30 : 44
        plumeU.fire.value = launch
          ? smooth(-2.2, -0.6, s.t) * smooth(9, 3.5, s.t)
          : smooth(0, 1, s.remaining) * 0.3
        steam.render(renderer)
      }
      // The painted opening has no hull for the exhaust and frost to hang on.
      if (s.cast?.id !== 'pad') renderer.render(local, camera)
      renderer.autoClear = auto
      return target.texture
    },
  }
}
