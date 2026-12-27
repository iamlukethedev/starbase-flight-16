import { exposure, develop } from './hullview'
import { table } from './broadcast'
import { read } from './shots'
import { packed } from './padcloud'
import { gasAt } from './catchcloud'

// The steam of the booster's catch as the perch and the drone saw it, against the sun: a few soft
// masses in warm grey, dusty veils that dissolve into the land, and firmer blue-grey heaps beside
// them. Every mass is followed through the picture, and colours are given as the programme shows them.
const N = 30,
  M = 5
export const catchMist = `
varying vec2 uv0;
uniform float steps,clockC,rise,dusk,airy;
uniform vec3 wind,sunny;
// Lobe: centre and radius. Skin: scale, seed and rise of its knobs, and their height.
// Feel: depth of the edge, extinction per metre, dust in it, brightness.
uniform vec4 lobe[${N}],skin[${N}],feel[${N}],gas[${M}],ends[${M}],hue[${M}];
${develop}
int near[${N}];int found;
${packed}
${gasAt(M)}
float shape(vec3 p,int lod,out vec4 k,out vec4 h){
 float a=-1e3,b=-1e3;int ia=0,ib=0;
 for(int n=0;n<found;n++){
  int i=near[n];
  float e=lobe[i].w-length(p-lobe[i].xyz);
  if(e>a){b=a;ib=ia;a=e;ia=i;}else if(e>b){b=e;ib=i;}
 }
 h=vec4(0.);k=feel[ia];
 float reach0=10.+k.x*.5;
 if(a<-reach0-4.)return a;
 a+=min(a,0.)*.8;b+=min(b,0.)*.8;
 a+=knobs(p,ia,a,feel[ia].x>9.?min(lod,1):lod,h)*skin[ia].w;
 if(b>-reach0-14.){
  vec4 g;b+=knobs(p,ib,b,feel[ib].x>9.?min(lod,1):lod,g)*skin[ib].w;
  // Soft masses run into each other; firm ones meet in a crease.
  float w=1.5+.55*(k.x+feel[ib].x),u=clamp(.5+.5*(b-a)/w,0.,1.);
  a=mix(a,b,u)+w*u*(1.-u);h=mix(h,g,u);k=mix(k,feel[ib],u);
 }
 return a;
}
vec3 slope(vec3 p,float e,int lod){
 vec4 y,z;vec2 k=vec2(1.,-1.)*e;
 return -normalize(k.xyy*shape(p+k.xyy,lod,y,z)+k.yyx*shape(p+k.yyx,lod,y,z)+k.yxy*shape(p+k.yxy,lod,y,z)+k.xxx*shape(p+k.xxx,lod,y,z)+1e-5);
}
vec3 lightOn(vec3 p,vec3 ray,vec4 k,vec4 h){
 vec4 y,z;
 float soft=smoothstep(4.,16.,k.x);
 vec3 n=slope(p,mix(1.6,5.,soft),soft>.5?1:2);
 vec3 broad=vec3(0.);
 for(int m=0;m<found;m++){int i=near[m];vec3 o=p-lobe[i].xyz;float e=lobe[i].w-length(o);broad+=o/lobe[i].w*exp(e*.07)*smoothstep(-12.,0.,e);}
 broad=normalize(broad+1e-4);
 // The sun stands behind the steam: rims and thin places glow, the side we see is in shade.
 float thick=0.;
 for(int i=0;i<4;i++){float s=5.*pow(2.2,float(i));thick+=clamp(shape(p+sunny*s,i>1?0:1,y,z),0.,s)*(i==3?.7:1.);}
 float glow=exp(-thick*mix(.085,.050,soft)),deepGlow=exp(-thick*.018);
 glow*=clamp(1.+2.*k.w,0.,1.);
 float face=clamp(dot(n,sunny)*.55+dot(broad,sunny)*.45+.12,0.,1.);
 float up=clamp(.5+n.y*.28+broad.y*.30,0.,1.);
 float crease=mix(smoothstep(-.34,.10,h.x)*mix(.75,1.,smoothstep(-.3,.12,h.y)),1.,soft*.72);
 float cloudy=texture(field,(p-wind*clockC)*.0050+.37).r*.65+texture(field,(p-wind*clockC)*.0125+.11).r*.35-.48;
 float dust=clamp(k.z+cloudy*1.5*k.z,0.,1.);
 vec3 deep=mix(vec3(70.,79.,83.),vec3(92.,91.,86.),dust),shade=mix(vec3(132.,140.,143.),vec3(152.,149.,141.),dust),
  pale=mix(vec3(196.,199.,196.),vec3(198.,194.,183.),dust);
 float l=up*.36+crease*.22+deepGlow*1.1-.54+cloudy*.8*soft;
 // What faces the lens is turned from the sun.
 float away=smoothstep(-.35,.95,-dot(broad,sunny)*.6-dot(n,sunny)*.4);
 l+=airy-dusk*away;glow*=1.-.8*away*min(1.,dusk*2.);
 l*=mix(1.,.55+.45*smoothstep(-20.,70.,p.y),.8);
 vec3 c=mix(deep,shade,smoothstep(-.42,.66,l+k.w));
 c=mix(c,pale,clamp(smoothstep(.45,1.15,l+k.w)*.75+glow*(.30+.70*face)*.85,0.,1.));
 c=mix(c,vec3(236.,235.,228.),clamp(glow*face*1.5-.42,0.,1.)*mix(.9,.45,soft));
 return develop(clamp(c,0.,250.)/255.,uv0);
}
void main(){
 vec3 delta=reach(uv0),ray=normalize(delta);
 float far=length(delta),t0=1e9,t1=0.,grain=dither();
 if(ray.y<0.)far=min(far,(.1-eye.y)/ray.y);
 found=0;
 for(int i=0;i<${N};i++){
  if(lobe[i].w<1.)continue;
  vec3 o=eye-lobe[i].xyz;float R=lobe[i].w+13.*skin[i].w+3.;
  float b=dot(o,ray),q=b*b-dot(o,o)+R*R;
  if(q<0.||-b+sqrt(q)<0.)continue;
  q=sqrt(q);if(-b-q>far)continue;
  t0=min(t0,-b-q);t1=max(t1,-b+q);near[found++]=i;
 }
 t0=max(0.,t0);t1=min(t1,far);
 vec3 sum=vec3(0.),lum=vec3(0.);
 float tr=1.,t=t0+grain*2.,last=0.,hit=0.,litAt=-99.;
 bool inside=false;
 for(int i=0;i<120;i++){
  if(float(i)>=steps||tr<.03||t>t1||found==0)break;
  vec3 p=eye+ray*t;vec4 k,h;
  float d=shape(p,2,k,h);
  if(d<=0.){inside=false;last=max(-d*.62,mix(.8,4.,smoothstep(4.,20.,k.x)));if(d<-14.)last=max(last,-d-12.);t+=last;continue;}
  if(!inside){
   if(k.x<9.&&tr>.3){
    float back=last;vec4 y,z;
    for(int j=0;j<4;j++){back*=.5;if(shape(p-ray*back,2,y,z)>0.){t-=back;p-=ray*back;}}
    d=shape(p,2,k,h);
   }else if(last>0.&&litAt<0.){t+=grain*1.5;}
   inside=true;litAt=-99.;
  }
  float ds=mix(1.3,9.,smoothstep(3.,26.,k.x));
  if(tr>.1&&t-litAt>14.){
   // Light reaches here past masses this ray never meets.
   litAt=litAt<0.&&k.x>9.?t-grain*12.:t;int count=found,hold[${N}];
   for(int j=0;j<${N};j++)hold[j]=near[j];
   found=0;
   for(int j=0;j<${N};j++)if(lobe[j].w>1.&&lobe[j].w-length(p-lobe[j].xyz)>-46.)near[found++]=j;
   lum=lightOn(p,ray,k,h);
   found=count;for(int j=0;j<${N};j++)near[j]=hold[j];
  }
  float dens=clamp(d/k.x,0.,1.);dens*=mix(1.,dens*(1.6-.6*dens),smoothstep(6.,18.,k.x));
  // Slow tatters in what is thin.
  float tatter=smoothstep(8.,22.,k.x);
  if(tatter>0.)dens*=mix(1.,smoothstep(.30,.62,texture(field,(p-wind*clockC)*.0072+.5).r*.7+texture(field,(p-wind*clockC)*.021).r*.3)*1.5,tatter*(1.-smoothstep(.0,.9,d/k.x*.6)));
  float al=1.-exp(-dens*ds*k.y);
  sum+=lum*(al*tr);hit+=t*al*tr;tr*=1.-al;
  last=ds;t+=ds;
 }
 hit=tr>.97?far:mix(hit/(1.-tr),far,smoothstep(.5,.97,tr));
 if(tr<.03){sum/=max(1e-3,1.-tr);tr=0.;}
 t0=1e9;t1=0.;
 for(int i=0;i<${M};i++){
  if(hue[i].w<=0.)continue;
  vec3 c=(gas[i].xyz+ends[i].xyz)*.5,o=eye-c;
  float R=length(ends[i].xyz-c)+max(gas[i].w,ends[i].w)*1.3;
  float b=dot(o,ray),q=b*b-dot(o,o)+R*R;
  if(q<0.||-b+sqrt(q)<0.)continue;
  q=sqrt(q);t0=min(t0,-b-q);t1=max(t1,-b+q);
 }
 t0=max(0.,t0);t1=min(t1,tr<=0.?min(far,hit+12.):far);
 if(t0<t1){
  float ds=max(9.,(t1-t0)/14.),front=1.,back=1.;
  vec3 a=vec3(0.),b=vec3(0.),c;
  t=t0+ds*grain;
  for(int i=0;i<16;i++){
   if(t>t1||front<.03)break;
   float tau=gasAt(eye+ray*t,c)*ds,share=clamp((hit-t)/24.+.5,0.,1.);
   c=develop(clamp(c,0.,.98),uv0);
   float al=1.-exp(-tau*share),am=1.-exp(-tau*(1.-share));
   a+=c*(al*front);front*=1.-al;b+=c*(am*back);back*=1.-am;
   t+=ds;
  }
  sum=a+front*(sum+tr*b);tr*=front*back;
 }
 if(tr>.998)discard;
 gl_FragColor=vec4(sum,1.-tr);
}`
// Where the lens stood and how it was turned: the perch as it tilts and climbs, then the drone.
const perch = table(
  '402.5 -225.69 93.04 -239.58 -.6852 0 .7283 -.0737 .9949 -.0692 .7246 .1011 .6817|404 -225.69 92.16 -239.58 -.7192 0 .6948 -.0455 .9979 -.0471 .6933 .0655 .7177|406 -225.69 84.78 -239.58 -.7216 0 .6924 -.0433 .998 -.045 .691 .0625 .7202|408 -225.69 82.97 -239.58 -.7417 0 .6708 -.0359 .9986 -.0397 .6698 .0536 .7406|409 -225.69 84.07 -239.58 -.7393 0 .6734 -.0336 .9988 -.0369 .6725 .0499 .7384|411 -225.69 87.41 -239.58 -.7275 0 .6861 -.026 .9993 -.0276 .6857 .0379 .7269|415 -225.69 104.13 -239.58 -.7045 0 .7097 .0076 .9999 .0076 .7097 -.0107 .7044|418 -225.69 119.42 -239.58 -.7042 0 .71 .0331 .9989 .0328 .7092 -.0466 .7034|418.7 -225.69 124.4 -239.58 -.7045 0 .7097 .0428 .9982 .0424 .7084 -.0603 .7033',
)
const drone = table(
  '418.6 -11.04 137 -313.48 -.9986 0 -.0526 -.0063 .9928 .1193 -.0523 -.1195 .9915|422 -11.04 141.05 -313.48 -.9986 .0001 -.0527 -.0066 .992 .1264 -.0523 -.1265 .9906|425 -11.04 143.83 -313.48 -.999 .0001 -.0457 -.0059 .9916 .1294 -.0454 -.1295 .9905|427 -11.04 145.21 -313.48 -1 0 -.0016 -.0003 .9912 .1322 -.0016 -.1322 .9912|430 -11.04 147.22 -313.48 -.9978 -.0001 .0664 .0088 .9911 .1327 .0659 -.133 .9889|432.4 -11.04 150.6 -313.48 -.9964 0 .0846 .0113 .9911 .1329 .0838 -.1333 .9875',
)
// Edge (m), extinction, dust, brightness, height of the knobs, their scale.
const HEAP = [3.5, 0.5, 0.05, 0, 0.9, 0.9],
  PALE = [4, 0.45, 0.3, 0.12, 0.9, 0.85],
  FIRM = [6, 0.36, 0.25, 0, 0.9, 0.75],
  SOFT = [13, 0.17, 0.8, 0.2, 0.85, 0.58],
  BODY = [16, 0.2, 0.75, 0.08, 0.75, 0.5],
  GREY = [12, 0.24, 0.42, -0.05, 0.85, 0.55],
  VEIL = [28, 0.04, 0.8, 0.2, 0.7, 0.5],
  DARK = [12, 0.2, 0.35, -0.6, 1.1, 0.6],
  THIN = [22, 0.075, 0.6, 0.14, 0.75, 0.5],
  TORN = [5, 0.34, 0.1, 0.22, 1.15, 0.8],
  FOLD = [12, 0.24, 0.75, -0.04, 1.3, 0.74],
  FLANK = [24, 0.05, 0.6, -0.5, 1.1, 0.55]
// A mass: its character, then time, x, y and radius in the 1280 by 720 picture, metres from the lens.
export const views = [
  {
    lens: perch,
    lobes: [
      [
        FIRM,
        '402.6 610 700 26 312|404 560 630 56 308|406 575 548 78 304|408 540 478 80 300|409 562 458 80 300|415 556 366 84 296|418.7 490 344 90 292',
        SOFT,
      ],
      [
        FIRM,
        '402.6 640 720 24 318|404 632 610 50 316|406 640 590 58 308|408 596 534 88 298|409 606 530 90 296|415 690 390 84 288|418.7 664 362 92 284',
        BODY,
      ],
      [
        SOFT,
        '402.6 540 720 30 306|404 470 650 62 304|406 500 620 86 298|408 480 560 98 292|409 500 560 114 292|415 480 480 130 288|418.7 510 460 140 284',
        SOFT,
      ],
      [
        SOFT,
        '402.6 470 740 30 306|404 400 680 60 304|406 400 588 84 298|408 390 502 80 296|409 380 500 88 294|415 440 420 90 290|418.7 440 410 100 286',
        SOFT,
      ],
      [
        BODY,
        '403 380 760 40 304|404 330 710 50 304|406 320 640 74 298|408 320 570 92 294|409 310 570 98 292|415 420 590 140 282|418.7 430 580 150 278',
      ],
      [
        BODY,
        '403 620 800 60 296|404 600 740 90 294|406 600 700 110 286|408 580 650 130 280|409 580 640 136 278|415 660 510 138 272|418.7 672 506 134 268',
        FOLD,
      ],
      [
        FIRM,
        '403 720 740 40 300|404 750 660 44 300|406 706 612 58 298|408 738 588 62 292|409 730 580 68 290|415 800 424 62 290|418.7 780 432 68 278',
        FOLD,
      ],
      [
        FIRM,
        '403 820 720 40 312|404 846 622 46 312|406 780 640 56 304|408 800 604 52 298|409 800 610 56 296|415 806 520 72 278|418.7 790 556 92 270',
        FOLD,
      ],
      [
        PALE,
        '402.7 940 690 36 320|404 956 588 58 320|406 960 540 70 318|408 958 500 64 316|409 950 494 64 316|415 1022 454 74 312|418.7 988 452 74 312',
        HEAP,
      ],
      [
        PALE,
        '402.9 1000 700 34 316|404 1008 622 52 316|406 1012 590 62 314|408 1014 540 58 312|409 1010 534 60 312|415 1004 526 90 306|418.7 1096 466 64 308',
        HEAP,
      ],
      [
        PALE,
        '403 900 700 30 316|404 904 624 46 316|406 896 616 54 312|408 888 540 46 310|409 890 546 50 310|415 930 530 60 304|418.7 1040 540 100 300',
        HEAP,
      ],
      [
        HEAP,
        '404 960 690 84 308|406 960 660 84 306|408 950 610 90 302|409 950 606 92 300|415 1060 620 100 292|418.7 1070 640 100 288',
      ],
      [
        PALE,
        '404 1070 700 50 306|406 1140 640 50 304|408 1120 596 50 304|409 1116 590 54 302|415 1150 494 68 304|418.7 1214 554 78 294',
      ],
      [
        PALE,
        '404 1140 750 40 300|406 1220 680 52 298|408 1196 600 56 298|409 1200 604 58 296|415 1244 556 72 292|418.7 1290 570 84 286',
        SOFT,
      ],
      [
        SOFT,
        '404 850 720 76 300|406 850 720 80 290|408 830 680 90 286|409 840 670 92 284|415 860 640 90 268|418.7 860 640 96 262',
        PALE,
      ],
      [
        PALE,
        '404 1000 770 70 296|406 1060 740 80 290|408 1060 680 84 286|409 1070 670 86 284|415 964 640 62 266|418.7 962 640 66 260',
      ],
      // Dust to the left, with the land showing through.
      [
        VEIL,
        '403 290 780 50 306|404 280 720 60 306|406 210 660 90 300|408 230 580 110 296|409 210 580 120 294|415 270 560 130 286|418.7 290 560 140 282',
      ],
      [
        VEIL,
        '404 170 780 50 306|406 120 720 80 300|408 130 640 90 296|409 110 640 100 294|415 160 620 110 286|418.7 180 640 130 282',
      ],
      // The bank underneath, wider than the picture.
      [
        BODY,
        '404 470 770 90 290|406 420 780 110 276|408 420 720 130 268|409 420 710 136 266|415 400 690 150 256|418.7 400 700 160 254',
      ],
      [
        BODY,
        '404 740 780 90 290|406 740 800 110 272|408 720 750 120 264|409 720 740 124 262|415 660 690 150 254|418.7 610 680 170 252',
      ],
      [
        SOFT,
        '404 1160 800 70 286|406 1220 800 100 272|408 1200 740 110 268|409 1200 730 112 266|415 1160 690 110 262|418.7 1150 700 110 262',
      ],
      // Later a second bank closes in from the left.
      [PALE, '408 60 780 30 276|409 60 740 40 276|411 80 650 56 274|415 94 562 60 270|418.7 44 536 64 268'],
      [
        PALE,
        '408 -20 800 30 270|409 -10 760 40 270|411 10 680 60 268|415 20 620 70 264|418.7 -10 590 80 262',
      ],
      [
        PALE,
        '408 190 800 40 270|409 190 780 46 270|411 200 700 56 268|415 220 616 56 262|418.7 130 620 62 260',
        SOFT,
      ],
      [
        SOFT,
        '408 120 860 60 262|409 120 820 70 262|411 130 760 90 260|415 160 690 100 254|418.7 200 700 110 252',
      ],
    ],
    gases: [
      [
        [0.6, 0.585, 0.545],
        '403 420 720 40 290 300 720 40 290 .0|404.5 400 660 60 285 240 690 50 285 .02|406 380 600 80 285 180 650 70 285 .03|409 360 520 110 282 130 600 90 285 .03|415 380 460 120 285 190 580 110 285 .028|418.7 380 430 110 285 180 560 110 285 .028',
      ],
      [
        [0.6, 0.595, 0.56],
        '402.6 660 720 30 335 860 720 30 335 .0|404.5 660 640 42 335 860 630 40 335 .03|406 660 610 50 335 860 590 40 335 .03|409 680 570 50 335 860 560 36 335 .03|415 840 440 40 330 890 440 40 330 .02|418.7 850 440 44 330 890 440 40 330 .02',
      ],
    ],
    wind: [1.7, 0, -1.6],
    sunny: [0.6, 0.42, 0.68],
    dusk: 0.56,
    airy: 0.02,
  },
  {
    lens: drone,
    lobes: [
      [
        SOFT,
        '418.6 610 268 84 300|422 636 224 88 300|425 712 130 88 300|427 742 98 90 300|432.4 830 30 100 300',
      ],
      [
        SOFT,
        '418.6 750 290 72 298|422 784 258 74 298|425 716 240 112 298|427 744 210 116 298|432.4 830 150 124 298',
      ],
      [
        SOFT,
        '418.6 836 345 76 292|422 862 314 84 292|425 900 268 92 292|427 922 236 92 292|432.4 1010 200 96 292',
      ],
      [
        GREY,
        '418.6 700 400 140 294|422 716 380 146 294|425 800 370 156 292|427 820 350 160 292|432.4 900 320 170 292',
        BODY,
      ],
      [
        BODY,
        '418.6 580 400 126 292|422 584 380 130 292|425 630 370 136 292|427 640 370 138 292|432.4 700 350 148 292',
      ],
      [
        THIN,
        '418.6 540 540 150 280|422 550 520 154 280|425 540 520 170 280|427 540 510 172 280|432.4 600 520 180 280',
      ],
      [
        GREY,
        '418.6 820 520 160 280|422 830 500 166 280|425 850 500 170 280|427 860 500 170 280|432.4 920 500 180 280',
        BODY,
      ],
      [
        BODY,
        '418.6 690 580 120 274|422 690 570 130 274|425 690 570 140 274|427 690 560 140 274|432.4 740 560 150 274',
      ],
      // Puffs that ride out over the water on the left.
      [
        SOFT,
        '418.6 470 350 36 304|422 452 336 46 304|425 454 266 58 304|427 458 244 62 304|432.4 480 190 70 304',
      ],
      [
        SOFT,
        '418.6 510 370 60 300|422 530 330 70 300|425 480 346 88 300|427 474 334 94 300|432.4 500 300 106 300',
      ],
      [
        VEIL,
        '418.6 440 470 90 290|422 440 460 100 290|425 400 500 120 290|427 370 480 130 290|432.4 360 460 150 290',
      ],
      [
        THIN,
        '418.6 600 680 170 268|422 600 670 180 268|425 520 680 200 268|427 520 680 200 268|432.4 540 680 210 268',
      ],
      [
        GREY,
        '418.6 860 680 170 268|422 870 670 170 268|425 880 670 180 268|427 880 680 180 268|432.4 920 680 190 268',
        BODY,
      ],
      [
        SOFT,
        '418.6 560 360 60 296|422 574 300 80 296|423.5 600 272 82 296|425 620 280 92 296|427 636 280 100 296|432.4 680 270 116 296',
      ],
      // Firmer heaps on the right, farther off.
      [
        HEAP,
        '418.6 950 440 72 318|422 974 424 82 318|425 1000 392 80 312|427 986 366 78 306|432.4 1060 346 78 304',
        THIN,
      ],
      [
        HEAP,
        '418.6 1040 480 66 316|422 1060 470 70 316|425 1030 470 84 310|427 1010 450 86 304|432.4 1080 440 90 300',
        THIN,
      ],
      [
        PALE,
        '418.6 1100 520 66 310|422 1118 500 72 310|425 1050 560 86 304|427 1044 560 96 300|432.4 1100 560 100 296',
        FLANK,
      ],
      [
        SOFT,
        '418.6 1170 580 66 306|422 1190 560 70 306|425 1080 640 86 300|427 1070 650 100 296|432.4 1120 660 104 292',
        FLANK,
      ],
      [
        GREY,
        '418.6 1010 600 110 296|422 1030 590 120 296|425 970 600 124 292|427 940 590 118 288|432.4 980 600 118 288',
        BODY,
      ],
      // A dark roll surges up in front.
      [
        DARK,
        '418.6 810 800 40 240|422 810 790 50 240|425 830 710 86 240|427 836 510 96 240|432.4 880 480 108 240',
      ],
      [
        DARK,
        '418.6 760 810 40 238|422 760 800 50 238|425 770 750 76 238|427 774 600 86 238|432.4 800 590 96 238',
      ],
      [
        DARK,
        '418.6 860 830 60 236|422 860 820 70 236|425 870 790 100 236|427 860 660 126 236|432.4 910 650 140 236',
      ],
      // The column at the left edge.
      [TORN, '418.6 70 440 36 252|422 78 400 44 252|425 52 280 40 252|427 50 218 41 252|432.4 68 90 50 252'],
      [TORN, '418.6 40 490 60 250|422 50 460 68 250|425 36 356 52 250|427 62 286 49 250|432.4 78 176 58 250'],
      [TORN, '418.6 90 570 76 246|422 96 550 84 246|425 84 446 60 246|427 48 372 60 246|432.4 60 280 72 246'],
      [
        PALE,
        '418.6 30 660 100 242|422 40 650 110 242|425 56 570 88 242|427 76 476 74 242|432.4 90 400 84 242',
        TORN,
      ],
      [
        SOFT,
        '418.6 80 780 100 238|422 80 770 110 238|425 100 680 110 238|427 80 620 120 238|432.4 100 580 130 238',
      ],
    ],
    gases: [
      [
        [0.52, 0.56, 0.6],
        '418.6 940 190 110 340 1160 260 150 340 .009|422 960 200 120 340 1180 260 160 340 .010|427 1000 240 110 340 1200 300 150 340 .007|432.4 1060 240 110 340 1240 300 150 340 .006',
      ],
      [
        [0.42, 0.43, 0.43],
        '418.6 1060 560 110 300 1200 620 110 300 .010|422 1060 560 110 300 1200 620 110 300 .010|427 1020 480 100 300 1140 600 110 300 .012|432.4 1060 480 100 300 1180 600 110 300 .012',
      ],
      [
        [0.64, 0.63, 0.59],
        '418.6 420 520 90 280 280 660 90 270 .010|422 420 520 90 280 280 660 90 270 .010|427 360 480 100 280 260 640 100 270 .014|432.4 360 480 100 280 260 640 100 270 .014',
      ],
    ],
    wind: [-0.9, 0, 0.3],
    sunny: [0.6, 0.42, 0.68],
    dusk: 0.36,
    airy: 0.12,
  },
]
const FOCAL = 1000
// From the picture to the world, through the lens of that moment.
function place(lens, [v, x, y, r, far]) {
  const l = read(lens, v),
    a = ((x - 640) / FOCAL) * far,
    b = ((360 - y) / FOCAL) * far
  return [v, ...[0, 1, 2].map((j) => l[j] + l[j + 3] * a + l[j + 6] * b + l[j + 9] * far), (r / FOCAL) * far]
}
for (const view of views) {
  view.lobes = view.lobes.map(([from, text, to = from]) => ({
    from,
    to,
    rows: table(text).map((row) => place(view.lens, row)),
  }))
  view.gases = view.gases.map(([hue, text]) => ({
    hue,
    rows: table(text).map((row) => [
      ...place(view.lens, row.slice(0, 5)),
      ...place(view.lens, [row[0], ...row.slice(5, 9)]).slice(1),
      row[9],
    ]),
  }))
  if (view.lobes.length > N || view.gases.length > M) throw new Error('too much steam')
}
const mix = (a, b, u) => a + (b - a) * u,
  ease = (a, b, v) => {
    const u = Math.min(1, Math.max(0, (v - a) / (b - a)))
    return u * u * (3 - 2 * u)
  }
export function mistUniforms(vec3, vec4, more) {
  const shared = exposure(),
    many = (n) => ({ value: Array.from({ length: n }, vec4) })
  const u = {
    ...shared,
    ...more,
    lobe: many(N),
    skin: many(N),
    feel: many(N),
    gas: many(M),
    ends: many(M),
    hue: many(M),
    wind: { value: vec3() },
    sunny: { value: vec3() },
    dusk: { value: 0 },
    airy: { value: 0 },
    clockC: { value: 0 },
    rise: { value: 1 },
  }
  // Fills them for the running time of `s`.
  return Object.defineProperty(u, 'set', {
    value(s) {
      shared.set(s)
      const v = s.v,
        second = v >= 418.65,
        view = views[+second],
        turned = second ? ease(421, 426, v) : ease(409, 416, v)
      for (let i = 0; i < N; i++) {
        const one = view.lobes[i],
          begin = one?.rows[0][0] ?? 1e9
        if (v < begin - 0.8) {
          u.lobe.value[i].set(0, 0, 0, 0)
          continue
        }
        const [x, y, z, r] = read(one.rows, v),
          k = one.from.map((n, j) => mix(n, one.to[j], turned)),
          grown = ease(begin - 0.8, begin + 0.5, v)
        u.lobe.value[i].set(x, y, z, r * (second ? 1 : grown))
        // A small mass cannot carry great knobs.
        const small = Math.min(1, (r * grown) / 13)
        u.skin.value[i].set(k[5] / Math.max(0.6, small), i * 1.37 + (second ? 40 : 0), (v - 400) * 1.5, k[4])
        u.feel.value[i].set(k[0], k[1], k[2], k[3])
      }
      for (let i = 0; i < M; i++) {
        const one = view.gases[i]
        if (!one || v < one.rows[0][0]) {
          u.hue.value[i].set(0, 0, 0, 0)
          continue
        }
        const k = read(one.rows, v)
        u.gas.value[i].set(...k.slice(0, 4))
        u.ends.value[i].set(...k.slice(4, 8))
        u.hue.value[i].set(...one.hue, k[8])
      }
      u.wind.value.fromArray(view.wind)
      u.sunny.value.fromArray(view.sunny).normalize()
      u.dusk.value = view.dusk
      u.airy.value = view.airy
      u.clockC.value = v - 400
      u.rise.value = second ? 1.2 : 2.6
    },
  })
}
