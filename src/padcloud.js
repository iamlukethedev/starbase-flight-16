import { develop, exposure } from './hullview'
import { table } from './broadcast'
import { read } from './shots'

// Steam of the opening shot. It swells from the lobes `launchcloud` lays out for the pad camera, but
// is modelled and lit for this one view: great round masses, knobs on their sunny tops only, and
// broad shade on the flanks that turn from the sun. Colours are given as the programme shows them.
const N = 26
// Knobs in four sizes on the skin of lobe i, `a` metres inside its outline. The balls are packed in
// `puffs`; needs `lobe` and `skin` (scale, seed and rise of the knobs).
const knobby = (scale = '', flat = '', heads = '6.6', buds = '3.3', least = '.6', reach = '9.') => `
// Depth inside the nearest packed ball, less its average: a true distance, so the balls stay round.
float ball(vec3 p){float v=texture(puffs,p).r;return .67-sqrt(max(0.,1.-v*v));}
float knobs(vec3 p,int i,float a,int lod,out vec4 h){
 vec4 k=skin[i];${scale}
 vec3 q=(p-lobe[i].xyz)*k.x;${flat}
 // Small heads grow on the crown of a mass; its flanks are drawn smooth.
 float crown=clamp(.5+dot(q,vec3(.13,.62,.25))/(lobe[i].w*k.x+4.),0.,1.);
 q.y-=k.z;
 q+=k.y*vec3(17.3,31.7,11.9);
 vec3 w=texture(field,q*.0085).rgr-.5;w.z=texture(field,q*.0085+.71).r-.5;
 q+=w*7.;
 h=vec4(0.);
 h.x=ball(q*.0142);
 float d=12.5*h.x;a*=k.x;
 if(a+d<-${reach})return d/k.x;
 float patchy=clamp(crown+w.x*1.6,0.,1.);
 if(lod>0){h.y=ball(q.zxy*.0335+.37);d+=${heads}*h.y*mix(${least},1.,patchy);}
 if(lod>1){h.z=ball(q.yzx*.0770+.71);d+=${buds}*h.z*mix(${least}*.5,1.,patchy);}
 if(lod>2){h.w=ball(q*.168+.13);d+=1.7*h.w*smoothstep(.1,.7,patchy);}
 return d/k.x;
}`
export const packed = knobby()
// The banks the engines raise are finer than the vent's cloud, whose lobes are 22 and up.
// They are drawn out along the lens axis, so that each one shows whole on the outline.
const finer = knobby(
  'if(i<22)k.x*=1.7;',
  'if(i<22){const vec3 axis=vec3(-.8894,.2814,-.3604);q-=axis*dot(q,axis)*.8;}',
  '(i<22?10.5:6.6)',
  '(i<22?4.6:3.3)',
  '(i<22?.85:.6)',
  '(i<22?13.:9.)',
)
export const padCloud = `
varying vec2 uv0;
uniform float steps,airy,warm,flank,creamy;
uniform vec4 lobe[${N}],skin[${N}];
${develop}
// Over the lens's left shoulder, where the glint on the ship puts it.
const vec3 SUN=vec3(.2344,.6257,.7424);
int near[${N}];int found;
${finer}
float shape(vec3 p,int lod,out vec4 h){
 float a=-1e3,b=-1e3;int ia=0,ib=0;
 for(int n=0;n<found;n++){
  int i=near[n];
  float e=lobe[i].w-length(p-lobe[i].xyz);
  if(e>a){b=a;ib=ia;a=e;ia=i;}else if(e>b){b=e;ib=i;}
 }
 h=vec4(0.);
 if(a<-12.)return a;
 a+=min(a,0.);b+=min(b,0.);
 a+=knobs(p,ia,a,lod,h);
 if(b>-12.){vec4 g;b+=knobs(p,ib,b,lod,g);if(b>a){a=b;h=g;}}
 return a;
}
vec3 slope(vec3 p,float e,int lod){
 vec4 z;vec2 k=vec2(1.,-1.)*e;
 return -normalize(k.xyy*shape(p+k.xyy,lod,z)+k.yyx*shape(p+k.yyx,lod,z)+k.yxy*shape(p+k.yxy,lod,z)+k.xxx*shape(p+k.xxx,lod,z)+1e-5);
}
vec3 lightOn(vec3 p,vec4 h){
 vec4 z;
 vec3 fineN=slope(p,.7,3),n=slope(p,2.4,1);
 // The way the whole bank faces here, whatever sits on its skin.
 vec3 broad=vec3(0.);
 for(int j=0;j<found;j++){int i=near[j];vec3 o=p-lobe[i].xyz;broad+=o/lobe[i].w*exp((lobe[i].w-length(o))*.16);}
 broad=normalize(broad+1e-4);
 // Neighbouring heads throw soft shadows: the farther the head, the softer.
 float open=1.;
 for(int i=0;i<6;i++){
  float s=2.2*pow(1.72,float(i));
  open=min(open,1.-smoothstep(-.10,.42,shape(p+SUN*s+n*.8,1,z)/s)*mix(.80,.95,float(i)*.2));
 }
 float face=dot(fineN,SUN)*.38+dot(n,SUN)*.42+dot(broad,SUN)*.30;
 float lit=clamp((face-.02)/1.02,0.,1.)*mix(.12,1.,open);
 // What is not in the sun sees the sky above and the dusty ground below.
 float up=.5+.5*(n.y*.5+broad.y*.5);
 float crease=smoothstep(-.34,.10,h.x)*mix(.72,1.,smoothstep(-.30,.12,h.y))*mix(.86,1.,smoothstep(-.3,.1,h.z));
 float patchy=texture(field,p*.0062+vec3(.13,.0,.41)).r*.6+texture(field,p*.017).r*.4;
 vec3 o=p-eye;
 float ahead=dot(o,vec3(-.8894,.2814,-.3604)),xs=dot(o,vec3(.3756,0.,-.9268))/ahead,ys=dot(o,vec3(.2608,.9596,.1057))/ahead;
 vec3 deep=mix(vec3(102.,95.,90.),mix(vec3(161.,154.,148.),vec3(186.,174.,159.),creamy),airy),
  shade=mix(vec3(158.,153.,150.),mix(vec3(197.,194.,191.),vec3(217.,209.,197.),creamy),airy);
 vec3 dim=mix(deep,shade,clamp(up*.85+crease*.55-.42,0.,1.));
 dim=mix(dim,vec3(186.,192.,201.),smoothstep(.45,1.,up)*mix(.60,.42,creamy));
 dim*=mix(vec3(1.),vec3(1.05,.97,.87),smoothstep(.48,.64,patchy)*.7*smoothstep(-.05,.1,xs));
 // Before the engines light there is no dust in it.
 dim=mix(vec3(dot(dim,vec3(.34))),dim,.25+.75*min(1.,warm*2.));
 vec3 cream=mix(vec3(214.,208.,199.),vec3(221.,214.,205.),airy);
 float l=lit*mix(.64,1.,crease)*(1.13+.42*flank*flank*(1.-smoothstep(.08,.36,xs)))*mix(.86,1.08,smoothstep(.38,.60,patchy));
 vec3 c=mix(dim,cream,smoothstep(.04,.50,l));
 c=mix(c,vec3(247.,246.,242.),smoothstep(.46,.98,l));
 // The end of the bank that lies farthest from the sun is in the shade of all the rest.
 float rear=smoothstep(.17,.50,xs+(patchy-.5)*.35)*mix(1.,.55,smoothstep(-.22,.12,ys));
 // At first the cloud from the vent still stands clear of it in the sun.
 rear*=1.-smoothstep(.49,.54,xs)*smoothstep(.6,1.,flank);
 c*=mix(vec3(1.),vec3(.60,.57,.545),rear*flank*(1.-.55*smoothstep(.5,1.,l)));
 // Fire under the mount warms what lies near it.
 c=mix(c,c*vec3(1.05,.86,.70),warm*exp(-length(p-vec3(0.,12.,0.))*.055)*(1.-lit*.6));
 return develop(c/255.,uv0);
}
void main(){
 vec3 delta=reach(uv0),ray=normalize(delta);
 float far=length(delta),t0=1e9,t1=0.;
 found=0;
 for(int i=0;i<${N};i++){
  if(lobe[i].w<.5)continue;
  vec3 o=eye-lobe[i].xyz;float R=lobe[i].w+13.;
  float b=dot(o,ray),q=b*b-dot(o,o)+R*R;
  if(q<0.||-b+sqrt(q)<0.)continue;
  q=sqrt(q);t0=min(t0,-b-q);t1=max(t1,-b+q);near[found++]=i;
 }
 if(found==0)discard;
 t0=max(0.,t0);t1=min(t1,far);
 if(ray.y<0.)t1=min(t1,(.1-eye.y)/ray.y);
 vec3 sum=vec3(0.),lum=vec3(0.);
 float tr=1.,t=t0+dither()*.8,last=0.,close=-1e3,soft=0.,closeAt=t0;
 bool inside=false;
 int count=found;int hold[${N}];
 for(int i=0;i<${N};i++)hold[i]=near[i];
 for(int i=0;i<170;i++){
  if(float(i)>=steps||tr<.02||t>t1)break;
  vec3 p=eye+ray*t;vec4 h;
  float d=shape(p,3,h),ds;
  if(d<=0.){
   if(tr>.99&&d>close){close=d;closeAt=t;}
   inside=false;
   ds=max(-d*.6,.45);
   if(d<-12.)ds=max(ds,-d-11.);
   last=ds;t+=ds;continue;
  }
  if(!inside){
   float back=last;vec4 z;
   for(int k=0;k<4;k++){back*=.5;if(shape(p-ray*back,3,z)>0.){t-=back;p-=ray*back;}}
   inside=true;
   d=shape(p,3,h);
   // Here and there the skin is only a veil.
   soft=smoothstep(.50,.66,texture(field,p*.0125+vec3(.3,.1,.7)).r*.7+texture(field,p*.034).r*.3);
   found=0;for(int j=0;j<${N};j++)if(lobe[j].w>.5&&lobe[j].w-length(p-lobe[j].xyz)>-34.)near[found++]=j;
   lum=lightOn(p,h);
   found=count;for(int j=0;j<${N};j++)near[j]=hold[j];
  }
  ds=mix(.55,.9,soft);
  float al=1.-exp(-clamp(d*.9,.10,1.)*ds*mix(2.4,.34,soft));
  sum+=lum*(al*tr);tr*=1.-al;
  last=ds;t+=ds;
 }
 // Torn mist hangs just off the skin.
 if(tr>.05&&close>-9.){
  vec3 p=eye+ray*closeAt;
  float m=texture(field,p*.0075+vec3(.1,.5,.2)).r*.65+texture(field,p*.021).r*.35;
  float a=exp(close*mix(1.1,.30,smoothstep(.42,.60,m)))*smoothstep(.38,.60,m)*mix(.5,.1,creamy);
  sum+=develop(vec3(232.,231.,230.)/255.,uv0)*(a*tr);tr*=1.-a;
 }
 if(tr>.998)discard;
 gl_FragColor=vec4(sum,1.-tr);
}`
// time, how far light fills the shade, firelight, shade at the far end, warmth of the shade
const mood = table(
  '5 .55 0 0 0|14.6 .3 0 .4 0|15 .02 .5 1 1|15.5 .22 1 .55 1|16 .40 1 .5 1|17 .60 .8 .55 1|18.2 .60 .8 .55 1',
)
export function padUniforms(cast) {
  const shared = exposure(),
    u = {
      ...shared,
      ...cast,
      airy: { value: 0 },
      warm: { value: 0 },
      flank: { value: 0 },
      creamy: { value: 0 },
    }
  return Object.defineProperty(u, 'set', {
    value: (s) => {
      shared.set(s)
      ;[u.airy.value, u.warm.value, u.flank.value, u.creamy.value] = read(mood, s.v)
    },
  })
}
