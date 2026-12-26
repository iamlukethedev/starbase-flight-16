// Steam of the programme's launch. A deluge fans out first; ignition then drives one tall
// jet toward the sea and a rounder one inland. Lengths are metres, `tau` counts from ignition.
export const launchCloud = `
varying vec2 uv0;
uniform float T,steps,thin,swell;
const vec2 E=vec2(.643,-.766),I=vec2(-.3746,.9272);
float seen(float x){return clamp(x,0.,1.);}
vec2 body(vec3 p){
 float a=dot(p.xz,-I),b=dot(p.xz,vec2(.9272,.3746));
 float out0=-9.,hot=0.;
 // Deluge: two flat wings of mist.
 float w=T+9.4;
 if(w>0.){
  float L=mix(9.,82.,1.-exp(-w*.27)),H=min(46.,12.+w*7.5);
  float u=abs(a)/L;
  float crest=H*(.60+.42*smoothstep(.0,.62,u))*sqrt(max(0.,1.-pow(u,5.)));
  float y=p.y/max(crest,1.);
  float side=b/(15.+.20*abs(a)+w*.8);
  float mist=1.-sqrt(y*y+side*side);
  mist=min(mist,(1.04-u)*2.2);
  out0=mist*smoothstep(13.,4.5,T);
  if(T>5.)out0-=(T-5.)*.1;
 }
 float t=T+2.55;
 if(t>0.){
  // Seaward jet: climbs about one metre for each metre it travels.
  float w0=a,b0=b;
  a=dot(p.xz,E);b=dot(p.xz,vec2(-E.y,E.x));
  float L=330.*(1.-exp(-t/1.95))+t*3.,A=max(a,0.);
  float lift=7.+.52*A+t*.5,r=15.+.42*A;
  r*=1.+.10*sin(A*.045-t*.7);
  r=min(r,L*.55+7.);
  float d=1.-length(vec2(p.y-lift,b*(.86)))/r;
  d=min(d,(L-a)/(r*.72));
  d=min(d,(a+26.)/22.);
  // Inland lobe.
  a=w0;b=b0;
  float l=128.*(1.-exp(-t/1.05))+t*2.4,B=max(-a,0.);
  float s=13.+.24*B,h=8.+.17*B+t*.5;
  s=min(s,l*.5+5.);
  float e=1.-length(vec2(p.y-h,b*.9))/s;
  e=min(e,(l+a)/(s*.85));
  e=min(e,(26.-a)/22.);
  // Skirt that wells up around the mount.
  vec3 k=p-vec3(0.,6.+t*.6,0.);
  float c=1.-length(k*vec3(1.,1.15,1.))/(20.+min(t*7.,27.));
  float jet=max(max(d,e),c);
  hot=smoothstep(.0,.55,jet)*smoothstep(-.2,.5,t);
  out0=max(out0,jet);
 }
 return vec2(out0,hot);
}
float density(vec3 p,int fine,out float deep){
 vec2 s=body(p);
 deep=0.;
 if(s.x<-.75)return 0.;
 float t=max(0.,T+2.55);
 // Lobes swell with the jet, so the noise is read in coordinates that grow with it.
 float grow=t>0.?.50+.62*(1.-exp(-t/1.7))+t*.012:.62+.02*(T+9.4);
 vec3 f=p;
 f.xz-=E*sign(1.)*tanh(dot(p.xz,E)/40.)*t*5.;
 f.y-=t*5.;
 f/=grow;
 float a=.25*sin(f.y*.024+T*.13);
 f.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*f.xz;
 float n=(texture(field,f*.0062+vec3(.31,.02*T,.7)).r-.5)*1.55+(texture(field,f*.0151+vec3(.6,-.012*T,.1)).r-.5)*.98;
 if(fine>0)n+=(texture(field,f*.041+vec3(0.,-.016*T,.4)).r-.5)*mix(.42,.26,smoothstep(7.,12.,T));
 if(fine>1)n+=(texture(field,f*.107).g-.5)*.20;
 float d=s.x*1.5+n;
 deep=s.x*s.y+n*.35*s.y;
 float mist=smoothstep(-2.7,-1.8,T);
 float soft=mix(.62,.11,mist);
 soft=mix(soft,.34,smoothstep(8.,20.,T));
 return smoothstep(0.,soft,d-.08)*mix(.42,1.,mist)*smoothstep(-1.,1.5,p.y);
}
void main(){
 // Late in the climb the whole cloud keeps its form and simply grows.
 vec3 delta=reach(uv0)/swell,eye=eye/swell;
 vec3 ray=normalize(delta);
 float R=T<-2.?120.:430.;
 vec3 hi=vec3(R,T<-2.?62.:330.,R),lo=vec3(-R,.05,-R);
 vec3 a=(lo-eye)/ray,b=(hi-eye)/ray,near=min(a,b),far=max(a,b);
 float t0=max(0.,max(near.x,max(near.y,near.z)));
 float t1=min(length(delta),min(far.x,min(far.y,far.z)));
 if(t0>=t1)discard;
 float mu=dot(ray,sun),phase=.66+.18*hg(mu,.5)+.12*hg(mu,-.25);
 vec3 sum=vec3(0.);
 float tr=1.,t=t0+dither()*4.,deep,dummy;
 float ignite=smoothstep(-2.6,-1.6,T)*smoothstep(15.,5.,T);
 for(int i=0;i<150;i++){
  if(float(i)>=steps||tr<.012||t>t1)break;
  vec3 pos=eye+ray*t;
  vec2 s=body(pos);
  float ds;
  if(s.x<-.75){ds=max(2.5,(-s.x-.7)*13.);t+=ds;continue;}
  float d=density(pos,2,deep);
  ds=d>.003?1.5+t*.0022:2.6+t*.004;
  if(d>.003){
   // Jittered taps turn the few shadow samples into a smooth ramp.
   float j=.55+.9*fract(dither()*7.13+float(i)*.618);
   float occ=density(pos+sun*2.6*j,2,dummy)*4.+density(pos+sun*7.*j,1,dummy)*7.+density(pos+sun*17.*j,1,dummy)*13.+density(pos+sun*42.*j,0,dummy)*24.;
   float direct=exp(-occ*.20)*.80+exp(-occ*.045)*.26;
   float open=1.-density(pos+vec3(0.,10.,0.),0,dummy)*.75;
   vec3 ambient=vec3(.150,.172,.205)*open*(.55+.45*smoothstep(0.,60.,pos.y))+vec3(.055,.046,.038);
   // Recesses show the dust and the fire-lit gas underneath the white shell.
   float inner=smoothstep(.16,.62,deep)*smoothstep(-2.4,-.6,T);
   inner=max(inner,smoothstep(8.,24.,T)*smoothstep(.42,.60,texture(field,pos*.0031+vec3(.2,.0,.6)).r)*.9);
   // Dust from the pad colours whole lobes, most strongly out of the sun.
   float dust=smoothstep(.43,.60,texture(field,pos*.0033+vec3(.13,.0,.41)).r*.7+texture(field,pos*.0091).r*.3);
   // Low down the jet is still full of sand from the pad.
   float sand=smoothstep(175.,60.,pos.y+50.*(texture(field,pos*.0062).r-.5))*smoothstep(-.7,1.7,T)*smoothstep(12.,6.,T);
   inner=max(inner,sand);
   inner=max(inner,dust*(1.-.75*direct)*smoothstep(-.7,1.7,T));
   vec3 tint=mix(vec3(1.,.985,.955),mix(vec3(.94,.62,.37),vec3(1.,.80,.50),smoothstep(6.,11.,T)),inner*.9);
   ambient+=mix(vec3(.17,.115,.07),vec3(.26,.22,.14),smoothstep(6.,11.,T))*inner;
   vec3 lum=tint*(ambient+mix(vec3(.90,.885,.88),vec3(1.10,1.02,.80),smoothstep(5.,11.,T))*(1.-.72*sand*smoothstep(12.,7.,T))*direct*phase);
   float hearth=length(pos*vec3(1.,1.25,1.)-vec3(0.,6.,0.));
   lum+=ignite*vec3(3.6,1.15,.16)*exp(-hearth*.050)*(.12+.88*inner);
   lum+=ignite*vec3(.62,.27,.09)*inner*exp(-hearth*.0085);
   // Later on the exhaust still burns a dark hollow into the middle of the cloud.
   float ember=smoothstep(12.,22.,T)*exp(-length(pos-vec3(0.,110.,0.))*.0085);
   lum=mix(lum,vec3(.62,.25,.045)*(.18+1.5*direct)+vec3(.30,.10,.01)*inner,clamp(ember*1.5,0.,.92));
   float alpha=1.-exp(-d*ds*.40*thin);
   sum+=lum*(alpha*tr);
   tr*=1.-alpha;
  }
  t+=ds;
 }
 gl_FragColor=vec4(sum,1.-tr);
}`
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
