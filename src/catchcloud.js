// Steam thrown up by a catch. Six lobes follow the shape recorded after the booster settled;
// each is a centre and a radius, and noise breaks their skins into cauliflower.
export const catchCloud = `
varying vec2 uv0;
uniform float steps,thick,clockC,milk;
uniform vec4 lobe[7];
float body(vec3 p){
 float d=-3.;
 for(int i=0;i<7;i++){
  if(lobe[i].w<1.)continue;
  vec3 q=(p-lobe[i].xyz)/lobe[i].w;q.y*=q.y<0.?.7:1.;
  float e=1.-length(q);
  // Smooth union keeps no crease between neighbours.
  float h=clamp(.5+.5*(e-d)/.22,0.,1.);
  d=mix(d,e,h)+.22*h*(1.-h);
 }
 return d;
}
float density(vec3 p,bool fine){
 float s=body(p);
 if(s<-.7)return 0.;
 vec3 f=p;f.y-=clockC*3.2;f.xz-=vec2(1.1,.5)*clockC;
 float n=(texture(field,f*.0050+vec3(.3,.1,.7)).r-.5)*mix(1.7,1.15,milk)+(texture(field,f*.0125+vec3(.6,.2,.1)).r-.5)*.72;
 if(fine)n+=(texture(field,f*.047).r-.5)*.22+(texture(field,f*.12).g-.5)*.16;
 return smoothstep(0.,mix(.17,.95,milk),s*1.25+n-.06)*smoothstep(-2.,6.,p.y);
}
void main(){
 vec3 delta=reach(uv0);
 vec3 ray=normalize(delta);
 float t0=1e9,t1=0.;
 for(int i=0;i<7;i++){
  if(lobe[i].w<1.)continue;
  vec3 o=eye-lobe[i].xyz;float R=lobe[i].w*1.62;
  float b=dot(o,ray),c=dot(o,o)-R*R,q=b*b-c;
  if(q<0.)continue;
  q=sqrt(q);t0=min(t0,-b-q);t1=max(t1,-b+q);
 }
 t0=max(0.,t0);t1=min(t1,length(delta));
 if(t0>=t1)discard;
 float mu=dot(ray,sun),phase=.58+.16*hg(mu,.72)+.10*hg(mu,-.2);
 vec3 sum=vec3(0.);
 float tr=1.,t=t0+dither()*4.;
 for(int i=0;i<150;i++){
  if(float(i)>=steps||tr<.015||t>t1)break;
  vec3 pos=eye+ray*t;
  float s=body(pos);
  if(s<-.7){t+=max(3.,(-s-.62)*24.);continue;}
  float d=density(pos,true)*smoothstep(8.,42.,t);
  float ds=(d>.003?2.2+t*.003:3.4+t*.004)*mix(1.,2.3,milk);
  if(d>.003){
   float j=.55+.9*fract(dither()*7.13+float(i)*.618);
   float occ=density(pos+sun*3.*j,false)*4.+density(pos+sun*9.*j,false)*8.+density(pos+sun*24.*j,false)*16.+density(pos+sun*55.*j,false)*30.;
   occ*=thick;
   float direct=exp(-occ*.16)*.80+exp(-occ*.034)*.24;
   float open=1.-density(pos+vec3(0.,14.,0.),false)*.7;
   vec3 ambient=mix(vec3(.115,.136,.162),vec3(.172,.165,.155),milk)*open*(.6+.4*smoothstep(0.,60.,pos.y))+vec3(.030,.027,.024);
   vec3 lum=vec3(1.,.97,.93)*mix(1.,.90,milk)*(ambient*mix(.62,.80,milk)+vec3(.62,.58,.53)*mix(1.,.74,milk)*direct*phase);
   float alpha=1.-exp(-d*ds*.135*thick);
   sum+=lum*(alpha*tr);
   tr*=1.-alpha;
  }
  t+=ds;
 }
 gl_FragColor=vec4(sum,1.-tr);
}`
const lerp = (a, b, u) => a + (b - a) * Math.max(0, Math.min(1, u))
// side, height, depth and radius (metres, in the perch camera's frame) against time.
const rows = [
  // left column that climbs and finally covers the tower
  [
    [402, -30, 0, -6, 4],
    [404.5, -38, 14, -8, 24],
    [406, -34, 26, -10, 32],
    [408, -30, 42, -12, 38],
    [411, -14, 48, -18, 44],
    [414, -4, 64, -20, 56],
    [418, -4, 72, -40, 62],
    [424, -12, 92, -58, 62],
    [432, -36, 112, -56, 62],
    [452, -104, 104, -30, 66],
    [458, -108, 110, -26, 70],
  ],
  // tall crown over the tower
  [
    [410, -4, 20, -20, 10],
    [414, 0, 50, -24, 30],
    [418, 6, 74, -36, 42],
    [424, 6, 134, -52, 52],
    [430, 32, 140, -58, 52],
    [452, -34, 182, -34, 50],
    [458, -40, 190, -30, 46],
  ],
  // right hand billow
  [
    [402.5, 40, 4, 10, 6],
    [404.5, 66, 16, 16, 26],
    [406, 80, 30, 22, 36],
    [411, 92, 40, 20, 42],
    [418, 78, 44, 4, 46],
    [424, 74, 62, -10, 66],
    [432, 72, 70, -14, 60],
    [440, 70, 40, -20, 2],
  ],
  // low skirt left and right
  [
    [401.5, 0, -6, 0, 10],
    [404, -70, 4, 14, 26],
    [408, -92, 10, 20, 42],
    [418, -118, 18, 10, 56],
    [432, -130, 40, 0, 66],
    [452, -150, 76, -30, 80],
    [458, -156, 84, -30, 84],
  ],
  [
    [402, 20, -4, -10, 10],
    [405, 22, 6, 4, 32],
    [411, 30, 14, 4, 46],
    [418, 40, 16, -40, 52],
    [424, 40, 26, -58, 74],
    [432, 30, 36, -62, 66],
    [452, -60, 22, -40, 30],
    [458, -62, 26, -40, 30],
  ],
  [
    [406, 120, 6, 40, 20],
    [411, 142, 18, 46, 38],
    [418, 136, 26, 30, 42],
    [432, 120, 40, 10, 44],
    [440, 120, 20, 0, 2],
  ],
  [
    [414, -150, 10, 60, 30],
    [418, -168, 28, 60, 46],
    [424, -150, 46, 40, 50],
    [432, -140, 110, 20, 40],
    [452, -110, 190, -10, 60],
    [458, -116, 200, -10, 62],
  ],
]
export function lobesAt(v, right, forward, into) {
  rows.forEach((row, i) => {
    let k = 0
    while (k < row.length - 2 && v >= row[k + 1][0]) k++
    const a = row[k],
      b = row[k + 1],
      u = (v - a[0]) / (b[0] - a[0])
    const [side, up, deep, r] = [1, 2, 3, 4].map((j) => lerp(a[j], b[j], u))
    into[i].set(side * right.x + deep * forward.x, up, side * right.z + deep * forward.z, v < a[0] ? 0 : r)
  })
}
