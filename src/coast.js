import * as T from 'three'
import { landMap, padViews, perchViews, screenGround, SPAN, WIDE, LAND, FAR } from './flats'
import { groundMaps } from './groundmaps'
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
uniform vec3 eye,sun;uniform vec4 landTone;uniform vec3 seaTone;uniform vec3 wall[9];uniform vec4 wallOn;uniform vec2 frame;uniform float vignette;
uniform highp sampler2DArray flats;uniform sampler2D farMap,country,sketch;uniform mat4 padView[3],perchView[2];uniform float tide,laid,known;uniform vec3 laidFrom;uniform mat3 laidRay;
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
// The linear value that comes out of the camera's grade as this eight bit one.
float lit8(float v){
 return v<33.?v/33.*.02:v<64.?mix(.02,.05,(v-33.)/31.):v<103.?mix(.05,.1,(v-64.)/39.):v<152.?mix(.1,.2,(v-103.)/49.):v<190.?mix(.2,.35,(v-152.)/38.):v<215.?mix(.35,.55,(v-190.)/25.):mix(.55,.9,clamp((v-215.)/17.,0.,1.));
}
vec3 seen(vec3 v){return vec3(lit8(v.r),lit8(v.g),lit8(v.b));}
// Three unrelated periods, so no patch of mud repeats within sight.
// One smooth random value to a unit cell.
float cells(vec2 p){
 vec2 i=floor(p),f=fract(p);f*=f*(3.-2.*f);
 vec4 n=vec4(i.x,i.x+1.,i.x,i.x+1.)*127.1+vec4(i.y,i.y,i.y+1.,i.y+1.)*311.7;
 n=fract(sin(mod(n,6283.1853))*43758.5453);
 return mix(mix(n.x,n.y,f.x),mix(n.z,n.w,f.x),f.y);
}
// A long low shape seen from far off, thinning out to both ends: x from, x to, height in the picture, half
// thickness.
float strip(vec2 p,vec4 s,float tilt){
 float u=(p.x-s.x)/(s.y-s.x),thick=s.w*smoothstep(0.,.3,u)*smoothstep(1.,.45,u);
 return smoothstep(thick+.6,thick-.6,abs(p.y-s.z-tilt*u-(cells(vec2(p.x/29.,s.z))-.5)*s.w*.7))*smoothstep(.1,.6,thick);
}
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
 // From the ship the grain of the ground is far below a pixel and would only read as speckle.
 float aboard=show*smoothstep(1500.,2600.,alt);
 n1=mix(n1,.5,aboard*.75);n2=mix(n2,.5,aboard);n3=mix(n3,.5,aboard);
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
  // Signed metres outside the pad's poured corner, traced from the second drone.
 float poured=max(max(dot(q-vec2(-114.,7.),vec2(-.367,.930)),dot(q-vec2(-150.,-40.),vec2(-.793,.609))),
  max(max(dot(q-vec2(-150.,-40.),vec2(-.882,-.471)),dot(q-vec2(-80.,-175.),vec2(-.45,-.893))),max(q.x-70.,q.y-90.)));
 // The measured flats replace the photograph wherever the programme looks at them.
 float mapped=0.,edge=0.,pool=0.,droning=0.;vec4 lie=vec4(0.),wider=vec4(0.),around=vec4(0.);
 if(show>.5&&alt<16000.){
  // A metre or two of wander keeps the traced edges from reading as drawn.
  vec2 w=q+(vec2(texture(field,vec3(q*.0061,.3)).r,texture(field,vec3(q*.0061,.7)).r)-.5)*9.+(vec2(texture(field,vec3(q*.026,.2)).r,texture(field,vec3(q*.026,.6)).r)-.5)*4.;
  vec2 m=(w-vec2(${SPAN[0].toFixed(1)},${SPAN[1].toFixed(1)}))/${SPAN[2].toFixed(1)};
  vec2 rim=min(m,1.-m);
  mapped=smoothstep(.0,.05,min(rim.x,rim.y))*smoothstep(-130.,-220.,offshore);
  // At liftoff the ground round the pad is still the photograph's. Later the trace runs right up to the concrete.
  mapped*=laid>.5?1.-smoothstep(.05,.3,plan.r):tide<.5?(1.-smoothstep(.05,.3,plan.r))*smoothstep(125.,190.,length(q*vec2(.8,1.))):smoothstep(-1.,3.,poured);
  // Liftoff, the two drones of the later shots (told apart by exposure), and the camera over the ring.
  // The tower-side camera that watched the booster home keeps the ground traced from its own stand.
  float homeward=step(length(eye.xz-vec2(-225.7,-239.6)),6.);
  // Likewise the drone at the tower head, whose grading below must not spill into the other catch shots.
  droning=tide*step(length(eye.xz-vec2(-30.,-150.)),70.);
  float page=laid>.5?3.:tide<.5?0.:landTone.r>.6?2.:1.;
  lie=texture(flats,vec3(m,page));
  vec4 wide=texture(flats,vec3(m,page),2.2);
  // Past a kilometre on liftoff day the ground comes from the climbing camera's longer view.
  vec2 torn2=(vec2(texture(field,vec3(q*.011,.15)).r,texture(field,vec3(q*.011,.85)).r)-.5)*26.;
  vec2 mw=(w+torn2-vec2(${WIDE[0].toFixed(1)},${WIDE[1].toFixed(1)}))/${WIDE[2].toFixed(1)},rimw=min(mw,1.-mw);
  // That is all that lies past the earlier frame's top edge, or was hidden in it by the launch cloud.
  float ragged=(broad(q*2.)-.5)*120.,past=smoothstep(-130.,40.,w.x+w.y*.33-840.+ragged);
  float long0=page<.5&&homeward<.5?max(past,smoothstep(190.,90.,w.y+ragged)*smoothstep(400.,500.,w.x)):0.;
  if(long0>0.){
   lie=mix(lie,texture(flats,vec3(mw,4.)),long0);
   wide=mix(wide,texture(flats,vec3(mw,4.),2.2),long0);
  }
  vec2 m0=(q-vec2(${SPAN[0].toFixed(1)},${SPAN[1].toFixed(1)}))/${SPAN[2].toFixed(1)};
  lie.a=texture(flats,vec3(m0,page)).a*(1.-long0);
  mapped=mix(mapped,smoothstep(.0,.04,min(rimw.x,rimw.y))*smoothstep(-45.,-85.,offshore),long0);
  around=texture(flats,vec3(m,page),1.3);
  if(long0>0.)around=mix(around,texture(flats,vec3(mw,4.),1.3),long0);
  // From high up the wider country takes over, shaded as broad tones over the photograph.
  float aloft=smoothstep(500.,1500.,alt);
  if(aloft>0.){
   vec2 k=(q+(w-q)*2.6-vec2(${LAND[0].toFixed(1)},${LAND[1].toFixed(1)}))/${LAND[2].toFixed(1)},side=min(k,1.-k);
   float on=smoothstep(.0,.12,min(side.x,side.y))*smoothstep(-90.,-200.,offshore)*(1.-smoothstep(.05,.3,plan.r));
   wider=texture2D(country,k);wider.a=wider.r;
   vec4 soft2=texture2D(country,(w-vec2(${LAND[0].toFixed(1)},${LAND[1].toFixed(1)}))/${LAND[2].toFixed(1)},1.4);soft2.a=soft2.r;
   wider=mix(wider,soft2,.45);
   mapped=mix(mapped,on,aloft);
  }
  mapped*=known;
  // Edges stay one pixel wide at any range.
  float level=lie.r+((n2-.5)*.34+(broad(q*3.)-.5)*.3)*(1.-aloft*.5),soft=clamp(fwidth(lie.r)*.7,.07,.5);
  if(tide<.5&&laid<.5&&homeward<.5){
   vec2 lie2=vec2(dot(q,vec2(.82,.57)),dot(q,vec2(-.57,.82)))+(vec2(tile(q*.0026),tile(q*.0026+.3))-.5)*160.;
   float bank=texture2D(noiseTex,lie2*vec2(.0014,.0062)).r*.65+texture2D(noiseTex,lie2*vec2(.0051,.019)+.2).r*.35;
   level-=smoothstep(.56,.66,bank)*.75*smoothstep(380.,700.,q.x)*smoothstep(520.,900.,q.y);
  }
  float water=smoothstep(.5-soft,.5+soft,level);
  pool=smoothstep(.15,.45,lie.g)*water;
  // The pale wet rim that every shore carries.
  edge=smoothstep(.03,.3,wide.r)*(1.-water)*(1.-smoothstep(.2,.55,lie.g));
  if(aloft>0.){
   float lying=smoothstep(.22,.80,mix(wider.r,wider.a,tide)+(n2-.5)*.16+(broad(q*3.)-.5)*.5);
   float low=smoothstep(.62,.44,luma+(n2-.5)*.10);
   water=mix(water,lying*mix(1.,mix(.45,1.,low)*.15,local),aloft);
  }
  wet=mix(wet,water,mapped);
 }
 // Past the traced sheet, lagoons and islands stand out to the horizon.
 float farScrub=0.;
 if(show>.5&&alt<1500.){
  vec2 f=(q+(vec2(texture(field,vec3(q*.0017,.4)).r,texture(field,vec3(q*.0017,.8)).r)-.5)*130.+(vec2(tile(q*.0011),tile(q*.0011+.37))-.5)*(tide<.5?140.:520.)-vec2(${FAR[0].toFixed(1)},${FAR[1].toFixed(1)}))/${FAR[2].toFixed(1)};
  vec4 faraway=texture2D(farMap,f);
  vec2 v=tide<.5?faraway.rg:faraway.ba;
  float on=(1.-mapped)*known*smoothstep(-90.,-200.,offshore)*step(max(abs(f.x-.5),abs(f.y-.5)),.497);
  float say=clamp(v.x*2.-1.,-1.,1.);
  // Ragged shores: broad noise carves bays and islands out of the traced shapes.
  float torn=(broad(q*.9+7.)-.5)*1.3+(broad(q*3.7)-.5)*.8;
  wet=mix(wet,say>0.?smoothstep(.30,.62,say+torn)*.92:0.,min(1.,abs(say)*1.3)*on);
  // Marsh country breaks into ponds and threads of water.
  wet=max(wet,v.y*on*(1.-smoothstep(.006,.030,abs(texture2D(noiseTex,(q+(tile(q*.0021)-.5)*500.)*.00041).r-.5))));
  farScrub=v.y*on;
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
 normal=normalize(normal+vec3(h0-hx,0.,h0-hz)/e.x*rough*(1.-.85*mapped)*.30);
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
  slabby=smoothstep(1.,-1.,poured+(tile(q*.027+.13)-.5)*7.+(tile(q*.11+.57)-.5)*2.6);
  apron=slabby;
  paved=vec3(.74,.71,.68)*(.96+.045*id+.10*(n2-.5))*(1.-.10*stain)*(1.-.08*joint)*(1.-.35*scorch);
  // Red dust and water have stained the concrete in blotches, and trucks have looped across it.
  float tan_=smoothstep(.46,.68,tile(q*.0065+.11)*.6+tile(q*.023+.47)*.4);
  paved=mix(paved,paved*vec3(.84,.72,.60),tan_*.55);
  // Damp patches and rust lie in small hard edged blots, thickest along the broken rim.
  float blot_=smoothstep(.60,.66,tile(q*.031+.19)*.55+tile(q*.097+.71)*.45)*smoothstep(.35,.62,tile(q*.0051+.63));
  float brink=1.-smoothstep(0.,9.+14.*tile(q*.021),-poured);
  paved*=mix(vec3(1.),vec3(.66,.58,.50),max(blot_*.7,brink*smoothstep(.32,.6,tile(q*.043+.8))));
  float loop_=min(abs(length(q-vec2(40.,-95.))-55.),min(abs(length((q-vec2(-20.,-120.))*vec2(1.,1.4))-48.),abs(length(q-vec2(120.,20.))-70.)));
  float tyre=max(1.-smoothstep(.5,.5+max(.7,px),abs(loop_-1.6)),0.)*smoothstep(.34,.58,tile(q*.019+.29));
  paved*=1.-.34*tyre;
  paved*=mix(vec3(1.),vec3(1.50,1.36,1.38),step(eye.z,-200.));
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
 soil=mix(soil,vec3(.075,.074,.052),farScrub*.85);
 if(mapped>.0){
  float smear=broad(q),aloft=smoothstep(500.,1500.,alt);
  // Grey mud, tan sand and pale shell, as the camera saw them.
  float tone=clamp(lie.b+(smear-.5)*.16+(n1-.5)*.06,0.,1.);
  float dawn=1.-step(.5,tide);
  vec3 c=mix(vec3(.120,.092,.064),mix(vec3(.270,.247,.212),vec3(.280,.280,.268),dawn),smoothstep(.10,.50,tone));
  c=mix(c,vec3(.395,.322,.245),smoothstep(.50,.72,tone));
  c=mix(c,vec3(.600,.548,.455),smoothstep(.72,.93,tone));
  c*=.90+.22*smear+.10*(n1-.5)+.13*(n2-.5)*mid+.20*(n3-.5)*near;
  float cover=smoothstep(.10,.86,lie.g+((n2-.5)*.36+(n1-.5)*.24)*(1.-aloft*.6));
  // Grass stands in streaks along the shore, with pale mud showing between them.
  float marsh=smoothstep(.12,.40,lie.g)*(1.-smoothstep(.62,.95,lie.g));
  vec2 run=vec2(q.x+(tile(q*.0021)-.5)*75.+q.y*.07,q.y);
  float streak=texture2D(noiseTex,run*vec2(.0060,.0008)).r*.6+texture2D(noiseTex,run*vec2(.021,.0028)+.37).r*.4;
  float tuft=texture2D(noiseTex,q*.21).r*.6+texture2D(noiseTex,q*.67).g*.4;
  vec3 leaf=mix(vec3(.050,.054,.033),vec3(.118,.108,.060),smoothstep(.32,.68,n1*.5+n0*.5));
  leaf=mix(leaf,vec3(.150,.118,.066),smoothstep(.55,.80,smear)*.6);
  leaf*=.72+.56*mix(.5,tuft,1.-smoothstep(.6,3.,px));
  // Winter saltmeadow from above: near black clumps, rusty and grey-green patches among them.
  float patchy=texture2D(noiseTex,q*.031+.19).r*.65+texture2D(noiseTex,q*.093).g*.35;
  vec3 winter=mix(vec3(.112,.130,.114),vec3(.205,.204,.170),smoothstep(.36,.66,patchy));
  winter=mix(winter,vec3(.200,.172,.135),smoothstep(.55,.72,texture2D(noiseTex,q*.012+.63).r)*.7);
  winter*=mix(1.,.55+.9*tuft,1.-smoothstep(.8,4.,px));
  float morning=dawn*(1.-step(.5,laid));
  leaf=mix(leaf,vec3(dot(leaf,vec3(.33)))*2.5+vec3(0.,.006,-.003),dawn*(1.-morning)*.8);
  leaf=mix(leaf,winter,morning);
  // Open mud dries in long streaks, drifts in tone, and stays wet in a thin ring round each island.
  vec2 lee=vec2(dot(q,vec2(.34,.94)),dot(q,vec2(-.94,.34)))+(vec2(tile(q*.0031),tile(q*.0031+.5))-.5)*120.;
  float dry1=texture2D(noiseTex,lee*vec2(.0011,.0085)).r*.55+texture2D(noiseTex,lee*vec2(.0042,.034)+.41).r*.45;
  float open=morning*(1.-min(1.,cover*1.6))*(1.-smoothstep(.05,.3,lie.a));
  c*=1.+open*((dry1-.5)*1.15*(1.-smoothstep(3.,9.,px))+(broad(q*.55+5.)-.5)*.45);
  c=mix(c,c*vec3(1.07,.99,.89),open*smoothstep(.45,.70,broad(q*1.3+11.)));
  float halo=smoothstep(.04,.30,around.g)*(1.-smoothstep(.10,.45,lie.g))*morning;
  c=mix(c,c*vec3(.60,.62,.64),halo*(.5+.7*patchy));
  cover*=mix(1.,.35+1.3*smoothstep(.36,.60,streak+(tuft-.5)*.4*near),marsh);
  c=mix(c,leaf,min(1.,mix(cover,cover*.45+smoothstep(.05,.85,around.g+(patchy-.5)*.3)*.55,morning))*.95);
  c=mix(c,vec3(.47,.42,.32)*(.85+.3*n2),marsh*smoothstep(.575,.64,streak+(n2-.5)*.08)*.85);
  c=mix(c,vec3(.062,.056,.038),marsh*smoothstep(.39,.31,streak)*.6);
  // Faint drainage threads on the open mud.
  float vein=abs(texture2D(noiseTex,q*.0047+vec2(tile(q*.011),tile(q*.011+.5))*.09).r-.5);
  c*=1.-.16*(1.-smoothstep(.004,.016,vein))*(1.-cover)*(1.-smoothstep(1.,4.,px));
  c=mix(c,vec3(.58,.545,.470),edge*.72*mix(1.,.15+.6*smoothstep(.5,.72,broad(q*7.+2.)),dawn*(1.-step(.5,laid))*(1.-tide))*mix(1.,smoothstep(.50,.74,broad(q*5.3+9.))*.85,droning));
  // From the tower head the near flat is grey tan, darker in broad patches where the tide has just left.
  float drone=droning;
  if(drone>0.){
   vec2 torn3=(vec2(tile(q*.0047),tile(q*.0047+.5))-.5)*60.;
   float damp=smoothstep(.47,.60,broad((q+torn3)*4.6+13.)*.62+broad((q+torn3)*11.)*.38);
   // The corner nearest the drone is still wet through.
   vec2 near2=(q+torn3*1.6-vec2(145.,160.))/vec2(115.,85.);
   damp=max(damp,smoothstep(1.5,.6,length(near2))*.9);
   float open2=drone*(1.-min(1.,cover*1.4))*(1.-smoothstep(.05,.3,lie.a));
   float g2=dot(c,vec3(.3,.59,.11));
   c=mix(c,vec3(g2)*vec3(1.03,1.,.95),open2*.45);
   c*=1.-open2*(.22+.42*damp);
   c*=1.-.24*drone*min(1.,cover*1.6);
  }
  // Gravel shoulders and a bright crown on the road.
  float road=lie.a;
  c=mix(c,vec3(.50,.44,.36)*(.9+.2*n2+.12*(n3-.5)*near),smoothstep(.12,.45,road));
  c=mix(c,vec3(.90,.86,.76),smoothstep(.55,.82,road));
  if(aloft>0.){
   float bush=mix(smoothstep(.30,.62,wider.g+(n2-.5)*.30+(n1-.5)*.24),veg,local);
   float silt=mix(wider.b,smoothstep(.36,.88,sheen),local);
   vec3 high=mix(vec3(.175,.135,.098),vec3(.345,.322,.285),smoothstep(.12,.48,silt));
   high=mix(high,vec3(.62,.565,.48),smoothstep(.55,.95,silt));
   high*=(.66+.62*smear+.12*(n1-.5)+.10*(n3-.5)*near)*mix(1.,.62+.62*smoothstep(.30,.86,sheen),local);
   vec3 heath=mix(vec3(.060,.062,.037),vec3(.118,.108,.062),smoothstep(.35,.68,n1*.6+n0*.5));
   high=mix(high,heath*(.74+.5*n2),bush*.93);
   float tideline=smoothstep(.12,.34,mix(wider.r,wider.a,tide))*(1.-smoothstep(.40,.55,mix(wider.r,wider.a,tide)));
   high=mix(high,vec3(.60,.575,.53),tideline*.55*(1.-bush*.5));
   high=(high*vec3(1.16,1.,.80)+vec3(.010,.006,.0))*mix(2.5,1.7,bush);
   // From the ship the flats are smooth tan brown with soft darker stains, cut by a few thin channels.
   // Smooth noise only: contours of the grainy tile read as speckle from here.
   float up=smoothstep(1500.,2600.,alt);
   vec3 bent=vec3(q+(vec2(tile(q*.0009),tile(q*.0009+.5))-.5)*420.,0.);
   float damp1=smoothstep(.45,.64,broad(q*.42+31.)*.65+broad(q*1.6)*.35)*(1.-bush);
   float cut=abs(texture(field,vec3(bent.xy*.00040,.71)).r-.5);
   float runs=(1.-smoothstep(.004,.016,cut))*(1.-bush*.6);
   high=mix(high,high*vec3(.66,.66,.67),damp1*.7*up);
   high=mix(high,vec3(.062,.070,.062),runs*.7*up);
   high*=1.+(broad(q*3.1+7.)-.5)*.34*up*(1.-bush);
   high*=mix(vec3(1.),vec3(1.04,.99,.93),up);
   c=mix(c,high,aloft);
  }
  // Through the steam only strong tones survive: islands and the scrub beyond the shore stand darker.
  if(laid>.5){
   c*=1.-mapped*(.74*smoothstep(.05,.45,lie.g)-.08*smoothstep(.75,.95,lie.b));
   // Drying streaks still read through the steam.
   vec2 lee2=vec2(dot(q,vec2(.57,.82)),dot(q,vec2(-.82,.57)))+(vec2(tile(q*.0031),tile(q*.0031+.5))-.5)*110.;
   float run2=texture2D(noiseTex,lee2*vec2(.0006,.0055)).r*.55+texture2D(noiseTex,lee2*vec2(.0022,.018)+.41).r*.45;
   float open3=mapped*(1.-smoothstep(.05,.3,lie.g));
   c*=1.-open3*(.40*smoothstep(.47,.64,run2)+.30*smoothstep(.48,.66,broad(q*1.9+23.))-.10);
   // The wet line inside the beach catches the sun in pieces.
   float shine=edge*smoothstep(.54,.66,texture2D(noiseTex,q*.021).r*.6+texture2D(noiseTex,q*.083).g*.4);
   c=mix(c,vec3(1.1,1.08,1.02),shine*.8*mapped);
  }
 soil=mix(soil,c,mapped);
  soil=mix(soil,pow(midRaw,vec3(2.2))*vec3(.95,1.,1.06)*1.5,town*mix(1.-mapped,1.,aloft));
 }
 soil=mix(soil,paved,slabby);
 if(show>.5&&landTone.r>2.){soil=mix(vec3(dot(soil,vec3(.3,.59,.11))),soil,.3);}
 // From the climb the flats look flatter and cooler: open sand dims, scrub lifts toward slate.
 if(show>.5&&landTone.r<.45&&landTone.a>.75){float g=max(.004,dot(soil,vec3(.3,.59,.11)));soil=mix(vec3(g),soil,.85)*mix(vec3(1.,1.02,1.08),vec3(.90,1.06,1.55),veg);soil*=mix(.37,.36,veg)*pow(g/.34,.74)/g;}
 if(show>.5){float g=dot(soil,vec3(.3,.59,.11));soil=mix(vec3(.105,.098,.086),soil,landTone.w)*landTone.rgb;
  // Old channels and wash lines break up the open flats.
  if(alt>900.&&landTone.r<.5)soil*=.80+.40*smoothstep(.25,.75,broad(q*.55)*.8+broad(q*2.3+17.)*.2);}
 float shadow=shadowAt();
 float cloudy=1.-.72*cloudAt(q)*smoothstep(0.,1.,alt*.0+1.)*(1.-smoothstep(16000.,30000.,length(q)));
 // The launch cloud blocks the sun before it thins.
 if(age>0.&&age<34.){
  vec2 s=q+sun.xz/sun.y*26.;s.x-=.5*age;s.y+=.55*age;
  float reach=min(20.+age*17.,280.);
  float blob=length(vec2(max(0.,abs(s.x)-reach*.86)/30.,s.y/(16.+age*2.6)))+(n1-.5)*.8;
  cloudy*=1.-.78*smoothstep(1.25,.55,blob)*smoothstep(0.,2.,age)*(1.-smoothstep(16.,33.,age));
 }
 float sunlit=shadow*cloudy;
 vec3 beam=sunThrough(0.,sun.y);beam=mix(beam,vec3(dot(beam,vec3(.3,.59,.11))),.45)*4.45*.318*1.12;
 vec3 dome=vec3(.085,.115,.155);
 vec3 dry=soil*(beam*max(0.,dot(normal,sun))*sunlit+dome*(.72+.28*normal.y));
 // Damp mud shines toward the sun.
 if(mapped>.0){
  vec3 hv=normalize(sun-d);vec2 hs=hv.xz/max(.05,hv.y);
  float sheen=(exp(-dot(hs,hs)/.10)*.30+exp(-dot(hs,hs)/.55)*.13)*(.45+1.1*smoothstep(.38,.62,broad(q+900.)))*(1.-smoothstep(400.,1500.,alt));
  dry+=vec3(1.,.97,.92)*sheen*sunlit*mapped*(1.-smoothstep(.25,.6,lie.g))*smoothstep(.12,.5,lie.b)*(1.-smoothstep(.2,.6,lie.a))*.62;
 }
 // Seen from the last camera the near flat is grey tan, stained where it is still wet.
 if(show>.5&&droning>.5&&landTone.r<.6){
  float stain=smoothstep(.36,.62,texture2D(noiseTex,q*vec2(.0042,.011)).r*.6+texture2D(noiseTex,q*.027).g*.4);
  dry*=mix(vec3(1.),mix(vec3(.50,.50,.51),vec3(.80,.76,.71),stain),mapped*(1.-smoothstep(.2,.55,lie.g)));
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
  // Over the traced shallows the bed is one grey-green silt, olive where weed grows in it.
  // The second drone looks down into clear shallow channels.
  float clear=tide*step(.6,landTone.r);
  body=mix(body,mix(mix(vec3(.036,.049,.043),vec3(.082,.106,.088),clear),vec3(.105,.098,.040),pool),mapped*(1.-gulf));
  body*=beam*sun.y*mix(1.,sunlit,.8)*1.6+dome*1.6;
  if(show>.5&&alt>5000.){float g=dot(body,vec3(.3,.59,.11));body=mix(body,mix(vec3(g),vec3(.10,.17,.24),.35),.62*(1.-isGulf));}
  vec3 water=mix(body,above,fresnel);
  // Seen from high over the flats, their shallows look like wet silt more than sky.
  float silt=mapped*(1.-tide)*smoothstep(.2,.6,-d.y);
  if(show>.5){float g=dot(water,vec3(.3,.59,.11));water=mix(water,mix(vec3(.90,1.,1.08),vec3(1.08,1.08,.84),silt)*(min(g,.60)*mix(1.,landTone.g,.75)*mix(1.,.55,mapped)+.02),(1.-isGulf)*.85)*mix(vec3(1.),seaTone,isGulf);}
  water=mix(water,water*vec3(1.13,1.11,.74),pool*silt);
  // At the catch the lagoon is a pale green grey, brightest in a broad soft sheen off to the left.
  if(show>.5&&droning>.5&&landTone.r<.6){
   vec2 gap=(q-vec2(380.,800.))/vec2(420.,800.);
   water*=mix(vec3(1.),vec3(1.20,1.16,1.08)+vec3(.55,.46,.36)*exp(-dot(gap,gap)),mapped*(1.-isGulf)*(1.-pool));
  }
  // Weed beds and silt leave the shallow pools uneven.
  water*=1.+pool*silt*((texture2D(noiseTex,q*.012).r-.5)*.6+(texture2D(noiseTex,q*.047).g-.5)*.25);
  // The sea off the launch site shows teal from the ship.
  if(show>.5)water*=mix(vec3(1.),vec3(.88,1.16,.98),isGulf*smoothstep(1500.,2600.,alt)*(1.-smoothstep(7000.,12000.,alt)));
  // Sun glitter from the slope distribution.
  vec3 hv=normalize(sun-d);
  vec2 hs=hv.xz/max(.05,hv.y)+slope;
  float var=sigma*sigma*2.+.0009;
  float facets=exp(-dot(hs,hs)/var)/(3.14159*var);
  float spec=facets*(.02+.98*pow(1.-max(0.,dot(sun,hv)),5.))/(4.*max(.12,cosv)*pow(max(.2,hv.y),4.));
  water+=sunThrough(0.,sun.y)*4.45*min(spec,9.)*sunlit;
  if(mapped>0.&&alt<1500.){vec2 gs=hv.xz/max(.05,hv.y);water*=mix(1.,.72,mapped*tide);water+=mapped*(1.-gulf)*(1.-.86*tide*step(landTone.r,.6))*sunlit*vec3(1.,.985,.95)*(exp(-dot(gs,gs)/.012)*4.5*mix(.30+2.6*smoothstep(.46,.64,texture2D(noiseTex,q*vec2(.0065,.017)).r*.6+texture2D(noiseTex,q*.061).r*.4),1.,max(tide,smoothstep(2.,6.,px)))+exp(-dot(gs,gs)/.05)*.85+exp(-dot(gs,gs)/.24)*.20)*(.75+.5*broad(q*2.))*(1.-.8*pool*(1.-tide));}
  // The banks right of the pad take the low sun unevenly, in long soft bands.
  // They stay a soft blue grey: shallow water over mud, never a mirror.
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
 // The morning of the launch a soft band of marine haze lies on the far coast. It is thickest a little
 // under the horizon and thins out both into the sky above and the country below.
 if(show>.5&&tide<.5){
  float high=smoothstep(200.,330.,alt)*(1.-smoothstep(1500.,3000.,alt)),under=max(0.,-d.y-.014);
  col=mix(col,vec3(.27,.33,.39),.9*exp(-under*under/.00045-under/.05)*high);
  fade*=mix(1.,smoothstep(.0075,.0180,-d.y),high);
 }
 // The tower-head drones see the ground round the pad as red tan earth, darker where it is still wet.
 if(show>.5&&tide>.5&&landTone.r>.75&&landTone.r<.85&&landTone.a>.65&&landTone.a<.75){
  float round_=smoothstep(520.,260.,length(q-vec2(40.,-60.))+(tile(q*.0016)-.5)*170.)*(1.-slabby)*(1.-smoothstep(.1,.5,wet))*(1.-smoothstep(.15,.5,lie.g));
  float soak=smoothstep(.50,.68,tile(q*.0035+.41)*.6+tile(q*.0092)*.4);
  float side_=step(eye.z,-200.);
  vec3 earth_=mix(vec3(.72,.63,.66),vec3(1.02,.93,1.06),side_)*mix(1.,.66,soak)*(1.+(n2-.5)*.22);
  col*=mix(vec3(1.),earth_,round_);
 }
 // The first onboard camera looks into the sun, and the water along the beach throws it back.
 if(show>.5&&laid<.5&&length(eye-vec3(-19.4,145.8,-8.4))<3.){
  vec2 at=vec2((gl_FragCoord.x-frame.x*.5)*720./frame.y+640.,720.-gl_FragCoord.y*720./frame.y);
  vec2 wob=vec2(texture(field,vec3(q*.023,.25)).r,texture(field,vec3(q*.023,.75)).r)-.5;
  vec4 mark=texture2D(sketch,(at+wob*7.)/vec2(1280.,720.));
  float inside=step(0.,at.x)*step(at.x,1280.)*step(0.,at.y);
  float white=smoothstep(.95,1.,min(mark.r,mark.g))*mark.a*inside;
  float chop=smoothstep(.34,.60,texture2D(noiseTex,q*.043).r*.6+texture2D(noiseTex,q*.17+clock*.004).g*.4);
  // Scrub keeps its clumps and the wet mud its drift.
  float dim_=1.-smoothstep(.22,.45,mark.g);
  float tuft_=texture2D(noiseTex,q*.11).r*.6+texture2D(noiseTex,q*.37).g*.4;
  float drift=1.+(tuft_-.5)*mix(.14,1.3,dim_)+(tile(q*.0078)-.5)*.2;
  col=mix(col,seen(min(mark.rgb*255.*drift,vec3(236.))),mark.a*(1.-white)*.86*inside);
  col=mix(col,vec3(2.4,2.38,2.3),white*(.25+.75*chop));
 }
 // The camera over the ring, late in the morning: blue air lies over the left and the distance, the
 // shallows stay slate, and the sun comes off the water at the top right.
 if(show>.5&&laid>.5){
  vec2 at=vec2((gl_FragCoord.x-frame.x*.5)*720./frame.y+640.,720.-gl_FragCoord.y*720./frame.y);
  float g=dot(col,vec3(.3,.59,.11)),open5=1.-isGulf;
  // Wet and dry ground in small broken patches.
  float mottle=(tile(q*.0062)-.5)*.55+(tile(q*.0187+.4)-.5)*.35+(texture2D(noiseTex,vec2(dot(q,vec2(.57,.82)),dot(q,vec2(-.82,.57)))*vec2(.004,.022)).r-.5)*.35;
  col*=1.+mottle*.7*open5*smoothstep(.12,.45,g);
  col*=mix(vec3(.80,.94,1.16),vec3(.99,1.,1.02),smoothstep(.12,.55,g));
  float left=smoothstep(640.,80.,at.x+(at.y-200.)*.35);
  col=mix(col,vec3(.19,.235,.30),.62*left);
  col=mix(col,vec3(.25,.33,.44),.45*smoothstep(150.,-20.,at.y)*(1.-smoothstep(800.,1100.,at.x)));
  vec2 sunny=(at-vec2(1220.,35.))/vec2(380.,150.);
  float flare=exp(-dot(sunny,sunny));
  float spark=smoothstep(.50,.70,texture2D(noiseTex,q*vec2(.011,.031)).r);
  col=mix(col,vec3(.72,.92,1.30),flare*(.66+.34*spark));
  // The wet lip of the beach catches it in pieces.
  vec2 lip[8]=vec2[](vec2(1280.,202.),vec2(1240.,207.),vec2(1200.,217.),vec2(1153.,232.),vec2(1113.,253.),vec2(1073.,310.),vec2(1040.,375.),vec2(990.,420.));
  vec2 off8=at+(vec2(texture(field,vec3(q*.031,.4)).r,texture(field,vec3(q*.031,.8)).r)-.5)*16.;
  float near8=1e3;
  for(int i=0;i<7;i++){vec2 e=lip[i+1]-lip[i],w=off8-lip[i];near8=min(near8,length(w-e*clamp(dot(w,e)/dot(e,e),0.,1.)));}
  float glints=smoothstep(.38,.62,texture2D(noiseTex,q*.027).r*.6+texture2D(noiseTex,q*.09).g*.4);
  col=mix(col,vec3(.82,.88,.94),smoothstep(5.5,1.,near8)*(.25+.75*glints));
 }
 // The far perch at the first catch: the country painted from its two stands, and the sun off it.
 if(show>.5&&tide<.5&&landTone.r>.5&&landTone.r<.6&&landTone.a>.55&&landTone.a<.65){
  float first=step(length(eye.xz-vec2(-225.7,-239.6)),6.),second=step(length(eye.xz-vec2(-11.,-313.5)),4.);
  if(first+second>0.){
   vec2 wob=vec2(texture(field,vec3(q*.011,.3)).r,texture(field,vec3(q*.011,.8)).r)-.5;
   // Two sizes of wander fray the painted shores.
   vec2 fray=vec2(texture(field,vec3(q*.047,.2)).r,texture(field,vec3(q*.047,.7)).r)-.5;
   vec4 s=perchView[second>.5?1:0]*vec4(q.x+(wob.x*12.+fray.x*3.)*smoothstep(150.,900.,t),1.,q.y+(wob.y*12.+fray.y*3.)*smoothstep(150.,900.,t),1.);
   vec2 at=vec2(s.x/s.w*.5+.5,.5-s.y/s.w*.5);
   float inside=step(0.,s.w)*smoothstep(0.,.02,min(min(at.x,1.-at.x),min(at.y,1.-at.y)))*(1.-slabby);
   vec3 paint=texture(flats,vec3(at.x,(at.y+second)*.5,5.),-.6).rgb;
   float waterish=smoothstep(.02,.09,paint.b-paint.r);
   // Scrub and mud broken fine on the ground, and finer ripple on the water.
   vec2 r=vec2(dot(q,vec2(.93,.37)),dot(q,vec2(-.37,.93)));
   float fine=texture2D(noiseTex,r*vec2(.0061,.0093)).g,mid_=texture2D(noiseTex,r*vec2(.0017,.0029)+.41).r;
   paint*=1.+(1.-waterish)*((fine-.5)*.55+(mid_-.5)*.5)+waterish*(fine-.5)*.12;
   // From the first stand the country against the light is darker and bluer.
   paint*=mix(vec3(1.),vec3(.70,.78,.90),first);
   // From the second the same light has washed it to silver: little colour is left in the flats.
   paint=mix(paint,vec3(dot(paint,vec3(.3,.59,.11)))*vec3(1.,1.06,1.13)+.035,.8*second*(1.-waterish));
   vec3 ground_=seen(min(paint*255.,vec3(236.)));
   // The sun stands over one bearing: its road on the water burns out, broken into sparks at the edges.
   float az=atan(d.z,d.x)*57.2958,dep=asin(clamp(-d.y,0.,1.))*57.2958;
   float lobe=exp(-pow((az-68.)/8.,2.))*exp(-pow((dep-3.)/(dep>3.?2.1:1.8),2.));
   // Glitter: short bright dashes lying level, dense at the heart of the road and thinning outward.
   // They are cut by bearing and depth, so they stay the same size however far the water lies.
   float spark=texture2D(noiseTex,vec2(az*.014,dep*.066)+clock*.0016).g,grit=texture2D(noiseTex,vec2(az*.034,dep*.19)-clock*.0031).g;
   // The burnt heart of it is the lens's (column.js); the water keeps only its sparks.
   float glare=clamp(smoothstep(.66,.8,grit)*sqrt(lobe)*(.1+.3*waterish)*(.6+spark*.8),0.,1.);
   ground_=mix(ground_,vec3(2.2,2.12,1.98),glare*glare*(3.-2.*glare));
   // A wider sheen of lit water round about it.
   ground_+=vec3(.06,.065,.07)*exp(-pow((az-68.)/17.,2.))*exp(-pow((dep-3.)/5.,2.))*(.15+waterish)*(.2+spark*1.6);
   // Land and sky meet in a band of haze.
   float low=max(0.,-d.y);
   ground_=mix(ground_,mix(wall[3],wall[5],clamp(gl_FragCoord.x/frame.x,0.,1.)),exp(-low*low/.00016)*wallOn.x*.9);
   col=mix(col,ground_,inside);
  }
 }
 // The two drones of the later shots see the country as it was painted from where they stood.
 if(show>.5&&tide>.5&&landTone.r>.75&&landTone.r<.85&&landTone.a>.65&&landTone.a<.75){
  float second=step(eye.z,-200.),first=step(-40.,eye.z)*step(150.,eye.x)*step(eye.x,340.);
  if(first+second>0.){
   vec2 wob=vec2(texture(field,vec3(q*.011,.3)).r,texture(field,vec3(q*.011,.8)).r)-.5;
   vec4 s=padView[second>.5?1:0]*vec4(q.x+wob.x*5.,0.,q.y+wob.y*5.,1.);
   vec2 at=vec2(s.x/s.w*.5+.5,.5-s.y/s.w*.5)*vec2(1280.,720.);
   float top=second>.5?95.:340.,rows=second>.5?625.:380.;
   float inside=step(0.,s.w)*smoothstep(-260.,-60.,min(at.x,1280.-at.x))*step(top,at.y)*smoothstep(0.,10.,top+rows-at.y);
   vec2 sheet=vec2(clamp(1279.-abs(1279.-abs(at.x-1.))+1.,1.,1279.),at.y-top+second*380.)*1.6/2048.;
   // The sheet rides as the last layer of the traced flats: no texture unit is left for another.
   vec3 paint=texture(flats,vec3(sheet,6.),-.7).rgb;
   float tuft_=texture2D(noiseTex,q*.093).r*.6+texture2D(noiseTex,q*.31).g*.4;
   float grain=1.+(tuft_-.5)*.34*(1.-smoothstep(1.,4.,px))+(tile(q*.0061)-.5)*.16;
   // The first drone's marsh: long bands of grass, mud and pale scrape running right across the
   // view, with fine shrubs in the green ones. All of it is laid on the ground, so it holds in parallax.
   if(first>.5){
    float green=smoothstep(-.035,.035,paint.g-paint.r*.985),dry_=1.-smoothstep(-.02,.025,paint.b-paint.r);
    float deep=clamp((at.y-392.)/130.,0.,1.),plain_=smoothstep(392.,404.,at.y)*(1.-smoothstep(505.,528.,at.y+(at.x<660.?at.x*-.02:-60.)));
    // Bands thicken towards the lens; a slow swell keeps them from lying ruler straight.
    float row=60.*log(1.+(at.y-388.)/45.)+(cells(at/vec2(210.,34.))-.5)*7.+(cells(at/vec2(64.,15.)+7.)-.5)*2.6-at.x*.006;
    float slow=cells(vec2(at.x/420.,row/13.)),quick=cells(vec2(at.x/170.+3.,row/4.6));
    float stand=slow*.6+quick*.4;
    float fine=cells(at/vec2(9.,2.2)),shrub=cells(at/vec2(5.5,2.)+31.)*.6+cells(at/vec2(2.2,1.2)+11.)*.4;
    grain=1.+(tuft_-.5)*.2*(1.-smoothstep(1.,4.,px))+(fine-.5)*.16*dry_;
    // Olive where the band is high, bare tan where it is low.
    paint=mix(paint,mix(vec3(.47,.415,.34),vec3(.35,.365,.26),smoothstep(.34,.66,stand-(deep-.45)*.22)),plain_*dry_*.5);
    // Pale scrapes and wet runnels follow the edges of the bands, as winding threads.
    float wide=cells(vec2(at.x/90.,row/3.)+17.);
    float thread=abs(quick-.5),vein=abs(cells(vec2(at.x/230.+9.,row/6.))-.5);
    paint=mix(paint,vec3(.64,.58,.49),(1.-smoothstep(.02,.05+.11*wide,thread))*smoothstep(.50,.62,wide)*smoothstep(.62,.42,slow)*plain_*dry_*(.35+.5*deep));
    paint=mix(paint,vec3(.30,.29,.27),(1.-smoothstep(.02,.12,vein))*smoothstep(.46,.34,wide)*plain_*dry_*.55);
    paint=mix(paint,paint*vec3(.60,.68,.58),smoothstep(.60,.72,shrub+(stand-.5)*.5)*dry_*smoothstep(394.,410.,at.y)*(.35+.65*green)*.7);
    // Standing water belongs to the far side and the river; between them there is only mud.
    paint=mix(paint,vec3(.40,.375,.31)*grain,plain_*(1.-dry_)*smoothstep(412.,424.,at.y)*step(at.y,500.+at.x*.02)*.85);
    // The river's near arm runs on out of the picture, and a pale track follows the far bank.
    float left_=smoothstep(690.,610.,at.x),lip=at.y-497.-at.x*.064-(cells(vec2(at.x/60.,2.))-.5)*3.;
    paint=mix(paint,vec3(.285,.32,.33),smoothstep(3.,-3.,abs(at.y-579.-(fine-.5)*3.)-9.5)*smoothstep(190.,90.,at.x)*.9);
    paint=mix(paint,vec3(.505,.47,.43),smoothstep(-5.,1.,lip)*smoothstep(20.-at.x*.016,12.-at.x*.016,lip)*left_*.8);
    paint=mix(paint,vec3(.66,.62,.565),smoothstep(3.4,1.,abs(lip-3.-(fine-.5)*2.))*left_*.75);
    // The morning's thin haze takes some of the colour out of the marsh.
    paint=mix(vec3(dot(paint,vec3(.3,.59,.11))),paint,.78)*1.035;
   }
   col=mix(col,seen(min(paint*255.*grain,vec3(230.))),inside*(1.-slabby));
  }
  // Its concrete is grey and grubby: old washes, patched bays and the dirt of the work.
  if(first>.5&&slabby>0.){
   float dirt=(broad(q*9.)-.5)*.5+(tile(q*.019+.61)-.5)*.45+(texture2D(noiseTex,q*.0083).g-.5)*.3;
   float g_=dot(col,vec3(.3,.59,.11));
   // Warm and pale in the morning sun, stained brown where water has stood.
   float rusty_=smoothstep(.50,.74,tile(q*.0085+.37)*.6+tile(q*.031+.13)*.4);
   col=mix(col,mix(col,vec3(g_),.45)*vec3(.89,.86,.81)*(1.+dirt*.55)*mix(vec3(1.),vec3(.74,.67,.58),rusty_),slabby);
  }
  // In these views land and sky meet in haze, unevenly, with no ruled line.
  float low=max(0.,-d.y)*(1.+(broad(vec2(atan(d.x,d.z)*140.,d.y*2600.))-.5)*.7);
  col=mix(col,mix(wall[3],wall[5],clamp(gl_FragCoord.x/frame.x,0.,1.))*.995,exp(-low*low/.00022)*wallOn.x);
 }
 // The perch's second look: dark brown country in long soft stripes, blue air along the horizon.
 if(show>.5&&tide<.5&&landTone.r>.2&&landTone.r<.3&&landTone.a>.65&&landTone.a<.75){
  vec2 at=gl_FragCoord.xy/frame;
  at=vec2((at.x-.5)*frame.x/frame.y*720.+640.,(1.-at.y)*720.);
  // The stripes run away to one point far off to the left.
  vec2 off=at-vec2(-420.,236.);
  float turn_=atan(off.y,off.x),run_=log(length(off)+1.);
  float band=texture2D(noiseTex,vec2(turn_*1.5,run_*.045)).r*.65+texture2D(noiseTex,vec2(turn_*3.9+.37,run_*.08)).g*.35;
  float fine=texture2D(noiseTex,q*.0061).g*.5+texture2D(noiseTex,q*.0019+.3).r*.5;
  float deep=smoothstep(300.,470.,at.y);
  // No bright flats or surf so close to the pad.
  col=min(col,vec3(.13,.115,.095));
  float g_=dot(col,vec3(.3,.59,.11));
  col=mix(vec3(g_),col,.55)*mix(vec3(.80,.86,.80),vec3(.66,.63,.58),deep)*(1.+(fine-.5)*.7);
  // Dark wet strips, and pale tracks between them.
  col*=1.-.45*smoothstep(.56,.40,band)*deep;
  col=mix(col,vec3(.150,.125,.100),smoothstep(.635,.70,band+(fine-.5)*.03)*smoothstep(380.,450.,at.y)*smoothstep(1.,.35,abs(at.y-540.)/220.)*.75);
  // Blue air lies along the horizon in ragged sheets.
  float low=max(0.,-d.y),rag=texture2D(noiseTex,vec2(at.x*.0006,at.y*.0075)).r*.6+texture2D(noiseTex,vec2(at.x*.0021,at.y*.021)+.4).g*.4;
  col=mix(col,vec3(.125,.165,.205),clamp(.95*exp(-low*low/.0042)*(1.+(rag-.5)*1.5),0.,1.));
 }
 // From the tower head late on: the far bank and road, the glare on the lagoon, and shores turned
 // pinkish by the lower light.
 if(show>.5&&tide>.5&&landTone.r>.40&&landTone.r<.45&&landTone.a>.73&&landTone.a<.75){
  // Shores and scrub are torn at every size, but the road keeps its line.
  vec4 s=padView[2]*vec4(q.x,0.,q.y,1.);
  vec2 at=vec2(s.x/s.w*.5+.5,.5-s.y/s.w*.5)*vec2(1280.,720.);
  float down=max(0.,at.y-307.),aside=at.x-(920.+.45*down+.00088*down*down),loose=smoothstep(12.,60.,abs(aside));
  vec2 torn=(vec2(cells(q/31.),cells(q/31.+40.))-.5)*1.3+(vec2(cells(q/9.),cells(q/9.+70.))-.5)*.55+(vec2(cells(q/2.7),cells(q/2.7+90.))-.5)*.2;
  torn*=(5.+min(t,2500.)*.010)*loose*(1.-smoothstep(1.5,6.,px));
  s=padView[2]*vec4(q.x+torn.x,0.,q.y+torn.y,1.);
  at=vec2(s.x/s.w*.5+.5,.5-s.y/s.w*.5)*vec2(1280.,720.);
  // Its sheet reaches 60 pixels past the picture on the left and 360 on the right, where the other
  // frames look.
  float inside=step(0.,s.w)*smoothstep(2.,70.,min(at.x+60.,1640.-at.x))*smoothstep(1000.,890.,at.y);
  vec4 paint=texture(flats,vec3(clamp(at+vec2(60.,0.),vec2(1.),vec2(1699.,899.))*1.2/2048.,7.),-.7);
  float tuft_=texture2D(noiseTex,q*.093).r*.6+texture2D(noiseTex,q*.31).g*.4;
  float grain=1.+(tuft_-.5)*.4*(1.-smoothstep(1.,4.,px))+(tile(q*.0061)-.5)*.14;
  // The higher the lens, the more of the bright sky the lagoon gives back.
  float risen=smoothstep(143.,156.,eye.y);
  // Still water is glass: no grain in it, only the slow change of the sky it mirrors.
  float bright_=dot(paint.rgb,vec3(.3,.59,.11)),glass=smoothstep(-.012,.012,paint.b-paint.r)*smoothstep(mix(.27,.13,step(840.,at.x)),mix(.36,.19,step(840.,at.x)),bright_);
  vec3 still_=texture(flats,vec3(clamp(at+vec2(60.,0.),vec2(1.),vec2(1699.,899.))*1.2/2048.,7.),4.6).rgb;
  float calm_=smoothstep(-.02,.02,still_.b-still_.r);
  paint.rgb=mix(paint.rgb,mix(paint.rgb,still_,.75*calm_*smoothstep(296.,340.,at.y))*(mix(.94,1.02,risen)+(cells(vec2(at.x/260.,at.y/26.))-.5)*.10),glass);
  grain=mix(grain,1.,glass);
  // Green and brown scrub in patches, with dark tussocks.
  float land_=(1.-glass)*smoothstep(.33,.24,bright_),tussock=cells(q/2.1)*.6+cells(q/.8+5.)*.4,patch_=cells(q/23.+3.)*.6+cells(q/7.+8.)*.4;
  paint.rgb=mix(paint.rgb,mix(vec3(.165,.185,.140),vec3(.215,.195,.145),smoothstep(.35,.65,patch_)),land_*.5);
  paint.rgb*=1.-land_*.24*smoothstep(.50,.80,tussock)*(1.-smoothstep(.8,3.,px));
  // Beyond the road the old beach ridges run away with it in long streaks.
  vec2 off=at-vec2(915.,246.);
  float turn_=atan(off.y,off.x),run_=log(length(off)+1.),ridge=cells(vec2(turn_*17.+(cells(vec2(turn_*9.,run_*5.))-.5)*1.4,run_*1.7)),ridge2=cells(vec2(turn_*46.+4.,run_*3.4));
  float past=smoothstep(34.,80.,aside)*smoothstep(262.,300.,at.y);
  paint.rgb=mix(paint.rgb,mix(vec3(.20,.215,.165),vec3(.15,.145,.115),ridge2),past*.45);
  paint.rgb=mix(paint.rgb,vec3(.43,.385,.35),past*smoothstep(.60,.76,ridge*.75+ridge2*.25)*.6);
  float lum=dot(col,vec3(.3,.59,.11));
  col=mix(col,col*vec3(1.10,1.035,1.02),smoothstep(lit8(78.),lit8(110.),lum)*(1.-smoothstep(.12,.62,wet))*(1.-smoothstep(1500.,4000.,t)));
  col=mix(col,seen(min(paint.rgb*255.*grain,vec3(230.))),paint.a*inside);
  // The far country loses its blue in the haze and runs into the very tone the sky has there.
  float low=max(0.,-d.y);
  col=mix(col,vec3(dot(col,vec3(.3,.59,.11)))*vec3(.98,1.,1.02),.55*exp(-low/.07));
  // Cool bright air over the far flats on the right, and the sun's broad sheen on the lagoon.
  col=mix(col,seen(vec3(122.,134.,148.)),.34*exp(-low*low/.0045)*smoothstep(860.,1010.,at.x));
  vec2 sheen=(at-vec2(40.,322.))/vec2(230.,56.);
  col=mix(col,seen(vec3(212.,216.,217.)),mix(.30,.46,risen)*glass*exp(-dot(sheen,sheen)));
  vec2 uv=gl_FragCoord.xy/frame;
  uv=vec2((uv.x-.5)*min(1.,frame.x/frame.y*.5625)+.5,1.-uv.y);
  // The sky's tone where it meets the ground: the table means nothing below that.
  vec2 g=clamp((vec2(uv.x,uv.y-low*1.37)*vec2(1280.,720.)-30.)/vec2(1220.,540.),0.,1.)*2.;
  vec3 ga=vec3((g.x-1.)*(g.x-2.)*.5,g.x*(2.-g.x),g.x*(g.x-1.)*.5),gb=vec3((g.y-1.)*(g.y-2.)*.5,g.y*(2.-g.y),g.y*(g.y-1.)*.5);
  vec3 above=vec3(0.);
  for(int i=0;i<9;i++)above+=wall[i]*ga[i%3]*gb[i/3];
  vec3 air=max(above,vec3(0.))/(1.-vignette*dot(uv-.5,uv-.5));
  // Far off on the left low land and bars lie dark between sheets of bright water.
  float out_=smoothstep(860.,800.,at.x)*inside;
  col=mix(col,seen(mix(vec3(184.,198.,206.),vec3(157.,171.,180.),smoothstep(0.,430.,at.x))),smoothstep(231.,246.,at.y)*smoothstep(mix(274.,318.,smoothstep(220.,460.,at.x)),mix(262.,270.,smoothstep(220.,460.,at.x)),at.y)*.88*out_);
  col=mix(col,seen(mix(vec3(158.,174.,184.),vec3(143.,157.,166.),smoothstep(100.,500.,at.x))),out_*.75*max(strip(at,vec4(-420.,470.,258.,9.),-9.),max(strip(at,vec4(330.,640.,250.,2.2),-1.),strip(at,vec4(430.,600.,264.5,1.2),0.))));
  col=mix(col,seen(vec3(222.,229.,231.)),out_*.7*max(max(strip(at,vec4(-90.,62.,265.5,2.2),1.),strip(at,vec4(-60.,26.,249.,1.3),0.)),strip(at,vec4(-30.,190.,262.,1.1),-8.)));
  col=mix(col,seen(vec3(112.,125.,132.)),out_*.85*max(strip(at,vec4(-420.,400.,285.5,8.5),-4.),strip(at,vec4(232.,318.,284.,2.6),1.)));
  // On the right the country ends at a shore of its own, with water and thin dark bars beyond.
  float shore=255.+max(0.,at.x-890.)*.08+max(0.,at.x-1100.)*.09-max(0.,at.x-1180.)*.10+(cells(vec2(at.x/13.,3.))-.5)*2.4,
   over=smoothstep(850.,866.,at.x)*inside;
  // Built-up land, blue with distance, carries the works along that shore.
  col=mix(col,seen(vec3(70.,83.,92.)),over*.72*smoothstep(shore-1.,shore+1.,at.y)*smoothstep(shore+13.,shore+6.,at.y)*smoothstep(1190.,1090.,at.x));
  col=mix(col,air*vec3(.60,.67,.745),over*smoothstep(shore+.8,shore-.8,at.y));
  col=mix(col,air*vec3(.42,.50,.60),over*.8*max(max(strip(at,vec4(960.,1190.,239.5,1.4),.6),strip(at,vec4(880.,1240.,253.5,1.9),6.)),max(strip(at,vec4(1050.,1140.,250.5,1.3),2.),strip(at,vec4(868.,942.,237.,1.2),0.))));
  // Only the last few pixels melt into the sky.
  col=mix(col,air,exp(-low*low/.00005)*wallOn.x);
 }
 gl_FragColor=vec4(col,fade);
}`
export function landscape(scene, uniforms, compact, renderer) {
  const n = compact ? 160 : 288
  uniforms.sea = { value: seaTile() }
  const g = screenGround()
  const paint = groundMaps(uniforms, renderer)
  Object.assign(uniforms, {
    country: { value: landMap() },
    padView: { value: padViews() },
    perchView: { value: perchViews() },
    // The corner fall-off the sky lifts itself by.
    vignette: uniforms.edge,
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
  // Only a broadcast shot looks at the painted maps, and they must be there when it does.
  mesh.onBeforeRender = () => {
    if (uniforms.show.value > 0.5) paint()
  }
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
        `attribute vec4 seed;uniform sampler2D siteMap,fineMap;uniform float show,tide;uniform vec4 landTone;uniform mat4 shadowView;uniform float clock,drop;uniform vec2 around;
   varying vec4 lit;varying vec3 tone,world;varying float up;
   void main(){
    // The field tiles around the view, so density goes where the camera can see it.
    const float L=380.;
    vec2 q=(seed.xy+floor(around/L-seed.xy+.5))*L;
    float rim=1.-smoothstep(L*.36,L*.49,max(abs(q.x-around.x),abs(q.y-around.y)));
    vec2 en=mat2(.40,-.9165,-.9165,-.40)*q,uv0=en/1898.+vec2(.471,.502);
    float cover=textureLod(siteMap,uv0,1.).b;
    float keep=step(seed.z*.62+.10,cover)*rim*(1.-step(.5,show)*step(.5,tide)*step(.6,landTone.r)*step(landTone.r,.85));
    // Seen from the tower head late on, the near flat is bare mud.
    keep*=1.-step(.5,show)*step(.5,tide)*step(.40,landTone.r)*step(landTone.r,.45)*step(.73,landTone.a);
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
