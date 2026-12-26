import * as T from 'three'
import { mesh } from './models'
import { atmosphere, skyLookup } from './atmosphere'

// Backdrop for every altitude. Near the ground it reads the shared sky table.
// Higher up each pixel integrates the air above a curved, lit surface.
export function backdrop(scene, uniforms, compact) {
  const sky = mesh(
    scene,
    new T.SphereGeometry(200000, 32, 20),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms,
      defines: { STEPS: compact ? 12 : 22 },
      vertexShader:
        'varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w;}',
      fragmentShader:
        atmosphere +
        skyLookup +
        `varying vec3 dir;uniform sampler2D earth,cloud,noiseTex;uniform highp sampler3D field;
   uniform float alt,day;uniform vec3 sun;
   // Optical depth of the deck. Broad systems come from the satellite composite; streets,
   // cells and single cumulus follow at 330 km down to 1 km, each fading before it aliases.
   float cover(vec2 st,vec2 q,float px){
    vec2 w=q+(vec2(texture(field,vec3(q/520.,.21)).r,texture(field,vec3(q/520.,.71)).r)-.5)*30.;
    float broad=textureLod(cloud,st,2.5).r*.6+textureLod(cloud,st+vec2(.0031,.0017),.5).r*.4;
    float meso=texture(field,vec3(w/610.,.13)).r;
    vec2 lane=mat2(.86,.51,-.51,.86)*w;
    float street=texture(field,vec3(lane.x/330.,lane.y/74.,.37)).r;
    float cv=broad*.86+(meso-.5)*1.05+(street-.5)*.55;
    vec4 k=1.-smoothstep(vec4(12.,4.2,1.5,.5),vec4(34.,12.,4.2,1.5),vec4(px));
    // The small octaves cut tilted slices through the volume, so their tiles never repeat.
    vec2 fine=mat2(.79,.61,-.61,.79)*w;
    float n=mix(.5,texture(field,vec3(w/118.,.41)).r,k.x)*.34
     +mix(.5,texture(field,vec3(lane.yx/37.,.77)).r,k.y)*.30
     +mix(.5,texture(field,vec3(w/12.7,.59+dot(w,vec2(.013,-.009)))).r,k.z)*.22
     +mix(.5,texture(field,vec3(fine/5.3,.05+dot(w,vec2(.036,.025)))).r,k.w)*.09
     +mix(.5,texture(field,vec3(fine.yx/2.3,.33+dot(w,vec2(-.061,.083)))).r,k.w)*.05;
    float d=n+cv*.66-.775;
    // A veil surrounds the thick parts so that no cloud ends in a cut edge.
    return smoothstep(0.,.10,d)*max(0.,d)*4.4+max(0.,cv-.34)*.34*(.4+n);
   }
   vec3 surface(vec3 p,vec3 d,float px){
    vec2 radial=mat2(.40,-.9165,-.9165,-.40)*p.xz;
    vec2 st=vec2(.2301,.6444)+radial*vec2(.177,.318)+vec2(day,0.);
    vec2 q=radial*6371.+vec2(day*40000.,0.);
    vec3 map=texture2D(earth,st).rgb;
    float sea=smoothstep(.02,.13,map.b-max(map.r,map.g*.96));
    float ndl=max(0.,dot(p,sun));
    vec3 light=sunThrough(0.,dot(p,sun))*4.45*ndl*.318;
    vec3 ambient=vec3(.10,.17,.28)*smoothstep(-.1,.5,dot(p,sun))*1.15;
    float grain=texture2D(noiseTex,q/190.).r*.6+texture2D(noiseTex,q/41.).g*.4;
    vec3 land=pow(map,vec3(1.75))*vec3(1.05,.86,.72)*(.72+.56*grain);
    float shoal=texture2D(noiseTex,q/900.).b;
    vec3 water=mix(vec3(.004,.017,.058),vec3(.006,.030,.080),shoal);
    vec3 half_=normalize(sun-d);
    float nh=max(0.,dot(p,half_));
    float rough=.052+.02*shoal,a2=rough;
    float den=nh*nh*(a2-1.)+1.;
    float spec=a2/(3.14159*den*den)*.25;
    float fres=.02+.98*pow(1.-max(0.,dot(-d,p)),5.)*.35;
    vec3 col=mix(land,water,sea)*(light+ambient);
    col+=smoothstep(.03,.22,dot(-d,p))*sea*spec*(.02+.55*pow(1.-max(0.,dot(sun,half_)),5.))*sunThrough(0.,dot(p,sun))*4.45*1.3*smoothstep(.06,.22,dot(p,sun));
    col+=sea*fres*vec3(.20,.34,.55)*smoothstep(-.1,.4,dot(p,sun));
    vec2 toward=mat2(.40,-.9165,-.9165,-.40)*sun.xz;
    vec2 up=toward/max(.20,sun.y);
    float od=cover(st,q,px);
    float c=1.-exp(-od*2.6);
    // Neighbouring depth toward the sun shades the lee side; farther depth casts on the sea.
    float lee=max(0.,cover(st,q+up*2.6,px)-od*.55)+max(0.,cover(st,q+up*7.,px)-od)*.8;
    float shade=1.-exp(-cover(st,q+up*4.5,px)*2.);
    col*=1.-.60*shade;
    float lit=mix(.60,1.12,smoothstep(.05,.9,od))*exp(-lee*1.25);
    vec3 top=vec3(.90,.92,.95)*(light*1.15*lit+ambient*1.15);
    return mix(col,top,c*.97);
   }
   void main(){
    vec3 d=normalize(dir);
    float h=max(.03,alt*.001);
    float mu=dot(d,sun);
    vec3 col=skyAt(d);
    if(alt<9000.&&d.y<.006)col=mix(col,skyAt(vec3(d.x,.006,d.z))*vec3(.80,.89,.98),(1.-smoothstep(.0,.04,-d.y))*smoothstep(.006,.0,d.y)*(1.-smoothstep(1500.,9000.,alt)));
    float high=smoothstep(9000.,14000.,alt);
    float hit=groundHit(h,d.y);
    vec3 disc=vec3(1.,.95,.88)*(60.*smoothstep(.99992,.999965,mu)+.9*pow(max(0.,mu),1800.));
    if(high>0.){
     vec2 span=airSpan(h,d.y);
     vec3 thr=vec3(1.),air=vec3(0.),ground=vec3(0.);
     if(span.y>0.)air=scatter(h,d,sun,span.x,hit>0.?hit:span.y,STEPS,h<30.?2.:1.,thr);
     if(hit>0.){
      vec3 p=normalize(vec3(0.,RG+h,0.)+d*hit);
      float face=max(0.,dot(-d,p));
      ground=surface(p,d,hit*.0011/max(.05,face));
      // Broadcast exposure keeps the nadir deep and lets only the grazing air go pale.
      air*=mix(1.,mix(.92,.40,smoothstep(.05,.55,face)),smoothstep(15.,60.,h));
     }
     else {
      float tangent=max(0.,(RG+h)*sqrt(max(0.,1.-d.y*d.y))-RG);
      air*=mix(1.,exp(-max(0.,tangent-3.)/11.),smoothstep(25.,70.,h));
     }
     vec3 veil=mix(thr,vec3(dot(thr,vec3(.2,.55,.25))),.5);
     col=mix(col,ground*veil+air,high);
     disc*=thr;
    }
    if(hit<0.)col+=disc*(1.-smoothstep(9000.,14000.,alt)*.2)*sunThrough(h,max(.0,sun.y));
    gl_FragColor=vec4(col,1.);
   }`,
    }),
  )
  sky.frustumCulled = false
  sky.castShadow = sky.receiveShadow = false
  sky.renderOrder = -99
  return sky
}
