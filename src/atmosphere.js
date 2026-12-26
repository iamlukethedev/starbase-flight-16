import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { smooth } from './mission'

// Local x/z axes to east and north, shared with the terrain shader.
const fromCompass = (azimuth, elevation) => {
  const a = (azimuth * Math.PI) / 180,
    e = (elevation * Math.PI) / 180,
    east = Math.sin(a) * Math.cos(e),
    north = Math.cos(a) * Math.cos(e)
  return new T.Vector3(0.4 * east - 0.9165 * north, Math.sin(e), -0.9165 * east - 0.4 * north).normalize()
}
// Solar position at 25.997 N 97.157 W: liftoff 15:14 CST on 21 December, ship catch 13:46 CST on the 22nd.
const LAUNCH = fromCompass(223, 26),
  RETURN = fromCompass(203, 37),
  // The orbital scenes orbit through a lower side light that models the hull.
  ORBIT = new T.Vector3(0.62, 0.36, 0.7).normalize(),
  // Deployment happens as the ship crosses from night into sunrise.
  DAWN = new T.Vector3(0.84, 0.15, 0.52).normalize()
export function sunAt(t, out) {
  if (t < 108) out.copy(LAUNCH).lerp(ORBIT, smooth(100, 100.01, t))
  else
    out
      .copy(ORBIT)
      .lerp(DAWN, smooth(107, 115, t))
      .lerp(RETURN, smooth(127, 139, t))
  return out.normalize()
}

export const atmosphere = `
 const float RG=6371.;
 const float RT=6471.;
 const vec3 BR=vec3(.0058,.01356,.0331);
 const vec3 BO=vec3(.00065,.00188,.00008);
 const float BM=.0050;
 const float SUN=9.2;
 // Schuler's approximation to the Chapman grazing path.
 float path(float H,float h,float mu){
  float c=sqrt(1.5708*(RG+h)/H);
  // The denominator reaches zero just below the horizon, so it is held off it.
  return H*exp(-h/H)*c/max((c-1.)*mu+1.,.045);
 }
 vec3 sunThrough(float h,float mu){
  h=max(h,0.);
  vec3 od=BR*path(8.,h,mu)+BO*path(15.,h,mu)*1.2+BM*1.1*path(1.2,h,mu);
  return exp(-od)*smoothstep(-.06,.03,mu);
 }
 float phaseM(float mu){
  float g=.77;
  return .0796*(1.-g*g)*(1.+mu*mu)*1.5/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5));
 }
 // Single scattering plus an isotropic multiple-scattering term. Heights in km.
 vec3 scatter(float h0,vec3 d,vec3 sun,float t0,float t1,int steps,float bend,out vec3 through){
  float r0=RG+h0,mu=dot(d,sun);
  float pR=.0597*(1.+mu*mu),pM=phaseM(mu);
  through=vec3(1.);
  vec3 sum=vec3(0.);
  float last=t0;
  for(int i=0;i<steps;i++){
   float next=t0+(t1-t0)*pow(float(i+1)/float(steps),bend);
   float t=(last+next)*.5,ds=next-last;
   last=next;
   float r=sqrt(r0*r0+t*t+2.*r0*t*d.y);
   float h=max(0.,r-RG);
   float up=(r0*sun.y+t*mu)/r;
   float dR=exp(-h/8.),dM=exp(-h/1.2);
   vec3 ext=BR*dR+BM*1.1*dM+BO*max(0.,1.-abs(h-25.)/15.);
   vec3 step=exp(-ext*ds);
   vec3 light=sunThrough(h,up);
   vec3 src=(BR*dR*pR+BM*dM*pM)*light+(BR*dR+BM*dM)*vec3(.050,.040,.036)*smoothstep(-.12,.3,up)*exp(-h*.02)*mix(vec3(1.),vec3(.16,.88,1.95),smoothstep(8.,45.,h0));
   sum+=through*src*(1.-step)/max(ext,vec3(1e-7));
   through*=step;
  }
  return sum*SUN*mix(1.,.50,smoothstep(8.,45.,h0));
 }
 float groundHit(float h0,float dy){
  float r0=RG+h0,b=r0*dy,q=b*b-(r0*r0-RG*RG);
  return dy<0.&&q>0.?-b-sqrt(q):-1.;
 }
 // Entry and exit distances of the atmosphere shell. y<0 when the ray misses it.
 vec2 airSpan(float h0,float dy){
  float r0=RG+h0,b=r0*dy,q=b*b-(r0*r0-RT*RT);
  if(q<0.)return vec2(-1.);
  q=sqrt(q);
  return vec2(max(0.,-b-q),-b+q);
 }
`
export const skyLookup = `
 uniform sampler2D skyView;
 vec2 skyUV(vec3 d){
  float e=asin(clamp(d.y,-1.,1.))/1.5708;
  return vec2(atan(d.z,d.x)/6.2831853+.5,.5+.5*sign(e)*sqrt(abs(e)));
 }
 vec3 skyAt(vec3 d){return textureLod(skyView,skyUV(d),0.).rgb;}
`
const vs = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}'
export function skyModel(renderer) {
  const view = new T.WebGLRenderTarget(256, 128, {
    type: T.HalfFloatType,
    depthBuffer: false,
    wrapS: T.RepeatWrapping,
  })
  const sun = { value: LAUNCH.clone() }
  const alt = { value: 0 }
  const lut = new FullScreenQuad(
    new T.ShaderMaterial({
      uniforms: { sun, alt },
      vertexShader: vs,
      fragmentShader:
        atmosphere +
        `varying vec2 v;uniform vec3 sun;uniform float alt;
   void main(){
    float a=(v.x-.5)*6.2831853,q=v.y*2.-1.;
    float e=sign(q)*q*q*1.5708;
    vec3 d=vec3(cos(a)*cos(e),sin(e),sin(a)*cos(e));
    float h=max(.03,alt*.001);
    float hit=groundHit(h,d.y);
    vec3 thr;
    vec2 span=airSpan(h,d.y);
    if(span.y<=0.){gl_FragColor=vec4(0.,0.,0.,1.);return;}
    vec3 col=scatter(h,d,sun,span.x,hit>0.?hit:span.y,28,h<30.?2.2:1.,thr);
    gl_FragColor=vec4(col,dot(thr,vec3(.25,.6,.15)));
   }`,
      depthTest: false,
      depthWrite: false,
    }),
  )
  // A small panorama of sky, sea and shore lights the stainless steel.
  const pano = new T.WebGLRenderTarget(256, 128, {
    type: T.HalfFloatType,
    depthBuffer: false,
  })
  pano.texture.mapping = T.EquirectangularReflectionMapping
  const panorama = new FullScreenQuad(
    new T.ShaderMaterial({
      uniforms: { sun, alt, skyView: { value: view.texture } },
      vertexShader: vs,
      fragmentShader:
        skyLookup +
        `varying vec2 v;uniform vec3 sun;uniform float alt;
   void main(){
    float a=(v.x-.5)*6.2831853,e=(v.y-.5)*3.14159265;
    vec3 d=vec3(cos(a)*cos(e),sin(e),sin(a)*cos(e));
    vec3 col=skyAt(d);
    float mu=dot(d,sun);
    col+=vec3(1.,.93,.82)*(5.*smoothstep(.985,.9985,mu)+.5*pow(max(0.,mu),24.));
    float high=smoothstep(3000.,40000.,alt);
    // Gulf to the east, tidal flats and scrub to the west.
    float east=.4*d.x-.9165*d.z;
    vec3 land=mix(vec3(.235,.205,.165),vec3(.055,.10,.135),smoothstep(-.12,.22,east));
    land*=.72+.55*smoothstep(.0,.9,sun.y)+.16*sin(a*7.)*sin(e*23.+a*3.);
    vec3 below=mix(land,vec3(.12,.21,.36),high);
    below=mix(below,skyAt(vec3(d.x,.004,d.z)),exp(d.y*mix(9.,2.4,high))*.8);
    float horizon=mix(0.,-.13,smoothstep(20000.,180000.,alt));
    col=mix(below,col,smoothstep(horizon-.012,horizon+.012,d.y));
    gl_FragColor=vec4(col,1.);
   }`,
      depthTest: false,
      depthWrite: false,
    }),
  )
  const pmrem = new T.PMREMGenerator(renderer)
  let env = null,
    lastAlt = -1e9,
    lastSun = new T.Vector3(),
    wait = 0
  return {
    sun,
    view,
    update(scene, altitude, direction, force) {
      sun.value.copy(direction)
      alt.value = altitude
      const target = renderer.getRenderTarget()
      renderer.setRenderTarget(view)
      lut.render(renderer)
      const moved =
        Math.abs(altitude - lastAlt) / (Math.abs(lastAlt) + 1500) > 0.09 ||
        lastSun.distanceTo(direction) > 0.005
      if (!env || force || (moved && (lastSun.distanceTo(direction) > 0.005 || wait-- <= 0))) {
        renderer.setRenderTarget(pano)
        panorama.render(renderer)
        const next = pmrem.fromEquirectangular(pano.texture, env)
        env = next
        scene.environment = env.texture
        lastAlt = altitude
        lastSun.copy(direction)
        wait = 8
      }
      renderer.setRenderTarget(target)
    },
  }
}
export { LAUNCH, RETURN }
