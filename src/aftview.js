import * as T from 'three'
import { develop, exposure, pin } from './hullview'

// The camera on the hull from 92 s to the cut at 181 s, fitted to the programme over its whole
// length: what happens at the end of the ship, and from about 128 s what lies behind it (the bent
// limb, the sky, the high cloud). A wide lens bends that horizon far more than the planet does, so
// the edge between sky and ground is a keyed curve here, in the programme's 1280 by 720 pixels.
// Before that the true coast is better than any painting of it and is left alone.

const table = (text) =>
  text
    .trim()
    .split(/[|\n]/)
    .map((row) => row.trim().split(/\s+/).map(Number))
// Smooth through the keys (Hermite with central slopes), held beyond the first and last.
export function track(keys, v) {
  const n = keys.length
  let i = 0
  while (i < n - 2 && v >= keys[i + 1][0]) i++
  const a = keys[i],
    b = keys[i + 1],
    h = b[0] - a[0],
    t = Math.min(1, Math.max(0, (v - a[0]) / h))
  return a.slice(1).map((y0, j) => {
    const y1 = b[j + 1],
      d = (y1 - y0) / h
    const slope = (k) => {
      const p = keys[Math.max(0, k - 1)],
        q = keys[Math.min(n - 1, k + 1)],
        m = (q[j + 1] - p[j + 1]) / (q[0] - p[0])
      // No overshoot where the value turns or rests.
      return m * d <= 0 ? 0 : Math.sign(m) * Math.min(Math.abs(m), 3 * Math.abs(d))
    }
    const t2 = t * t,
      t3 = t2 * t
    return (
      (2 * t3 - 3 * t2 + 1) * y0 +
      (t3 - 2 * t2 + t) * h * slope(i) +
      (-2 * t3 + 3 * t2) * y1 +
      (t3 - t2) * h * slope(i + 1)
    )
  })
}

// The edge: six points from the right-hand end of the limb round to behind the ship, where the
// wide lens settles it into a dome peaking behind the engines.
const edge = table(`
128 1140 -30  990  80  865 190  780 270  720 345  540 590
130 1240 -30 1075  75  935 165  830 240  740 325  560 560
135 1310 205 1093 216 933 267  800 332  600 510  330 690
140 1310 385 1140 338 1000 318 833 312  690 322  330 420
143 1310 450 1160 376 987 340  850 325  687 322  300 400
146 1310 505 1150 405 987 350  850 325  693 312  300 400
150 1310 570 1147 438 987 373  850 338  720 318  300 400
157 1310 600 1187 505 1053 424 920 380  720 350  300 420
163 1310 605 1200 522 1067 428 933 390  720 367  300 430
170 1310 615 1200 535 1067 443 933 402  720 380  300 440
181 1310 622 1200 540 1067 455 933 412  720 390  300 450`)
// Depth of the high cloud below the top of the picture at x = 400, 620, 840, 1060, 1280; its grain.
const cloud = table(`
150 -40 -40 -40 -40 -40 0
155 -30  20 -30 -40 -40 .5
157 -30  34 -30 -40 -30 .6
160 -30  60 -30 -30 -10 .7
163 -30 112 -10   6  18 .75
167 -40 120 150  50  86 1
170  20 118 138 148 150 1
174  -5 130 160 156 150 1
181 -10 120 172 190 214 1`)
// Sun's light in the lens at the right edge: height, spread and strength.
const smear = table(
  '125 40 130 .1|130 30 100 .35|135 90 130 .7|140 180 170 .26|146 220 190 .12|170 260 190 .1|174 270 180 .22|181 250 190 .2',
)

const POINTS = 26
const background = `precision highp float;
uniform vec2 pts[${POINTS}];uniform vec4 deck,deep;uniform vec3 sun;
uniform float now,night,corner,there;varying vec2 at;
${develop}
vec3 rgb(float r,float g,float b){return vec3(r,g,b)/255.;}
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
float fbm(vec2 p){return noise(p)*.55+noise(p*2.17+7.)*.3+noise(p*4.9+19.)*.15;}
void main(){
 vec2 p=at;
 // Signed distance from the edge: positive over the ground.
 float near=1e9,side=1.;
 for(int i=0;i<${POINTS - 1};i++){
  vec2 a=pts[i],d=pts[i+1]-a,w=p-a;
  vec2 q=w-d*clamp(dot(w,d)/dot(d,d),0.,1.);
  float r=dot(q,q);
  if(r<near){near=r;side=d.x*w.y-d.y*w.x<0.?1.:-1.;}
 }
 float s=sqrt(near)*side;
 vec2 far=(p-vec2(1300.,-40.))/vec2(620.,560.);
 float upper=exp(-dot(far,far));
 float above=max(-s,0.);
 // The sky over the limb, darkening toward the upper right once out of the thick air.
 vec3 sky=mix(rgb(54.,100.,170.),rgb(40.,92.,166.),smoothstep(1.,14.,above));
 sky=mix(sky,rgb(31.,78.,160.),smoothstep(30.,130.,above));
 sky=mix(sky,rgb(29.,70.,150.),smoothstep(160.,380.,above));
 sky=mix(sky,rgb(12.,38.,108.),night*upper*1.05);
 sky=mix(sky,rgb(104.,126.,166.),(1.-night)*upper*.55);
 sky*=mix(vec3(.82,.91,.96),vec3(1.34,1.26,1.15),night);
 // Lighter and a touch greener by the hull.
 sky+=rgb(2.,10.,6.)*exp(-dot((p-vec2(640.,200.))/vec2(260.,240.),(p-vec2(640.,200.))/vec2(260.,240.)));
 // The country under it, foreshortened toward the edge: soft violet-blue, seen through all the air.
 float down=max(s,0.);
 vec2 g=vec2((p.x-700.)*(1.+45./(down+80.))+now*2.,330.*log(1.+down/150.)+down*.45);
 // Shapes keep their contrast near the edge and lose it toward the lens.
 float high=.25+.75*smoothstep(250.,50.,down);
 vec2 bend=vec2(fbm(g/vec2(46.,32.)+41.),fbm(g/vec2(40.,34.)+73.))-.5;
 vec2 h=g+bend*vec2(38.,26.);
 float torn=fbm(g/vec2(24.,16.)+5.)-.5;
 float big=fbm(h/vec2(80.,48.)+11.),mid=fbm(h/vec2(24.,16.)+3.),fine=noise(h/vec2(8.,6.)+57.);
 vec3 ground=rgb(77.,105.,163.);
 ground=mix(ground,rgb(60.,82.,134.),smoothstep(.44,.62,big*.55+mid*.45)*high);
 ground=mix(ground,rgb(98.,116.,162.),smoothstep(.48,.66,fbm(h/vec2(52.,34.)+23.)*.6+mid*.4)*high);
 ground=mix(ground,rgb(104.,134.,180.),smoothstep(.54,.68,fbm(h/vec2(30.,20.)+67.))*.6*high);
 ground*=1.+((fine-.5)*.12+(mid-.5)*.1)*high;
 // Soft dark ranges under the edge and behind the engines, faint tan country left of centre.
 vec2 e=(vec2(p.x,down)-vec2(1060.,30.))/vec2(130.,30.);
 ground=mix(ground,rgb(100.,138.,156.),smoothstep(1.4,.3,length(e)+torn*1.7)*.9);
 e=(vec2(p.x,down)-vec2(890.,66.))/vec2(150.,58.);
 ground=mix(ground,rgb(44.,66.,114.),smoothstep(1.35,.45,length(e)+torn*2.4+(mid-.5)*1.3)*.92);
 e=(vec2(p.x,down)-vec2(1030.,112.))/vec2(130.,44.);
 ground=mix(ground,rgb(52.,78.,132.),smoothstep(1.35,.45,length(e)+torn*2.6+(mid-.5)*1.4)*.75);
 e=(vec2(p.x,down)-vec2(800.,34.))/vec2(110.,34.);
 ground=mix(ground,rgb(108.,116.,152.),smoothstep(1.4,.3,length(e)+torn*2.)*.55);
 e=(vec2(p.x,down)-vec2(905.,130.))/vec2(90.,50.);
 ground=mix(ground,rgb(106.,110.,156.),smoothstep(1.4,.2,length(e)+torn*2.+(mid-.5))*.32);
 // Lower down the colour closes up; on the right lie a few small pale lakes.
 ground=mix(ground,rgb(62.,95.,166.),smoothstep(100.,260.,down)*.6);
 // Mottled country: small dark woods and grey-green flats, fading toward the lens.
 float show=smoothstep(320.,100.,down);
 ground=mix(ground,rgb(44.,66.,116.),smoothstep(.49,.59,fbm(h/vec2(52.,34.)+91.)*.7+mid*.3)*show*.6);
 ground=mix(ground,rgb(106.,136.,164.),smoothstep(.52,.61,fbm(h/vec2(58.,38.)+177.)*.75+mid*.25)*show*.5);
 e=(p-vec2(1125.,508.))/vec2(96.,40.);
 float lake=smoothstep(.56,.66,fbm((h+bend*30.)/vec2(19.,11.)+61.));
 ground=mix(ground,rgb(128.,152.,200.),lake*smoothstep(1.4,.4,length(e)+torn)*.8);
 ground=mix(ground,rgb(64.,98.,178.),.3*smoothstep(1000.,1330.,p.x));
 // Small torn cloud low on the right.
 e=(p-vec2(1165.,560.))/vec2(120.,52.);
 float flecks=smoothstep(.54,.68,fbm(p/vec2(23.,13.)+33.)+(noise(p/5.)-.5)*.25);
 ground=mix(ground,rgb(166.,186.,224.),flecks*smoothstep(1.3,.3,length(e)+torn*1.5)*.85);
 ground=mix(ground,rgb(96.,136.,194.),.22*exp(-down/11.));
 // The channel and its two islands, carried over from the true ground and lost in the haze.
 float kept=smoothstep(141.,134.,now);
 if(kept>0.){
  vec2 k=p-vec2(860.,439.);
  float run=dot(k,vec2(.996,.09)),off=dot(k,vec2(-.09,.996));
  ground=mix(ground,rgb(122.,160.,196.),kept*.6*smoothstep(2.6,.6,abs(off-3.+torn*5.))*smoothstep(125.,40.,abs(run-10.)));
  float isle=max(smoothstep(1.3,.6,length((p-vec2(840.,445.))/vec2(19.,11.))+torn*1.6),
   smoothstep(1.3,.6,length((p-vec2(880.,431.))/vec2(21.,9.))+torn*1.6));
  ground=mix(ground,rgb(156.,160.,186.),kept*isle*.75);
 }
 vec3 c=mix(sky,ground,smoothstep(-1.,1.,s));
 // Limb: a thin whitish line.
 c=mix(c,rgb(218.,220.,236.),exp(-(s-.4)*(s-.4)/.9)*.85);
 c+=rgb(3.,5.,11.)*exp(-above/4.)*step(s,0.);
 // A faint dark streak across the sky from the upper edge of the hull.
 vec2 k=p-vec2(478.,0.);
 float off=dot(k,vec2(-.686,.728)),run=dot(k,vec2(.728,.686));
 c*=1.-.13*exp(-off*off/70.)*smoothstep(230.,90.,run)*step(s,0.)*smoothstep(139.,143.,now)*smoothstep(161.,157.,now);
 // High cloud: a fine-grained sheet coming in from the top, ragged below.
 if(deck.x>.01){
  float x=clamp((p.x-400.)/220.,0.,3.999);
  float d=x<1.?mix(deep.x,deep.y,x):x<2.?mix(deep.y,deep.z,x-1.):x<3.?mix(deep.z,deep.w,x-2.):mix(deep.w,deck.y,x-3.);
  vec2 q=p+vec2(-deck.z*5.,-deck.z*2.);
  float torn=fbm(q/vec2(95.,42.)),streak=fbm(vec2(q.x*.9+q.y*.5,q.y*2.6-q.x*.3)/58.+5.);
  float feather=fbm(vec2(q.x*.8+q.y*.4,q.y*3.-q.x*.2)/26.+17.);
  float edge=d-p.y+(torn-.5)*104.+(streak-.5)*50.+(feather-.5)*34.;
  float cover=smoothstep(-40.,38.,edge)*smoothstep(330.,500.,p.x+(torn-.5)*170.);
  // Islets broken off under the sheet.
  float islet=smoothstep(.6,.72,fbm(q/vec2(34.,15.)+71.))*smoothstep(-95.,-20.,edge)*smoothstep(-5.,-30.,edge);
  cover=max(cover,islet*.75*smoothstep(380.,520.,p.x));
  // Wool seen from above: small tufts in rows.
  vec2 w=q+vec2(noise(q/23.),noise(q/19.+40.))*9.;
  float cells=noise(w/vec2(8.,5.))*.66+noise(w/vec2(4.,3.)+31.)*.34;
  float heart=smoothstep(8.,75.,edge);
  float body=smoothstep(.12,.88,cells*.62+torn*.32+streak*.3-.12);
  float a=cover*clamp(.4+.46*body+.2*heart,0.,1.)*deck.x;
  c=mix(c,mix(rgb(142.,168.,210.),rgb(226.,231.,242.),clamp(body*.85+heart*.3,0.,1.)*(.4+.6*cover)),a);
 }
 // The sun in the lens.
 vec2 o=(p-vec2(1315.,sun.x))/vec2(sun.y*.55,sun.y);
 c=mix(c,rgb(232.,234.,236.),clamp(sun.z*exp(-dot(o,o)),0.,1.));
 // Space under the ship, rimmed blue.
 float under=(p.y-624.-(p.x-280.)*.29)*.96+6.*(noise(p/90.)-.5);
 float shut=corner*smoothstep(760.,540.,p.x);
 c=mix(c,rgb(38.,84.,180.),shut*exp(-(under+12.)*(under+12.)/260.)*.8);
 c=mix(c,rgb(1.,2.,6.),shut*smoothstep(-8.,16.,under));
 gl_FragColor=vec4(develop(clamp(c+(hash(p)-.5)/255.,0.,1.),vec2(p.x/1280.,1.-p.y/720.))*there,there);
}`

// What happens at the end of the ship: glow and frost on the way up, then the hot staging.
// x, y, radius, strength, warmth (0 pink, 1 white violet, 2 cream)
const puff = table(
  '92 758 430 34 .8 0|94 762 432 42 .95 0|97 765 432 46 .95 0|101 771 424 56 .9 .8|104 776 418 62 .95 1|108 789 430 54 .9 1|112 812 462 27 .95 1.4|116 803 468 22 1 2|120 808 468 21 1 2|125 806 466 17 1 2|130 790 466 14 1 1.9|134 772 455 9 .5 1.5|137 765 450 6 0 1.5',
)
// The dropped booster: top x, y, heading down the picture, length, half width, presence.
const fall = table(
  '163.8 748 436 -.45 .89 40 19 0|165 734 452 -.46 .89 120 20 1|167 702 472 -.49 .87 280 21 1|168.6 664 532 -.51 .86 310 22 1|169.8 610 660 -.52 .85 330 23 0',
)
const front = `precision highp float;
uniform vec4 orb,veils,drop,size_;uniform float now,warmth,rings,fire,scraps,parts,spot,shade;
varying vec2 at;
${develop}
vec3 rgb(float r,float g,float b){return vec3(r,g,b)/255.;}
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
float fbm(vec2 p){return noise(p)*.55+noise(p*2.17+7.)*.3+noise(p*4.9+19.)*.15;}
void lay(inout vec4 o,vec3 c,float a){a=clamp(a,0.,1.);o=vec4(c*a,a)+o*(1.-a);}
float soft(vec2 p,vec2 c,vec2 r){vec2 q=(p-c)/r;return exp(-dot(q,q));}
void main(){
 vec2 p=at;vec4 o=vec4(0.);
 // A brown ghost of the sun on the tiles, and the lit plate low on the left.
 if(spot>0.){
  lay(o,rgb(92.,80.,36.),spot*.5*soft(p,vec2(170.,336.),vec2(46.,40.)));
  // Tapered toward its right end and tilted: brushed steel, brightest at the upper left.
  float bow=4.*sin(clamp((p.y-530.)/78.,0.,1.)*3.1416);
  float lip=p.x-(133.-(p.y-530.)*.27-bow);
  float above=(p.y-(530.+(p.x-133.)*.33))*.95,below=(608.-(p.x-112.)*.026)-p.y;
  float inside=smoothstep(-1.,1.,lip)*smoothstep(-1.,1.,above)*smoothstep(-1.,1.,below)*smoothstep(273.,268.,p.x+(p.y-576.)*.1);
  vec2 a=p-vec2(133.,530.);
  float u=dot(a,vec2(.985,.174)),w=dot(a,vec2(-.174,.985));
  float brush=noise(vec2(u/15.+w/21.,w/48.))*.65+noise(vec2(u/4.,w/9.))*.35;
  float shine=soft(p,vec2(140.,546.),vec2(70.,46.))+.55*soft(p,vec2(250.,596.),vec2(52.,22.));
  vec3 metal=mix(rgb(84.,92.,112.),rgb(250.,251.,253.),smoothstep(.1,1.05,brush*.45+.85*shine));
  metal*=.74+.32*noise(p/1.7)+.2*noise(p/4.3+9.);
  metal=mix(metal,rgb(214.,222.,250.),.9*smoothstep(6.,2.,lip));
  vec2 q=p/44.,cell=vec2(1.,1.732),h1=mod(q,cell)-cell*.5,h2=mod(q-cell*.5,cell)-cell*.5,hex=abs(dot(h1,h1)<dot(h2,h2)?h1:h2);
  metal*=1.-.18*smoothstep(.06,.015,.5-max(hex.x,dot(hex,vec2(.5,.866))));
  lay(o,metal,spot*inside*(.6+.36*min(1.,shine)));
  // A black window up to its right.
  vec2 k=p-vec2(204.,516.);
  vec2 hole=abs(vec2(dot(k,vec2(.94,.34)),dot(k,vec2(-.34,.94))))-vec2(30.,15.);
  lay(o,rgb(5.,6.,11.),spot*.68*smoothstep(7.,-5.,max(hole.x,hole.y))*smoothstep(-2.,2.,(530.+(p.x-133.)*.33)-p.y));
 }
 if(p.x>540.){
  // The bright panel by the ship's end: shading off toward it, a dark hoop and a thin raceway.
  if(shade>0.&&p.x<720.){
   float top=p.y-(215.+(p.x-560.)*.885),low=(347.+(p.x-588.)*.375)-p.y;
   float end=(690.+(p.y-330.)*.29)-p.x;
   float inside=smoothstep(0.,2.5,top)*smoothstep(0.,2.5,low)*smoothstep(-14.,-10.,end);
   lay(o,rgb(104.,118.,144.),shade*inside*.5*smoothstep(560.,705.,p.x));
   float hoop=p.x-(668.+(p.y-303.)*.18+3.*sin((p.y-303.)/77.*3.1416));
   lay(o,rgb(30.,36.,52.),shade*inside*.85*smoothstep(3.8,1.2,abs(hoop)));
   float run=(p.y-(262.+(p.x-575.)*.86))*.76;
   float along=shade*inside*smoothstep(575.,590.,p.x)*smoothstep(664.,658.,p.x);
   lay(o,rgb(96.,108.,132.),along*.7*smoothstep(1.8,.6,abs(run)));
   lay(o,rgb(250.,251.,253.),along*.8*smoothstep(1.4,.4,abs(run+2.4)));
  }
  // The round cloud at the engines, its trail, and the rings of vapour round them.
  if(orb.w>.01){
   float n=fbm(p/11.+vec2(0.,now*2.2));
   vec2 q=(p-orb.xy)/orb.z;float r=length(q)*(.8+.4*n);
   vec3 halo=warmth<1.?mix(rgb(196.,162.,218.),rgb(188.,190.,236.),warmth):mix(rgb(188.,190.,236.),rgb(236.,232.,214.),warmth-1.);
   vec3 core=warmth<1.?mix(rgb(250.,230.,246.),rgb(244.,244.,255.),warmth):mix(rgb(244.,244.,255.),rgb(255.,240.,186.),warmth-1.);
   lay(o,halo,orb.w*.55*exp(-r*r*1.3));
   lay(o,mix(halo,core,.5),orb.w*.85*smoothstep(1.,.35,r));
   lay(o,core,orb.w*exp(-r*r*7.));
   if(warmth>1.1){
    // Frost strung out from the engines to the ball.
    for(int i=0;i<5;i++){
     float k=float(i)/5.;vec2 c=mix(vec2(752.,436.),orb.xy,k*.92)+3.*vec2(sin(now*7.+k*19.),cos(now*5.+k*23.));
     float d=length(p-c)/(5.+k*11.)+(n-.5)*.9;
     lay(o,mix(rgb(176.,192.,224.),rgb(246.,248.,252.),n),smoothstep(1.1,.5,d)*orb.w*min(1.,(warmth-1.1)*2.));
    }
   }
  }
  if(rings>.01){
   vec2 q=p-vec2(742.,424.);
   float along=dot(q,vec2(.86,.51)),across=dot(q,vec2(-.51,.86));
   float n=fbm(vec2(across/7.,along/3.+now*3.));
   float turns=(along+across*across/70.+(noise(vec2(across/11.,now*4.))-.5)*7.)*.62-now*9.;
    float band=smoothstep(.15,.85,sin(turns)*.5+.5+(n-.5)*1.3);
    // No two hoops alike.
    band*=.25+.75*noise(vec2(floor((turns+1.57)/6.2832)*7.3,across/17.+now*2.));
   float body=smoothstep(34.,22.,abs(across)+9.*(n-.5))*smoothstep(-10.,-2.,along)*smoothstep(34.,22.,along);
   lay(o,mix(rgb(150.,166.,200.),rgb(245.,248.,255.),band),rings*body*(.2+.55*band));
   lay(o,rgb(228.,234.,250.),rings*soft(p,vec2(752.,352.)+vec2(sin(now),cos(now*1.3))*2.,vec2(4.,7.))*.9);
  }
  // Hot staging: fire round the end of the ship, the grid fin alight, scraps across the sky.
  if(fire>.01){
   float n=fbm(p/13.+vec2(-now*9.,-now*6.)),m=fbm(p/5.+now*13.);
   // Broad grey-white smoke rolling off below the ship's end.
   float roll=fbm(p/48.+vec2(-now*2.,-now*1.5));
   float cloud=soft(p,vec2(742.,500.),vec2(62.,44.))+soft(p,vec2(800.,540.),vec2(96.,42.))+soft(p,vec2(712.,466.),vec2(34.,30.));
   lay(o,mix(rgb(148.,164.,198.),rgb(206.,212.,228.),smoothstep(.3,.75,roll)),fire*min(1.,cloud)*smoothstep(.15,.95,roll)*.5);
   float d=length((p-vec2(746.,428.))/vec2(36.,48.))+(n-.5)*1.3+(m-.5)*.6;
   lay(o,rgb(232.,168.,96.),fire*.7*smoothstep(1.4,.3,d));
   lay(o,rgb(255.,218.,120.),fire*.9*smoothstep(1.05,.35,d));
   lay(o,rgb(255.,251.,218.),fire*smoothstep(.85,.15,d));
   vec2 a=p-vec2(724.,411.);
   vec2 g=vec2(dot(a,vec2(.89,.45)),dot(a,vec2(-.45,.89)));
   float fin=step(0.,g.x)*step(g.x,62.)*step(0.,g.y)*step(g.y,27.);
   float bars=max(smoothstep(.55,.95,abs(sin((g.x+g.y)*.42))),smoothstep(.55,.95,abs(sin((g.x-g.y)*.42))));
   lay(o,mix(rgb(160.,92.,54.),rgb(255.,204.,128.),bars),fire*fin);
   for(int i=0;i<7;i++){
    float k=float(i);
    vec2 c=vec2(755.,400.)+(p.x>0.?vec2(0.):vec2(0.));
    float low=step(5.5,k);
    vec2 to=low>.5?vec2(1075.,440.):vec2(930.-k*42.,230.-k*38.+sin(k*7.)*16.);
    c=mix(c,to,.93+.07*scraps)+vec2(-.62,.78)*11.*sin(k*9.+1.);
    // Out of focus, drawn out along their flight: dark smoke round orange with a yellow heart.
    vec2 r=vec2(dot(p-c,vec2(.78,.62)),dot(p-c,vec2(-.62,.78)));
    if(dot(r/vec2(150.,80.),r/vec2(150.,80.))>1.)continue;
    float ragged=smoothstep(.2,.8,fbm(p/23.+k*9.-now*7.))*1.6,big=.75+.5*fract(sin(k*12.9)*43.7);
    vec2 v=(r+vec2(0.,13.*(noise(p/31.+k*3.)-.5)))/(vec2(40.,24.)*big);
    lay(o,rgb(78.,62.,76.),fire*.36*exp(-dot(v,v))*ragged);
    vec2 u=(r+vec2(0.,19.*(noise(p/24.+k*7.)-.5)))/(vec2(30.,17.)*big);
    lay(o,rgb(206.,126.,92.),fire*.4*exp(-dot(u,u)*1.2)*ragged);
    vec2 y=r-vec2(9.*sin(k*7.),5.*cos(k*5.));
    lay(o,rgb(248.,184.,112.),fire*.16*exp(-dot(y,y)/(150.*big))*ragged);
   }
  }
  if(scraps>0.&&scraps<1.){
   float n=fbm(p/17.+vec2(-scraps*6.,-scraps*4.));
   float live=(1.-scraps)*smoothstep(0.,.08,scraps);
   for(int i=0;i<4;i++){
    float k=float(i);
    vec2 c=vec2(752.+k*44.,470.+k*19.+sin(k*9.)*14.)+vec2(60.,30.)*scraps;
    float e=length((p-c)/(vec2(34.,22.)*(1.+scraps)))+(n-.5)*2.6;
    lay(o,rgb(214.,220.,236.),live*.62*smoothstep(1.,.1,e));
   }
  }
  // The collar left at the ship's end, with its small parts.
  if(parts>0.){
   vec2 q=(p-vec2(734.,428.))/vec2(13.,25.);
   float ring=exp(-pow((length(q)-1.)*5.,2.))*step(-.2,q.x);
   lay(o,mix(rgb(96.,104.,124.),rgb(214.,220.,232.),step(.55,noise(p/3.5))),parts*ring*.85);
   vec2 a=p-vec2(724.,430.);
   float u=dot(a,vec2(.84,.54)),w=dot(a,vec2(-.54,.84));
   float bar=smoothstep(-1.,1.,u)*smoothstep(60.,57.,u)*smoothstep(7.,5.5,abs(w));
   vec3 steel=mix(rgb(30.,34.,48.),rgb(186.,196.,214.),smoothstep(-2.5,-4.5,w));
   lay(o,mix(steel,rgb(110.,118.,140.),step(.72,fract(u/9.))*.7),parts*bar);
   vec2 bits[6]=vec2[6](vec2(741.,409.),vec2(748.,422.),vec2(746.,449.),vec2(737.,458.),vec2(757.,431.),vec2(752.,354.));
   for(int i=0;i<6;i++)lay(o,rgb(208.,216.,232.),parts*smoothstep(1.,.3,length((p-bits[i])/vec2(3.6,4.6))));
  }
 }
 if(o.a<.004)discard;
 gl_FragColor=vec4(develop(o.rgb/max(o.a,.001),vec2(p.x/1280.,1.-p.y/720.))*o.a,o.a);
}`
const booster = `precision highp float;
uniform vec4 drop,size_;varying vec2 at;
${develop}
vec3 rgb(float r,float g,float b){return vec3(r,g,b)/255.;}
void main(){
 vec2 q=at-drop.xy,d=drop.zw;
 float t=dot(q,d),w=dot(q,vec2(d.y,-d.x))/size_.y;
 float a=smoothstep(1.08,.92,abs(w))*smoothstep(-2.,2.,t)*smoothstep(size_.x,size_.x-3.,t);
 // Engine bells stand proud of the top.
 float bell=0.;
 for(int i=0;i<3;i++){vec2 o=vec2((w-float(i-1)*.62)/.36,(t+4.)/8.);bell=max(bell,smoothstep(1.15,.85,length(o)));}
 vec3 c=rgb(26.,29.,40.);
 c=mix(c,rgb(120.,130.,156.),smoothstep(.2,0.,abs(w+.68)));
 c=mix(c,rgb(232.,235.,240.),smoothstep(.02,.12,w)*smoothstep(.72,.6,w));
 c=mix(c,rgb(150.,160.,186.),smoothstep(.72,.8,w)*.8);
 c=mix(c,rgb(40.,42.,52.),smoothstep(.03,0.,abs(w-.34)));
 c*=1.-.35*smoothstep(3.,0.,abs(mod(t,46.)-23.));
 // The hot-stage ring at the top, brown and toothed.
 float crown=smoothstep(24.,20.,t);
 c=mix(c,mix(rgb(62.,40.,32.),rgb(186.,160.,140.),step(.6,fract(w*3.6+.5))*step(8.,t)),crown);
 c=mix(c,rgb(12.,11.,14.),bell*step(t,4.));
 float all=max(a,bell*step(t,4.));
 if(all<.004)discard;
 gl_FragColor=vec4(develop(c,vec2(at.x/1280.,1.-at.y/720.))*all,all);
}`

// What the programme's grade and weather lay over the true ground up to the limb's arrival: a violet
// cast with tan and mauve drifts on the land, a light haze to the right and crumbs of cloud at the
// upper right. The coast is six points like the limb's; the two islands of the channel carry the
// drifts along with the ground.
const coast = table(`
92 850 -80 805 0 750 100 700 200 660 320 525 590
97 850 -80 805 0 750 100 700 200 660 320 535 585
104 850 -80 800 0 750 90 700 190 650 310 540 590
108 910 -80 855 0 790 90 730 200 670 320 560 590
112 935 -80 880 0 820 80 760 200 700 320 560 590
116 950 -80 895 0 830 90 775 190 715 300 565 600
120 970 -80 910 0 840 90 770 210 720 310 575 610
125 1060 -80 1000 0 915 100 850 190 760 310 600 600
128 1180 -45 1090 0 950 110 850 200 750 310 540 590
130 1290 -40 1150 30 1000 130 880 200 760 310 580 540`)
const isles = table(
  '92 1005 474 1075 438|94 1002 472 1070 437|97 967 450 1035 420|104 915 412 967 390|108 905 430 960 405|112 887 440 937 420|116 877 435 927 415|120 872 430 917 410|125 862 435 902 420|130 842 445 882 430|133 840 446 879 431',
)
const over_ground = `precision highp float;
uniform vec2 pts[6];uniform vec4 base;uniform float haze,crumbs,all,now;varying vec2 at;
${develop}
vec3 rgb(float r,float g,float b){return vec3(r,g,b)/255.;}
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
float fbm(vec2 p){return noise(p)*.55+noise(p*2.17+7.)*.3+noise(p*4.9+19.)*.15;}
void lay(inout vec4 o,vec3 c,float a){a=clamp(a,0.,1.);o=vec4(c*a,a)+o*(1.-a);}
void main(){
 vec2 p=at;vec4 o=vec4(0.);
 float near=1e9,side=1.;
 for(int i=0;i<5;i++){
  vec2 a=pts[i],d=pts[i+1]-a,w=p-a;
  vec2 q=w-d*clamp(dot(w,d)/dot(d,d),0.,1.);
  float r=dot(q,q);
  if(r<near){near=r;side=d.x*w.y-d.y*w.x<0.?1.:-1.;}
 }
 float land=smoothstep(-4.,9.,sqrt(near)*side);
 // Ground coordinates: the channel's islands are one apart.
 vec2 e=base.zw-base.xy,w=p-(base.xy+base.zw)*.5;
 vec2 g=vec2(dot(w,e),dot(w,vec2(-e.y,e.x)))/dot(e,e);
 vec2 bend=vec2(fbm(g*.9+3.),fbm(g*.9+11.))-.5;
 vec2 h=g+bend*1.5;
 float tan_=smoothstep(.52,.64,fbm(h*vec2(.9,1.5)+21.)),mauve=smoothstep(.50,.62,fbm(h*vec2(1.4,1.1)+47.));
 float rim=smoothstep(.03,.008,abs(fbm(h*1.8+5.)-.5))*smoothstep(.5,.65,fbm(g*.6+31.));
 float far=smoothstep(820.,1150.,p.x);
 lay(o,rgb(92.,100.,168.),land*.16);
 lay(o,rgb(112.,112.,160.),land*mauve*.18*(1.-far*.6));
 lay(o,rgb(140.,142.,148.),land*tan_*.2*(1.-far*.7));
 lay(o,rgb(186.,196.,226.),land*rim*.34*(1.-far*.7));
 // The bay under the ship reads deeper than the true water.
 lay(o,rgb(52.,92.,158.),(1.-land)*.34*smoothstep(430.,600.,p.y)*smoothstep(360.,520.,p.x));
 // Haze brightening to the right edge.
 lay(o,rgb(112.,156.,232.),haze*(.43*smoothstep(880.,1290.,p.x+(p.y-360.)*.25))*(.85+.3*fbm(p/vec2(90.,200.)+vec2(p.y/160.,0.))));
 vec2 c=(p-vec2(1190.,40.))/vec2(150.,110.);
 vec2 q=p+vec2(now*1.2,-now*.7);
 float bits=smoothstep(.60,.70,fbm(q/vec2(17.,13.)+vec2(fbm(q/40.)*2.,9.)));
 lay(o,rgb(226.,232.,246.),crumbs*bits*exp(-dot(c,c)*1.4));
 o*=all;
 gl_FragColor=vec4(o.a>0.?develop(o.rgb/o.a,vec2(p.x/1280.,1.-p.y/720.))*o.a:vec3(0.),o.a);
}`

export function aftView(root) {
  const shared = exposure()
  const v4 = () => ({ value: new T.Vector4() })
  const u = {
    ...shared,
    pts: { value: Array.from({ length: POINTS }, () => new T.Vector2()) },
    deck: v4(),
    deep: v4(),
    sun: { value: new T.Vector3() },
    now: { value: 0 },
    there: { value: 0 },
    night: { value: 0 },
    corner: { value: 0 },
  }
  const card = pin(
    root,
    [-320, -120, 1920, 960],
    new T.RawShaderMaterial({
      uniforms: u,
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
      fragmentShader: background,
    }),
  )
  // At the far plane, so that it shows only where neither the vehicle nor anything else stands.
  card.material.vertexShader = card.material.vertexShader.replace(
    /;}$/,
    ';gl_Position.z=gl_Position.w*.999999;}',
  )
  card.renderOrder = -97
  // Raw materials: their programs do not change with the lights in the scene, so one built early is
  // the one drawn later.
  const raw = (mesh) => {
    const m = mesh.material
    m.glslVersion = T.GLSL3
    m.vertexShader = `precision highp float;
#define attribute in
#define varying out
attribute vec3 position;attribute vec2 uv;uniform mat4 modelViewMatrix,projectionMatrix;
${m.vertexShader}`
    m.fragmentShader = `precision highp float;
#define varying in
out vec4 colour;
#define gl_FragColor colour
${m.fragmentShader}`
    return mesh
  }
  raw(card)
  const a = {
    ...shared,
    pts: { value: Array.from({ length: 6 }, () => new T.Vector2()) },
    base: v4(),
    haze: { value: 0 },
    crumbs: { value: 0 },
    all: { value: 0 },
    now: { value: 0 },
  }
  const veil = raw(
    pin(
      root,
      [0, 0, 1280, 720],
      new T.RawShaderMaterial({
        uniforms: a,
        transparent: true,
        premultipliedAlpha: true,
        depthWrite: false,
        fragmentShader: over_ground,
      }),
    ),
  )
  // A kilometre out, so that it lies over the ground and behind the vehicle.
  veil.material.vertexShader = veil.material.vertexShader.replace(
    /;}$/,
    ';gl_Position.z=gl_Position.w*.9992;}',
  )
  veil.renderOrder = -19
  const f = {
    ...shared,
    orb: v4(),
    drop: v4(),
    size_: v4(),
    now: { value: 0 },
    warmth: { value: 0 },
    rings: { value: 0 },
    fire: { value: 0 },
    scraps: { value: 0 },
    parts: { value: 0 },
    spot: { value: 0 },
    shade: { value: 0 },
  }
  const over = (fragmentShader, box, order) => {
    const mesh = pin(
      root,
      box,
      new T.RawShaderMaterial({
        uniforms: f,
        transparent: true,
        premultipliedAlpha: true,
        depthTest: false,
        depthWrite: false,
        fragmentShader,
      }),
    )
    mesh.renderOrder = order
    return raw(mesh)
  }
  // The booster passes behind the ship's skin; everything else is laid over it.
  const dropped = over(booster, [300, 300, 640, 500], 41),
    ahead = over(front, [0, 0, 1280, 720], 44)
  // Falls instead when b is below a.
  const smooth = (a, b, x) => {
    const k = Math.min(1, Math.max(0, (x - a) / (b - a)))
    return k * k * (3 - 2 * k)
  }
  // The three shaders are built off the main thread during the shot before the cut, then each is
  // drawn once, shrunk to nothing, since some drivers only finish a shader at its first draw.
  let warmed = false
  const warm = (renderer) => {
    warmed = true
    const lens = new T.Camera()
    for (const mesh of [card, veil, ahead, dropped]) renderer.compileAsync(mesh, lens)
  }
  const size = card.scale.clone()
  const view = (s, renderer) => {
    const v = s.v ?? 0
    if (!warmed && s.cast && v >= 66 && v < 92) warm(renderer)
    const on = s.cast?.kind === 'aft' && v >= 92 && v < 181
    const early = warmed && s.cast && v >= 68 && v < 92
    for (const mesh of [card, veil, ahead, dropped]) mesh.scale.copy(size).multiplyScalar(early ? 0 : 1)
    card.visible = ahead.visible = on || early
    veil.visible = early || (on && v < 132.2)
    dropped.visible = early || (on && v > 164 && v < 169.8)
    if (!on) return null
    shared.set(s)
    // The curve through the six keyed points (Catmull-Rom), five pieces to each span.
    const k = track(edge, v),
      at = (i) => {
        const j = Math.max(0, Math.min(5, i))
        return [k[j * 2], k[j * 2 + 1]]
      }
    for (let i = 0; i < POINTS; i++) {
      const span = Math.min(4, Math.floor(i / 5)),
        t = (i - span * 5) / 5
      const [a, b, c, d] = [at(span - 1), at(span), at(span + 1), at(span + 2)]
      const q = [0, 1].map(
        (n) =>
          b[n] +
          0.5 *
            t *
            (c[n] -
              a[n] +
              t * (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n] + t * (3 * (b[n] - c[n]) + d[n] - a[n]))),
      )
      u.pts.value[i].set(q[0], q[1])
    }
    const d = track(cloud, v)
    u.deep.value.set(d[0], d[1], d[2], d[3])
    u.deck.value.set(d[5], d[4], Math.max(0, v - 150), 0)
    u.sun.value.fromArray(track(smear, v))
    u.now.value = v
    u.there.value = smooth(129, 132.2, v)
    card.visible = u.there.value > 0
    const line = track(coast, Math.min(v, 130))
    for (let i = 0; i < 6; i++) a.pts.value[i].set(line[i * 2], line[i * 2 + 1])
    a.base.value.fromArray(track(isles, Math.min(v, 133)))
    a.haze.value = smooth(97, 108, v)
    a.crumbs.value = smooth(107, 113, v)
    a.all.value = 1 - u.there.value
    a.now.value = v
    u.night.value = smooth(132, 142, v)
    u.corner.value = smooth(136, 146, v)
    const [x, y, r, glow, warmth] = track(puff, v)
    f.orb.value.set(x, y, r, glow)
    f.warmth.value = warmth
    f.now.value = v
    f.rings.value = smooth(128, 136, v) * smooth(162.4, 161, v)
    f.fire.value = smooth(162.1, 162.7, v) * smooth(165.4, 163.4, v)
    f.scraps.value = smooth(162.6, 168.5, v)
    f.parts.value = smooth(163.5, 165.5, v)
    f.spot.value = smooth(137.5, 143, v)
    f.shade.value = smooth(92, 96, v) * smooth(161.5, 159.5, v)
    const [tx, ty, hx, hy, long, half, there] = track(fall, v),
      norm = Math.hypot(hx, hy)
    f.drop.value.set(tx, ty, hx / norm, hy / norm)
    f.size_.value.set(long, half, there, 0)
    return { covered: v >= 132.2 }
  }
  view.ground = ground
  return view
}

// The ground behind the ship, laid on the programme's by turning and magnifying its picture alone:
// the hull is bolted to the lens and painted for it, so nothing of the ship moves. Degrees about
// the lens's x, y and z, then the logarithm of the magnification.
const stance = table(
  '92 8.54 1.39 -10.37 .282|94 8.54 1.39 -10.37 .282|97 8.38 1.67 -10.65 .259|104 9.79 3.42 -10.65 .254|108 8.51 2.92 -12.6 .263|112 7.42 3.95 -12.26 .279|116 6.58 5.4 -9.98 .305|120 5.82 6.62 -6.52 .337|125 5.23 6.59 -3.42 .368|130 6.42 5.53 -7.47 .382|133 6.4 5.5 -7.5 .382',
)
const turn = new T.Matrix4(),
  lay = new T.Matrix4(),
  place = new T.Matrix4(),
  spin = new T.Matrix3(),
  euler = new T.Euler()
function ground(s, cam, terrain, gaze) {
  const v = s.v ?? 0
  if (s.cast?.kind !== 'aft' || v < 92 || v >= 181) {
    gaze.identity()
    terrain.matrixAutoUpdate = true
    return
  }
  const [x, y, z, zoom] = track(stance, Math.min(v, 133)),
    m = Math.exp(zoom),
    k = Math.PI / 180
  turn.makeRotationFromEuler(euler.set(x * k, y * k, z * k, 'YXZ'))
  lay.makeScale(m, m, 1).multiply(turn)
  cam.updateMatrixWorld()
  // Sky and far ground are drawn along rays: each ray is sent back to where it came from.
  spin.setFromMatrix4(cam.matrixWorld)
  gaze.setFromMatrix4(place.copy(lay).invert()).premultiply(spin)
  gaze.multiply(spin.transpose())
  // The near ground is a mesh: it is moved in front of the lens by the same amount.
  place.compose(terrain.position, terrain.quaternion, terrain.scale)
  terrain.matrix.copy(cam.matrixWorld).multiply(lay).multiply(cam.matrixWorldInverse).multiply(place)
  terrain.matrixAutoUpdate = false
  terrain.matrixWorldNeedsUpdate = true
}
