import * as T from 'three'
import { table } from './broadcast'
import { read, passing } from './shots'
// The launch cloud below the hull camera, and the curtain of frost that hides the tanks as
// the stack climbs past the tower. Both cameras are fixed to what they watch, so the shapes
// are keyed where they were measured in the 1280 by 720 picture.
// Per puff: tint, then time x y radius opacity.
const CREAM = [0.66, 0.57, 0.41],
  WHITE = [0.98, 0.99, 1.0],
  TAN = [0.42, 0.3, 0.185],
  AMBER = [0.13, 0.068, 0.014],
  BLUE = [0.6, 0.7, 0.86]
const puffs = [
  [BLUE, '43.3 505 92 40 1|45 575 128 22 1|47 620 190 6 1|48 640 220 2 0|66 640 220 2 0'],
  [WHITE, '43.3 612 130 82 1|45 640 185 60 1|47 657 246 38 1|50 676 302 15 1|52 690 330 4 0|66 690 330 4 0'],
  [
    CREAM,
    '43.3 690 262 74 1|45 712 290 66 1|47 738 325 58 1|50 742 330 50 1|55 752 262 48 1|62 706 312 32 1|66 706 312 30 1',
  ],
  [
    CREAM,
    '43.3 796 290 66 1|47 800 305 56 1|50 790 300 48 1|55 760 235 40 1|62 712 290 26 1|66 712 290 26 1',
  ],
  [
    CREAM,
    '43.3 926 384 122 1|47 915 318 104 1|50 872 268 76 1|55 798 262 54 1|62 733 322 44 1|66 728 322 40 1',
  ],
  [
    WHITE,
    '43.3 1040 590 146 1|45 1085 545 134 1|47 1072 455 118 1|50 1022 300 94 1|55 853 200 60 1|62 724 262 48 1|66 720 266 44 1',
  ],
  [
    WHITE,
    '43.3 930 600 90 1|47 1000 440 84 1|50 965 318 60 1|55 820 222 40 1|62 738 285 30 1|66 734 285 28 1',
  ],
  [TAN, '43.3 828 556 76 1|47 890 478 66 1|50 916 382 54 1|55 842 296 46 1|62 772 332 36 1|66 768 332 34 1'],
  [
    AMBER,
    '43.3 822 416 96 1|47 826 396 98 1|50 822 366 80 1|55 806 330 66 1|62 768 366 28 1|66 766 366 26 1',
  ],
  [
    WHITE,
    '43.3 738 520 52 1|47 822 492 46 1|50 868 420 32 1|51.5 880 390 16 0|52 690 488 20 0|53 690 488 34 1|55 692 486 42 1|58 730 486 44 1|62 773 482 42 1|66 776 480 40 1',
  ],
]
// Smooth gradient noise. The 8-bit volume shows its steps when it is stretched this far.
export const smoothNoise = `vec3 hash(vec3 p){
 uvec3 q=uvec3(ivec3(p)+4096)*uvec3(1597334673u,3812015801u,2798796415u);
 uint n=q.x^q.y^q.z;
 return vec3(n*uvec3(1597334673u,3812015801u,2798796415u)>>9)*(2./8388608.)-1.;
}
float grad(vec3 p){
 vec3 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.);
 #define G(o) dot(hash(i+o),f-o)
 return mix(mix(mix(G(vec3(0.)),G(vec3(1,0,0)),u.x),mix(G(vec3(0,1,0)),G(vec3(1,1,0)),u.x),u.y),
  mix(mix(G(vec3(0,0,1)),G(vec3(1,0,1)),u.x),mix(G(vec3(0,1,1)),G(vec3(1,1,1)),u.x),u.y),u.z);
}
`
const N = puffs.length
const keyed = puffs.map(([, t]) => table(t))
// Fire at the skirt: x, y, half width, half height, power; then how white the core burns.
const blaze = table(
  '43.3 772 420 44 60 .12 .5|47 775 418 48 58 .2 .5|50 792 408 62 56 .75 .5|55 776 388 58 62 1 .6|62 782 404 46 58 1 .8|65 780 404 44 56 1 .8|92 768 422 66 70 .55 0|100 768 420 74 80 .6 0|108 776 428 60 66 .5 0|118 806 462 24 24 .8 0|130 808 468 22 22 .9 0|145 812 474 20 20 .7 0|158 814 478 18 18 0 0|162 806 440 26 26 0 0',
)
const ice = table(
  '43.3 .30 .47 .85 .95|50 .40 .56 .86 .95|54 .85 .92 1.02 .95|58 1.3 1.3 1.28 .96|66 1.35 1.35 1.32 .96|92 1.35 1.35 1.34 .96|162 1.3 1.32 1.34 .9',
)

export function column(scene, field) {
  const u = {
    field: { value: field },
    size: { value: new T.Vector2(1, 1) },
    now: { value: 0 },
    glint: { value: 0 },
    mode: { value: 0 },
    puff: { value: Array.from({ length: N }, () => new T.Vector4()) },
    tint: { value: puffs.map(([c]) => new T.Vector3(...c)) },
    fire: { value: new T.Vector4() },
    core: { value: new T.Vector2() },
    rime: { value: new T.Vector4() },
    // Curtain: frost line in the picture, thickness, fire, metres climbed.
    curtain: { value: new T.Vector4() },
  }
  const o = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: u,
      glslVersion: T.GLSL3,
      transparent: true,
      depthWrite: false,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      // In front of the ground, behind the vehicle that carries the camera.
      vertexShader: `uniform int mode;
void main(){
 vec4 c=projectionMatrix*vec4(0.,0.,-420.,1.);
 gl_Position=vec4(position.xy,mode==1?c.z/c.w:0.,1.);
}`,
      fragmentShader: `precision highp sampler3D;
uniform sampler3D field;uniform vec2 size,core;uniform float now,glint;uniform int mode;
uniform vec4 puff[${N}],fire,rime,curtain;uniform vec3 tint[${N}];out vec4 color;
${smoothNoise}// Rounded lobes with narrow creases, the way hot steam folds. Mean about one half.
float billow(vec2 p,float z){
 float s=0.,a=.5;vec3 q=vec3(p,z);
 for(int i=0;i<5;i++){
  s+=a*min(1.,sqrt(grad(q)*grad(q)+.0012)*2.6);
  q=vec3(mat2(1.62,1.21,-1.21,1.62)*q.xy+7.3,q.z*1.6+3.1);a*=.50;
 }
 return s;
}
float lump(vec2 p,float z){
 float s=0.,a=.5;vec3 q=vec3(p*96.,z*9.);
 for(int i=0;i<4;i++){s+=a*grad(q);q=vec3(mat2(1.6,1.2,-1.2,1.6)*q.xy+7.3,q.z+3.1);a*=.5;}
 return .5+s*.8;
}
void lay(inout vec4 o,vec3 c,float a){a=clamp(a,0.,1.);o=vec4(c*a+o.rgb*(1.-a),a+o.a*(1.-a));}
// Height of the whole column at a pixel: every puff swells out of one continuous mass.
float mass(vec2 p,float n,out float lead){
 float h=-2.;lead=0.;
 for(int i=0;i<${N};i++){
  vec4 b=puff[i];
  if(b.w<.01||b.z<3.)continue;
  vec2 q=(p-b.xy)/(b.z*.88);
  float d=(1.-dot(q,q)*.86)*mix(.72,1.,b.z/120.);
  float k=clamp(.5+.5*(d-h)/.16,0.,1.);
  h=mix(h,d,k)+.04*k*(1.-k);
 }
 return h+n;
}
// Packed round lobes: each cell holds one swelling ball, the nearest one wins.
float balls(vec2 p,float seed){
 vec2 i=floor(p),f=p-i;float m=0.;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
  vec2 o=vec2(x,y);vec3 h=hash(vec3(i+o,seed));
  vec2 q=f-o-.5-.36*h.xy-.05*sin(now*.9+h.yz*6.);
  float b=sqrt(max(0.,1.-dot(q,q)/(.74+.34*h.z)));
  float k=clamp(.5+.5*(b-m)/.10,0.,1.);m=mix(m,b,k)+.05*k*(1.-k);
 }
 return m;
}
float swirl(vec2 w){
 // Curling displacement stops the lobes from looking stamped; small ones ride on large ones.
 vec2 c=vec2(grad(vec3(w*.8,now*.10)),grad(vec3(w*.8+19.,now*.10)));
 w+=c*.5;
 float a=balls(w*.95,1.),b=balls(w*2.0+a*.35,2.),d=balls(w*4.3+b*.4,3.),e=balls(w*9.+d*.4,4.);
 return .55*a+.30*b+.12*d+.02*e;
}
void clouds(vec2 p,inout vec4 o){
 float unit=max(26.,puff[5].z)*.62;
 vec2 w=(p-puff[5].xy)/unit;
 float lead;
 float n=swirl(w),amp=1.75;
 float h=mass(p,(n-.74)*amp,lead);
 if(h<-.35)return;
 float e=unit*.06;
 float hx=mass(p+vec2(e,0.),(swirl(w+vec2(.06,0.))-.74)*amp,lead)-h,hy=mass(p+vec2(0.,e),(swirl(w+vec2(0.,.06))-.74)*amp,lead)-h;
 // Thin steam at the rim lets the ground through.
 float a=smoothstep(-.16,.50,h);a*=a*(3.-2.*a);
 vec3 tone=vec3(0.);float sum=.0001,dark=0.;
 for(int i=0;i<${N};i++){
  vec4 b=puff[i];
  if(b.w<.01||b.z<3.)continue;
  vec2 q=(p-b.xy)/b.z+(n-.74)*.6;
  float k=exp(-dot(q,q)*3.4)*b.w;
  tone+=tint[i]*k;sum+=k;
  if(i==${puffs.findIndex(([c]) => c === AMBER)})dark=k;
 }
 tone/=sum;dark=smoothstep(.08,.50,dark/sum);tone=mix(tone,vec3(.115,.06,.014),dark*.8);
 vec3 nor=normalize(vec3(-hx,-hy,mode==1?.13:.13));
 float lit=dot(nor,normalize(vec3(-.30,-.66,.62)))*.5+.5;
 lit=smoothstep(.22,.98,lit)*(.55+.62*smoothstep(-.05,.95,h));
 float crease=smoothstep(.52,.92,n);lit*=.22+.80*crease;
 // Light soaks through thin edges and leaves the folds a warm grey.
 vec3 c=tone*(vec3(.27,.25,.26)*(.55+.45*crease)+vec3(1.42,1.40,1.34)*lit);
 c+=tone*vec3(.22,.24,.28)*(1.-smoothstep(.0,.5,h));
 c*=mix(1.,.70,dark);
 lay(o,c,a*mix(1.,.86,dark));
}
// Signed inside distance of a clockwise quad.
float quad(vec2 p,vec2 a,vec2 b,vec2 c,vec2 d){
 vec2 e;float m=1e4;
 e=normalize(b-a);m=min(m,dot(p-a,vec2(-e.y,e.x)));
 e=normalize(c-b);m=min(m,dot(p-b,vec2(-e.y,e.x)));
 e=normalize(d-c);m=min(m,dot(p-c,vec2(-e.y,e.x)));
 e=normalize(a-d);m=min(m,dot(p-d,vec2(-e.y,e.x)));
 return m;
}
void main(){
 vec2 p=vec2((gl_FragCoord.x-size.x*.5)*720./size.y+640.,gl_FragCoord.y/size.y*720.);p.y=720.-p.y;
 vec4 o=vec4(0.);
 if(mode==1){
  clouds(p,o);
  if(fire.z>1.){
   vec2 q=(p-fire.xy)/fire.zw;
   float n=billow(p*.028+vec2(-now*3.,0.),now*1.4)+.08;
   float r=length(q);
   if(now>112.){
    // Thin air: a short string of condensed puffs with the flame behind the last one.
    float a=0.,lit=0.;
    for(int i=0;i<4;i++){
     float u=float(i)/3.;
     vec2 c=mix(vec2(784.,440.),fire.xy,u)+vec2(0.,1.5*sin(now*9.+u*7.));
     float r=mix(7.,13.,u)*(1.+.12*sin(now*13.+u*11.));
     vec2 k=p-c;
     float d=1.-length(k)/r+(billow(p*.075+vec2(-now*2.,now),now*.8)-.42)*.9;
     float f=smoothstep(.0,.30,d);
     lit=mix(lit,clamp(.55-k.y/r*.55+k.x/r*.1,0.,1.),f);a=max(a,f);
    }
    lay(o,mix(vec3(.40,.52,.80),vec3(1.15,1.18,1.2),lit),a*core.x);
    vec2 k=(p-fire.xy-vec2(1.,3.))/vec2(11.,10.);
    float hot=exp(-dot(k,k));
    lay(o,mix(vec3(.95,.62,.08),vec3(1.5,1.3,.62),hot),smoothstep(.25,.75,hot)*core.x);
   }else if(core.y>.01){
    float d=1.-r*1.05+(n-.5)*1.1;
    float f=smoothstep(-.10,.80,d);
    lay(o,mix(vec3(.55,.17,.02),vec3(1.35,.40,.05),f),f*core.x*.92);
    vec2 k=(p-vec2(760.,424.))/vec2(23.,33.);
    float q2=dot(k,k);
    o.rgb+=vec3(2.6,.62,.36)*exp(-q2*.75)*.62+vec3(3.4,2.9,2.7)*exp(-q2*1.25);
    o.a=max(o.a,exp(-q2*.9));
   }else{
    // High up the plume thins to a lilac glow.
    float g=exp(-r*r*1.7)*core.x*(.85+.3*n);
    lay(o,vec3(1.0,.74,1.0),g*.75);
    vec2 k=(p-vec2(752.,424.))/vec2(20.,24.);
    o.rgb+=vec3(2.2,1.9,2.1)*exp(-dot(k,k))*core.x;
   }
  }
 }else if(mode==2){
  // Frost on the tanks behind the payload bay, seen from the same camera.
  vec2 a=vec2(556.,196.),b=vec2(726.,378.),c=vec2(712.,403.),d=vec2(600.,356.);
  float top=dot(p-a,normalize(vec2(-(b-a).y,(b-a).x)));
  float low=-dot(p-d,normalize(vec2(-(c-d).y,(c-d).x)));
  float side=p.x-(570.+(p.y-196.)*.275)-3.*step(.5,fract(p.y*.105));
  float n=lump(vec2(p.x*.00022-now*.04,p.y*.0008),.4);
  float m=smoothstep(-1.5,2.5,top+(n-.5)*7.)*smoothstep(-1.,1.5,low)*smoothstep(-.7,.7,side)*smoothstep(1.,-1.,dot(p-vec2(719.,390.),vec2(.87,.49))-1.);
  float s=lump(vec2(p.x*.00012,p.y*.0007),.7);
  // A bare hoop crosses the frost, and the sheet turns grey as it rolls under.
  float hoop=smoothstep(2.6,.8,abs(p.x-(650.+(p.y-290.)*.36+.0011*(p.y-290.)*(p.y-388.)*-1.)))*step(284.,p.y);
  float under=smoothstep(22.,0.,low);
  o=vec4(rime.rgb*(.80+.34*s+.10*(n-.5))*(1.-.62*hoop)*(1.-.30*under),1.)*m*rime.a;
  // Beyond it the booster shrinks to a short stack of bright hoops, with one grid fin edge-on.
  if(p.x>690.&&p.x<790.&&p.y>350.&&p.y<490.){
   vec3 day=rime.rgb*rime.a;
   vec2 q=p-vec2(714.,398.);
   float along=dot(q,vec2(.86,.51)),across=dot(q,vec2(-.51,.86));
   float girth=mix(31.,17.,clamp(along/46.,0.,1.));
   float body=smoothstep(girth+.8,girth-.8,abs(across-2.))*smoothstep(-2.,0.,along+across*across*.004)*smoothstep(46.,44.,along+across*across*.012);
   float at=along+across*across*.010;
   float gap=smoothstep(1.7,.6,abs(at-6.))+smoothstep(2.4,1.,abs(at-19.))+smoothstep(2.,.8,abs(at-32.));
   float grain=billow(vec2(across*.30,at*.10),2.);
   vec3 metal=day*mix(.96,.16,smoothstep(-.5,.85,across/girth))*(.62+.62*grain);
   metal=mix(metal,vec3(.035,.04,.05),clamp(gap,0.,1.)*.88);
   lay(o,metal,body);
   // Shadowed joint and fittings between the ship and the ring.
   float joint=quad(p,vec2(700.,404.),vec2(716.,394.),vec2(722.,436.),vec2(700.,434.));
   lay(o,vec3(.014,.015,.018),smoothstep(-1.,1.,joint));
   float fin=quad(p,vec2(706.,428.),vec2(776.,462.),vec2(770.,471.),vec2(704.,441.));
   vec2 g=vec2(dot(p,vec2(.90,.436)),dot(p,vec2(-.436,.90)));
   float cells=max(smoothstep(.45,.85,abs(fract((g.x+g.y*.8)/5.2)-.5)*2.),smoothstep(.45,.85,abs(fract((g.x-g.y*.8)/5.2)-.5)*2.));
   lay(o,mix(vec3(.018,.02,.024),day*.30,cells*.7),smoothstep(-.6,.6,fin)*(.55+.45*cells));
  }
  // The far edge of the hull catches light on its fittings, one short dash after another.
  {
   vec2 s=vec2(272.,618.),t=vec2(706.,462.),u=normalize(t-s);float x=dot(p-s,u),y=dot(p-s,vec2(-u.y,u.x));
   float reach=length(t-s),wide=mix(8.,3.5,clamp(x/reach,0.,1.));
   y+=2.5*(lump(vec2(x*.00012,.3),.2)-.5)-6.*sin(3.14159*clamp(x/reach,0.,1.));
   float on=smoothstep(0.,6.,x)*smoothstep(reach,reach-6.,x)*smoothstep(-wide-1.,-wide+1.,y)*smoothstep(wide*.6,wide*.6-1.5,y);
   float bits=lump(vec2(x*.0016,y*.0025),.6),teeth=step(.45,fract(x*.06+bits*2.6));
   lay(o,rime.rgb*(.06+.42*smoothstep(.45,.75,bits)+.10*teeth*step(y,0.)),on*.85);
  }
  // One sheet of bare steel among the tiles throws the sun back.
  if(p.x<300.&&p.y>500.&&p.y<630.){
   vec2 k=vec2(p.x-160.,p.y-556.-(p.x-190.)*.20);
   float g=smoothstep(-1.,9.,quad(p,vec2(122.,526.),vec2(212.,552.),vec2(250.,602.),vec2(114.,600.)));
   float fold=billow(vec2(p.x*.011+p.y*.012,p.y*.05-p.x*.012),3.);
   float hot=smoothstep(.25,1.0,fold*.8+.55*exp(-dot(k/vec2(46.,30.),k/vec2(46.,30.))));
   // The gap filler between tiles stays bright across the reflection.
   o.rgb+=g*glint*(vec3(.055,.065,.085)+vec3(1.15,1.13,1.10)*hot*hot*g);o.a=max(o.a,g*g*glint*hot*.9);
  }
 }else if(mode==4){
  // A cloud bank inland, lying along the limb.
  vec2 q=p-fire.xy;q=vec2(q.x*core.x+q.y*core.y,-q.x*core.y+q.y*core.x);
  float n=billow(p*vec2(.020,.011),1.),fine=billow(p*.05,2.);
  float d=1.-length(q/fire.zw)+(n-.45)*.55+(fine-.45)*.22;
  float m=smoothstep(.02,.40,d)*.86;
  o=vec4(mix(vec3(.24,.42,.78),vec3(.62,.74,.92),smoothstep(.1,.8,d)),1.)*m;
 }else{
  // Nothing of it reaches the sides of the picture.
  if(p.x<340.||p.x>1060.)discard;
  // The curtain rides up with the stack and shears back at its edges.
  float y=p.y/720.,climb=curtain.w,thick=curtain.y;
  float left=mix(484.,528.,y)-thick*mix(16.,4.,y),right=mix(846.,742.,y)+thick*mix(56.,46.,y);
  // Before the vapour thickens the ice still sits on the hull itself.
  float hullL=486.+p.y*.063,hullR=803.-p.y*.171,grow=smoothstep(.10,.45,thick);
  left=mix(hullL,left,grow);right=mix(hullR+8.,right,grow);
  float scale=mix(1.,.62,y);
  vec2 q=vec2((p.x-640.)/scale,p.y/scale+climb*26.);
  // Broad folds hang down the sheet and sway; smaller rolls drift inside them.
  q.x+=46.*(lump(q*vec2(.000035,.00003),now*.04)-.5);
  float fold=.5+grad(vec3(q*vec2(.0125,.0026),now*.25))*.95+grad(vec3(q*vec2(.034,.0075)+5.,now*.35))*.30;
  float roll=.5+grad(vec3(q*vec2(.044,.0150)+vec2(fold*1.4,0.),now*.5))*.95;
  float fine=lump(q*vec2(.00070,.00026)+roll*.0012,now*.08);
  float lit=.5+grad(vec3((q+vec2(6.,-10.))*vec2(.044,.0150)+vec2(fold*1.4,0.),now*.5))*.95-roll;
  float knob=billow(q*vec2(.030,.022),now*.4),broad=lump(vec2(q.x*.00002,q.y*.00007),.6);
  float rag=((broad-.5)*90.+(knob-.42)*60.+(fine-.5)*16.)*thick*scale;
  float inside=min(p.x-left+rag*.45,right-p.x+rag);
  float m=smoothstep(-1.,mix(6.,9.,thick),min(inside,p.x-left+rag*.45-4.))*smoothstep(-1.,3.,right-p.x+rag);
  float line=p.y-curtain.x+(roll-.5)*70.;
  m*=smoothstep(-40.,90.,line);
  // Bare icy steel shows until the vapour closes over it.
  float veil=mix(.30,.99,smoothstep(.0,.38,thick+(fold-.5)*.45+(roll-.5)*.15));
  float tone=smoothstep(.0,1.,fold*.58+roll*.18+fine*.24);
  vec3 c=mix(vec3(.036,.038,.047),mix(vec3(.180,.177,.195),vec3(.225,.195,.185),smoothstep(.45,1.,y)*min(1.,curtain.z*1.6)),tone)*(1.+1.1*lit*thick);
  // The sun reaches only the ragged right hand edge.
  float depth=right-p.x+rag,wide=mix(26.,64.,smoothstep(.25,.75,broad*.6+roll*.4))*mix(.8,1.,thick);
  float rim=smoothstep(wide,wide*.25,depth)*smoothstep(-40.,190.,p.y-120.+(roll-.5)*120.+400.*smoothstep(.7,1.,thick));
  c=mix(c,vec3(1.05,1.02,.97)*(.55+.75*knob+.8*lit),clamp(rim,0.,1.)*.95);
  float back=smoothstep(34.,0.,p.x-left+rag*.45)*thick;
  c+=vec3(.10,.085,.075)*back*(.4+knob);
  // Engine light works its way up inside the sheath.
  float blush=smoothstep(.34,.86,lump(q*vec2(.00008,.00005)+3.,.9)*.8+fold*.2)*smoothstep(.30,1.05,y+max(0.,curtain.z-.5)*.35)*min(1.,curtain.z*1.6);
  c=mix(c,vec3(.42,.235,.165)*(.6+.9*tone),clamp(blush,0.,1.)*.62*(1.-rim*.8));
  float base=curtain.z>1.?smoothstep(545.-45.*broad,650.,p.y+30.*(roll-.5)):0.;
  c=mix(c,vec3(2.3,1.05,.55)*(.55+.6*fine+.3*tone),base*(1.-rim*.4));
  o=vec4(c,1.)*m*veil;
  float coat=1.-smoothstep(.16,.50,thick);
  if(coat>0.){
   // Ice on the tank: it starts in a comb of teeth under a dark ring and runs down in fine streaks.
   float u=clamp((2.*p.x-hullL-hullR)/(hullR-hullL),-1.,1.),drop=p.y-curtain.x-27.*sqrt(1.-u*u);
   float comb=.5+.5*cos(asin(u)*104.),run=.5+grad(vec3(q*vec2(.075,.0045),now*.2))*.7+grad(vec3(q*vec2(.21,.012),now*.3))*.35;
   float chip=(knob-.42)*22.+(fine-.5)*8.,deep=smoothstep(0.,320.,drop);
   vec3 ice=mix(vec3(.062,.072,.082),vec3(.118,.128,.138),clamp(run*.6+.3*u+.12,0.,1.))*(1.+.35*smoothstep(26.,4.,drop));
   float side=right-4.*(1.-grow)-p.x+mix(chip*(.4+.6*deep),rag,grow),lip=mix(8.,30.,deep)*(.55+.9*broad+.5*(roll-.5));
   ice=mix(ice,vec3(.27,.27,.27),smoothstep(lip*3.2,lip*.8,side)*.7);
   ice=mix(ice,vec3(.98,.96,.92)*(.55+.8*knob),smoothstep(lip,lip*.35,side));
   float on=smoothstep(-1.,2.,p.x-hullL)*smoothstep(-1.,2.,side);
   float frost=smoothstep(-2.,2.,drop)*mix(smoothstep(.25,.75,comb)*.75,1.,smoothstep(8.,17.,drop)),ring=smoothstep(-20.,-13.,drop)*(1.-frost);
   vec4 skin=vec4(mix(ice,vec3(.030,.030,.031),ring/max(ring+frost,1e-3)),1.)*on*max(frost*.95,ring*.72)*coat;
   o*=1.-.8*coat;
   o=o+skin*(1.-o.a);
  }
  o.rgb+=vec3(.5,.19,.07)*base*exp(-pow((p.x-655.)/190.,2.))*.6;
 }
 if(o.a<.002&&dot(o.rgb,o.rgb)<.00001)discard;
 color=o;
}`,
    }),
  )
  o.frustumCulled = false
  o.castShadow = o.receiveShadow = false
  o.renderOrder = 40
  scene.add(o)
  const front = new T.Mesh(o.geometry, o.material.clone())
  front.material.uniforms = { ...u, mode: { value: 2 } }
  front.material.depthTest = false
  front.frustumCulled = false
  front.renderOrder = 41
  scene.add(front)
  return (s, renderer) => {
    const id = s.cast && s.index < 100 ? s.cast.id : '',
      // The aft camera's cloud and tail are drawn in afttail.js.
      aft = false,
      nose = id === 'nose'
    renderer.getDrawingBufferSize(u.size.value)
    u.now.value = s.v ?? 0
    o.visible = aft
    front.visible = aft || nose
    if (aft) {
      u.mode.value = 1
      front.material.uniforms.mode.value = 2
      keyed.forEach((t, i) => u.puff.value[i].set(...(s.v < 66 ? read(t, s.v) : [0, 0, 0, 0])))
      const [x, y, w, h, power, white] = read(blaze, s.v)
      u.fire.value.set(x, y, power > 0.01 ? w : 0, h)
      u.core.value.set(power, white)
      u.glint.value = read(flash, s.v)[0]
      u.rime.value.set(...read(ice, s.v))
    } else if (nose) {
      front.material.uniforms.mode.value = 3
      const up = read(passing, s.v)[0]
      // The frost line sits under the dark ring, 120 m up the stack.
      const angle = Math.atan((120 + up - 145.8) / 19) + (32.7 * Math.PI) / 180
      const line = angle > 1.35 ? -2000 : 360 - 632 * Math.tan(angle)
      u.curtain.value.set(line, read(shroud, s.v)[0], read(shroud, s.v)[1], up)
    }
  }
}
const shroud = table(
  '18 0 0|19 .05 0|20 .12 .05|21 .30 .15|22 .55 .35|22.5 .72 .6|23 .85 .85|23.6 .95 1.05|24 1 1.3|24.2 1 1.4',
)
const flash = table(
  '43.3 0|49 .12|52 .45|55 1|58 .8|62 .35|66 .3|92 .35|100 .42|112 .5|122 .8|130 .7|145 .9|162 .8',
)
