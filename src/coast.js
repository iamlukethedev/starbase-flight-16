import * as T from 'three'
import { flatsMap, landMap, screenGround, SPAN, LAND } from './flats'
import { atmosphere, skyLookup } from './atmosphere'

// Sum of periodic sines with a wind-sea spectrum. RG slope, B height, A crest sharpness.
// Mipmaps average the slopes, and the shader turns the lost variance into roughness.
function seaTile() {
  const N = 256,
    waves = []
  let seed = 77
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  while (waves.length < 84) {
    const k = 2 + Math.floor(rnd() ** 1.7 * 34),
      a = 0.35 + (rnd() + rnd() + rnd() - 1.5) * 1.15
    const x = Math.round(k * Math.cos(a)),
      y = Math.round(k * Math.sin(a)),
      len = Math.hypot(x, y)
    if (len < 2) continue
    waves.push([x, y, len ** -1.42, rnd() * 6.2832])
  }
  const h = new Float32Array(N * N),
    sx = new Float32Array(N * N),
    sy = new Float32Array(N * N)
  const sin = Float32Array.from({ length: N }, (_, i) => Math.sin((i / N) * 6.283185307)),
    tau = 6.283185307
  for (const [x, y, amp, ph] of waves) {
    const off = Math.round((ph / tau) * N)
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const p = (((x * i + y * j + off) % N) + N) % N,
          s = sin[p],
          c = sin[(p + N / 4) % N],
          q = j * N + i
        h[q] += amp * s
        sx[q] += amp * x * c
        sy[q] += amp * y * c
      }
  }
  let top = 0,
    steep = 0
  for (let i = 0; i < N * N; i++) {
    top = Math.max(top, Math.abs(h[i]))
    steep = Math.max(steep, Math.abs(sx[i]), Math.abs(sy[i]))
  }
  const data = new Uint8Array(N * N * 4)
  for (let i = 0; i < N * N; i++) {
    data[i * 4] = 127.5 + (127 * sx[i]) / steep
    data[i * 4 + 1] = 127.5 + (127 * sy[i]) / steep
    data[i * 4 + 2] = 127.5 + (127 * h[i]) / top
    data[i * 4 + 3] = 255
  }
  const t = new T.DataTexture(data, N, N)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.minFilter = T.LinearMipmapLinearFilter
  t.magFilter = T.LinearFilter
  t.generateMipmaps = true
  t.anisotropy = 8
  t.needsUpdate = true
  return t
}
// Local x/z axes to east and north. The relief grid is densest around the pad.
const height = `
 uniform sampler2D relief;
 float ground(vec2 q){
  vec2 en=mat2(.40,-.9165,-.9165,-.40)*q;
  float dem=texture2D(relief,en/20480.+.5).r*25.5;
  float contour=smoothstep(0.,28.,max(abs(q.x)-161.,abs(q.y)-71.));
  contour*=smoothstep(24.,74.,length(q-vec2(242.,-257.)));
  contour*=smoothstep(0.,24.,max(abs(q.x-150.)-83.,abs(q.y+148.)-45.));
  return dem*contour*(1.-smoothstep(4800.,6800.,length(q)))-.02-dot(q,q)/12742000.;
 }`
const vertex =
  height +
  `varying vec3 point;varying vec4 lit;uniform mat4 shadowView;uniform float drop;
void main(){
 vec2 u=position.xy*2.;
 vec2 q=(u*388.+u*u*u*7100.+u*pow(abs(u),vec2(9.))*78000.);
 point=vec3(q.x,ground(q),q.y);
 lit=shadowView*vec4(point+vec3(0.,.05-drop,0.),1.);
 gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
}`
const shade = `
#include <packing>
varying vec4 lit;
uniform sampler2D shadowTex;uniform float shadowOn,shadowTexel;
float shadowAt(){
 vec3 c=lit.xyz/lit.w;
 if(shadowOn<.01||any(greaterThan(abs(c-.5),vec3(.497))))return 1.;
 float a=6.2831853*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));
 float sum=0.;
 for(int i=0;i<9;i++){
  float r=sqrt((float(i)+.5)/9.)*2.1,w=float(i)*2.39996+a;
  sum+=step(c.z-.00045,unpackRGBAToDepth(texture2D(shadowTex,c.xy+vec2(cos(w),sin(w))*r*shadowTexel)));
 }
 return mix(1.,sum/9.,shadowOn);
}`
const fragment =
  atmosphere +
  skyLookup +
  shade +
  `
varying vec3 point;
uniform sampler2D noiseTex,deltaMap,reflection,boca,fineMap,siteMap,sea;
uniform highp sampler3D field;
uniform float alt,clock,age,soot,show;
uniform vec3 eye,sun;uniform vec4 landTone;uniform vec3 seaTone;uniform vec3 wall[9];uniform vec4 wallOn;uniform vec2 frame;
uniform sampler2D flats,country;uniform float tide,laid,known;uniform vec3 laidFrom;uniform mat3 laidRay;
uniform mat4 mirror;
float tile(vec2 p){return texture2D(noiseTex,p).r;}
// Waterline traced from the satellite map, metres east of the tower, 156 m apart.
uniform highp sampler2D shoreTex;
// The access road as the smooth curve painted by tools/make-site.mjs, in map pixels.
// It runs west to east, so the span is picked by x and the nearest point refined from there.
const vec2 way[19]=vec2[](vec2(-40.,1914.),vec2(0.,1900.),vec2(300.,1800.),vec2(600.,1685.),vec2(830.,1565.),vec2(1000.,1455.),vec2(1130.,1392.),vec2(1200.,1372.),vec2(1260.,1358.),vec2(1330.,1357.),vec2(1420.,1372.),vec2(1530.,1395.),vec2(1670.,1432.),vec2(1820.,1462.),vec2(2000.,1505.),vec2(2160.,1540.),vec2(2300.,1572.),vec2(2372.,1588.),vec2(2522.,1625.));
float roadway(vec2 p){
 int i=1;
 for(int k=1;k<17;k++)if(p.x>(way[k].x+way[k+1].x)*.5)i=k+1;
 vec2 a=i==1?way[0]:(way[i-1]+way[i])*.5,c=way[i],b=(way[i]+way[i+1])*.5;
 vec2 u=2.*(c-a),w=a-2.*c+b;
 float t=clamp((p.x-a.x)/(b.x-a.x),0.,1.);
 for(int k=0;k<4;k++){
  vec2 e=a+t*(u+t*w)-p,v=u+2.*t*w;
  t-=dot(e,v)/(dot(v,v)+2.*dot(e,w));
 }
 return length(a+t*(u+t*w)-p)*0.61784;
}
float shore(float n){
 float u=(n/80000.+.5)*512.-.5,i=clamp(floor(u),0.,510.);
 float a=texelFetch(shoreTex,ivec2(int(i),0),0).r,b=texelFetch(shoreTex,ivec2(int(i)+1,0),0).r;
 return mix(642.-n*.055,mix(a,b,clamp(u-i,0.,1.))-282.,smoothstep(700.,2600.,abs(n)));
}
// Cloud shadows use the same field as the raymarched cumulus.
uniform float cloudShift,cloudQuiet;
float cloudAt(vec2 q){
 q+=sun.xz/sun.y*1450.;
 q.x+=clock*4.+cloudShift;
 float place=texture(field,vec3(q/14800.,.37)).r,cell=texture(field,vec3(q/5600.,.11)).r;
 float clear=smoothstep(900.,2600.,length(point.xz+sun.xz/sun.y*1450.))*.5+.5;
 return smoothstep(-.02,.12,(cell*.50+place*.66)*clear-.68-cloudQuiet);
}
// Three unrelated periods, so no patch of mud repeats within sight.
float broad(vec2 p){
 return texture(field,vec3(p*vec2(.00071,.00098),.55)).r*.44+texture(field,vec3(mat2(.84,.54,-.54,.84)*p*vec2(.0019,.0025),.21)).r*.34+texture(field,vec3(mat2(.31,.95,-.95,.31)*p*.0057,.83)).r*.22;
}
void main(){
 vec3 d=normalize(point-eye);
 float t=length(eye-point);
 vec2 q=point.xz;
 if(laid>.5){
  vec3 r=laidRay*vec3((gl_FragCoord.x-frame.x*.5)*720./frame.y+640.,720.-gl_FragCoord.y/frame.y*720.,1.);
  q=laidFrom.xz-r.xz*laidFrom.y/min(r.y,-.0004);
 }
 vec2 en=mat2(.40,-.9165,-.9165,-.40)*q;
 float px=max(length(dFdx(q)),length(dFdy(q)));
 float near=1.-smoothstep(.35,2.2,px),mid=1.-smoothstep(3.,16.,px);
 // Imagery at three scales.
 float offshore=en.x-shore(en.y);
 float coastal=1.-smoothstep(34000.,39000.,abs(en.y));
 // Step over the surf that is baked into the satellite image.
 vec2 dryRun=en;dryRun.x+=coastal*max(0.,430.-offshore)*step(0.,offshore);
 vec2 utm=mat2(.99989,.014,-.014,.99989)*dryRun;
 vec3 regionRaw=texture2D(deltaMap,clamp(utm/81920.+vec2(.69995,.5),vec2(.001),vec2(.999))).rgb;
 vec2 geo=en/7600.+vec2(.476,.520),close=en/1898.+vec2(.471,.502);
 float hi=1.-smoothstep(.40,.485,max(abs(close.x-.5),abs(close.y-.5)));
 vec3 midRaw=texture2D(boca,geo).rgb;
 vec3 raw=mix(midRaw,texture2D(fineMap,close).rgb,hi);
 vec3 plan=texture2D(siteMap,close).rgb*step(max(abs(close.x-.5),abs(close.y-.5)),.4995);
 float luma=dot(raw,vec3(.299,.587,.114));
 float local=1.-smoothstep(mix(.335,.45,show),mix(.46,.49,show),max(abs(geo.x-.5),abs(geo.y-.5)));
 local=min(local,1.-smoothstep(mix(1700.,3300.,show),mix(3700.,4300.,show),length(en)));
 float n0=tile(q*.0012),n1=tile(q*.013),n2=texture2D(noiseTex,q*.071).g,n3=texture2D(noiseTex,q*.37).b;
 // Meander the waterline so it never reads as a ruled edge.
 offshore+=(texture(field,vec3(en.y*.00092,.3,.2)).r-.5)*30.+(texture(field,vec3(en.y*.0061,.6,.2)).r-.5)*9.;
 // Wet surfaces: Gulf, tidal channels and flooded flats.
 float regionWater=smoothstep(.02,.095,regionRaw.b-regionRaw.r)*smoothstep(-.03,.05,regionRaw.g-regionRaw.r);
 regionWater=max(regionWater,smoothstep(15000.,21500.,en.x));
 float west=1.-smoothstep(.30,.56,geo.x);
 float bay=(1.-smoothstep(.40,.58,geo.y))*(1.-smoothstep(.34,.49,geo.x));
 float wetBay=bay*smoothstep(.077,.14,midRaw.r-midRaw.b)*(1.-smoothstep(.60,.76,luma));
 float grey=1.-smoothstep(.015,.055,abs(raw.g-raw.b)+max(0.,raw.r-raw.b));
 float slough=(1.-.92*show)*(1.-smoothstep(.20,.34,luma))*max(west,.0)+grey*(1.-smoothstep(.50,.66,luma+(n1-.5)*.16))*(1.-smoothstep(.47,.60,geo.x));
 slough*=1.-.93*show*(1.-bay);
 float inland=clamp(max(wetBay,slough),0.,1.)*smoothstep(260.,480.,length((q-vec2(60.,-70.))*vec2(.8,1.)))*(1.-smoothstep(.0,.2,plan.r))*(1.-smoothstep(.05,.3,plan.g));
 float gulf=smoothstep(-1.5,1.5,offshore);
 // Shallow sheets stand on the bare flats between tides.
 float sheet=local*(1.-plan.r)*(1.-smoothstep(.05,.3,plan.g))*(1.-plan.b)*smoothstep(-150.,-260.,offshore)*smoothstep(.50,.60,n0*.75+n1*.25+.05*(n2-.5))*smoothstep(230.,420.,length((q-vec2(60.,-70.))*vec2(.8,1.)));
 inland=max(inland,sheet*.8*(1.-show));
 float wet=max(mix(regionWater*(1.-coastal*smoothstep(-260.,-60.,offshore)*step(offshore,0.)*.0),max(gulf,inland),local),gulf*coastal);
 // The measured flats replace the photograph wherever the programme looks at them.
 float mapped=0.;vec4 lie=vec4(0.);
 if(show>.5&&alt<16000.){
  vec2 w=q+(vec2(texture(field,vec3(q*.0052,.3)).r,texture(field,vec3(q*.0052,.7)).r)-.5)*26.+(vec2(texture(field,vec3(q*.021,.2)).r,texture(field,vec3(q*.021,.6)).r)-.5)*7.;
  vec2 m=(w-vec2(${SPAN[0].toFixed(1)},${SPAN[1].toFixed(1)}))/${SPAN[2].toFixed(1)};
  vec2 rim=min(m,1.-m);
  mapped=smoothstep(.0,.05,min(rim.x,rim.y))*smoothstep(-130.,-220.,offshore)*(1.-smoothstep(.05,.3,plan.r))*smoothstep(125.,190.,length(q*vec2(.8,1.)));
  lie=texture2D(flats,m);
  float far=smoothstep(500.,1500.,alt);
  if(far>0.){
   vec2 k=(q+(w-q)*2.2-vec2(${LAND[0].toFixed(1)},${LAND[1].toFixed(1)}))/${LAND[2].toFixed(1)},edge=min(k,1.-k);
   float on=smoothstep(.0,.12,min(edge.x,edge.y))*smoothstep(-90.,-200.,offshore)*(1.-smoothstep(.05,.3,plan.r));
   vec4 more=texture2D(country,k);more.a=more.r;
   lie=mix(lie,more,far);mapped=mix(mapped,on,far);
  }
  vec4 wide=mix(texture2D(flats,m,2.6),texture2D(country,(w-vec2(${LAND[0].toFixed(1)},${LAND[1].toFixed(1)}))/${LAND[2].toFixed(1)},1.4),smoothstep(500.,1500.,alt));
  lie=mix(lie,wide,.62);
  mapped*=known;
  float pool=mix(lie.r,lie.a,tide);
  pool=smoothstep(.16,.86,pool+(n2-.5)*.16+(broad(q*3.)-.5)*.5);
  // Standing water follows the low, grey ground of the photograph and stays off the scrub.
  float low=smoothstep(.62,.44,luma+(n2-.5)*.10);
  wet=mix(wet,pool*mix(1.,mix(.45,1.,low)*mix(1.,.15,smoothstep(500.,1500.,alt)),local),mapped);
 }
 float isGulf=max(mix(smoothstep(0.,2600.,en.x-900.),gulf,local),gulf*coastal);
 // Relief lighting from the elevation model plus invented dune hummocks.
 vec3 normal=normalize(cross(dFdx(point),dFdy(point)));
 if(normal.y<0.)normal=-normal;
 float plant=plan.b*hi+(1.-hi)*local*(1.-smoothstep(.40,.60,luma))*smoothstep(.0,.05,raw.g-raw.b);
 plant*=1.-wet;
 vec2 e=vec2(max(.35,px),0.);
 float h0=tile(q*.021)*2.6+n1*1.8+texture2D(noiseTex,q*.071).g*.55;
 float hx=tile((q+e.xy)*.021)*2.6+tile((q+e.xy)*.013)*1.8+texture2D(noiseTex,(q+e.xy)*.071).g*.55;
 float hz=tile((q+e.yx)*.021)*2.6+tile((q+e.yx)*.013)*1.8+texture2D(noiseTex,(q+e.yx)*.071).g*.55;
 float rough=local*mid*(1.-plan.r)*(1.-smoothstep(.1,.5,plan.g))*(.35+.65*plant)*(1.-smoothstep(-34.,-6.,offshore)*.8);
 normal=normalize(normal+vec3(h0-hx,0.,h0-hz)/e.x*rough*.30);
 // Albedo.
 vec3 aerial=pow(max(vec3(0.),raw-.035),vec3(2.05));
 aerial=mix(vec3(dot(aerial,vec3(.3,.59,.11))),aerial,1.22)*vec3(.66,.625,.545);
 aerial=mix(aerial,vec3(.115,.105,.058),plant*.45*(1.-smoothstep(.10,.30,luma)));
 float grain=.80+.24*n1+.17*(n2-.5)*2.*mid+.26*(n3-.5)*near;
 aerial*=grain;
 // Winter flats stay damp: darker and cooler than the drought-season photograph.
 float damp0=(1.-plan.r)*smoothstep(-70.,-190.,offshore)*(1.-plant*.6);
 aerial*=mix(vec3(1.),vec3(.70,.70,.69)*(.82+.36*smoothstep(.35,.6,n0)),damp0);
 // Leaf clumps and gaps inside the scrub, below the resolution of the photograph.
 float clump=smoothstep(.36,.66,texture2D(noiseTex,q*.11).r+.35*(texture2D(noiseTex,q*.43).g-.5));
 vec3 scrub=mix(vec3(.222,.190,.106),vec3(.142,.158,.068),smoothstep(.35,.7,n0+(n2-.5)*.5));
 aerial=mix(aerial,mix(aerial*1.10,scrub,clump*.82),plant*near*.9);
 vec3 region=pow(regionRaw,vec3(1.5))*vec3(.60,.62,.40)+vec3(.010,.009,.003);
 region.b=min(region.b,region.g*.62);region=mix(vec3(dot(region,vec3(.3,.59,.11)))*vec3(1.08,1.,.74),region,.78)*(.86+.30*n0*mid);
 vec3 soil=mix(region,aerial,local);
 // Beach: dry sand, a firm wet band and the swash running over it.
 float beach=max(local,coastal*(1.-regionWater))*smoothstep(-62.,-40.,offshore)*(1.-gulf);
 vec3 sand=vec3(.455,.375,.275)*(.86+.18*n2+.14*n3*near);
 sand=mix(sand,sand*.90+vec3(.02),smoothstep(.55,.72,tile(vec2(en.y*.011,en.x*.09))));
 float swash=6.+5.*sin(clock*.55+texture(field,vec3(en.y*.0016,.7,.1)).r*11.)+7.*(texture(field,vec3(en.y*.008,.1,.4)).r-.5);
 float damp=smoothstep(-swash-11.,-swash-4.,offshore);
 sand=mix(sand,vec3(.175,.132,.092),damp*.86);
 soil=mix(soil,sand,beach);
 // Working apron: poured panels, sealed joints, tyre arcs and rust runoff.
 float apron=max(smoothstep(.36,.64,plan.r+.34*(n2-.5)+.22*(n1-.5))*hi,1.-smoothstep(9.,12.5,length(max(abs(q)-vec2(122.,41.),0.))-17.+9.*(n1-.5)+4.*(n2-.5)));
 mat2 lay=mat2(.955,.296,-.296,.955);
 vec2 slab=lay*q/7.6;
 vec2 cell=floor(slab),fr=abs(fract(slab)-.5);
 float id=fract(sin(dot(cell,vec2(12.99,78.23)))*4375.85);
 float joint=smoothstep(.5-max(.010,px*.09),.5,max(fr.x,fr.y))*(1.-smoothstep(.35,2.4,px));
 float stain=smoothstep(.42,.80,tile(q*.0085+.3)),oil=smoothstep(.60,.80,tile(q*.031+.7));
 vec3 paved=mix(vec3(.400,.385,.360),vec3(.315,.300,.278),stain)*(.88+.17*id*near+.16*(n2-.5)+.16*(n3-.5)*near);
 paved*=1.-.30*oil;
 float arc=min(abs(length(q-vec2(-64.,-150.))-131.),abs(length(q-vec2(96.,90.))-118.));
 arc=min(arc,abs(length(q-vec2(190.,-60.))-88.));
 paved*=1.-.24*(smoothstep(.9,.25,abs(arc-1.3)))*smoothstep(.36,.58,tile(q*.017+.13))*mid;
 paved*=1.-.22*joint;
 float gravel=smoothstep(.44,.62,tile(q*.0042+.52)+.12*(n2-.5))*step(80.,length(q));
 paved=mix(paved,vec3(.345,.300,.238)*(.70+.40*n2+.36*n3*near),gravel);
 float scorch=1.-smoothstep(9.,58.,length(q*vec2(.52,1.))+(n1-.5)*18.);
 paved*=1.-.58*scorch;
 paved=mix(paved,paved*vec3(.60,.58,.56),soot*(1.-smoothstep(20.,150.,length(q*vec2(.55,1.))+(n1-.5)*36.)));
 soil=mix(soil,paved,apron);
 float slabby=0.;
 // Pale poured concrete round the tower, as the drone sees it.
 if(show>.5&&tide>.5&&landTone.r>.75&&landTone.r<.85&&landTone.a>.65){
  vec2 e0=normalize(vec2(-83.,257.)),e1=normalize(vec2(-50.,62.)),e2=normalize(vec2(-191.,-91.)),e3=normalize(vec2(34.,-218.));
  float inside=max(max(dot(q-vec2(-127.,7.),e0),dot(q-vec2(-189.,-43.),e1)),max(dot(q-vec2(-98.,-234.),e2),dot(q-vec2(-98.,-234.),e3)));
  slabby=smoothstep(2.,-2.,inside+3.*(n1-.5));
  apron=max(apron,slabby);
  paved=vec3(.47,.44,.395)*(.90+.12*id+.16*(n2-.5))*(1.-.16*stain)*(1.-.14*joint)*(1.-.35*scorch);
 }
 // Highway 4, drawn from the baked distance ramp.
 float road=(1.-plan.g/.94)*15.*step(.004,plan.g)+99.*step(plan.g,.004);
 if(plan.g>.004&&close.x>.004&&close.x<.93)road=roadway(vec2(close.x,1.-close.y)*3072.);
 float asphalt=(1.-mapped)*(1.-smoothstep(4.2,4.2+max(.5,px),road+.12*(n3-.5)))*hi*smoothstep(-92.,-112.,offshore+(n1-.5)*26.);
 soil=mix(soil,vec3(.36,.31,.235)*(.8+.4*n2),(1.-smoothstep(5.,10.,road+3.*(n2-.5)))*hi*.55*(1.-asphalt));
 vec3 tar=vec3(.088,.086,.084)*(.86+.22*n2+.14*(n3-.5)*near)*(1.+.28*smoothstep(.9,.1,abs(road-1.9)));
 tar=mix(tar,vec3(.46,.45,.42),(1.-smoothstep(.07,.14+px*.6,abs(road-3.7)))*min(1.,.2/px)*.55);
 tar=mix(tar,vec3(.42,.31,.10),(1.-smoothstep(.16,.24+px*.5,road))*min(1.,.26/px)*.42*smoothstep(.25,.6,n1+.3*n2));
 soil=mix(soil,tar,asphalt);
 float veg=0.,sheen=.5,town=0.;
 if(show>.5&&local>.01){
  // Winter light in the programme: bare damp mud between islands of dark scrub.
  float lumaM=dot(texture2D(boca,geo,mix(2.2,.6,smoothstep(900.,1300.,alt))).rgb,vec3(.299,.587,.114));
  sheen=lumaM;
  veg=mix(smoothstep(.535,.50,mix(texture2D(boca,geo,2.4).r*.35+dot(texture2D(boca,geo,1.8).rgb,vec3(.299,.587,.114))*.65,luma,.10)+(n2-.5)*.02),smoothstep(.56,.47,mix(texture2D(boca,geo,mix(3.6,1.2,smoothstep(900.,1300.,alt))).r*.35+lumaM*.65,luma,.12)+(n2-.5)*.03),smoothstep(900.,1300.,alt));
  vec3 mud=vec3(.43,.395,.35)*(.80+.30*n0+.12*n1)*(.72+.52*lumaM);
  vec3 brush=vec3(.088,.080,.060)*(.70+.75*luma)*(.85+.3*n1);
  vec3 bare=mix(mud,brush,veg)*(.93+.14*n3*near);
  float keep=max(max(apron,asphalt),beach);
  // The build site and village by the bend of the highway keep their roofs.
  vec2 site=geo-vec2(.183,.462),lane=vec2(-.141,-.169);town=length(site-lane*clamp(dot(site,lane)/dot(lane,lane),0.,1.));
  town=smoothstep(.024,.018,town)*smoothstep(900.,1300.,alt)*smoothstep(.10,.03,max(0.,raw.r-raw.b));
  soil=mix(soil,mix(bare,soil*vec3(.62,.60,.56),keep),local);
 }
 if(mapped>.0){
  // Every island, ridge and channel edge comes from the aerial photograph; the measured map
  // only fills in beyond its frame and says where the water stood that day.
  float bush=mix(smoothstep(.30,.62,lie.g+(n2-.5)*.30+(n1-.5)*.24),veg,local);
  float smear=broad(q);
  lie.b=mix(lie.b,mix(.30+.34*smoothstep(.45,.88,sheen),smoothstep(.36,.88,sheen),smoothstep(900.,1300.,alt)),local);
  vec3 c=mix(vec3(.175,.135,.098),vec3(.345,.322,.285),smoothstep(.12,.48,lie.b));
  c=mix(c,vec3(.62,.565,.48),smoothstep(.55,.95,lie.b));
  c*=(.66+.62*smear+.12*(n1-.5)+.10*(n3-.5)*near)*mix(1.,.62+.62*smoothstep(.30,.86,sheen),local*(.25+.75*smoothstep(900.,1300.,alt)));
  vec3 leaf=mix(vec3(.060,.062,.037),vec3(.118,.108,.062),smoothstep(.35,.68,n1*.6+n0*.5));
  c=mix(c,leaf*(.74+.5*n2),bush*.93);
  // Foam-white salt line where the water ends.
  float tideline=mix(lie.r,lie.a,tide);tideline=smoothstep(.12,.34,tideline)*(1.-smoothstep(.40,.55,tideline));
  c=mix(c,vec3(.60,.575,.53),tideline*.55*(1.-bush*.5));
  float aloft=smoothstep(500.,1500.,alt);
  c=mix(c,(c*vec3(1.16,1.,.80)+vec3(.010,.006,.0))*mix(2.5,1.7,bush),aloft);
  soil=mix(soil,c,mapped);
  soil=mix(soil,pow(midRaw,vec3(2.2))*vec3(.95,1.,1.06)*1.5,town);
 }
 soil=mix(soil,paved,slabby);
 if(show>.5&&landTone.r>2.){soil=mix(vec3(dot(soil,vec3(.3,.59,.11))),soil,.3);}
 // From the climb the flats look flatter and cooler: open sand dims, scrub lifts toward slate.
 if(show>.5&&landTone.r<.45&&landTone.a>.75){float g=max(.004,dot(soil,vec3(.3,.59,.11)));soil=mix(vec3(g),soil,.85)*mix(vec3(1.,1.02,1.08),vec3(.90,1.06,1.55),veg);soil*=mix(.37,.36,veg)*pow(g/.34,.74)/g;}
 if(show>.5){float g=dot(soil,vec3(.3,.59,.11));soil=mix(vec3(.105,.098,.086),soil,landTone.w)*landTone.rgb;
  // Old channels and wash lines break up the open flats.
  if(alt>900.&&landTone.r<.5)soil*=.80+.40*smoothstep(.25,.75,broad(q*.55)*.8+broad(q*2.3+17.)*.2);}
 float navy=0.;
 float shadow=shadowAt();
 float cloudy=1.-.72*cloudAt(q)*smoothstep(0.,1.,alt*.0+1.)*(1.-smoothstep(16000.,30000.,length(q)));
 // The launch cloud blocks the sun before it thins.
 if(age>0.&&age<34.){
  vec2 s=q+sun.xz/sun.y*26.;s.x-=.5*age;s.y+=.55*age;
  float reach=min(20.+age*17.,280.);
  float blob=length(vec2(max(0.,abs(s.x)-reach*.86)/30.,s.y/(16.+age*2.6)))+(n1-.5)*.8;
  cloudy*=1.-.78*smoothstep(1.25,.55,blob)*smoothstep(0.,2.,age)*(1.-smoothstep(16.,33.,age));
 }
 if(show>.5&&landTone.r<.45&&landTone.a>.75){
  // Seen from above, the launch cloud throws three ragged shadows, placed where the footage has them.
  vec4 blot[3]=vec4[3](vec4(-430.,-80.,265.,320.),vec4(140.,-450.,310.,185.),vec4(110.,-860.,205.,190.));
  float fray=(broad(q*2.2)-.5)*1.15+(broad(q*7.+40.)-.5)*.55,dim=0.;
  for(int i=0;i<3;i++){vec2 b=abs((q-blot[i].xy)/blot[i].zw);dim=max(dim,smoothstep(1.03,.93,pow(dot(b*b*b,vec2(1.)),.3333)+fray*.62));}
  cloudy*=1.-.93*dim;navy=dim;
 }
 float sunlit=shadow*cloudy;
 vec3 beam=sunThrough(0.,sun.y);beam=mix(beam,vec3(dot(beam,vec3(.3,.59,.11))),.45)*4.45*.318*1.12;
 vec3 dome=vec3(.085,.115,.155);
 vec3 dry=soil*(beam*max(0.,dot(normal,sun))*sunlit+dome*(.72+.28*normal.y));
 // Damp mud shines toward the sun.
 if(mapped>.0){
  vec3 hv=normalize(sun-d);vec2 hs=hv.xz/max(.05,hv.y);
  float sheen=(exp(-dot(hs,hs)/.10)*.30+exp(-dot(hs,hs)/.55)*.13)*(.45+1.1*smoothstep(.38,.62,broad(q+900.)))*(1.-smoothstep(400.,1500.,alt));
  dry+=vec3(1.,.97,.92)*sheen*sunlit*mapped*(1.-smoothstep(.25,.6,lie.g))*smoothstep(.12,.5,lie.b)*.62;
 }
 vec3 col=dry;
 if(wet>.002){
  // Three scales of the same spectrum, each rotated and drifting on its own.
  vec2 wind=vec2(.62,.78);
  float calm=mix(.16,1.,isGulf);
  mat2 r1=mat2(.80,.60,-.60,.80),r2=mat2(.28,-.96,.96,.28);
  vec2 s1=texture2D(sea,q/61.+wind*clock*.021).rg-.5;
  vec2 s2=(texture2D(sea,r1*q/173.-wind.yx*clock*.0125).rg-.5)*r1;
  vec2 s3=(texture2D(sea,r2*q/19.+wind*clock*.052).rg-.5)*r2;
  vec2 s4=(texture2D(sea,(q*mat2(.93,.37,-.37,.93))/640.+wind*clock*.0052).rg-.5);
  float gust=smoothstep(.25,.75,tile(q*.00042+vec2(clock*.0008,0.))*.6+tile(q*.0016-vec2(0.,clock*.002))*.4);
  vec2 slope=(s1*.34+s2*.32*mid+s3*.24*near+s4*.13)*calm*(.55+.75*gust);
  // Pixels that average many waves see a rougher, brighter-from-above surface.
  float lost=smoothstep(.15,7.,px);
  float sigma=mix(.030,.115,lost)*calm*(.6+.6*gust)+.012;
  vec3 n=normalize(vec3(-slope.x,1.,-slope.y));
  if(dot(n,-d)<.02)n=normalize(n-d*(.02-dot(n,-d)));
  vec3 refl=reflect(d,n);
  refl.y=abs(refl.y)+sigma*1.15*(1.-abs(d.y));
  refl=normalize(refl);
  vec3 above=skyAt(refl);
  if(t<1400.&&alt<270.){
   vec4 pos=mirror*vec4(point,1.);
   vec2 loc=pos.xy/pos.w*.5+.5+slope*vec2(.10,.26);
   vec4 mir=texture2D(reflection,loc);
   above=mix(above,mir.rgb/max(mir.a,.01),mir.a*(1.-smoothstep(200.,270.,alt))*(1.-smoothstep(.45,.495,max(abs(loc.x-.5),abs(loc.y-.5)))));
  }
  float cosv=clamp(dot(-d,n),0.,1.);
  float fresnel=.02+.98*pow(1.-cosv,5.)/(1.+15.*sigma);
  // Upwelling light: sediment-green over the bars, blue beyond them.
  float deep=smoothstep(40.,900.,offshore+(n0-.5)*260.);
  vec3 body=mix(vec3(.070,.118,.108),vec3(.022,.062,.080),deep);
  body=mix(body,vec3(.010,.032,.054),smoothstep(900.,7000.,offshore));
  body*=.86+.28*n0;
  vec3 regional=pow(regionRaw,vec3(1.6))*vec3(.40,.34,.36)+vec3(.006,.013,.021);
  body=mix(regional,body,max(local,isGulf*.82));
  // Turbid lagoon water shows its bed.
  vec3 lagoon=mix(aerial*.42+vec3(.012,.020,.024),vec3(.040,.058,.064),.45);
  body=mix(body,lagoon,local*(1.-gulf));
  body*=beam*sun.y*mix(1.,sunlit,.8)*1.6+dome*1.6;
  if(show>.5&&alt>5000.){float g=dot(body,vec3(.3,.59,.11));body=mix(body,mix(vec3(g),vec3(.10,.17,.24),.35),.62*(1.-isGulf));}
  vec3 water=mix(body,above,fresnel);
  if(show>.5){float g=dot(water,vec3(.3,.59,.11));water=mix(water,vec3(.90,1.,1.08)*(min(g,.60)*mix(1.,landTone.g,.75)*mix(1.,.55,mapped)+.02),(1.-isGulf)*.85)*mix(vec3(1.),seaTone,isGulf);}
  // Sun glitter from the slope distribution.
  vec3 hv=normalize(sun-d);
  vec2 hs=hv.xz/max(.05,hv.y)+slope;
  float var=sigma*sigma*2.+.0009;
  float facets=exp(-dot(hs,hs)/var)/(3.14159*var);
  float spec=facets*(.02+.98*pow(1.-max(0.,dot(sun,hv)),5.))/(4.*max(.12,cosv)*pow(max(.2,hv.y),4.));
  water+=sunThrough(0.,sun.y)*4.45*min(spec,9.)*sunlit;
  if(mapped>0.&&alt<1500.){vec2 gs=hv.xz/max(.05,hv.y);water*=mix(1.,.72,mapped*tide);water+=mapped*(1.-gulf)*sunlit*vec3(1.,.985,.95)*(exp(-dot(gs,gs)/.012)*4.5+exp(-dot(gs,gs)/.05)*.85+exp(-dot(gs,gs)/.24)*.20)*(.75+.5*broad(q*2.));}
  if(coastal>.01&&gulf>.0){
   // Breakers. Each bar trips its own sets, and a crest exists only where a set is breaking.
   float along=en.y,foam=0.,face=0.;
   float bow=(texture(field,vec3(along*.00055,.21,.1)).r-.5)*64.+(texture(field,vec3(along*.0026,.63,.7)).r-.5)*15.;
   float x=offshore+bow;
   for(int i=0;i<3;i++){
    float k=float(i);
    float span=38.+k*13.,speed=.088-k*.013;
    float ph=x/span+clock*speed+k*.37,idw=floor(ph),f=fract(ph);
    float set=texture(field,vec3(along*(.0019-.0003*k)+fract(sin(idw*12.9898+k*4.1)*4375.5),fract(sin(idw*78.233+k)*1753.3),.5)).r;
    float bar=i==0?smoothstep(3.,12.,x)*(1.-smoothstep(60.,95.,x)):i==1?smoothstep(62.,88.,x)*(1.-smoothstep(150.,190.,x)):smoothstep(150.,180.,x)*(1.-smoothstep(260.,330.,x));
    float live=smoothstep(.30+k*.09,.52+k*.09,set)*bar;
    // Bubbles trail to seaward of a crest that is ragged along its leading edge.
    float ragged=(texture(field,vec3(q*.011,clock*.03)).r-.5)*.15+(texture(field,vec3(q*.05,clock*.04)).g-.5)*.06;
    float back=f+ragged;
    foam+=live*smoothstep(-.015,.025+px/span,back)*exp(-max(0.,back)*4.4);
    face+=bar*smoothstep(.72,.93,f)*(1.-smoothstep(.93,1.,f))*(1.-smoothstep(2.,8.,px))*(.35+.65*live);
   }
   // Rotated octaves hide the 96-texel period; each one fades before it can alias.
   float lace=mix(.5,texture(field,vec3(r1*q*.047+vec2(clock*.012,0.),clock*.022)).r,1.-smoothstep(1.5,5.,px))*.55
    +texture(field,vec3(r2*q*.0173,clock*.015)).r*.45;
   float fineLace=mix(.5,texture(field,vec3(r2*q*.17,clock*.05)).g,1.-smoothstep(.3,1.1,px));
   // Dissolving foam opens into a net; dense foam stays solid.
   float net=smoothstep(1.02-foam*1.25,1.24-foam*1.05,lace*.55+fineLace*.45+.24);
   float residue=smoothstep(2.,24.,offshore)*(1.-smoothstep(60.,240.,x))*smoothstep(.50,.80,lace+.35*(fineLace-.5)+.30*(tile(vec2(along*.006,x*.018-clock*.01))-.5));
   float edge=smoothstep(3.6,.4,abs(offshore+swash*.0-1.5))*smoothstep(.35,.62,lace+.1)*(1.-smoothstep(1.,4.,px));
   float white=clamp(mix(foam*.9,net,near*.45+mid*.35)*smoothstep(.02,.2,foam)*1.1+residue*.30+edge*.55,0.,1.);
   // Far off, single crests average into one ragged ribbon.
   float wob=(texture(field,vec3(along*.0009,.8,.2)).r-.5)*70.;
   float r1a=exp(-pow((x-48.-wob*.5)/26.,2.)),r2a=exp(-pow((x-165.-wob)/34.,2.));
   float g1=texture(field,vec3(along*.0013,x*.0031,.4+clock*.006)).r,g2=texture(field,vec3(along*.0021,x*.0047,.9+clock*.005)).r;
   float ribbon=r1a*(.14+.62*smoothstep(.30,.72,g1))+r2a*.55*smoothstep(.44,.80,g2);
   white=mix(white,ribbon,smoothstep(9.,34.,px));
   // A strong onshore wind runs the inner bars together into one churned white belt.
   if(show>.5&&landTone.r<.45&&landTone.a>.75){
    float churn=texture(field,vec3(r1*q*.0105,.35+clock*.01)).r,fine=texture(field,vec3(r2*q*.041,.6+clock*.02)).g;
    float outer=95.+(texture(field,vec3(along*.0021,.4,.6)).r-.5)*90.+(texture(field,vec3(along*.013,.2,.1)).r-.5)*60.;
    float belt=smoothstep(0.,9.,offshore)*(1.-smoothstep(outer-22.,outer+16.,offshore+(churn-.5)*70.));
    float gap=smoothstep(.55,.40,churn*.6+fine*.4+.10*sin(offshore*.105+churn*5.));
    white=max(white*.6,belt*(1.-.62*gap)*(.78+.4*fine));
   }
   water=mix(water,vec3(.055,.135,.120)*(beam*1.5+dome),face*.42*(1.-white));
   vec3 froth=vec3(.78,.80,.80)*(beam*(.30+.78*sun.y)*sunlit+dome*1.5)*(.80+.28*fineLace);
   water=mix(water,froth,white*coastal*.94);
  }
  // The thin film on wet sand mirrors the sky just before the water arrives.
  if(laid>.5){
   // Shallows on the flats mirror pale sky, brightest toward the sun at the upper right.
   vec2 at=gl_FragCoord.xy/frame;
   float shine=smoothstep(.55,1.15,at.x*.62+at.y*.62);
   vec3 film=mix(vec3(.24,.27,.31),vec3(1.05,1.05,1.02),shine*shine)*(.8+.4*broad(q*2.));
   water=mix(water,film,mapped*(1.-isGulf));
  }
  col=mix(dry,water,smoothstep(.12,.62,wet));
 }
 float film=beach*smoothstep(-swash-3.,-swash+3.,offshore);
 if(film>.01){
  vec3 r=reflect(d,vec3(0.,1.,0.));
  float f=.03+.97*pow(1.-clamp(-d.y,0.,1.),5.);
  col=mix(col,skyAt(r),film*f*.8);
  float lip=smoothstep(1.4+px,.0,abs(offshore+swash-1.))*smoothstep(.3,.6,texture(field,vec3(q*.05,.3)).r);
  col=mix(col,vec3(.72)*(beam*.6*sunlit+dome),lip*.8*(1.-smoothstep(.6,2.6,px)));
 }
 // Only blue skylight reaches the ground under the launch cloud.
 col=mix(col,dot(col,vec3(.33))*vec3(.15,.38,1.0)+vec3(.0,.002,.009),navy*.9);
 if(show>.5&&alt>5000.){
  float g=dot(col,vec3(.3,.59,.11));
  col=mix(col,mix(vec3(g)*vec3(1.04,1.,1.),vec3(.045,.085,.18),.30),.66*(1.-isGulf)*(1.-smoothstep(45000.,60000.,alt)));
 }
 // The sky table already holds the light scattered between the eye and the surface.
 vec4 haze=textureLod(skyView,skyUV(vec3(d.x,min(d.y,-.0012),d.z)),0.);
 float full=max(groundHit(max(.03,alt*.001),min(d.y,-.0009)),.001);
 float part=clamp(t*.001/full,0.,1.);
 float thru=pow(max(haze.a,.002),part);
 vec3 through=pow(vec3(thru),vec3(.72,1.,1.55));
 float steep=smoothstep(.12,.5,-d.y)*smoothstep(250.,1500.,alt);
 col=col*mix(through,sqrt(through),steep)+haze.rgb*mix(vec3(1.),vec3(.62,.58,.50),steep)*(1.-thru)/max(1.-haze.a,.02);
 // Sea and sky converge through the last kilometres of marine haze.
 vec3 far=skyAt(vec3(d.x,.006,d.z))*vec3(.80,.89,.98);
 col=mix(col,far,.80*smoothstep(5000.,42000.,t)*(1.-smoothstep(.02,.16,-d.y))*(1.-smoothstep(1500.,9000.,alt)));
 if(wallOn.x>0.){
  // Under a painted sky the far flats dissolve into that sky's own horizon.
  vec3 rim=mix(wall[3],wall[5],clamp(gl_FragCoord.x/frame.x,0.,1.));
  float air=1.-exp(-t/5200.);
  col=mix(col,rim*mix(.62,.94,smoothstep(1500.,12000.,t)),air*(1.-smoothstep(.10,.42,-d.y)));
 }
 float fade=(1.-smoothstep(11000.,17000.,alt))*(1.-smoothstep(38000.,72000.,length(q)));
 gl_FragColor=vec4(col,fade);
}`
export function landscape(scene, uniforms, compact) {
  const n = compact ? 160 : 288
  uniforms.sea = { value: seaTile() }
  const g = screenGround()
  Object.assign(uniforms, {
    flats: { value: flatsMap() },
    country: { value: landMap() },
    tide: { value: 0 },
    laid: { value: 0 },
    known: { value: 1 },
    laidFrom: { value: g.pos },
    laidRay: { value: g.ray },
  })
  const mesh = new T.Mesh(
    new T.PlaneGeometry(1, 1, n, n),
    new T.ShaderMaterial({
      uniforms,
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      depthWrite: true,
      side: T.BackSide,
    }),
  )
  mesh.frustumCulled = false
  mesh.renderOrder = -20
  scene.add(mesh)
  return mesh
}
// Dune scrub, cordgrass and yucca. The vertex stage reads plant cover from the baked
// site map, so every clump stands where the photograph shows vegetation.
export function scrub(scene, uniforms, compact) {
  const count = compact ? 9000 : 52000
  const blades = [],
    index = [],
    N = compact ? 14 : 26
  for (let i = 0; i < N; i++) {
    // Narrow leaves of mixed height: an upright heart with older blades bending outward.
    const a = i * 2.39996,
      ring = Math.sqrt((i + 0.5) / N),
      lean = 0.12 + 0.95 * ring * (0.7 + (0.3 * ((i * 5) % 7)) / 6),
      tall = (1.12 - 0.62 * ring) * (0.72 + (0.28 * ((i * 11) % 5)) / 4),
      w = 0.034 + (0.022 * ((i * 3) % 4)) / 3,
      root = 0.2 * ring,
      c = Math.cos(a),
      s = Math.sin(a),
      b = blades.length / 3
    const at = (out, y, side) => blades.push(c * out - s * side, y, s * out + c * side)
    at(root, 0, w)
    at(root, 0, -w)
    at(root + lean * 0.38, tall * 0.62, w)
    at(root + lean * 0.38, tall * 0.62, -w)
    at(root + lean, tall * (1 - 0.32 * ring), 0)
    index.push(b, b + 1, b + 2, b + 1, b + 3, b + 2, b + 2, b + 3, b + 4)
  }
  const geo = new T.InstancedBufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(blades, 3))
  geo.setIndex(index)
  geo.instanceCount = count
  const seeds = new Float32Array(count * 4)
  let seed = 9
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < count; i++) {
    seeds.set([rnd(), rnd(), rnd(), rnd()], i * 4)
  }
  geo.setAttribute('seed', new T.InstancedBufferAttribute(seeds, 4))
  const mesh = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms,
      side: T.DoubleSide,
      vertexShader:
        height +
        `attribute vec4 seed;uniform sampler2D siteMap,fineMap;uniform mat4 shadowView;uniform float clock,drop;uniform vec2 around;
   varying vec4 lit;varying vec3 tone,world;varying float up;
   void main(){
    // The field tiles around the view, so density goes where the camera can see it.
    const float L=380.;
    vec2 q=(seed.xy+floor(around/L-seed.xy+.5))*L;
    float rim=1.-smoothstep(L*.36,L*.49,max(abs(q.x-around.x),abs(q.y-around.y)));
    vec2 en=mat2(.40,-.9165,-.9165,-.40)*q,uv0=en/1898.+vec2(.471,.502);
    float cover=textureLod(siteMap,uv0,1.).b;
    float keep=step(seed.z*.62+.10,cover)*rim;
    float bush=step(.93,seed.w);
    // Stands of tall cordgrass and low grazed patches, tens of metres across.
    float stand=.5+.5*sin(q.x*.061+2.1*sin(q.y*.043))*sin(q.y*.052+1.7*sin(q.x*.037));
    float size=(mix(.40,1.0,fract(seed.w*7.3))*mix(.70,1.45,stand)+bush*.60)*keep;
    float a=seed.w*39.;
    vec3 p=position;p.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*p.xz;
    p*=vec3(size*mix(1.15,.95,bush),size*mix(.80,.92,bush),size*mix(1.15,.95,bush));
    p.xz+=position.y*position.y*.10*size*vec2(sin(clock*1.7+q.x*.11),cos(clock*1.3+q.y*.13));
    world=vec3(q.x+p.x,ground(q)+p.y-.05,q.y+p.z);
    up=position.y;
    vec3 photo=pow(textureLod(fineMap,uv0,2.).rgb,vec3(2.05));
    tone=mix(photo*vec3(.62,.60,.40),mix(vec3(.345,.282,.150),vec3(.150,.180,.074),smoothstep(.15,.85,fract(seed.w*3.1)*.6+(1.-stand)*.4)),.70)*(.62+.34*fract(seed.z*17.));
    lit=shadowView*vec4(world+vec3(0.,.3-drop,0.),1.);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(world,1.);
   }`,
      fragmentShader:
        atmosphere +
        skyLookup +
        shade +
        `varying vec3 tone,world;varying float up;uniform vec3 eye,sun;uniform float alt;
   void main(){
    vec3 ray=world-eye;float t=length(ray);ray/=t;
    vec3 beam=sunThrough(0.,sun.y)*4.45*.318;
    float back=pow(max(0.,dot(ray,sun)),4.);
    vec3 col=tone*(.34+.95*up)*(beam*shadowAt()*(.72+.6*back)+vec3(.11,.15,.205));
    vec4 haze=skyValue(vec3(ray.x,min(ray.y,-.0012),ray.z));
    float full=max(groundHit(max(.03,eye.y*.001),min(ray.y,-.0009)),.001);
    float thru=pow(max(haze.a,.002),clamp(t*.001/full,0.,1.));
    gl_FragColor=vec4(col*thru+haze.rgb*(1.-thru)/max(1.-haze.a,.02),1.);
   }`
          .replace('skyValue(', 'textureLod(skyView,skyUV(')
          .replace('ray.z));\n    float full', 'ray.z)),0.);\n    float full'),
    }),
  )
  mesh.frustumCulled = false
  mesh.castShadow = false
  scene.add(mesh)
  return mesh
}
export function reflections(renderer, scene, hidden, uniforms) {
  const target = new T.WebGLRenderTarget(960, 540, { type: T.HalfFloatType })
  const cam = new T.PerspectiveCamera(),
    dir = new T.Vector3(),
    mirror = new T.Matrix4(),
    eye = new T.Vector3()
  Object.assign(uniforms, {
    mirror: { value: mirror },
    eye: { value: eye },
    reflection: { value: target.texture },
  })
  return (camera, high) => {
    eye.copy(camera.position)
    eye.y += high
    if (eye.y > 650 || uniforms.alt.value >= 270) return
    cam.copy(camera)
    cam.position.y = -cam.position.y
    camera.getWorldDirection(dir)
    dir.y *= -1
    cam.lookAt(dir.add(cam.position))
    cam.updateMatrixWorld()
    mirror.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    const shown = hidden.map((o) => o.visible)
    hidden.forEach((o) => (o.visible = false))
    renderer.setRenderTarget(target)
    renderer.setClearColor(0x000000, 0)
    renderer.shadowMap.autoUpdate = false
    renderer.render(scene, cam)
    renderer.shadowMap.autoUpdate = true
    renderer.setRenderTarget(null)
    hidden.forEach((o, i) => (o.visible = shown[i]))
  }
}
