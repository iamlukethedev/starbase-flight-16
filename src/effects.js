import * as T from 'three'
import { box, group, batch } from './models'
import { explosion } from './explosion'
import { medium, over } from './steam'
import { clamp, smooth, lerp } from './mission'
import { vapour } from './launchcloud'

// Raymarched volumes in vehicle space. The box is drawn from its back faces so
// the camera can sit inside the exhaust without clipping it.
const attached = `
 varying vec3 at;
 void main(){at=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`
const segment = `
 varying vec3 at;
 uniform vec3 origin,low,top,sunLocal;
 uniform float clock,shrink;
 bool span(out vec3 ray,out float begin,out float end){
  ray=normalize(at-origin);
  vec3 a=(low-origin)/ray,b=(top-origin)/ray,n=min(a,b),f=max(a,b);
  begin=max(0.,max(n.x,max(n.y,n.z)));
  end=min(length(reach(gl_FragCoord.xy/size))*shrink,min(f.x,min(f.y,f.z)));
  return begin<end;
 }`
const exhaust = `
 uniform float calm,count,high,len,power,frost,merged,tall,lick,pale,rag,chill,verdant,dusk,broad,coat;
 uniform vec3 heartC;
 uniform vec3 jets[3];
 vec4 flame(vec3 p){
  float s=-p.y;
  if(s<0.)return vec4(0.);
  float f=s/len;
  if(f>1.)return vec4(0.);
  float thin=1.-high;
  // Two noise scales advect down the plume; the slower one bends the column.
  float run=clock*2.7;
  vec3 warp=vec3(texture(field,vec3(p.x*.021+.3,p.y*.013+run*.42,.2)).r,0.,texture(field,vec3(p.z*.021+.7,p.y*.013+run*.40,.6)).r)-vec3(.5,0.,.5);
  p.xz+=warp.xz*min(11.,s*.115)*thin*mix(1.,.22,chill)*(1.-.8*max(verdant,dusk));
  float n=texture(field,vec3(p.x*.062,p.y*.021+run,p.z*.062)).r;
  float g=texture(field,vec3(p.x*.17,p.y*.047+run*2.1,p.z*.17+.4)).g;
  float rough=(n-.5)*1.15+(g-.5)*.55;
  vec3 glow=vec3(0.);
  float smoke=0.;
  if(merged<.5){
   for(int i=0;i<3;i++){
    if(float(i)>=count)break;
    vec2 c=jets[i].xz*mix(1.,.45,smoothstep(8.,46.,s));
    float R=mix((.60+.028*s+.0006*s*s)*broad,.9+.40*s,high);
    float r=length(p.xz-c)/R;
    float body=smoothstep(1.,.12,r+rough*(.22+2.1*smoothstep(4.,34.,s))*thin);
    float cell=.5+.5*cos(s*2.05+r*1.1);
    float shock=pow(cell,3.)*exp(-s*.085)*smoothstep(.75,.0,r)*thin*mix(1.,.3,step(.9,chill));
    float core=exp(-r*r*7.)*exp(-s*.055);
    vec3 cool=mix(vec3(.50,.45,1.30),vec3(1.05,.40,.52),smoothstep(12.,44.,s)*(.62+.5*n));
    cool=mix(cool,mix(vec3(.62,.50,1.15),vec3(.44,.62,.98),step(.9,chill)),chill);
    cool=mix(cool,vec3(1.05,.62,.80),smoothstep(1.4,1.6,broad)*.85);
    vec3 e=cool*body*(.30+.55*smoothstep(.32,.8,n));
    e+=vec3(1.25,1.12,1.75)*(core*.8+shock*1.5);
    e+=vec3(2.6,1.35,.7)*exp(-s*1.5)*smoothstep(1.1,.3,r);
    float fade=pow(1.-f,1.55)*mix(1.,1./(1.+.55*s),high);
    glow+=e*fade*mix(1.,.9,high);
   }
   glow*=.40;
  }else{
   float R=mix(merged+(.030*s+.0005*s*s)*broad,merged+.46*s,high);
   float r=length(p.xz)/(R*mix(1.,.66,rag));
   float edge=r+rough*mix(.12+.75*smoothstep(6.,75.,s),.35+1.5*smoothstep(3.,40.,s),rag)*thin;
   float body=smoothstep(1.,.45,edge);
   float core=smoothstep(.95,.1,r+rag*rough*.5)*exp(-s*mix(.052,.026,rag))*mix(1.,.62,rag);
   float cell=.5+.5*cos(s*.62+r*2.);
   vec3 warm=mix(vec3(3.5,1.42,.36),vec3(1.25,.33,.20),smoothstep(4.,52.,s));
   // Individual engines still read as streaks close to the skirt.
   float rays=pow(.5+.5*cos(atan(p.x,p.z)*20.),2.)*smoothstep(.45,.95,r)*exp(-s*.11)*thin;
   warm=mix(warm,mix(vec3(1.35,.55,.52),vec3(.95,.34,.30),smoothstep(10.,70.,s)),pale);
   warm=mix(warm,vec3(.46,.50,.98),high*.86);
   vec3 e=warm*body*(.24+.62*smoothstep(.25,.85,n))*(.55+.45*g);
   e+=mix(vec3(3.9,2.75,1.6),vec3(2.5,1.05,.82),pale)*core*(.55+.60*cell)*(1.+.9*rays)*mix(1.,.45,high);
   glow=e*pow(1.-f,1.35)*mix(1.,1./(1.+.032*s*s*.12+.14*s),high)*.165*(1.+.9*rays);
   smoke=body*.018*thin*smoothstep(3.,20.,s);
   if(verdant>.01){
    // Throttled right down and burning copper: a pale green heart in a violet-grey sheath.
    float W=2.9+.068*s,q=length(p.xz)/W,fade=smoothstep(1.,.55,f);
    float curl=smoothstep(8.,46.,s);
    // Eddies as deep as they are long, so the far end curls instead of streaking.
    vec3 e3=vec3(p.x,p.y+clock*46.,p.z);
    float n3=texture(field,e3*.052).r,g3=texture(field,e3*.15).g;
    float torn=(mix(n,n3,curl)-.5)*(.6+1.5*curl)+(mix(g,g3,curl)-.5)*(.3+1.0*curl);
    float sheath=smoothstep(1.25,.45,q+torn*.8);
    float heart=smoothstep(.62,.10,q*mix(1.35,.80,curl)+torn*.62)*smoothstep(-2.,5.,s);
    vec3 c=vec3(.38,.31,.48)*sheath*.30*exp(-s*.012)+heartC*mix(vec3(1.),vec3(.75,1.,1.25),curl)*heart*mix(.62,.50,curl)*(.30+1.3*mix(n,n3,curl));
    glow=mix(glow,c*fade*.085,verdant);smoke=mix(smoke,(sheath*.022+heart*.035)*fade,verdant);
   }
   if(dusk>.01){
    // Seen side on in thin air: one broad, even, dusky band.
    float q=length(p.xz)/(6.2+.055*s);
    glow=mix(glow,vec3(.26,.085,.135)*smoothstep(1.,.62,q+(n-.5)*.42+(g-.5)*.16)*(.7+.6*n)*smoothstep(1.,.8,f)*.0026,dusk);
    smoke*=1.-dusk;
   }
  }
  vec4 lit=vec4(glow,smoke)*power;
  if(lick>.01){
   // Residual methane burns off in one ragged orange curl after shutdown.
   vec3 b=p+vec3(-(1.-lick)*7.,2.+5.*lick,-(1.-lick)*3.);
   float puff=texture(field,vec3(b.x*.050,b.y*.050+clock*.55,b.z*.050)).r*.65+texture(field,vec3(b.x*.14,b.y*.14+clock*1.1,b.z*.14)).g*.35;
   float ball=1.-length(b*vec3(.150,.105,.165));
   float burn=smoothstep(.0,.34,ball+(puff-.56)*2.1);
   lit.rgb+=mix(vec3(1.9,.42,.05),vec3(4.2,1.75,.28),smoothstep(.1,.8,burn*ball*2.))*burn*lick*.27;
  }
  return lit;
 }
 float jacket(vec3 p){
  // Under way the whole booster wears one unbroken sleeve of streaming frost, ragged where the sun rakes it.
  float drop=88.-p.y;
  if(drop<0.||p.y<-9.)return 0.;
  float r=length(p.xz),lit=dot(p.xz/max(r,.1),normalize(sunLocal.xz+1e-4));
  float thick=.35+1.25*smoothstep(12.,84.,drop);
  float n=texture(field,vec3(p.x*.095,p.y*.030+clock*.85,p.z*.095)).r;
  float g=texture(field,vec3(p.x*.27,p.y*.13+clock*2.1,p.z*.27)).g;
  float shell=1.-(r-4.55-.35*smoothstep(20.,60.,drop))/thick+(n-.5)*1.7+(g-.5)*1.5;
  // Over the ship only its sunward side sheds; from the ring down the sleeve closes.
  float reach=mix(smoothstep(.25,.85,lit+(n-.5)),1.,smoothstep(16.,30.,drop+n*8.));
  return smoothstep(.25,.85,shell)*reach*smoothstep(0.,10.,drop)*smoothstep(-5.,3.,p.y)*5.5*coat;
 }
 float ice(vec3 p){
  if(coat>.01)return jacket(p);
  // Shed frost and boiloff hug the tank and stream into the wake.
  float drop=tall-p.y;
  if(drop<0.||frost<.01)return 0.;
  // Cold air slides down the tank, then the sea breeze peels it away in tatters.
  float slip=max(0.,drop-6.);
  float gust=texture(field,vec3(p.y*.017+clock*.10,.37,clock*.035)).r-.32;
  p.xz-=vec2(-.045,.028)*slip*gust*calm*2.4;
  float r=length(p.xz);
  float thick=.55+drop*(.034+.030*calm);
  float n=texture(field,vec3(p.x*.085,p.y*.030+clock*.55,p.z*.085)).r;
  float g=texture(field,vec3(p.x*.24,p.y*.085+clock*1.25,p.z*.24)).g;
  float shell=1.-(r-4.2)/thick+(n-.56)*(2.1+1.5*calm)+(g-.5)*(.8+.5*calm);
  float side=.62+.38*sin(atan(p.x,p.z)*2.+1.2);
  float tail=smoothstep(-34.,2.,p.y);
  // Bands of heavier flow leave clear gaps between them.
  float band=mix(1.,.30+1.15*smoothstep(.40,.66,texture(field,vec3(atan(p.x,p.z)*.11,p.y*.012+clock*.16,.7)).r),calm);
  return smoothstep(.15,.9+.7*calm,shell)*smoothstep(0.,7.,drop)*side*tail*band*frost;
 }
 void main(){
  vec3 ray;float a,b;
  if(!span(ray,a,b))discard;
  // Tighten to the cylinder that actually holds gas.
  float ds=(b-a)/STEPS;
  vec3 p=origin+ray*(a+ds*dither());
  vec3 sum=vec3(0.);float tr=1.;
  float mu=dot(ray,sunLocal);
  for(int i=0;i<int(STEPS);i++){
   vec4 e=flame(p);
   float d=ice(p);
   vec3 lum=vec3(0.);
   if(d>.003){
    float occ=ice(p+sunLocal*1.1)+ice(p+sunLocal*2.6);
    lum=vec3(1.18,1.11,1.0)*exp(-occ*.95)*(.72+.12*hg(mu,.4))+mix(vec3(.16,.21,.28),vec3(.075,.105,.135),coat);
    lum+=mix(vec3(1.6,.60,.18),vec3(1.0,.40,.34),coat)*exp(-max(0.,p.y+3.)*.12)*step(1.,count)*(1.-.8*coat);
   }
   float k=d*.42+e.a;
   float alpha=1.-exp(-k*ds);
   sum+=tr*(lum*(1.-exp(-d*.42*ds))+vec3(.62,.50,.47)*(1.-exp(-e.a*ds))+e.rgb*ds);
   tr*=1.-alpha;
   p+=ray*ds;
  }
  gl_FragColor=vec4(sum,1.-tr);
 }`
// Condensation trail. It follows the bend of the gravity turn below the vehicle.
const contrail = `
 uniform float dense,bend,reachTo;
 float puff(vec3 p,bool fine){
  float s=-p.y;
  if(s<14.)return 0.;
  p.x-=bend*s*s;
  float R=4.+s*.060+7.*smoothstep(20.,240.,s);
  float r=length(p.xz)/R;
  if(r>1.7)return 0.;
  vec3 q=vec3(p.x,p.y+clock*160.,p.z);
  float n=texture(field,q*vec3(.0105,.0085,.0105)).r;
  float d=1.-r+(n-.5)*1.25;
  if(fine)d+=(texture(field,q*.031).r-.5)*.62+(texture(field,q*.083).g-.5)*.28;
  return smoothstep(.06,.55,d)*smoothstep(14.,120.,s)*(1.-smoothstep(reachTo*.55,reachTo,s));
 }
 void main(){
  vec3 ray;float a,b;
  if(!span(ray,a,b))discard;
  float ds=(b-a)/STEPS;
  vec3 p=origin+ray*(a+ds*dither());
  vec3 sum=vec3(0.);float tr=1.;float mu=dot(ray,sunLocal);
  for(int i=0;i<int(STEPS);i++){
   float d=puff(p,true);
   if(d>.004){
    float occ=puff(p+sunLocal*7.,true)*9.+puff(p+sunLocal*19.,false)*17.;
    vec3 lum=vec3(1.25,1.16,1.05)*(exp(-occ*.10)*.7+exp(-occ*.022)*.3)*(.62+.2*hg(mu,.45))+vec3(.15,.20,.29);
    lum+=vec3(1.1,.34,.15)*exp((p.y+14.)*.030);
    float alpha=1.-exp(-d*ds*.085*dense);
    sum+=tr*lum*alpha;tr*=1.-alpha;
    if(tr<.02)break;
   }
   p+=ray*ds;
  }
  gl_FragColor=vec4(sum,1.-tr);
 }`
// Shock layer: a thin white-hot sheet at the windward edge that decays to salmon and
// violet, with streamers only where the flow leaves a flap tip or the skirt.
const plasma = `
 uniform float heat,cool;
 float hull(float y){
  float f=clamp((y-36.)/18.,0.,1.);
  return 4.5*pow(max(0.,1.-f*f),.60);
 }
 float jet(vec3 p,vec3 from,float spread){
  float z=p.z-from.z;
  if(z<-1.)return 0.;
  vec2 c=vec2(from.x*(1.+z*spread),from.y-z*.10);
  float n=texture(field,vec3(z*.021-clock*1.7,from.y*.07,from.x*.05)).r;
  c+=(vec2(n,texture(field,vec3(z*.021-clock*1.7,from.y*.07+.5,.3)).r)-.5)*z*.16;
  float R=.34+.085*z;
  float r=length(p.xy-c)/R;
  return exp(-r*r*1.6)*exp(-max(0.,z)*.075)*(.35+1.1*n)*smoothstep(-1.,.6,z)/(1.+z*.12);
 }
 vec3 glow(vec3 p){
  float R=hull(p.y)*step(-1.5,p.y);
  float past=max(0.,p.y-54.)+max(0.,-p.y);
  float r=length(p.xz);
  float d=length(vec2(max(0.,r-R),past));
  float wind=clamp(-p.z/max(r,.1),-1.,1.);
  float front=smoothstep(-.25,.70,wind);
  float shape=.72+.56*(texture(field,vec3(p.x*.05,p.y*.035,clock*.6)).r-.2);
  float nose=1.+.7*smoothstep(38.,53.,p.y);
  vec3 e=mix(vec3(7.2,4.5,1.75),vec3(3.3,1.55,1.15),cool)*exp(-d*2.5*nose)*front*shape*mix(1.,.42,cool);
  e+=mix(vec3(2.5,.74,.36),vec3(1.1,.36,.62),cool)*exp(-d*.62*nose)*front*.62*mix(1.,.55,cool);
  e+=vec3(.62,.21,.60)*exp(-d*.17)*(front*.8+.2)*.115;
  float tips=jet(p,vec3(8.5,6.,.2),.012)+jet(p,vec3(-8.5,6.,.2),.012)+(jet(p,vec3(6.7,42.,1.2),.018)+jet(p,vec3(-6.7,42.,1.2),.018))*.7;
  float z=max(0.,p.z);
  e+=mix(vec3(5.6,2.3,.62),vec3(1.5,.42,.62),smoothstep(3.,26.,z))*tips*1.5*mix(1.,.8,cool);
  // The wake is a faint violet haze, not a curtain.
  float veil=smoothstep(9.,2.,abs(p.x))*smoothstep(R*.5,R+6.,p.z)*exp(-z*.055)*smoothstep(-6.,4.,p.y+z*.1)*smoothstep(58.,48.,p.y);
  e+=vec3(.30,.13,.36)*veil*.13*(.5+texture(field,vec3(p.x*.03,p.y*.03,p.z*.010-clock*1.1)).r);
  return e;
 }
 void main(){
  vec3 ray;float a,b;
  if(!span(ray,a,b))discard;
  float ds=(b-a)/STEPS;
  vec3 p=origin+ray*(a+ds*dither());
  vec3 sum=vec3(0.);
  for(int i=0;i<int(STEPS);i++){sum+=glow(p)*ds;p+=ray*ds;}
  // Exposure for the sheet: looking straight through it at the tiles it is almost clear.
  vec3 at=origin+ray*b;
  float R=hull(at.y);
  if(at.y>-1.&&at.y<54.5&&length(at.xz)<R+.9){
   vec3 n=normalize(vec3(at.x,R*.12*smoothstep(38.,53.,at.y),at.z));
   sum*=mix(1.,.045,smoothstep(.02,.40,abs(dot(n,ray))));
  }
  sum*=.135*heat;
  gl_FragColor=vec4(sum,min(.45,dot(sum,vec3(.10))));
 }`
// Cold boiloff leaves three valves, sinks a little and shears away downwind.
const vents = `
 uniform float dense;
 float wisp(vec3 p,vec3 from,float fall,float phase,bool fine){
  float s=from.x-p.x;
  if(s<-1.||s>46.)return 0.;
  float pulse=texture(field,vec3(s*.011-clock*.115,phase,.4)).r;
  vec2 c=vec2(from.y-fall*s-.004*s*s,from.z+s*.10)+(vec2(texture(field,vec3(s*.017-clock*.12,phase,.1)).r,texture(field,vec3(s*.017-clock*.12,phase,.7)).r)-.5)*s*.42;
  float R=.7+.17*s;
  float r=length((p.yz-c)*vec2(.86,1.))/R;
  if(r>1.8)return 0.;
  vec3 q=vec3(p.x+clock*7.2,p.y+clock*.8,p.z);
  float n=texture(field,q*.036).r,g=texture(field,q*.105).g;
  float d=1.-r+(n-.5)*1.7+(g-.5)*.8;
  if(fine)d+=(texture(field,q*.27).g-.5)*.4;
  return smoothstep(.12,.95,d)*smoothstep(-1.,1.,s)*smoothstep(44.,9.,s)*(.25+1.3*smoothstep(.35,.7,pulse))/(1.+s*.045);
 }
 float gas(vec3 p,bool fine){
  return wisp(p,vec3(-4.2,87.,1.5),.24,.13,fine)+wisp(p,vec3(-4.2,61.,2.),.30,.57,fine)*.8+wisp(p,vec3(-4.2,24.,2.),.12,.81,fine)*.6;
 }
 void main(){
  vec3 ray;float a,b;
  if(!span(ray,a,b))discard;
  float ds=(b-a)/STEPS;
  vec3 p=origin+ray*(a+ds*dither());
  vec3 sum=vec3(0.);float tr=1.;float mu=dot(ray,sunLocal);
  for(int i=0;i<int(STEPS);i++){
   float d=gas(p,true);
   if(d>.004){
    float occ=gas(p+sunLocal*1.6,false)*1.6+gas(p+sunLocal*4.5,false)*3.;
    vec3 lum=vec3(1.12,1.05,.97)*(exp(-occ*.42)*.75+exp(-occ*.08)*.25)*(.66+.18*hg(mu,.4))+vec3(.13,.165,.215);
    float alpha=1.-exp(-d*ds*.30*dense);
    sum+=tr*lum*alpha;tr*=1.-alpha;
   }
   p+=ray*ds;
  }
  gl_FragColor=vec4(sum,1.-tr);
 }`
import { curve, table } from './broadcast'
const inverse = new T.Matrix4()
function volume(vol, fragmentShader, extra, steps) {
  const u = {
    ...vol.uniforms,
    clock: { value: 0 },
    shrink: { value: 1 },
    origin: { value: new T.Vector3() },
    low: { value: new T.Vector3() },
    top: { value: new T.Vector3() },
    sunLocal: { value: new T.Vector3() },
    ...extra,
  }
  const o = new T.Mesh(
    new T.BoxGeometry(),
    new T.ShaderMaterial({
      uniforms: u,
      defines: { STEPS: steps.toFixed(1) },
      vertexShader: `uniform vec3 low,top;
${attached.replace('at=position;', 'at=mix(low,top,position+.5);').replace('vec4(position,1.)', 'vec4(at,1.)')}`,
      // The segment helper redeclares nothing: low and top are shared with the vertex stage.
      fragmentShader: medium + segment + fragmentShader,
      side: T.BackSide,
      ...over,
    }),
  )
  o.frustumCulled = false
  o.matrixAutoUpdate = false
  vol.local.add(o)
  return {
    o,
    u,
    place(parent, clock) {
      parent.updateWorldMatrix(true, false)
      o.matrix.copy(parent.matrixWorld)
      o.matrixWorldNeedsUpdate = true
      inverse.copy(parent.matrixWorld).invert()
      u.origin.value.copy(vol.uniforms.eye.value).applyMatrix4(inverse)
      u.sunLocal.value.copy(vol.uniforms.sun.value).transformDirection(inverse)
      u.clock.value = clock % 4096
      // Scene depth is in metres; the march runs in the parent's own units.
      u.shrink.value = 1 / parent.scale.y
    },
  }
}
const burn = table(
  '381 0|382.45 0|382.6 1.5|383 .8|383.6 .6|383.9 1.5|385 1.4|385.8 .6|386.5 .3|387.6 .22|387.7 1|396 1',
)
// The landing burn changes colour by the second as the engines throttle down.
const heart = table(
  '382.6 1.5 .55 .45|383 1.7 .55 .42|383.7 5 2.7 .7|384.2 5 3 .9|385 1.9 1.65 .5|385.6 .8 1.15 .3|386.2 .5 1.05 .25|386.7 .75 .85 .6|387.2 .75 .7 .8|388 .5 .42 .6',
)
function engineFire(v, ship, vol, compact) {
  const val = (value) => ({ value })
  const jets = Array.from({ length: 3 }, (_, i) => {
    const [x, z] = v.enginesAt[i]
    return new T.Vector3(x, 0, z)
  })
  const fire = volume(
    vol,
    exhaust,
    {
      count: val(0),
      high: val(0),
      len: val(60),
      power: val(0),
      frost: val(0),
      calm: val(0),
      merged: val(0),
      tall: val(66),
      lick: val(0),
      pale: val(0),
      chill: val(0),
      rag: val(0),
      verdant: val(0),
      dusk: val(0),
      broad: val(1),
      coat: val(0),
      heartC: val(new T.Vector3()),
      jets: val(jets),
    },
    compact ? 26 : 56,
  )
  const light = new T.PointLight(0xffa066, 0, 150, 1.6)
  // It hangs in the scene, not under its vehicle: a hidden vehicle would take its lamp out of the count,
  // and every material in the scene would be built again at that cut. It only goes dark instead.
  let power = 0
  // A burning wreck borrows the lamp: { at, power, color, reach }.
  const lamp = { wreck: null }
  const hung = new T.Matrix4().makeTranslation(0, -5, 0)
  light.updateMatrixWorld = () => {
    const { wreck } = lamp
    light.distance = wreck ? wreck.reach : 150
    if (wreck) {
      light.matrixWorld.makeTranslation(...wreck.at)
      light.color.setHex(wreck.color)
      light.intensity = wreck.power
      return
    }
    light.matrixWorld.multiplyMatrices(v.p.matrixWorld, hung)
    light.intensity = v.p.visible ? power : 0
  }
  v.p.parent.add(light)
  // Nozzles glow while an engine runs.
  const disc = new T.InstancedMesh(
    new T.CircleGeometry(0.9, 20).rotateX(Math.PI / 2),
    new T.MeshBasicMaterial({ color: new T.Color(5.2, 3.5, 2.5) }),
    v.enginesAt.length,
  )
  const m = new T.Matrix4()
  v.enginesAt.forEach(([x, z, r], i) => disc.setMatrixAt(i, m.makeScale(r, 1, r).setPosition(x, 0.16, z)))
  v.p.add(disc)
  let flare = 0,
    level = 0,
    held = 0,
    before = 0
  const run = (want, s, trim, frost, clock) => {
    // Engines take a fraction of a second to light and to die away.
    // The mission clock stands still while a missed vehicle falls.
    const time = s.t + (s.crash?.t ?? 0),
      dt = time - before
    before = time
    if (dt < 0 || dt > 0.6) {
      level = want > 0 ? 1 : 0
      held = want
    } else {
      level += ((want > 0 ? 1 : 0) - level) * (1 - Math.exp(-dt * 11))
      if (want > 0) held = want
    }
    if (want === 0 && level < 0.02) level = held = 0
    // Only the two catches end low enough for the leftover propellant to burn in air.
    if (dt < 0 || dt > 0.6) flare = 0
    // On the catch the last flame dies inside the steam.
    if (want === 0 && level > 0.5 && s.alt < 400 && s.t > 60 && s.cast?.id !== 'catch') flare = 1
    flare = Math.max(0, flare - Math.max(0, dt) * 0.62)
    fire.u.lick.value = flare
    const n = held || (flare > 0 ? 1 : 0)
    const high = smooth(9000, 62000, s.alt)
    const on = s.t < 0 ? smooth(-2, -0.4, s.t) : 1
    const merged = n > 5
    const u = fire.u
    // The long lenses on the booster draw this stream themselves.
    fire.o.visible = (n > 0 || frost > 0.01) && !['stack', 'booster', 'burnTele'].includes(s.cast?.keys)
    disc.visible = held > 0 && level > 0.3
    disc.count = n
    u.count.value = n
    u.high.value = high
    u.pale.value = s.cast ? 0.85 * smooth(22, 27, s.v) : 0
    u.chill.value = s.cast?.id === 'catch' ? 1 : s.cast?.id === 'ground' ? 0.8 : 0
    u.rag.value = s.cast && s.v > 380 ? 1 : 0
    const close = s.cast?.keys === 'burnTele',
      climb = s.cast?.keys === 'stack'
    u.verdant.value = close ? smooth(382.5, 382.8, s.v) * smooth(388.4, 387.8, s.v) : 0
    if (close) u.heartC.value.set(...[1, 2, 3].map((j) => curve(heart, s.v, j)))
    u.dusk.value = climb ? 1 : 0
    // Around 401 the catch camera sees the landing flame at its longest, broad and pinkish.
    const gust = s.cast?.id === 'catch' ? smooth(398.6, 400.4, s.v) * smooth(404.6, 401.8, s.v) : 0
    u.broad.value =
      s.cast?.id === 'flip'
        ? 2.1
        : s.cast?.id === 'catch'
          ? 1.4 + 0.22 * gust
          : s.cast?.id === 'drone'
            ? 1 - 0.75 * smooth(34, 39, s.v)
            : 1
    // A long lens stopped down for daylight sees the lit bells as plain gold discs.
    if (close || climb) disc.material.color.setRGB(1.25, 0.92, 0.46)
    else disc.material.color.setRGB(5.2, 3.5, 2.5)
    disc.position.y = close || climb ? -0.2 : 0
    u.merged.value = merged ? (n > 20 ? (s.cast?.id === 'drone' ? 5.8 : 4.3) : n > 9 ? 2.75 : 3.4) : 0
    const flicker = 1 + 0.05 * Math.sin(clock * 47) + 0.03 * Math.sin(clock * 91)
    // The long lenses stop right down, so the plume all but vanishes against the sky.
    const seen = !s.cast
      ? 1
      : climb
        ? 1
        : s.v > 162 && s.v < 175
          ? 0.3
          : s.cast.keys === 'burnTele'
            ? lerp(curve(burn, s.v), 1, u.verdant.value)
            : s.cast.id === 'catch'
              ? 0.45 * smooth(405.6, 405, s.v)
              : s.cast.id === 'ground'
                ? smooth(568.7, 567.9, s.v)
                : s.cast.id === 'drone'
                  ? (1 - 0.8 * smooth(26, 31, s.v)) *
                    (1 + 1.4 * smooth(34, 36, s.v) + 5 * smooth(36.5, 40, s.v))
                  : 1
    u.power.value =
      (s.cast?.id === 'aft' && s.v < 162 ? 0 : seen) *
      (n > 0 ? on * flicker * (1 + trim * 0.16) * (n > 3 && !merged ? 1.25 : 1) * level : 0)
    const len =
      (s.cast?.id === 'ground'
        ? lerp(46, 27, clamp((s.v - 563) / 4))
        : s.cast?.id === 'flip'
          ? 30
          : s.cast?.id === 'catch' && s.v < 432
            ? 40 + 24 * gust
            : lerp(n > 20 ? 118 : n > 9 ? 84 : n > 3 ? 68 : 58, 190, high)) *
      (1 + trim * 0.14) *
      (climb ? 1.5 : 1) *
      (s.cast?.id === 'drone' ? 1 + 0.8 * smooth(33, 41, s.v) : 1)
    u.len.value = len
    u.frost.value = frost
    // Before the ship climbs there is no slipstream to hold the vapour against the tank.
    const calm = (u.calm.value = smooth(6, 0, s.t))
    const wide = merged ? lerp(13 + len * 0.09, 95, high) : lerp(13, 78, high)
    u.low.value.set(-wide, n > 0 ? -len : -36, -wide)
    u.coat.value = s.cast?.id === 'drone' ? 1 : 0
    u.top.value.set(wide, frost > 0.01 ? (u.coat.value ? 88 : 67) : 0, wide)
    if (frost > 0.01) {
      u.low.value.x = u.low.value.z = -Math.max(9 + 5 * calm, n ? wide : 9)
      u.top.value.x = u.top.value.z = Math.max(9 + 5 * calm, n ? wide : 9)
    }
    light.color.setHex(merged ? 0xff9a55 : 0xffd9c8)
    power =
      n > 0
        ? (merged ? Math.min(15000, 430 * n) : 150 * n) *
          on *
          flicker *
          level *
          (s.cast && s.v > 43 ? (s.cast.id === 'aft' ? 0 : 0.12) : 1) *
          (seen < 0.1 ? 0.12 : 1) *
          (close || climb ? 0.004 : s.cast?.id === 'drone' ? 0.12 : 1)
        : 0
    if (fire.o.visible) fire.place(v.p, clock)
  }
  return Object.assign(run, { lamp })
}
export function effects(scene, tex, m, booster, ship, uniforms, vol, compact) {
  const b = engineFire(booster, false, vol, compact),
    u = engineFire(ship, true, vol, compact)
  const val = (value) => ({ value })
  const wreck = explosion(scene, m, vol, compact, volume)
  const boil = volume(vol, vents, { dense: val(0) }, compact ? 26 : 60)
  boil.u.low.value.set(-50, 2, -17)
  boil.u.top.value.set(-3.4, 96, 21)
  const still = group(scene)
  const veil = volume(vol, vapour, { flow: val(0) }, compact ? 30 : 74)
  veil.u.low.value.set(-24, -3, -9)
  veil.u.top.value.set(9, 69, 40)
  const trail = volume(vol, contrail, { dense: val(0), bend: val(0), reachTo: val(900) }, compact ? 24 : 58)
  const entry = volume(vol, plasma, { heat: val(0), cool: val(0) }, compact ? 22 : 46)
  entry.u.low.value.set(-17, -14, -11)
  entry.u.top.value.set(17, 60, 58)
  const sats = Array.from({ length: 7 }, () => {
    const g = group(scene)
    // Folded bus, stowed arrays and phased-array face.
    box(g, m.bright, 0, 0, 0, 6.7, 0.2, 3.3)
    box(g, m.white, 0, 0.13, 0, 6.5, 0.09, 3.1)
    for (let i = 0; i < 9; i++) box(g, m.dark, -3 + i * 0.75, 0.2, 0, 0.09, 0.04, 3.15)
    box(g, m.iron, 0, -0.17, 0, 1, 0.18, 2.8)
    for (const s of [-1, 1]) box(g, m.white, s * 2.1, -0.14, 0, 1.7, 0.08, 2.5)
    batch(g)
    return g
  })
  const run = (s, clock, cam, trim) => {
    vol.uniforms.eye.value.copy(cam.position)
    const cold = smooth(5, 0.5, s.t)
    const pour = s.cast ? smooth(20, 17.6, s.v) : 0
    veil.o.visible = pour > 0.004
    veil.u.flow.value = pour
    if (veil.o.visible) veil.place(booster.p, clock)
    boil.o.visible = !s.cast && !s.ship && cold > 0.004
    boil.u.dense.value = cold
    if (boil.o.visible) boil.place(still, clock)
    const frost = s.cast
      ? s.cast.id === 'nose'
        ? 0
        : smooth(17.4, 19.5, s.v) * smooth(48, 38, s.v)
      : s.ship || s.t > 30
        ? 0
        : (0.34 + 0.66 * smooth(-2.5, 1, s.t)) * smooth(29, 17, s.t)
    b(s.cast ? s.boosterEngines : s.ship ? 0 : s.engines, s, trim, frost, clock)
    u(
      s.cast
        ? s.v < 172 || s.ship
          ? s.shipEngines
          : 0
        : s.ship
          ? s.engines
          : s.t >= 36.6 && s.t < 45
            ? 6
            : 0,
      s,
      trim,
      0,
      clock,
    )
    const age = wreck.set(s.crash, clock)
    if (age) {
      const { x, y, z } = s.crash,
        beat = 1 + 0.12 * Math.sin(clock * 23) + 0.08 * Math.sin(clock * 41),
        glow = 26000 * Math.exp(-age * 1.1) + 60000 * Math.exp(-age * 9)
      b.lamp.wreck = { at: [x - 12, y + 26, z + 16], power: glow * beat, color: 0xff8a3c, reach: 420 }
      u.lamp.wreck = {
        at: [x + 4, 9, z + 14],
        power: 2600 * Math.exp(-age * 0.35) * beat,
        color: 0xff6a22,
        reach: 150,
      }
    } else b.lamp.wreck = u.lamp.wreck = null
    // Vapour forms in the cold humid layer and thins out toward the stratosphere.
    const dense = s.cast || s.ship || s.t > 34 ? 0 : smooth(2600, 7600, s.alt) * smooth(31000, 15000, s.alt)
    trail.o.visible = dense > 0.004
    if (trail.o.visible) {
      const L = 1000
      trail.u.dense.value = dense
      trail.u.reachTo.value = L
      trail.u.bend.value = Math.sin((s.tilt * Math.PI) / 180) / 2600
      const out = trail.u.bend.value * L * L
      trail.u.low.value.set(-118, -L, -118)
      trail.u.top.value.set(118 + out, -10, 118)
      trail.place(booster.p, clock)
    }
    const lamp = smooth(112.5, 114, s.t) * smooth(133, 131, s.t)
    m.bay.color.setRGB(0.03 + 1.5 * lamp, 0.035 + 1.18 * lamp, 0.045 + 0.78 * lamp)
    const heat = smooth(140.5, 146, s.t) * smooth(159, 152, s.t)
    // The painted view home already holds its own light, and has no hull to stop this one.
    entry.o.visible = heat > 0.003 && s.cast?.kind !== 'shipaft' && s.cast?.keys !== 'shipTele'
    entry.u.heat.value = heat
    entry.u.cool.value = smooth(146, 153, s.t)
    if (entry.o.visible) entry.place(ship.hull, clock)
    // After the last release the ship backs away, and the train drops out of view behind it.
    const parted = 2.6 * Math.max(0, s.t - 128) ** 2
    sats.forEach((sat, i) => {
      const dt = s.t - 114.6 - i * 1.72 - ((i * 7) % 4) * 0.07
      sat.visible = dt >= 0 && s.t < 138
      if (!sat.visible) return
      // Each satellite leaves flat through the slot with a very slow residual spin.
      sat.position
        .set(3.4 + dt * 4.6 + parted, 26 + dt * (((i * 7) % 5) - 2) * 0.05, dt * (((i * 3) % 7) - 3) * 0.035)
        .applyQuaternion(release)
        .add(ship.p.position)
      sat.quaternion
        .copy(release)
        .multiply(
          turn.setFromEuler(
            euler.set(
              dt * (0.07 + 0.03 * (i % 3)),
              dt * 0.02 * ((i % 4) - 1.5),
              dt * 0.016 * ((i % 3) - 1),
              'YXZ',
            ),
          ),
        )
    })
  }
  return Object.assign(run, { warm: wreck.warm })
}
// Attitude during deployment. Released satellites keep it when the ship later turns away.
const release = new T.Quaternion().setFromEuler(new T.Euler(0, 0, -Math.PI / 2))
const turn = new T.Quaternion(),
  euler = new T.Euler()
