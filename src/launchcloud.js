import { lerp, smooth } from './mission'
import { table } from './broadcast'
import { read } from './shots'
import { develop } from './hullview'
// Steam of the programme's launch. Three cameras watch it, and each has its own set of lobes,
// measured in that camera's picture. A lobe is one swelling ball of dense steam with smaller
// balls packed on its skin. Soft gas (exhaust, mist and dust) fills the space between them.
const N = 26,
  M = 6,
  R = 13,
  C = 5
export const launchCloud = `
varying vec2 uv0;
uniform float T,steps,thin,fine,dim;
uniform vec4 lobe[${N}],skin[${N}],gas[${M}],ends[${M}],hue[${M}];
uniform vec2 weave[${M}];
uniform vec3 shade,key,deep,stain;
uniform vec4 soak;uniform float knob,seam;
uniform vec4 fire;
uniform vec2 rim[${R}];uniform vec4 tint[${C}],tone[${C}];uniform float veiled;
${develop}
const vec3 HEARTH=vec3(0.,12.,0.);
int near[${N}];int found;
// Depth inside the nearest packed ball, less its average. Added to a surface it raises round
// heads, where the plain height field would only quilt it.
float ball(vec3 p){float v=texture(puffs,p).r;return .67-sqrt(max(0.,1.-v*v));}
// Skin of one lobe: four sizes of ball, each packed on the one before. Metres outward.
// The depth in the bare lobe is a: sizes too small to reach the surface from there are left out.
float knobs(vec3 p,int i,float a,int lod,out vec4 h){
 vec4 k=skin[i];
 // The skin is carried by its lobe, grows with it and wells up slowly from below.
 vec3 q=(p-lobe[i].xyz)*k.x;
 // Small heads grow only on the crowns that face the sun; the flanks are drawn smooth.
 float crown=clamp(.42+dot(q,sun*.75+vec3(0.,.3,0.))/(lobe[i].w*k.x+1e-3),0.,1.);
 q.y-=k.z;
 q=q*fine+k.y*vec3(17.3,31.7,11.9);
 q+=(vec3(texture(field,q*.0105).rg,texture(field,q*.0105+.71).r)-.5)*4.;
 h=vec4(0.);
 h.x=ball(q*.0125)*mix(.45,1.,knob);
 float d=16.*h.x;a*=k.x*fine;
 if(a+d<-11.)return d/(k.x*fine);
 if(lod>0){h.y=ball(q.zxy*.0290+.37)*mix(.35,1.,knob);d+=9.6*h.y*mix(.55,1.,crown);}
 if(lod>1){h.z=ball(q.yzx*.0670+.71)*mix(.7,1.,knob);d+=4.6*h.z*mix(.15,1.,crown);}
 if(lod>2){h.w=ball(q*.150+.13);d+=2.2*h.w*smoothstep(.15,.7,crown);}
 return d/(k.x*fine);
}
// Depth inside the dense steam, in metres. Only the two nearest lobes can reach a point.
float shape(vec3 p,int lod,out vec4 h){
 float a=-1e3,b=-1e3;int ia=0,ib=0;
 for(int n=0;n<found;n++){
  int i=near[n];
  float e=lobe[i].w-length(p-lobe[i].xyz);
  if(e>a){b=a;ib=ia;a=e;ia=i;}else if(e>b){b=e;ib=i;}
 }
 h=vec4(0.);
 float reach=13./fine;
 if(a<-reach)return a;
 // Falling away faster outside keeps loose balls from floating free.
 a+=min(a,0.);b+=min(b,0.);
 a+=knobs(p,ia,a,lod,h);
 if(b>-reach){
  vec4 g;b+=knobs(p,ib,b,lod,g);
  if(b>a){a=b;h=g;}
 }
 return a;
}
// How deep a point lies under the smooth lobes, for shadows across the whole cloud.
float mass(vec3 p){
 float a=-1e3;
 for(int i=0;i<${N};i++)if(lobe[i].w>.5)a=max(a,lobe[i].w-length(p-lobe[i].xyz));
 // The first soft body is the exhaust, which darkens the steam on its far side.
 if(hue[0].w>.03&&weave[0].y==0.){
  vec3 ab=ends[0].xyz-gas[0].xyz,ap=p-gas[0].xyz;
  float u=clamp(dot(ap,ab)/max(.01,dot(ab,ab)),0.,1.);
  a=max(a,mix(gas[0].w,ends[0].w,u)*.9-length(ap-ab*u));
 }
 return a;
}
// The exhaust itself is thick enough to shade everything on its far side from the sun.
float shadeOf(vec3 p){
 float a=0.;
 for(int i=0;i<2;i++){
  // Closest approach of the ray toward the sun to the middle line of the body.
  vec3 d=ends[i].xyz-gas[i].xyz,o=p-gas[i].xyz;
  float dd=dot(d,d),ds=dot(d,sun),od=dot(o,d),os=dot(o,sun),den=max(1e-3,dd-ds*ds);
  float u=clamp((od-ds*os)/den,0.,1.),t=max(0.,u*ds-os);
  float r=mix(gas[i].w,ends[i].w,u);
  a=max(a,smoothstep(1.35,.3,length(o+sun*t-d*u)/r)*smoothstep(.25,1.1,t/r));
 }
 return 1.-.85*a;
}
vec3 lightOn(vec3 p,vec4 h){
 vec4 z;
 vec2 e=vec2(1.,-1.)*.9/fine;
 vec3 n=-normalize(e.xyy*shape(p+e.xyy,2,z)+e.yyx*shape(p+e.yyx,2,z)+e.yxy*shape(p+e.yxy,2,z)+e.xxx*shape(p+e.xxx,2,z)+1e-5);
 vec2 g=vec2(1.,-1.)*2.6/fine;
 vec3 wide=-normalize(g.xyy*shape(p+g.xyy,1,z)+g.yyx*shape(p+g.yyx,1,z)+g.yxy*shape(p+g.yxy,1,z)+g.xxx*shape(p+g.xxx,1,z)+1e-5);
 // Light scatters round each ball, so its terminator is wide and never black.
 float sharp=clamp(dot(n,sun)*.80+.20,0.,1.),soft=clamp(dot(wide,sun)*.86+.14,0.,1.);
 float occ=0.;
 for(int i=0;i<4;i++){float s=(7.+float(i*i)*7.)/fine;occ+=clamp(mass(p+sun*s)*.09*fine+.12,0.,1.);}
 float open=exp(-occ*dim);
 if(soak.w>0.)open*=shadeOf(p);
 float direct=mix(sharp,soft,mix(.75,.5,knob))*open;direct*=.25+.75*direct;
 // Folds between balls are lit by their own walls: dimmer and warmer, not dark.
 vec4 f=smoothstep(vec4(-.30),vec4(.30),h);
 float fold=mix(1.,f.x,.5)*mix(1.,f.y,.45)*mix(1.,f.z,.36)*mix(1.,f.w,.22);
 float up=.5+.5*wide.y;
 vec3 c=key*direct*mix(.66,1.,fold);
 c+=mix(deep,shade,clamp(up*.5+fold*.7-.15,0.,1.))*mix(.75,1.,fold);
 // Whole patches carry dust from the pad, and the sun shows it through the thinner steam.
 float dust=texture(field,p*.0075*fine+vec3(.13,.0,.41)).r*.65+texture(field,p*.021*fine).r*.35;
 float broad=dust;
 dust=smoothstep(mix(.34,.42,knob),.70,dust+(.55-fold)*.45*knob+(.6-open)*.5*(1.-knob));
 c*=mix(vec3(1.),stain,dust);
 // Where two big lobes lean together the light has been through both: tan, and a shade deeper.
 float a=-1e3,b=-1e3;
 for(int n=0;n<found;n++){int i=near[n];float e=lobe[i].w-length(p-lobe[i].xyz);if(e>a){b=a;a=e;}else b=max(b,e);}
 float lean=smoothstep(11.,0.,(a-b)*fine)*smoothstep(-9.,1.,b*fine)*seam;
 c*=mix(vec3(1.),vec3(.70,.55,.42),lean*(.45+.55*(1.-fold)));
 if(soak.w>0.){
  // The sun stands a little behind, and much of its light comes through.
  c+=key*.06*open;
  // Steam wrapped round the exhaust is steeped in its dust and glows with it, so the two have no seam.
  float w=0.;
  for(int i=0;i<2;i++){
   vec3 ab=ends[i].xyz-gas[i].xyz,ap=p-gas[i].xyz;
   float u=clamp(dot(ap,ab)/max(.01,dot(ab,ab)),0.,1.);
   w=max(w,(1.-length(ap-ab*u)/(mix(gas[i].w,ends[i].w,u)*1.3))*(i==0?.45+.55*u:1.));
  }
  w=smoothstep(0.,.55,w*1.1+(broad-.5)*mix(1.,1.7,knob))*soak.w;
  c=mix(c,soak.rgb*(.22+.50*open+.62*open*soft+.16*fold),w);
 }
 return c+fire.rgb*exp(-length(p-HEARTH)*fire.w)*mix(.35,1.,fold);
}
// Soft gas: each body is a round-ended cone, shaded as one smooth form. Optical depth per metre.
float gasAt(vec3 p,out vec3 lum){
 float total=0.;lum=vec3(0.);
 vec3 q=p-vec3(-.6,1.6,.9)*T;
 float n=-1.,g=0.;
 for(int i=0;i<${M};i++){
  if(hue[i].w<=0.)continue;
  vec3 ab=ends[i].xyz-gas[i].xyz,ap=p-gas[i].xyz;
  float u=clamp(dot(ap,ab)/max(.01,dot(ab,ab)),0.,1.),r=mix(gas[i].w,ends[i].w,u);
  vec3 out_=(ap-ab*u)/r;
  float s=1.-length(out_);
  if(s<-.5)continue;
  if(n<0.){
   n=texture(field,q*.0072*fine+.2).r*.62+texture(field,q*.0205*fine+.6).r*.38-.5;
   // Torn threads, drawn out along the way the water is thrown.
   vec3 w=vec3(q.x*.7,p.y*.45-T*3.,q.z*.7);
   g=texture(field,w*.045*fine).r*.55+texture(field,w*.115*fine+.4).g*.45-.5;
  }
  float rim=smoothstep(.55,.0,s);
  float d=s+n*weave[i].x+g*weave[i].y*(.25+rim);
  if(weave[i].y<0.){
   // Firelight in the haze has no edge, and whitens toward its heart.
   d=clamp(s+n*weave[i].x,0.,1.);d*=d*hue[i].w;
   lum+=d*hue[i].rgb*(.35+1.3*s);total+=d;continue;
  }
  d=smoothstep(0.,.42,d);d*=d*hue[i].w;
  if(d<=0.)continue;
  float lit=clamp(dot(out_,sun)*.5+.5+n*.5+g*weave[i].y*.6,0.,1.);
  lum+=d*hue[i].rgb*mix(.40,1.15,lit)*(1.+fire.rgb*exp(-length(p-HEARTH)*fire.w)*1.5);total+=d;
 }
 lum/=max(total,1e-5);
 return total*smoothstep(-.5,2.,p.y);
}
// The dusty, firelit body of the bank as the tower's camera has it: a soft mass in that camera's own
// picture. rim runs round it, and tint and tone say where in it which colour lies.
vec4 veil(vec2 uv){
 vec2 p=vec2(uv.x*1280.,(1.-uv.y)*720.);
 vec2 w=vec2(texture(field,vec3(p*.0011,T*.008)).r,texture(field,vec3(p*.0011+.4,.5+T*.008)).r)-.5;
 float torn=texture(field,vec3(p*.0036+vec2(.2,T*.006),T*.012)).r-.5;
 vec2 q=p+w*70.;
 // Signed distance to the outline, inside positive.
 float d=1e6,s=1.,soft=0.,sum=0.;
 for(int i=0,j=${R - 1};i<${R};j=i,i++){
  vec2 e=rim[j]-rim[i],v=q-rim[i],b=v-e*clamp(dot(v,e)/dot(e,e),0.,1.);
  d=min(d,dot(b,b));
  bvec3 c=bvec3(q.y>=rim[i].y,q.y<rim[j].y,e.x*v.y>e.y*v.x);
  if(all(c)||all(not(c)))s=-s;
 }
 d=-s*sqrt(d);
 float a=smoothstep(-34.,46.,d+torn*90.);
 vec3 c=vec3(0.);
 for(int i=0;i<${C};i++){vec2 o=(p+w*60.-tint[i].xy)/tint[i].zw;float g=exp(-dot(o,o))+1e-4;c+=tone[i].rgb*g;sum+=g;}
 c/=sum;
 // It billows a little within.
 float deep=texture(field,vec3(p*.0014+vec2(.7,-T*.004),.3+T*.007)).r*.6+texture(field,vec3(p*.0039,.8+T*.012)).r*.4;
 c*=1.+(deep-.5)*.42;
 return vec4(c/255.,a);
}
void main(){
 vec3 delta=reach(uv0),ray=normalize(delta);
 float far=length(delta),t0=1e9,t1=0.;
 found=0;
 for(int i=0;i<${N};i++){
  if(lobe[i].w<.5)continue;
  vec3 o=eye-lobe[i].xyz;float R=lobe[i].w+12./fine;
  float b=dot(o,ray),q=b*b-dot(o,o)+R*R;
  if(q<0.||-b+sqrt(q)<0.)continue;
  q=sqrt(q);t0=min(t0,-b-q);t1=max(t1,-b+q);near[found++]=i;
 }
 t0=max(0.,t0);t1=min(t1,far);
 if(ray.y<0.)t1=min(t1,(.1-eye.y)/ray.y);
 vec3 sum=vec3(0.),lum=vec3(0.);
 float tr=1.,t=t0+dither()*.8,last=0.;
 float hit=1e9,ahead=0.;
 bool inside=false;
 int count=found;int hold[${N}];
 for(int i=0;i<${N};i++)hold[i]=near[i];
 for(int i=0;i<170;i++){
  if(float(i)>=steps||tr<.02||t>t1)break;
  vec3 p=eye+ray*t;vec4 h;
  float d=shape(p,3,h);
  float ds;
  if(d<=0.){
   inside=false;
   ds=max(-d*.55,.45/fine);
   if(d<-14./fine)ds=max(ds,-d-13./fine);
   last=ds;t+=ds;continue;
  }
  if(!inside){
   float back=last;vec4 z;
   for(int k=0;k<4;k++){back*=.5;if(shape(p-ray*back,3,z)>0.){t-=back;p-=ray*back;}}
   inside=true;
   d=shape(p,3,h);
   found=0;for(int j=0;j<${N};j++)if(lobe[j].w>.5&&lobe[j].w-length(p-lobe[j].xyz)>-18./fine)near[found++]=j;
   lum=lightOn(p,h);
   if(veiled>0.&&tr>.5){float best=-1e3;for(int j=0;j<found;j++){int i=near[j];float e=lobe[i].w-length(p-lobe[i].xyz);if(e>best){best=e;ahead=skin[i].w;}}}
   found=count;for(int j=0;j<${N};j++)near[j]=hold[j];
  }
  ds=.55/fine;
  float al=1.-exp(-clamp(d*fine*.9,.12,1.)*ds*fine*2.4);
  al*=thin;
  sum+=lum*(al*tr);tr*=1.-al;
  if(tr<.5)hit=min(hit,t);
  last=ds;t+=ds;
 }
 // The soft gas is summed on its own, in front of the steam and then behind it.
 t0=1e9;t1=0.;
 for(int i=0;i<${M};i++){
  if(hue[i].w<=0.)continue;
  vec3 c=(gas[i].xyz+ends[i].xyz)*.5,o=eye-c;
  float R=length(ends[i].xyz-c)+max(gas[i].w,ends[i].w)*1.25;
  float b=dot(o,ray),q=b*b-dot(o,o)+R*R;
  if(q<0.||-b+sqrt(q)<0.)continue;
  q=sqrt(q);t0=min(t0,-b-q);t1=max(t1,-b+q);
 }
 t0=max(0.,t0);t1=min(t1,tr<.02?min(far,hit):far);
 if(ray.y<0.)t1=min(t1,(.1-eye.y)/ray.y);
 if(t0<t1){
  float parts=min(30.,steps*.3),ds=(t1-t0)/parts,thru=1.,back=1.;
  vec3 front=vec3(0.),rear=vec3(0.);
  t=t0+ds*dither();
  for(int i=0;i<30;i++){
   if(float(i)>=parts||thru<.02||back<.02)break;
   vec3 c;
   float al=1.-exp(-gasAt(eye+ray*t,c)*ds*thin);
   if(t<hit){front+=c*(al*thru);thru*=1.-al;}else{rear+=c*(al*back);back*=1.-al;}
   t+=ds;
  }
  sum=front+thru*(sum+tr*rear);tr*=thru*back;
 }
 // Nothing of the stack stands behind it: only the steam and the ground.
 if(veiled>0.&&far>-.975*eye.y/min(ray.y,-.01)){
  vec4 v=veil(uv0);
  v.a*=veiled*(1.-ahead*(1.-tr)*.9);
  sum=mix(sum,develop(v.rgb,uv0),v.a);tr*=1.-v.a;
 }
 if(tr>.999)discard;
 gl_FragColor=vec4(sum,1.-tr);
}`
// Where each camera stands and how it is turned, with its focal length in pixels.
const lenses = {
  pad: [
    [219.3, 1.4, 86.4],
    [0.3756, 0, -0.9268],
    [0.2608, 0.9596, 0.1057],
    [-0.8894, 0.2814, -0.3604],
    1083.8,
  ],
  nose: [
    [-19.4, 145.8, -8.4],
    [-0.3895, 0.0529, 0.9195],
    [0.5148, 0.8403, 0.1697],
    [0.7637, -0.5395, 0.3545],
    632.4,
  ],
  drone: [
    [-281.7, 459.2, -115],
    [-0.3611, 0.0218, 0.9323],
    [0.579, 0.7889, 0.2058],
    [0.731, -0.6141, 0.2975],
    1241.1,
  ],
}
// Lobes by camera: time, x, y and radius in the picture, then metres from the lens.
const lobes = {
  pad: [
    '14.6 640 640 8 222|15 650 526 44 222|15.5 648 508 60 222|16 630 522 70 222|17 629 536 78 222|18.2 629 534 86 222',
    '14.6 640 640 8 216|15 730 556 60 216|15.5 742 566 78 216|16 736 556 94 216|17 749 556 92 216|18.2 746 552 100 216',
    '14.6 640 640 8 220|15 818 540 72 220|15.5 812 508 90 220|16 827 499 104 220|17 840 468 100 220|18.2 836 458 110 220',
    '14.6 640 640 8 217|15 918 545 78 217|15.5 935 447 85 217|16 965 424 90 217|17 939 431 104 217|18.2 931 425 110 217',
    '14.6 640 640 8 214|15 1010 542 74 214|15.5 1015 397 104 214|16 1052 304 106 214|17 1075 302 126 214|18.2 1083 280 148 214',
    '14.6 640 640 8 210|15 1092 548 62 210|15.5 1168 283 89 210|16 1164 211 97 210|17 1214 174 128 210|18.2 1220 144 158 210',
    '14.6 640 640 8 206|15 1150 562 42 206|15.5 1236 320 95 206|16 1301 133 100 206|17 1319 95 122 206|18.2 1329 45 150 206',
    '14.6 640 640 8 200|15 884 616 70 200|15.5 905 600 98 200|16 1008 532 104 200|17 985 520 110 200|18.2 975 510 118 200',
    '14.6 640 640 8 198|15 1000 622 62 198|15.5 1062 540 110 198|16 1152 420 114 198|17 1125 400 122 198|18.2 1120 385 132 198',
    '14.6 640 640 8 196|15 1080 606 52 196|15.5 1200 432 114 196|16 1262 330 118 196|17 1250 290 132 196|18.2 1245 262 146 196',
    '14.6 640 640 8 205|15 790 640 58 205|15.5 802 636 86 205|16 850 625 102 205|17 840 625 110 205|18.2 830 620 120 205',
    '14.6 640 640 8 190|15 950 646 60 190|15.5 1010 640 100 190|16 1140 602 108 190|17 1120 600 115 190|18.2 1110 600 122 190',
    '14.6 640 640 8 188|15 1100 640 40 188|15.5 1200 566 112 188|16 1270 520 114 188|17 1265 500 124 188|18.2 1260 488 134 188',
    '14.6 640 640 8 184|15 1120 650 30 184|15.5 1232 662 82 184|16 1260 660 92 184|17 1255 650 97 184|18.2 1250 650 104 184',
    '14.6 640 640 8 200|15 690 648 48 200|15.5 702 655 74 200|16 702 658 84 200|17 700 660 88 200|18.2 700 660 92 200',
    '14.6 640 640 8 196|15 940 480 34 196|15.5 1000 640 60 196|16 938 640 82 196|17 930 640 90 196|18.2 925 640 97 196',
    '14.6 520 640 8 229|15 470 620 34 229|15.5 262 554 65 229|16 215 532 78 229|17 128 468 85 229|18.2 48 438 103 229',
    '14.6 520 640 8 232|15 480 610 34 232|15.5 346 514 72 232|16 304 479 80 232|17 204 430 88 232|18.2 132 384 96 232',
    '14.6 540 640 8 230|15 500 600 34 230|15.5 434 499 50 230|16 434 494 62 230|17 440 516 84 230|18.2 432 514 104 230',
    '14.6 520 650 8 222|15 470 640 30 222|15.5 240 623 62 222|16 196 618 82 222|17 132 604 88 222|18.2 66 578 118 222',
    '14.6 540 650 8 236|15 500 640 36 236|15.5 410 573 116 236|16 381 555 130 236|17 317 560 130 236|18.2 274 540 150 236',
    '14.6 540 640 8 231|15 490 610 30 231|15.5 400 520 50 231|16 372 505 56 231|17 279 404 51 231|18.2 223 350 63 231',
    '5.4 1330 480 10 204|6 1290 478 26 204|8.5 1258 512 32 204|9.5 1254 514 36 204|13.2 1206 522 44 204|14.5 1186 522 50 204|15 1206 512 54 204|15.5 1230 470 80 204|16 1230 440 96 204|18.2 1200 420 120 204',
    '5.4 1340 450 10 206|6 1296 456 20 206|8.5 1284 494 28 206|9.5 1282 494 32 206|13.2 1240 492 42 206|14.5 1232 494 48 206|15 1254 500 52 206|15.5 1270 440 86 206|16 1270 420 106 206|18.2 1240 400 130 206',
    '5.4 1350 510 10 202|6 1304 502 20 202|8.5 1306 530 30 202|9.5 1304 528 36 202|13.2 1286 528 54 202|14.5 1282 528 60 202|15 1296 520 62 202|15.5 1300 500 98 202|16 1300 480 116 202|18.2 1290 450 130 202',
  ],
  nose: [
    '18.1 -10 50 129 190|20 10 20 140 190|22 0 10 140 190|24.2 -5 0 147 190',
    '18.1 100 80 95 185|20 120 60 104 185|22 110 40 108 185|24.2 90 40 110 185',
    '18.1 165 105 55 176|20 185 80 58 176|22 205 65 54 176|24.2 205 45 50 176',
    '18.1 215 60 22 176|20 240 62 30 176|22 262 70 32 176|24.2 272 88 34 176',
    '18.1 10 200 87 160|20 30 170 95 160|22 40 150 80 160|24.2 45 150 80 160',
    '18.1 145 220 74 160|20 165 190 80 160|22 160 170 72 160|24.2 150 165 68 160',
    '18.1 215 200 55 158|20 240 190 56 158|22 252 175 48 158|24.2 268 180 42 158',
    '18.1 238 290 55 156|20 262 262 52 156|22 285 255 38 156|24.2 300 215 30 156',
    '18.1 282 385 58 154|20 290 360 54 154|21 292 330 44 154|22 300 310 24 154|23 304 300 1 154',
    '18.1 205 330 57 158|20 215 300 58 158|22 215 230 48 158|24.2 205 190 50 158',
    '18.1 335 465 60 150|20 338 455 54 150|20.5 335 446 34 150|21 335 440 1 150',
    '18.1 400 522 60 146|20 404 520 56 146|21 402 525 44 146|22.4 400 560 14 146|23.4 400 620 1 146',
    '18.1 462 552 54 142|20 464 556 50 142|21 464 566 40 142|22.4 455 606 30 142|24.2 450 640 54 142',
    '18.1 525 572 48 138|20 528 572 44 138|21 528 576 36 138|22.4 515 606 30 138|24.2 512 636 50 138',
    '18.1 60 330 70 156|20 80 310 62 156|22 60 200 50 156|24.2 50 190 40 156',
    // Puffs that stand before the dusty body.
    '18.1 80 335 56 138|20 100 345 50 138|21 128 370 42 138|22 118 405 18 138|22.8 118 410 5 138',
    '18.1 150 385 34 138|20 175 385 34 138|21 200 398 30 138|22 215 410 9 138|22.6 215 410 4 138',
    '18.1 20 370 40 138|20 20 372 34 138|21.4 10 380 12 138|22 5 380 4 138',
    // White steam rolls in along the ground at the end, low and torn.
    '22.4 270 800 60 136|23 268 730 76 136|23.5 266 700 86 136|24.2 264 676 92 136',
    '22.4 150 850 60 136|23 150 800 76 136|23.5 145 760 86 136|24.2 140 735 92 136',
    '22.4 385 850 50 134|23 382 772 64 134|23.5 380 716 74 134|24.2 378 692 80 134',
    '22.4 570 820 30 142|23 562 660 34 142|23.5 556 625 38 142|24.2 552 604 40 142',
    '22.4 900 850 60 146|23 890 770 66 146|23.5 885 700 72 146|24.2 880 676 78 146',
    '22.4 980 850 40 146|23 975 780 46 146|23.5 970 712 52 146|24.2 966 690 58 146',
  ],
  drone: [
    '24 204 56 97 500|25 204 56 104 500|26 204 56 111 500|27 204 56 115 500|30 204 56 122 500|33 204 56 128 500',
    '24 110 -11 102 495|25 110 -11 109 495|26 110 -11 116 495|27 110 -11 121 495|30 110 -11 128 495|33 110 -11 135 495',
    '24 21 -63 114 490|25 21 -63 122 490|26 21 -63 130 490|27 21 -63 135 490|30 21 -63 143 490|33 21 -63 151 490',
    '24 298 89 56 503|25 298 89 60 503|26 298 89 63 503|27 298 89 66 503|30 298 89 70 503|33 298 89 73 503',
    '24 312 174 49 502|25 312 174 52 502|26 312 174 56 502|27 312 174 58 502|30 312 174 61 502|33 312 174 64 502',
    '24 330 251 49 502|25 330 251 52 502|26 330 251 56 502|27 330 251 58 502|30 330 251 61 502|33 330 251 65 502',
    '24 390 321 37 501|25 390 321 39 501|26 390 321 42 501|27 390 321 44 501|30 390 321 46 501|33 390 321 49 501',
    '24 428 301 19 505|25 428 301 21 505|26 428 301 22 505|27 428 301 23 505|30 428 301 24 505|33 428 301 25 505',
    '24 438 370 28 502|25 438 370 30 502|26 438 370 32 502|27 438 370 33 502|30 438 370 35 502|33 438 370 37 502',
    '24 391 394 44 504|25 391 394 47 504|26 391 394 50 504|27 391 394 52 504|30 391 394 55 504|33 391 394 58 504',
    '24 439 444 34 507|25 439 444 36 507|26 439 444 38 507|27 439 444 40 507|30 439 444 42 507|33 439 444 44 507',
    '24 50 117 87 489|25 50 117 93 489|26 50 117 99 489|27 50 117 103 489|30 50 117 109 489|33 50 117 115 489',
    '24 213 154 70 498|25 213 154 75 498|26 213 154 79 498|27 213 154 83 498|30 213 154 87 498|33 213 154 92 498',
    '24 149 254 61 484|25 149 254 66 484|26 149 254 70 484|27 149 254 72 484|30 149 254 77 484|33 149 254 81 484',
    '24 39 280 74 472|25 39 280 79 472|26 39 280 84 472|27 39 280 87 472|30 39 280 92 472|33 39 280 97 472',
    '24 93 379 65 472|25 93 379 70 472|26 93 379 74 472|27 93 379 77 472|30 93 379 81 472|33 93 379 86 472',
    '24 123 451 51 474|25 123 451 55 474|26 123 451 58 474|27 123 451 60 474|30 123 451 64 474|33 123 451 67 474',
    '24 183 397 48 477|25 183 397 51 477|26 183 397 54 477|27 183 397 56 477|30 183 397 59 477|33 183 397 63 477',
    '24 204 480 41 484|25 204 480 43 484|26 204 480 46 484|27 204 480 48 484|30 204 480 51 484|33 204 480 54 484',
    '24 183 551 42 509|25 183 551 45 509|26 183 551 48 509|27 183 551 50 509|30 183 551 53 509|33 183 551 56 509',
    '24 249 532 35 509|25 249 532 38 509|26 249 532 40 509|27 249 532 42 509|30 249 532 44 509|33 249 532 47 509',
    '24 329 541 30 511|25 329 541 32 511|26 329 541 34 511|27 329 541 36 511|30 329 541 38 511|33 329 541 40 511',
    '24 759 651 47 502|25 759 651 51 502|26 759 651 55 502|27 764 646 57 502|30 779 630 61 503|33 779 630 65 503',
    '24 823 680 43 502|25 823 680 48 502|26 823 680 53 502|27 833 673 56 502|30 863 649 60 502|33 863 649 65 502',
    '24 740 720 54 499|25 740 720 58 499|26 740 720 63 499|27 740 720 66 499|30 740 720 70 499|33 740 720 75 499',
    '24 878 710 38 500|25 878 710 42 500|26 878 710 47 500|27 891 707 49 500|30 929 699 53 500|33 929 699 58 500',
  ],
}
// Soft bodies: time, then x, y, radius and distance of both ends, then optical depth per metre.
const gases = {
  // Water, mist and firelit dust of the first shot are drawn by `openview`.
  pad: [],
  nose: [
    {
      hue: [0.6, 0.41, 0.265],
      later: [0.4, 0.355, 0.265],
      weave: [1.05, 0],
      rows: '18.1 520 830 190 165 40 600 200 175 .1|20 460 800 200 165 60 560 200 175 .1|22 400 770 215 165 110 400 215 175 .08|24.2 330 760 210 165 120 350 225 175 .07',
    },
    // Low down it is lit from below.
    {
      hue: [1.35, 0.55, 0.29],
      later: [0.62, 0.52, 0.42],
      weave: [1.3, 0],
      rows: '18.1 520 700 110 138 250 600 120 138 .05|21 500 700 120 138 260 620 120 138 .045|22.4 480 720 120 138 300 650 120 138 .03|24.2 440 740 110 138 280 680 110 138 .03',
    },
    // Dust fills the corner in front of it.
    {
      hue: [0.62, 0.46, 0.34],
      later: [0.4, 0.36, 0.29],
      weave: [1.1, 0],
      rows: '18.1 240 800 170 130 -40 690 170 130 .06|24.2 240 800 170 130 -40 690 170 130 .06',
    },
  ],
  drone: [
    {
      hue: [0.6, 0.41, 0.25],
      weave: [0.75, 0],
      rows: '24 602 643 50 507 344 465 92 501 0.1|27 602 643 52 507 344 465 98 501 0.1|30 602 643 59 507 344 465 106 501 0.1|33 602 643 61 507 344 465 110 501 0.1',
    },
    {
      hue: [0.76, 0.565, 0.37],
      weave: [0.75, 0],
      rows: '24 344 465 92 501 60 107 149 491 0.07|27 344 465 98 501 60 107 153 491 0.07|30 344 465 106 501 60 107 163 491 0.07|33 344 465 110 501 60 107 168 491 0.07',
    },
    // The engines light the smoke round the mount until they clear the tower.
    {
      hue: [4.6, 2.2, 0.8],
      weave: [0.3, -1],
      rows: '24 592 659 71 485 653 656 67 485 0.022|25.2 592 659 71 485 653 656 67 485 0.02|26.6 593 671 65 485 653 668 61 485 0.007|27.4 578 679 40 485 694 698 40 485 0|33 578 679 40 485 694 698 40 485 0',
    },
    // Pale steam between the exhaust and its sunny edge.
    {
      hue: [1.02, 0.92, 0.77],
      weave: [0.9, 0],
      rows: '24 547 634 75 496 298 311 80 495 0.045|27 547 634 79 496 298 311 84 495 0.05|30 500 528 60 497 268 212 94 495 0.05|33 500 518 55 498 258 193 94 491 0.05',
    },
    // Thin smoke left hanging over the dark ground.
    {
      hue: [0.095, 0.105, 0.135],
      weave: [2.6, 1],
      rows: '24 103 534 60 523 329 561 40 519 0.02|27 103 534 70 523 329 561 45 519 0.02|33 103 534 70 523 329 561 60 519 0.012',
    },
    // Mist creeping away from the pad along the ground.
    {
      hue: [0.55, 0.5, 0.46],
      weave: [2.4, 0.5],
      rows: '24 432 800 47 496 1009 754 47 497 0.022|27 401 800 51 496 1019 744 51 497 0.022|33 401 800 61 496 1019 744 61 497 0.018',
    },
  ],
}
for (const all of Object.values(gases)) for (const one of all) one.rows = table(one.rows)
// The dusty body before the tower's camera: a time, then its outline, clockwise from the upper left.
const outline = table(
  [
    '18.1 -60 385 70 392 150 440 225 505 290 560 380 588 460 595 520 598 572 600 572 700 560 800 200 800 -60 800',
    '20 -60 370 60 378 150 415 225 440 285 470 350 520 420 575 510 598 566 604 570 700 560 800 200 800 -60 800',
    '21 -60 215 50 225 140 285 215 320 300 335 345 390 372 455 430 530 492 572 488 700 480 800 200 800 -60 800',
    '22 -60 175 50 185 150 225 230 275 310 330 350 395 382 470 415 560 470 640 480 720 470 800 200 800 -60 800',
    '24.2 -60 190 60 235 150 228 245 238 318 330 335 400 352 475 380 555 420 625 440 700 440 800 200 800 -60 800',
  ].join('|'),
)
// Its colours by place: x, y, width and height, then red, green and blue as the programme shows them.
const dusty = [
  '18.1 40 490 110 110 112 99 86|21 20 400 130 170 112 96 78|24.2 -20 440 110 260 108 100 84',
  '18.1 165 475 110 80 154 125 100|21 190 470 140 110 152 128 103|24.2 190 370 130 190 168 156 136',
  '18.1 290 560 110 80 212 166 132|21 300 545 140 90 194 161 130|24.2 310 500 110 110 192 176 156',
  '18.1 480 610 120 90 250 206 178|21 440 595 120 90 238 206 178|24.2 420 630 120 90 178 168 158',
  '18.1 20 650 140 80 62 58 55|21 50 650 160 90 80 70 60|24.2 60 670 170 80 122 110 96',
].map(table)
const keyed = Object.fromEntries(Object.entries(lobes).map(([id, rows]) => [id, rows.map(table)]))
// Skylight, sunlight, the glow inside folds and the dust, then the light of the engines with its fall-off.
const light = {
  pad: {
    shade: [0.27, 0.275, 0.28],
    key: [2.85, 2.71, 2.36],
    deep: [0.46, 0.35, 0.25],
    stain: [0.94, 0.85, 0.755],
    fire: [0.9, 0.3, 0.07, 0.055],
  },
  nose: {
    shade: [0.24, 0.27, 0.33],
    key: [2.5, 2.45, 2.35],
    deep: [0.37, 0.31, 0.25],
    stain: [0.97, 0.9, 0.79],
    fire: [1.6, 0.5, 0.2, 0.034],
  },
  // Once the flames have left the frame its folds are only grey.
  noseLate: {
    shade: [0.22, 0.24, 0.29],
    key: [2.3, 2.23, 2.12],
    deep: [0.3, 0.27, 0.24],
    stain: [0.95, 0.89, 0.8],
    fire: [0, 0, 0, 0.02],
  },
  drone: {
    shade: [0.13, 0.175, 0.27],
    key: [3.1, 3.0, 2.75],
    deep: [0.17, 0.185, 0.23],
    stain: [0.98, 0.89, 0.74],
    fire: [3.4, 1.35, 0.3, 0.028],
  },
  // From far above, the whole mass glows with scattered light.
  late: {
    shade: [0.2, 0.225, 0.25],
    key: [2.65, 2.54, 2.26],
    deep: [0.6, 0.46, 0.28],
    stain: [0.9, 0.68, 0.4],
    fire: [0, 0, 0, 0.03],
  },
}
// Fills the uniforms of the pass for running time `v`.
export function cloudAt(v, u) {
  const id = v < 18.16 ? 'pad' : v < 24.1 ? 'nose' : 'drone',
    [eye, right, up, ahead, focal] = lenses[id]
  u.veiled.value = +(id === 'nose')
  if (id === 'nose') {
    const at = read(outline, v)
    u.rim.value.forEach((p, i) => p.set(at[2 * i], at[2 * i + 1]))
    dusty.forEach((rows, i) => {
      const k = read(rows, v)
      u.tint.value[i].set(...k.slice(0, 4))
      u.tone.value[i].set(...k.slice(4, 7), 0)
    })
  }
  u.fine.value = id === 'drone' ? 0.48 : 1
  u.dim.value = id === 'drone' ? 0.38 : id === 'pad' ? 0.7 : 0.55
  u.soak.value.set(0.9, 0.62, 0.33, id === 'drone' ? 0.62 : 0)
  u.seam.value = id === 'pad' ? smooth(14.4, 15.4, v) : id === 'drone' ? 0.35 : 0
  u.knob.value = id === 'drone' ? 0.72 - 0.42 * smooth(27, 29.5, v) : 1
  const place = (into, x, y, r, far) => {
    const a = ((x - 640) / focal) * far,
      b = ((360 - y) / focal) * far
    into.set(...eye.map((e, j) => e + right[j] * a + up[j] * b + ahead[j] * far), (r / focal) * far)
  }
  for (let i = 0; i < N; i++) {
    const rows = keyed[id][i]
    if (!rows || v < rows[0][0]) {
      u.lobe.value[i].set(0, 0, 0, 0)
      continue
    }
    place(u.lobe.value[i], ...read(rows, v))
    const full = (rows.at(-1)[3] * rows.at(-1)[4]) / focal
    // A small lobe has smaller heads.
    const small = id === 'pad' ? 1 : Math.max(1, 17 / (full * u.fine.value)) ** 0.7
    u.skin.value[i].set(
      Math.sqrt(full / u.lobe.value[i].w) * small,
      i,
      (v - 16) * 1.6,
      id !== 'nose'
        ? 0
        : i > 14 && i < 18
          ? 0.8 * smooth(21.5, 20.1, v)
          : i > 17 && i < 21
            ? 0.7
            : i > 20
              ? 1
              : 0,
    )
  }
  const aged = id === 'nose' ? smooth(20.6, 23.3, v) : 0
  for (let i = 0; i < M; i++) {
    const one = gases[id][i]
    if (!one || v < one.rows[0][0]) {
      u.hue.value[i].set(0, 0, 0, 0)
      continue
    }
    const k = read(one.rows, v)
    place(u.gas.value[i], ...k.slice(0, 4))
    place(u.ends.value[i], ...k.slice(4, 8))
    // Plain water at first; the engines then warm it and blur its threads.
    const warm = one.early ? smooth(14.4, 15.6, v) : 1,
      now = [...one.hue, ...one.weave].map((n, j) =>
        warm < 1
          ? one.early[j] + (n - one.early[j]) * warm
          : one.later && j < 3
            ? lerp(n, one.later[j], aged)
            : n,
      )
    u.hue.value[i].set(...now.slice(0, 3), k[8])
    u.weave.value[i].set(...now.slice(3))
  }
  const from = light[id],
    then = id === 'nose' ? light.noseLate : light.late,
    late = id === 'drone' ? smooth(27, 29.8, v) : aged
  for (const name of ['shade', 'key', 'deep', 'stain', 'fire'])
    u[name].value.set(...from[name].map((n, j) => n + (then[name][j] - n) * late))
  const lit = id === 'drone' ? smooth(27.4, 25.4, v) : id === 'pad' ? smooth(14.4, 15.4, v) : 1
  for (const c of ['x', 'y', 'z']) u.fire.value[c] *= lit
  if (id === 'pad') {
    // The vent cloud before ignition stands in plain sunlight.
    const warm = smooth(14.4, 15.4, v)
    u.key.value.multiplyScalar(0.56 + 0.44 * warm)
    u.deep.value.lerpVectors(u.shade.value, u.deep.value, warm)
    u.stain.value.addScalar(0.1 * (1 - warm))
    // Most folds are a cool light grey; only the deepest seams keep the dust.
    const cool = 0.55
    for (const [name, grey] of [
      ['deep', [0.44, 0.44, 0.45]],
      ['stain', [0.93, 0.92, 0.91]],
    ])
      grey.forEach((n, j) => u[name].value.setComponent(j, lerp(u[name].value.getComponent(j), n, cool)))
    u.seam.value *= 1 - cool
  }
}
export const cloudUniforms = (vec3, vec4, vec2) => {
  const many = (n, make) => ({ value: Array.from({ length: n }, make) })
  return {
    fine: { value: 1 },
    dim: { value: 0.55 },
    lobe: many(N, vec4),
    skin: many(N, vec4),
    gas: many(M, vec4),
    ends: many(M, vec4),
    hue: many(M, vec4),
    weave: many(M, vec2),
    shade: { value: vec3() },
    key: { value: vec3() },
    deep: { value: vec3() },
    soak: { value: vec4() },
    knob: { value: 1 },
    seam: { value: 0 },
    stain: { value: vec3() },
    fire: { value: vec4() },
    veiled: { value: 0 },
    rim: many(R, vec2),
    tint: many(C, vec4),
    tone: many(C, vec4),
  }
}
// Cold vapour spilling off the booster's tanks, in booster space, sheared inland by the breeze.
export const vapour = `
 uniform float flow;
 const vec2 W=vec2(-.3746,.9272);
 float veil(vec3 p,bool fine){
  if(p.y<-3.||p.y>69.)return 0.;
  float s=dot(p.xz,W),c=dot(p.xz,vec2(W.y,-W.x)),r=length(p.xz);
  float h=p.y;
  float reachTo=mix(4.,27.,smoothstep(68.,26.,h))*smoothstep(-6.,26.,h)+3.;
  vec3 q=vec3(p.x,p.y,p.z);
  q.xz-=W*clock*4.6;q.y+=clock*6.5;
  float n=texture(field,q*.0150+vec3(.2,.6,.1)).r,g=texture(field,q*.041).r;
  // Slow pulses leave gaps where sky shows through.
  float pulse=texture(field,vec3(.4,h*.0085+clock*.035,.7+clock*.008)).r;
  reachTo*=.45+1.1*smoothstep(.30,.68,pulse);
  float x=max(0.,s-1.)/reachTo;
  float lane=(abs(c+.10*s)-3.2)/(1.6+.30*max(0.,s));
  float d=1.05-x*1.05-max(0.,lane)*1.1-smoothstep(1.,-5.,s)*.75+(n-.5)*1.9+(g-.5)*.8;
  if(fine)d+=(texture(field,q*.115).g-.5)*.45;
  d-=smoothstep(4.6,3.9,r)*3.;
  float near=smoothstep(.5,4.,c);
  float cling=smoothstep(mix(6.6,9.5,near),4.4,r)*smoothstep(mix(-.9,-1.5,near),.6,s*.25+n-.42)*mix(.55,.95,near);
  return max(smoothstep(.12,1.15,d)*(1.-.55*x),cling*smoothstep(.36,.60,n*.7+g*.3))*smoothstep(69.,62.,h)*smoothstep(-3.,4.,h);
 }
 void main(){
  vec3 ray;float a,b;
  if(!span(ray,a,b))discard;
  float ds=(b-a)/STEPS;
  vec3 p=origin+ray*(a+ds*dither());
  vec3 sum=vec3(0.);float tr=1.;float mu=dot(ray,sunLocal);
  for(int i=0;i<int(STEPS);i++){
   float d=veil(p,true)*flow;
   if(d>.004){
    float occ=veil(p+sunLocal*1.8,false)*2.2+veil(p+sunLocal*5.,false)*4.;
    vec3 lum=vec3(1.10,1.02,.95)*(exp(-occ*.34)*.72+exp(-occ*.07)*.28)*(.74+.16*hg(mu,.4))+vec3(.16,.165,.18);
    float alpha=1.-exp(-d*ds*.34);
    sum+=tr*lum*alpha;tr*=1.-alpha;
    if(tr<.02)break;
   }
   p+=ray*ds;
  }
  gl_FragColor=vec4(sum,1.-tr);
 }`
