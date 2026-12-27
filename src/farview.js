import * as T from 'three'
import { develop, exposure } from './hullview'
import { read } from './shots'
import { table } from './broadcast'
import { smooth } from './mission'
import { later, warm } from './later'

// Two flights followed through the long lens from tens of kilometres away: the whole stack on its
// way up, and the booster alone on its way over the top. Both are only a few dozen pixels long, so
// they are drawn straight into the picture, in the programme's own pixels (1280 by 720), as light
// added to the sky: 1 is full white on screen.

// Climb. Engines x y, nose x y, a point on the plume's axis x y, half size of the lit bells across
// and along, the sunlit edge from x y to x y with its strength, how far the bells have run together,
// plume strength.
const climb = table(
  '64.9 976 226 572 436 1284 58 24 14 742 334 874 258 .9 .06 1|66 969 228 567 437 1280 62 23.5 14.5 730 332 863 260 .9 .08 1|70 920 238 586 444 1192 44 22.5 15 721 340 828 271 .85 .08 .8|75 831 234 591 414 1105 31 21.3 15.8 675 325 757 264 .72 .13 .66|78 801 236 592 406 1055 31 19.5 16 672 319 738 266 .5 .2 .75|82 767 245 610 390 992 31 17.7 16 669 322 717 274 .36 .28 .66|86 739 280 634 407 935 27 16.2 15.5 670 350 700 309 .2 .4 .58|88 728 288 645 412 911 25 15.5 15.2 667 360 692 318 .15 .48 .56|90 716 293 655 424 868 25 14.6 14.5 665 361 686 319 .13 .6 .5|91 711 295 660 430 842 25 14.6 14.6 664 360 683 320 .14 1 .62|92 706 297 664 436 818 25 14.6 14.6 663 360 680 321 .14 1 .72',
)
// Coast. Skirt x y, top x y, strength, glow under the skirt.
const coast = table(
  '180.9 674.5 232 677 178 1 1.1|182 676 233 678 179 1 1|186 683.5 236.5 683 183 1 1.5|190 686.5 238 688.5 182 .9 .8|193 693.5 236.5 696 178 .85 .7|198 697.5 237.5 700 179.5 .85 .4|200 703 238 704 179 .8 .3|210 717.5 237.5 717.5 170 .75 .1|215 726.5 237.5 725 166 .85 0|217.2 729 239 727 167 .85 0|223 735 242 731 169 .85 0',
)
// Falling away. Sunlit edge top x y, foot x y, width and strength; bright foot x y and strength; upper
// speck x y and strength; loose speck x y and strength; exhaust strength and lean.
const fall = table(
  '249.6 772 169 777.5 242 1.5 .36 778 243 .1 771 160 .34 822 262 0 .2 0|251 773.6 169.7 779.3 242 1.6 .4 779 243 .08 772 161 .34 822 262 0 .2 0|262 790 164 793.5 246 2.3 .8 793 246 0 787 156 0 822 262 0 .16 -.02|270 798.5 169 801.5 247 1.9 .7 800 246 .05 795 170 .07 822 262 0 .28 -.05|280 815 187.4 814.4 227 1.9 .5 812.7 242.4 .46 811 204.5 .22 822 262 0 .3 0|290 826.4 206 820.7 239 1.5 .36 819.5 246 .52 819.8 216 .27 824 263 0 .55 0|295 831 220 827 238 1.4 .3 824 247 .4 826 225 .2 826 264 .12 .75 0|300 837 231 834 238 1.6 .28 829.5 248.5 .46 832 240 .08 828 264 .16 1 0|308 843 246 840 250 1.6 .1 844.5 256 .3 836 250 0 831.5 250.5 .2 1.1 -.12|309.6 844 248 842 252 1.6 .06 847 257 .28 838 251 0 833 250 .2 1.1 -.14',
)
// Edge of the cloud that slides past the lens (x).
const bank = table(
  '213.6 -260|214.5 155|215.2 305|216.5 480|217.2 640|218 1100|219 1800|220 1800|221 1010|222 950|222.7 920',
)
const PLUME = `
float hash1(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float soft(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash1(i),hash1(i+vec2(1.,0.)),f.x),mix(hash1(i+vec2(0.,1.)),hash1(i+1.),f.x),f.y);}
float many(vec2 p){return soft(p)*.5+soft(p*2.1+5.)*.27+soft(p*4.3+11.)*.15+soft(p*8.7+3.)*.08;}
// Distance to a stroke, and how far along it.
vec2 stroke(vec2 p,vec2 a,vec2 b){vec2 d=b-a;float t=clamp(dot(p-a,d)/dot(d,d),0.,1.);return vec2(length(p-a-d*t),t);}
float spot(vec2 p,vec2 c,vec2 r){p=(p-c)/r;return exp(-dot(p,p));}
`
const fragment = `precision highp float;
uniform vec2 view;uniform float now,mode,edge,burst;uniform float k[17];
${develop}
${PLUME}
vec3 rising(vec2 p){
 vec2 e=vec2(k[0],k[1]),u=normalize(e-vec2(k[2],k[3])),w=normalize(vec2(k[4],k[5])-e);
 float off=length(e-vec2(k[2],k[3]));
 vec3 o=vec3(0.);
 // Body: s runs from the engines to the nose, c across it.
 vec2 q=p-e;float s=-dot(q,u)/off,c=q.x*-u.y+q.y*u.x,seen=smoothstep(92.,74.,now);
 float wide=mix(9.,17.,seen)*mix(1.,.62,smoothstep(.0,.9,s)*(1.-seen)),in1=smoothstep(wide+1.6,wide-1.6,abs(c));
 float split=.60,ship=smoothstep(split-.012,split+.012,s);
 float hull=in1*smoothstep(-.01,.02,s)*smoothstep(1.,.97,s+.09*c*c/wide/wide);
 float streaky=many(vec2(s*9.,c*.09)+4.);
 vec3 steel=vec3(.004,.006,.002)*(.4+1.6*streaky)+vec3(.013,.014,.013)*smoothstep(.62,.8,streaky)*smoothstep(.3,.5,s);
 steel+=vec3(.010,.013,.012)*smoothstep(88.,91.,now)*smoothstep(.25,.6,s);
 vec3 tiles=vec3(.004,-.010,-.021)*mix(.25,1.,seen)*(.6+.8*streaky);
 o+=hull*mix(steel,tiles,ship);
 // Small dark fins and flaps, gone with distance.
 float dark=0.;
 dark+=spot(vec2(s*off,abs(c)),vec2(.585*off,wide+3.),vec2(3.5,4.5))+spot(vec2(s*off,abs(c)),vec2(.67*off,wide+2.),vec2(9.,3.))+.8*spot(vec2(s*off,abs(c)),vec2(.93*off,wide*.9+1.),vec2(6.,3.));
 o-=vec3(.022,.028,.034)*min(dark,1.)*smoothstep(84.,76.,now);
 // Outline where the round hull turns away.
 o-=vec3(.010,.012,.014)*smoothstep(3.,0.,abs(abs(c)-wide))*smoothstep(0.,.04,s)*smoothstep(1.,.95,s)*seen;
 // The plume keeps its width and leaves the picture.
 float a=dot(q,w),b=q.x*-w.y+q.y*w.x,late=smoothstep(89.,91.,now);
 float half1=mix(28.,22.,smoothstep(66.,88.,now))+a*mix(.022,.13,late);
 float torn=many(vec2(a*.03-now*1.3,b*.045)),fine=many(vec2(a*.09-now*2.6,b*.11)+20.);
 float band=smoothstep(half1+5.,half1-5.,abs(b)+(torn-.5)*mix(6.,22.,late))*smoothstep(-6.,12.,a);
 float near=mix(.72,1.,smoothstep(90.,230.,a));
 band*=near*mix(1.,smoothstep(.30,.66,torn*.5+fine*.5),.45+.3*late)*1.12;
 o+=band*k[14]*mix(mix(vec3(.094,.040,.046),vec3(.062,.026,.018),smoothstep(68.,84.,now)),vec3(.090,.026,.044),late);
 // Behind the bells the gas is still pale.
 o+=vec3(.022,.018,.026)*spot(vec2(a,b),vec2(14.,0.),vec2(34.,half1*.8))*step(0.,a);
 // Vapour in rags along the edges at the end.
 float rag=smoothstep(.50,.80,many(vec2(a*.075-now*1.7,b*.12)+40.))*smoothstep(8.,-14.,b+a*.03)*smoothstep(-half1-16.,-half1+2.,b);
 rag+=.55*smoothstep(.52,.82,many(vec2(a*.07-now*1.7,b*.12)+70.))*smoothstep(half1+14.,half1-2.,b)*smoothstep(half1*.35,half1*.8,b);
 o+=late*vec3(.10,.115,.11)*rag*smoothstep(6.,30.,a)*(.55+.45*smoothstep(150.,250.,a));
 // Sunlit edge of the booster, in pieces.
 vec2 l=stroke(p,vec2(k[8],k[9]),vec2(k[10],k[11]));
 float bits=smoothstep(.0,.02,l.y)*(1.-smoothstep(.034,.012,abs(l.y-.52)))*(1.-.8*smoothstep(.03,.01,abs(l.y-.075)));
 o+=vec3(1.,1.,.98)*k[12]*bits*smoothstep(mix(1.6,2.1,seen),.3,l.x)*mix(1.,.75,smoothstep(.5,.6,l.y));
 // Thirty-three lit bells: twenty round the rim, ten, and three.
 vec2 r=vec2(q.x*-u.y+q.y*u.x,dot(q,u))/vec2(k[6],k[7]);float d=length(r),t=atan(r.y,r.x),lit=k[13];
 float seat=.06*k[6];
 float dots=0.;
 vec2 n1=vec2(20.,.87),n2=vec2(10.,.53),n3=vec2(3.,.2);
 for(int i=0;i<3;i++){
  vec2 n=i==0?n1:i==1?n2:n3;float h=6.28318/n.x,m=(floor(t/h)+.5)*h;
  vec2 at=vec2(cos(m),sin(m))*n.y;
  dots=max(dots,exp(-pow(length((r-at)*k[6])/(i==0?2.:2.3),2.))*(i==0?1.:.72));
 }
 // The lens runs the rim together into a ring.
 dots=max(dots,.80*smoothstep(.15,.03,abs(d-.88)));
 float plate=smoothstep(1.07,.93,d);
 vec3 bell=mix(vec3(.19,.145,.10),vec3(.80,.77,.66),lit*lit*.55+lit*.45)+mix(vec3(.56,.565,.53),vec3(.16,.175,.19),lit)*dots;
 o=mix(o,bell-vec3(.07,.1,.14),plate);
 o+=vec3(.05,.045,.03)*exp(-max(0.,d-1.)*5.)*(1.-plate)*(.4+lit);
 return o;
}
float body(float y){
 // Half width from the top (0) to the skirt (1).
 return mix(mix(3.1,3.3,smoothstep(.1,.2,y)),5.3,smoothstep(.46,.80,y))+1.5*exp(-pow((y-.30)/.085,2.));
}
vec3 coasting(vec2 p){
 // Nothing of it reaches further than this.
 if(abs(p.x-k[0])>250.||p.y<k[1]-160.||p.y>k[1]+480.)return vec3(0.);
 vec2 f=vec2(k[0],k[1]),top=vec2(k[2],k[3]),u=normalize(f-top);float len=length(f-top);
 vec2 q=p-top;float y=dot(q,u)/len,x=q.x*u.y-q.y*u.x;
 vec3 o=vec3(0.);
 float w=body(clamp(y,0.,1.)),rough=many(vec2(x*.32+7.,y*17.));
 float hull=smoothstep(w+1.9,w-1.9,abs(x+.5*smoothstep(.6,1.,y))+(rough-.5)*3.4)*smoothstep(-.04,.05,y+(rough-.5)*.08)*smoothstep(1.05,.96,y);
 float tone=mix(.115,.185,smoothstep(.12,.45,y))*(.45+1.15*rough)+.07*smoothstep(.75,1.,y)*smoothstep(-2.,4.,x);
 // The grid fins and the open ring at the top leave dark gaps.
 tone*=1.-.75*spot(vec2(x,y),vec2(1.2,.19),vec2(2.4,.045))-.55*spot(vec2(x,y),vec2(-.2,.06),vec2(1.3,.07))-.3*spot(vec2(x,y),vec2(0.,.37),vec2(4.,.02));
 o+=vec3(1.,1.,.96)*hull*max(tone,0.);
 o+=vec3(.34)*spot(vec2(x,y*len),vec2(3.6,3.4),vec2(2.1,2.3))+vec3(.10)*spot(vec2(x,y*len),vec2(3.4,.31*len),vec2(1.6,2.4));
 o*=k[4]*1.14;
 vec2 g=p-f;
 // What little gas the engines leave.
 o+=k[5]*(vec3(.085)*spot(g,vec2(0.,0.),vec2(8.,7.))+vec3(.030,.024,.026)*spot(g,vec2(2.,14.),vec2(22.,24.))+vec3(.012,.004,.004)*spot(g,vec2(12.,12.),vec2(17.,17.))+vec3(.006)*spot(g,vec2(-8.,60.),vec2(40.,80.))*step(0.,g.y+20.));
 if(burst>0.){
  float grow=.8+.1*(now-184.);vec2 h=g/grow;float jet=0.;
  float wav=(soft(vec2(h.y*.04,now*2.))-.5)*4.;
  // Two straight streaks down.
  for(int i=0;i<2;i++){
   float side=i==0?-1.:1.,lean=i==0?-.27:.17;
   float mid=lean*h.y+(i==0?0.:2.5*smoothstep(10.,50.,h.y))+wav*smoothstep(20.,120.,h.y),wd=2.6+h.y*.085;
   jet+=exp(-pow((h.x-mid)/wd,2.))*step(0.,h.y)*(.072*exp(-h.y/70.)+.016*smoothstep(330.,120.,h.y))*(i==0?1.:.92);
  }
  // Curved arms to the left and right.
  float l=-h.x,a1=14.+(l*l)*.0021-l*.06,a2=-l*.42+l*l*.0024;
  jet+=.036*exp(-pow((h.y-a1+10.)/(4.+l*.035),2.))*smoothstep(4.,30.,l)*smoothstep(170.,90.,l)*(.6+.8*soft(vec2(l*.05,3.)));
  jet+=.040*exp(-pow((h.y-a2)/(3.4+l*.05),2.))*smoothstep(2.,14.,l)*smoothstep(92.,60.,l);
  float r1=h.x*.10+h.x*h.x*.0034;
  jet+=.024*exp(-pow((h.y-r1)/(6.+h.x*.05),2.))*smoothstep(4.,24.,h.x)*smoothstep(135.,70.,h.x);
  jet+=.018*exp(-dot(h,h)/900.);
  o+=burst*vec3(.95,.95,1.1)*jet;
 }
 return o;
}
vec3 falling(vec2 p){
 if(abs(p.x-k[6])>320.||p.y<k[7]-200.)return vec3(0.);
 vec3 o=vec3(0.);
 vec2 l=stroke(p,vec2(k[0],k[1]),vec2(k[2],k[3]));
 float w=k[4]*mix(.8,1.1,l.y)*mix(.35,1.,smoothstep(0.,.05,l.y)*smoothstep(1.,.93,l.y));
 float lit=.72+.5*soft(vec2(l.y*9.,floor(now*.5)*0.+2.));
 o+=vec3(1.,1.,.94)*k[5]*lit*smoothstep(w+1.1,w-1.3,l.x);
 // The side in shadow, a breath lighter than the sky.
 o+=vec3(.045,.042,.036)*smoothstep(6.5,2.,l.x)*smoothstep(1.5,-1.5,p.x-mix(k[0],k[2],l.y))*smoothstep(275.,255.,now)*(.4+l.y);
 vec2 f=vec2(k[6],k[7]),q=p-f;float n=many(p*.28+vec2(now*.35,3.));
 vec2 z=vec2(q.x*.80-q.y*.45,q.x*.45+q.y*.80);
 float knot=exp(-pow(length(z*vec2(.25,.15))+(n-.5)*1.1,2.)*1.5);
 float late=smoothstep(292.,301.,now);
 knot=mix(knot,exp(-pow(length(vec2(q.x*.62+q.y*.78,q.x*.78-q.y*.62)*vec2(.27,.13)*vec2(1.,1.))+(n-.5)*1.9+.35*sin(q.x*.55+q.y*.3),2.)*1.3),late);
 o+=vec3(1.,1.,.93)*k[8]*knot;
 o+=vec3(1.,1.,.94)*k[11]*spot(p+(n-.5)*3.,vec2(k[9],k[10]),vec2(3.,3.4));
 o+=vec3(1.,1.,.94)*k[14]*spot(p+(n-.5)*4.,vec2(k[12],k[13]),vec2(4.2,2.8));
 // Exhaust hanging down as a wide veil.
 float d=q.y-2.,wide=smoothstep(280.,300.,now);
 if(d>-8.){
  float m=k[16]*d*(1.+.9*exp(-d/50.)),c=q.x-m,far=max(d,0.);
  float wd=mix(3.,6.,wide)+far*mix(.10,.78,wide)*exp(-far/mix(400.,95.,wide))+far*.09;
  float veil=exp(-pow(abs(c)/wd,2.4))*smoothstep(-8.,3.,d);
  float body=.17*exp(-far/15.)+.034*exp(-far/40.)+mix(.004,.021,wide)*smoothstep(360.,40.,far);
  float folds=.72+.56*many(vec2(c/(wd+8.)*2.2,far*.012-now*.25));
  o+=vec3(1.,.95,.93)*k[15]*veil*body*folds;
 }
 return o;
}
// Heaps of cloud: discs that swell into one another.
float heap(vec2 p,float x,float y,float r,float m){float d=r-length(p-vec2(x,y));return log(exp(m*.04)+exp(d*.04))/.04;}
vec4 cloud(vec2 p){
 bool second=now>219.5;
 vec2 q=vec2(p.x-edge,p.y);
 if(!second&&q.x>120.)return vec4(0.);
 // Deep inside there is no edge to shape.
 bool inside=second&&q.x<-330.;
 float d=200.,rag=0.;
 if(!inside){
 vec2 o=vec2(many(q/95.+3.),many(q/95.+19.))-.5,s=vec2(soft(q/30.+31.)+.4*soft(q/13.+9.),soft(q/30.+47.)+.4*soft(q/13.+3.))-.7;
 vec2 w=q+o*46.+s*13.;
 if(second){
  d=max(-80.,-62.-w.x+18.*sin(w.y*.013+1.));
  d=heap(w,-115.,50.,112.,d);d=heap(w,-28.,54.,50.,d);d=heap(w,-32.,128.,30.,d);d=heap(w,-150.,240.,70.,d);
  d=heap(w,-92.,330.,86.,d);d=heap(w,8.,412.,76.,d);d=heap(w,-18.,500.,66.,d);d=heap(w,190.,660.,112.,d);d=heap(w,85.,610.,42.,d);d=heap(w,275.,640.,84.,d);d=heap(w,0.,640.,90.,d);d=heap(w,-82.,470.,84.,d);
 }else{
  d=max(-80.,-215.-w.x);
  d=heap(w,-160.,60.,132.,d);d=heap(w,-82.,110.,72.,d);d=heap(w,-120.,190.,70.,d);d=heap(w,-185.,262.,46.,d);
  d=heap(w,-112.,392.,74.,d);d=heap(w,-215.,430.,72.,d);d=heap(w,-150.,520.,82.,d);d=heap(w,-88.,600.,66.,d);
  d-=26.*spot(w,vec2(-190.,338.),vec2(20.,13.));
 }
 rag=(s.x+s.y)*18.;
 }
 float a=smoothstep(2.,38.,d+rag);
 // Lit from the upper left; the thick of it burns out as it fills the lens.
 float up=many((q-vec2(14.,18.))/95.+3.)-many((q+vec2(14.,18.))/95.+3.),fine=many((q-5.)/34.+31.)-many((q+5.)/34.+31.);
 float full=smoothstep(215.6,218.5,now),deep=smoothstep(0.,mix(130.,80.,full),d);
 float g=mix(mix(.33,.42,deep)+.24*smoothstep(330.,-20.,p.y+p.x*.5)*deep,mix(.47,.655,deep),full);
 g+=(up*.17+fine*.05)*mix(1.,.12,deep*full);
 return vec4(g+vec3(.004,.004,.022*smoothstep(.6,.3,g)-.018*smoothstep(.55,.66,g)),a);
}
void main(){
 vec2 uv=gl_FragCoord.xy/view;uv.x=(uv.x-.5)*min(1.,view.x/view.y*.5625)+.5;
 vec2 p=vec2(uv.x,1.-uv.y)*vec2(1280.,720.);
 vec3 sky=mode<.5?mix(vec3(.077,.110,.162),vec3(.066,.086,.130),smoothstep(66.,82.,now)):mode<1.5?vec3(.108,.136,.212):vec3(.104,.118,.188);
 vec3 o=mode<.5?rising(p):mode<1.5?coasting(p):falling(p);
 vec4 c=vec4(0.);
 if(edge>-900.)c=cloud(p);
 if(c.a<.002&&dot(abs(o),vec3(1.))<.0008)discard;
 // Light is added to whatever sky is there; the cloud covers both.
 vec3 more=develop(max(sky+o,.01),uv)-develop(sky,uv);
 gl_FragColor=vec4(mix(more,develop(clamp(c.rgb,0.,1.),uv),c.a),c.a);
}`

export function farView(root, renderer, view) {
  const shared = exposure()
  const u = {
    ...shared,
    view,
    now: { value: 0 },
    mode: { value: 0 },
    edge: { value: -1000 },
    burst: { value: 0 },
    k: { value: new Array(17).fill(0) },
  }
  const o = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: u,
      transparent: true,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      depthTest: false,
      depthWrite: false,
      vertexShader: 'void main(){gl_Position=vec4(position.xy,.99999,1.);}',
      fragmentShader: fragment,
    }),
  )
  o.frustumCulled = false
  o.renderOrder = 60
  o.visible = false
  root.add(o)
  later(() => warm(renderer, o, root))
  return (s, booster, ship) => {
    const keys = s.cast?.keys
    o.visible = keys === 'stack' || keys === 'booster'
    if (!o.visible) return
    const v = s.v,
      up = keys === 'stack',
      rows = up ? climb : v < 223 ? coast : fall
    booster.p.visible = false
    if (up) ship.p.visible = false
    shared.set(s)
    u.now.value = v
    u.mode.value = up ? 0 : v < 223 ? 1 : 2
    u.edge.value = v > 213.6 && v < 222.66 ? read(bank, v)[0] : -1000
    u.burst.value = smooth(183.6, 185.4, v) * smooth(189.4, 187, v)
    const row = read(rows, v)
    for (let i = 0; i < 17; i++) u.k.value[i] = row[i] ?? 0
  }
}
