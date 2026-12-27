import { exposure, develop } from './hullview'
import { table } from './broadcast'
import { read } from './shots'

// The steam round the caught booster from the drone, 418.65 to 432.22: masses painted one behind the
// other in the picture's own 1280 by 720, so that each can be as thin or as torn as it was. The booster
// stands among them as a ghost. Colours are given as the programme shows them.
const FROM = 418.65
// A mass: softness of its edge inward, how far it frays, the size of its knobs (pixels), how strongly
// light models it; how much of its billows show inside its rim, and how far its lee side fades out,
// and whether there are holes in it; its shaded and its lit colour; density over time; its billows as time, x, y, radius.
const masses = [
  {
    // Firm cool heaps far off at the right, which thin away.
    form: [15, 18, 52, 0.9],
    inner: 0.55,
    haze: 1.5,
    shade: [84, 93, 96],
    light: [184, 190, 190],
    thick: '418.6 1|422 1|425 .6|427 .2|430 0',
    billows: [
      '418.6 950 420 56|422 985 402 58|425 1012 408 52|427 1010 420 60|432.4 1020 400 60',
      '418.6 1010 480 66|422 1050 440 50|425 1050 452 48|427 1040 480 60|432.4 1040 480 60',
      '418.6 1090 500 60|422 1105 486 58|425 1066 500 60|427 1050 540 60|432.4 1050 540 60',
      '418.6 1160 530 54|422 1182 502 52|425 1040 560 60|427 1040 580 60|432.4 1040 580 60',
      '418.6 1130 610 90|422 1130 590 96|425 1020 640 90|427 1010 640 80|432.4 1010 640 80',
      '418.6 1110 760 120|422 1110 750 120|425 1010 760 120|427 1000 750 110|432.4 1000 750 110',
      '418.6 1010 590 110|422 1020 570 110|425 960 590 110|427 960 600 100|432.4 960 600 100',
    ],
  },
  {
    // The veil over the left half: the land and the horizon show through it.
    form: [92, 54, 130, 0.6],
    inner: 0.2,
    shade: [146, 147, 140],
    light: [184, 186, 180],
    thick: '418.6 1|422 .98|425 .95|427 .88|430 .8|432.4 .74',
    billows: [
      '418.6 480 400 50|422 456 345 48|425 456 278 48|427 456 262 52|430 462 236 58|432.4 462 214 64',
      '418.6 560 400 80|422 530 420 100|425 540 340 90|427 545 300 100|430 548 230 88|432.4 556 206 96',
      '418.6 530 500 110|422 500 480 90|425 488 404 88|427 508 382 78|430 540 350 74|432.4 546 338 78',
      '418.6 560 600 140|422 520 600 130|425 420 610 168|427 410 610 172|430 408 600 158|432.4 412 590 160',
      '418.6 640 460 120|422 620 440 130|425 600 440 140|427 590 430 140|430 590 400 140|432.4 596 390 150',
      '418.6 660 640 170|422 640 640 170|425 620 640 170|427 620 630 170|430 620 610 160|432.4 620 610 160',
    ],
  },
  {
    // The column that climbs out of the picture.
    form: [34, 27, 92, 0.85],
    inner: 0.22,
    haze: 1.6,
    shade: [133, 131, 124],
    light: [193, 191, 184],
    thick: '418.6 1|432.4 1',
    billows: [
      '418.6 610 262 74|422 640 215 80|425 718 120 62|427 758 74 66|430 800 26 80|432.4 826 -28 94',
      '418.6 640 330 90|422 650 290 88|425 696 214 80|427 736 200 86|430 742 158 92|432.4 752 126 102',
      '418.6 760 292 62|422 795 248 64|425 880 215 80|427 938 176 70|430 988 140 78|432.4 1006 106 84',
      '418.6 740 300 60|422 745 260 66|425 790 180 60|427 838 150 66|430 875 110 84|432.4 892 70 96',
      '418.6 800 380 70|422 840 350 70|425 880 300 70|427 885 240 80|430 920 215 80|432.4 940 190 90',
      '418.6 940 760 150|422 940 750 150|425 940 740 150|427 920 730 140|430 890 710 126|432.4 890 700 126',
      '418.6 840 350 66|422 880 310 64|425 950 262 56|427 976 280 84|430 1010 246 78|432.4 1024 218 84',
      '418.6 720 430 140|422 730 400 140|425 770 350 140|427 784 330 134|430 778 280 134|432.4 784 256 142',
      '418.6 760 580 190|422 760 560 190|425 790 520 200|427 830 500 170|430 850 420 160|432.4 858 410 166',
      '418.6 890 520 120|422 930 500 118|425 1010 450 88|427 990 440 96|430 980 372 94|432.4 988 352 100',
      '418.6 920 630 120|422 940 620 112|425 960 610 126|427 950 600 100|430 916 540 92|432.4 918 528 98',
      '418.6 600 590 150|422 600 580 146|425 680 600 124|427 750 610 100|430 760 610 90|432.4 764 610 92',
    ],
  },
  {
    // Lumps that lean over the hollow (painted after it), sunlit from behind.
    form: [58, 26, 84, 0.7],
    inner: 0.3,
    shade: [124, 122, 115],
    light: [168, 165, 157],
    thick: '424 0|425.5 .4|427 .8|430 .75|432.4 .7',
    billows: [
      '418.6 780 830 40|424 780 700 40|425 780 640 44|427 722 500 34|430 706 420 34|432.4 700 384 36',
      '418.6 740 860 40|424 740 740 40|425 740 670 40|427 704 570 34|430 720 500 36|432.4 716 470 40',
      '418.6 860 830 40|424 850 700 40|425 845 640 40|427 716 640 40|430 734 590 40|432.4 730 566 44',
    ],
  },
  {
    // A slate-blue hollow in its shadow, with torn edges.
    form: [66, 42, 92, 0.75],
    inner: 0.35,
    shade: [52, 63, 71],
    light: [108, 114, 117],
    thick: '424 0|425 .1|425.7 .6|427 .94|432.4 .96',
    billows: [
      '418.6 790 860 50|424 790 740 50|425 790 680 50|427 800 560 52|430 772 378 34|432.4 768 344 38',
      '418.6 860 860 50|424 860 740 50|425 850 690 44|427 866 462 46|430 846 350 40|432.4 846 312 44',
      '418.6 780 900 80|424 780 800 80|425 780 730 70|427 780 640 70|430 824 470 70|432.4 826 446 76',
      '418.6 860 900 80|424 860 800 80|425 860 740 60|427 880 640 60|430 876 480 62|432.4 884 456 68',
      '418.6 820 900 80|424 820 840 80|425 820 780 80|427 840 690 90|430 874 590 96|432.4 880 580 104',
      '418.6 850 940 90|424 850 880 90|425 850 830 90|427 840 770 100|430 850 710 110|432.4 850 700 116',
      '418.6 780 900 60|424 780 840 60|425 780 780 60|427 776 700 70|430 834 620 76|432.4 838 604 82',
    ],
  },
  {
    // Small bright shreds in front of the veil.
    form: [18, 12, 40, 0.8],
    inner: 0.5,
    shade: [154, 154, 148],
    light: [192, 190, 183],
    thick: '424 0|427 .55|430 .8|432.4 .7',
    billows: [
      '418.6 590 470 16|427 590 428 24|430 532 424 34|432.4 514 416 36',
      '418.6 620 470 14|427 616 438 18|430 566 430 22|432.4 550 424 25',
      '418.6 610 520 16|427 606 500 26|430 520 474 9|432.4 500 470 9',
    ],
  },
  {
    // A low bank that comes up at the left.
    form: [26, 21, 56, 0.85],
    inner: 0.35,
    shade: [147, 148, 142],
    light: [188, 190, 185],
    thick: '418.6 .6|422 .7|425 .8|430 .92|432.4 .92',
    billows: [
      '418.6 190 760 50|422 190 730 50|425 250 640 52|427 292 596 38|430 350 556 44|432.4 366 536 50',
      '418.6 140 780 60|422 140 750 60|425 200 660 60|427 230 620 54|430 296 600 50|432.4 306 590 56',
      '418.6 260 800 60|422 260 770 60|425 300 690 60|427 350 660 60|430 404 624 50|432.4 416 610 56',
      '418.6 340 900 90|422 340 880 90|425 360 800 90|427 380 760 90|430 420 730 100|432.4 430 720 110',
      '418.6 200 860 90|422 200 830 90|425 240 740 90|427 270 700 90|430 330 680 96|432.4 340 670 104',
    ],
  },
  {
    // The near column at the left edge, ragged and lit through.
    form: [26, 19, 46, 0.9],
    inner: 0.5,
    holes: 1,
    shade: [140, 145, 145],
    light: [216, 219, 216],
    thick: '418.6 .97|425 .95|430 .9|432.4 .88',
    billows: [
      '418.6 70 440 34|422 72 398 38|425 50 284 26|427 50 200 24|430 52 56 20|432.4 56 -10 24',
      '418.6 58 480 48|422 60 440 50|425 56 330 36|427 60 256 38|430 66 118 42|432.4 70 60 46',
      '418.6 78 530 60|422 80 490 62|425 58 392 48|427 58 330 40|430 74 198 36|432.4 78 140 40',
      '418.6 90 590 70|422 92 550 72|425 80 460 58|427 62 404 50|430 78 282 34|432.4 82 230 38',
      '418.6 70 670 96|422 70 630 98|425 92 550 70|427 84 490 62|430 90 372 52|432.4 96 326 56',
      '418.6 62 460 40|422 66 420 44|425 54 305 32|427 56 230 32|430 60 94 32|432.4 66 28 36',
      '418.6 70 510 56|422 72 466 58|425 57 360 42|427 59 296 38|430 74 170 40|432.4 78 106 44',
      '418.6 84 560 66|422 86 520 68|425 70 426 54|427 60 368 46|430 78 242 34|432.4 82 184 38',
      '418.6 90 640 80|422 86 600 80|425 88 510 66|427 72 450 58|430 84 328 42|432.4 88 280 46',
      '418.6 20 700 90|422 20 650 90|425 20 530 60|427 14 470 56|430 16 400 60|432.4 16 366 64',
      '418.6 20 800 90|422 20 760 90|425 20 640 80|427 14 580 76|430 14 510 66|432.4 14 480 70',
      '418.6 150 800 70|422 150 780 70|425 130 660 66|427 130 590 60|430 156 450 44|432.4 162 410 48',
      '418.6 170 860 90|422 170 840 90|425 150 740 90|427 160 690 90|430 170 580 72|432.4 176 546 76',
      '418.6 90 900 120|422 90 860 120|425 90 780 120|427 90 740 120|430 100 690 120|432.4 100 660 120',
      '418.6 90 760 120|422 90 720 118|425 86 650 104|427 100 600 100|430 104 540 92|432.4 108 506 98',
    ],
  },
  {
    // The thin haze that the column sheds over the land behind it, down the wind.
    form: [120, 40, 150, 0.5],
    inner: 0.1,
    shade: [96, 107, 112],
    light: [138, 142, 141],
    thick: '421 0|425 .45|427 .6|432.4 .62',
    billows: [
      '418.6 960 380 60|422 970 360 70|425 1010 300 74|427 1020 280 80|430 1050 240 84|432.4 1062 214 90',
      '418.6 980 440 60|422 990 430 70|425 1050 420 74|427 1060 410 84|430 1064 370 84|432.4 1070 350 90',
      '418.6 980 540 60|422 990 540 70|425 1040 540 76|427 1036 540 80|430 1010 520 80|432.4 1010 510 84',
    ],
  },
]
// Broad tones laid into a mass: the mass, then time, x, y, half width, half height, colour, strength.
const tones = [
  // The side turned from the light.
  [
    2,
    '418.6 800 470 180 200 110 115 114 .8|422 830 470 180 200 107 112 111 .85|425 960 440 170 190 104 109 107 .9|427 1010 460 130 190 106 111 109 .9|430 985 400 130 150 99 105 104 .95|432.4 1000 390 140 150 97 103 104 .95',
  ],
  [
    2,
    '418.6 700 340 110 90 160 155 145 .6|422 690 320 110 80 156 152 143 .7|425 730 390 90 120 164 161 151 .6|427 790 340 110 90 165 163 156 .5|430 690 310 70 110 172 167 157 .75|432.4 690 290 70 120 170 165 155 .75',
  ],
  [
    2,
    '418.6 600 240 80 80 196 197 191 .7|422 620 205 90 80 197 198 192 .75|425 700 150 90 120 184 185 180 .6|427 740 170 110 120 187 188 182 .7|430 750 80 100 100 186 187 182 .7|432.4 770 40 110 110 184 187 183 .7',
  ],
  [
    2,
    '418.6 830 300 80 70 134 134 128 .7|422 865 310 80 70 128 130 126 .75|425 925 235 90 80 143 143 138 .8|427 945 260 80 110 128 131 128 .8|430 940 160 120 100 137 138 133 .85|432.4 960 120 130 110 136 137 132 .85',
  ],
  [
    2,
    '418.6 850 630 230 60 98 101 99 .6|425 850 640 260 60 106 108 105 .6|427 960 580 120 110 104 109 107 .6|432.4 960 540 110 110 104 111 110 .7',
  ],
  [
    0,
    '418.6 1100 620 220 110 72 76 76 .9|425 1090 580 200 120 72 76 75 .9|432.4 1090 580 200 120 72 76 75 .9',
  ],
  [
    4,
    '424 890 700 90 120 56 67 76 .6|427 880 640 90 80 56 67 76 .6|430 880 540 120 100 52 64 73 .9|432.4 886 516 120 110 52 64 73 .9',
  ],
  // Low down it all greys over.
  [
    1,
    '418.6 600 620 260 80 150 148 140 .5|425 560 610 240 80 145 146 140 .65|430 550 620 220 90 140 141 135 .75|432.4 550 620 220 90 140 141 135 .75',
  ],
  [
    7,
    '418.6 40 620 60 80 138 143 141 .5|422 60 500 60 80 140 143 140 .7|425 50 400 40 90 148 151 148 .55|427 24 450 48 100 126 133 134 .8|430 22 460 58 130 96 107 113 .97|432.4 22 430 60 135 94 105 111 .97',
  ],
]
// The booster: how plainly it shows, its foot, and how far up it is lost.
const ghost = table('424.5 0 556 470|427 .5 563 410|429 .85 569 398|430 1 573 392|432.4 1 578 380')
const N = masses.reduce((n, m) => n + m.billows.length, 0)
for (const m of masses) {
  m.billows = m.billows.map(table)
  m.thick = table(m.thick)
}
for (const t of tones) t[1] = table(t[1])
const float = (x) => x.toFixed(3),
  vec = (a) => `vec${a.length}(${a.map(float).join()})`
let first = 0
const layers = masses.map((m, i) => {
  const from = first
  first += m.billows.length
  return `mass(p,${i},${from},${first},${vec(m.form)},${float(m.inner)},${float(m.haze || 0)},${float(m.holes || 0)},${vec(m.shade)},${vec(m.light)},o);`
})
export const catchPaint = `
varying vec2 uv0;
uniform vec3 lobe[${N}];uniform float thick[${masses.length}],now;
uniform vec4 spot[${tones.length}],tint[${tones.length}];uniform vec3 ghost;
${develop}
float knob(vec3 q){float v=texture(puffs,q).r;return .67-sqrt(max(0.,1.-v*v));}
const mat3 lie=mat3(.36,.48,-.8,-.8,.6,0.,.48,.64,.6);
float grain(vec3 q){return texture(field,q).r-.48;}
// Billows a to b run together: pixels inside their outline.
float body(vec2 p,int a,int b){
 float m=-1e3;
 for(int i=a;i<b;i++){
  float r=lobe[i].z,d=r-distance(p,lobe[i].xy),w=r*.75,k=clamp(.5+.5*(d-m)/w,0.,1.);
  m=mix(m,d,k)+w*.5*k*(1.-k);
 }
 return m;
}
void mass(vec2 p,int n,int a,int b,vec4 f,float inner,float haze,float holes,vec3 shade,vec3 light,inout vec4 o){
 if(thick[n]<.01)return;
 float m=body(p,a,b);
 if(m<-f.y*1.9-f.x*.42*(1.+haze))return;
 // On the side away from the light the steam thins into haze rather than ending.
 float step=f.z*.6,left=body(p-vec2(step,0.),a,b),above=body(p-vec2(0.,step),a,b);
 vec2 slope=clamp(vec2(m-left,m-above)/step,-1.,1.);
 float lee=smoothstep(.1,.9,-slope.x),soft=f.x*(1.+haze*lee);
 // Cut aslant through the packed balls, so that no row of them shows.
 vec3 s=lie*vec3((p-lobe[a+1].xy)/f.z,float(n)*3.7+now*.03);
 float big=knob(s*.21),mid=knob(s.yzx*.52+.3),small=knob(s.zxy*1.13+.7);
 float strand=grain(s*.055+.2),fine=grain(s*.17+.6);
 float d=m+soft*.42+f.y*.35+(big*.75+mid*.50+small*.26+strand*1.4+fine*.8)*f.y;
 if(d<=0.)return;
 float in2=d/soft;
 float cover=smoothstep(0.,1.,in2);
 // Where it is thin it hangs in shreds.
 cover*=mix(smoothstep(-.24,.20,strand*.6+fine*.7+(in2-.30)*.45),1.,smoothstep(.5,1.7,in2));
 cover*=1.-holes*.42*smoothstep(.05,.17,grain(s*.12+vec3(.3,.8,.1))+fine*.35)*smoothstep(4.5,1.5,in2);
 // The light comes from behind, high on the left. Billows show at the rim; further in all is broad and soft.
 float rim=exp(-in2*1.1)*(1.-.7*lee),relief=mix(inner,1.,rim);
 vec3 l=s+lie*vec3(-.21,-.36,.10);
 float rise=(big-knob(l*.21))*.62+(mid-knob(l.yzx*.52+.3))*.34+(small-knob(l.zxy*1.13+.7))*.12;
 float open=dot(slope,vec2(.50,.86)),swell=grain(s*.036+.7);
 float lit=.52+(rise*relief+open*.32+swell*.75+(big*.16+mid*.08)*relief)*f.w;
 lit+=.36*rim*f.w*smoothstep(-.5,.6,open);
 vec3 c=mix(shade,light,clamp(lit,0.,1.1));
 vec2 ragged=p+vec2(strand,swell)*f.z*1.6;
 ${tones
   .map(
     ([n], i) =>
       `if(n==${n}){vec2 e=(ragged-spot[${i}].xy)/spot[${i}].zw;c=mix(c,tint[${i}].rgb*(1.+(lit-.55)*.36*f.w),tint[${i}].a*exp(-dot(e,e)*.9));}`,
   )
   .join('\n ')}
 cover*=thick[n];
 o=vec4(c*cover+o.rgb*(1.-cover),cover+o.a*(1.-cover));
}
// The booster hangs in the steam, grey on grey, crisp only at its foot.
void booster(vec2 p,inout vec4 o){
 float foot=ghost.y;
 vec2 q=vec2((p.x-646.8)/20.2,p.y-foot);
 float flare=1.-.05*smoothstep(-34.,-24.,q.y)+.07*smoothstep(-20.,-8.,q.y)-.10*smoothstep(-5.,2.,q.y);
 float x=q.x/flare,side=smoothstep(1.03,.95,abs(x)),end=smoothstep(1.,-1.,q.y-3.*sqrt(max(0.,1.-x*x)));
 float top=smoothstep(0.,52.,p.y-ghost.z+grain(vec3(p*.006,now*.03))*70.);
 float a=side*end*top*ghost.x;
 if(a<.004)return;
 vec3 c=vec3(131.,133.,128.);
 c*=1.+.05*smoothstep(-.6,-1.,x)-.055*exp(-pow((x-.42)/.20,2.))+.03*exp(-pow((x-.02)/.12,2.));
 c*=1.-.10*smoothstep(-70.,-6.,q.y)-.10*smoothstep(-9.,1.,q.y)+.05*exp(-pow((q.y+25.)/2.,2.));
 c*=1.+grain(vec3(p*vec2(.02,.004),1.3))*.12;
 a*=.93;
 o=vec4(c*a+o.rgb*(1.-a),a+o.a*(1.-a));
}
void main(){
 vec2 p=vec2((uv0.x-.5)*size.x/size.y*720.+640.,(1.-uv0.y)*720.);
 vec4 o=vec4(0.);
 // The tower's head, before the steam closes over it.
 float head=smoothstep(423.6,422.2,now);
 ${layers[8]}
 ${layers[0]}
 ${layers[1]}
 booster(p,o);
 ${layers[2]}
 if(head>0.){
  vec2 q=p-vec2(757.,226.);
  o=mix(o,vec4(74.,77.,78.,1.),head*.55*exp(-dot(q*vec2(.10,.24),q*vec2(.10,.24))));
 }
 ${[4, 3, 5, 6, 7].map((n) => layers[n]).join('\n ')}
 if(o.a<.003)discard;
 gl_FragColor=vec4(develop(min(o.rgb/o.a,vec3(250.))/255.,uv0)*o.a,o.a);
}`
export function paintUniforms(vec3, vec4, puffs) {
  const shared = exposure(),
    many = (n, make) => ({ value: Array.from({ length: n }, make) })
  const u = {
    ...shared,
    puffs,
    lobe: many(N, vec3),
    thick: many(masses.length, () => 0),
    spot: many(tones.length, vec4),
    tint: many(tones.length, vec4),
    ghost: { value: vec3() },
    now: { value: 0 },
  }
  return Object.defineProperty(u, 'set', {
    value(s) {
      shared.set(s)
      const v = Math.max(s.v, FROM)
      let i = 0
      masses.forEach((m, n) => {
        u.thick.value[n] = read(m.thick, v)[0]
        for (const b of m.billows) u.lobe.value[i++].fromArray(read(b, v))
      })
      tones.forEach(([, rows], n) => {
        const k = read(rows, v)
        u.spot.value[n].fromArray(k)
        u.tint.value[n].fromArray(k, 4)
      })
      u.ghost.value.fromArray(read(ghost, v))
      u.now.value = v
    },
  })
}
