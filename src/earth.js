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
   uniform float alt,day;uniform vec3 sun,skyTone;uniform vec4 skyLean;
   uniform float clock;uniform sampler2D deltaMap;uniform highp sampler2D shoreTex;uniform float show,rising,halo;uniform vec3 sunSpot;uniform float edge;uniform vec3 wall[9];uniform vec4 wallOn;uniform vec2 frame;uniform vec4 puff[6];
   float puffs(vec2 p,out float light){
    // Distant cumulus painted at its measured place, lit from the upper right.
    float a=0.;light=0.;
    for(int i=0;i<6;i++){
     if(puff[i].z<1.)continue;
     vec2 q=(p-puff[i].xy)/puff[i].zw;
     if(dot(q,q)>4.)continue;
     vec2 w=p/430.+float(i)*3.1;
     float n=texture(field,vec3(w,.3)).r*.55+texture(field,vec3(w*2.7,.6)).r*.28+texture(field,vec3(w*5.1,.2)).r*.13;
     float n2=texture(field,vec3(w+vec2(.05,-.07),.3)).r*.55+texture(field,vec3(w*2.7+vec2(.1,-.13),.6)).r*.28+n*.09;
     float d=1.22-length(q*vec2(1.,q.y>0.?1.7:1.)*.82)+(n-.5)*1.75;
     float k=smoothstep(-.02,1.15,d);k*=.72+.28*k;
     light=mix(light,clamp(.60+(n-n2)*2.6-q.y*.42,.18,1.1),k);
     a=max(a,k);
    }
    return a;
   }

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
   float shoreKm(float n){
    float u=clamp((n/80.+.5)*512.-.5,0.,510.99),i=floor(u);
    float s=mix(texelFetch(shoreTex,ivec2(int(i),0),0).r,texelFetch(shoreTex,ivec2(int(i)+1,0),0).r,u-i)*.001-.28;
    float a=max(0.,abs(n)-39.);
    float far=n<0.?-a*.06-a*a*.00042:-a*.05+a*a*.00018+max(0.,a-150.)*max(0.,a-150.)*.006;
    return s+far;
   }
   // The coast as an onboard camera resolves it: barrier island, lagoon, ponds and brush.
   vec3 coastland(vec2 q,float px,out float sea){
    float off=q.x-shoreKm(q.y);
    float n0=texture(field,vec3(q/64.,.12)).r,n1=texture(field,vec3(q/21.,.34)).r,n2=texture(field,vec3(q/6.7,.56)).r,n3=texture(field,vec3(q/2.1,.78)).r;
    float f1=1.-smoothstep(3.,9.,px),f2=1.-smoothstep(1.,3.2,px),f3=1.-smoothstep(.3,1.,px);
    float n=n0*.42+mix(.5,n1,f1)*.28+mix(.5,n2,f2)*.18+mix(.5,n3,f3)*.12;
    sea=smoothstep(-px*.6,px*.6+.02,off);
    vec3 dry=mix(vec3(.135,.128,.092),vec3(.255,.215,.160),smoothstep(.44,.60,n));
    dry=mix(dry,vec3(.070,.085,.060),smoothstep(.52,.62,mix(n1,n2,.45))*.75);
    // Pale salt flats and the dark ponds between them.
    dry=mix(dry,vec3(.40,.36,.30),smoothstep(.57,.64,n2*.55+n0*.45)*(1.-smoothstep(-90.,-20.,-abs(off+45.)))*.0+smoothstep(.60,.68,n1*.5+n3*.5)*.7);
    float pond=smoothstep(.60,.66,n2*.6+n1*.4)*smoothstep(-120.,-10.,off);
    dry=mix(dry,vec3(.030,.060,.070),pond*.85);
    // Laguna Madre behind the island, broken near the river mouth.
    float bay=smoothstep(-13.-5.*n1,-10.,off+(n2-.5)*6.)*smoothstep(-1.,-2.2,off+(n3-.5))*smoothstep(6.,14.,abs(q.y-2.));
    dry=mix(dry,vec3(.045,.105,.125)*(.8+.5*n1),bay*.9);
    vec2 uv=mat2(.99989,.014,-.014,.99989)*q/81.92+vec2(.69995,.5);
    vec3 pic=textureLod(deltaMap,uv,log2(max(1.,px*25.))).rgb;
    float in0=smoothstep(.0,.10,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y)));
    vec3 real=pow(pic,vec3(1.55))*vec3(.92,.80,.66)+.008;
    dry=mix(dry,real,in0*.94);
    dry=mix(dry,vec3(.52,.47,.40),smoothstep(-.5-px*.7,-.12,off)*(1.-sea)*.8);
    vec3 wet=mix(vec3(.020,.066,.094),vec3(.006,.026,.066),smoothstep(0.,28.,off+(n1-.5)*9.));
    wet=mix(wet,vec3(.55),(1.-smoothstep(.05,.30+px*.6,abs(off-.10)))*.5*min(1.,.5/px+.25));
    return mix(dry,wet,sea);
   }
   float bank(vec2 q,float px){
    // Tilted slices at unrelated angles, so no tile of the volume ever lines up.
    vec2 a=mat2(.86,.51,-.51,.86)*q,b=mat2(.28,.96,-.96,.28)*q,c=mat2(-.64,.77,-.77,-.64)*q;
    float n=texture(field,vec3(a/171.,.2+dot(a,vec2(.0021,.0034)))).r*.40+texture(field,vec3(b/43.,.6+dot(b,vec2(.0117,-.0083)))).r*.27;
    n+=mix(.5,texture(field,vec3(c/12.3,.1+dot(c,vec2(-.031,.043)))).r,1.-smoothstep(2.,7.,px))*.19;
    n+=mix(.5,texture(field,vec3(a.yx/4.7,.8+dot(a,vec2(.081,.097)))).r,1.-smoothstep(.8,2.8,px))*.14;
    float veil=smoothstep(.40,.60,texture(field,vec3(b/260.,.45)).r);
    return max(0.,n-mix(.52,.44,veil))*7.+veil*.16;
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
    if(show>.5){float g=dot(land,vec3(.3,.59,.11)),w=dot(water,vec3(.3,.59,.11));
     land=mix(land,vec3(g)*vec3(1.03,1.,1.04),.80);water=mix(water,vec3(w)*vec3(.78,1.,1.16),.72*(1.-smoothstep(30.,60.,alt*.001)));}
    vec3 col=mix(land,water,sea)*(light+ambient);
    if(show>.5&&length(q)<1500.){
     vec3 near=coastland(q,px,sea);
     {float g=dot(near,vec3(.3,.59,.11));near=mix(near,vec3(g)*vec3(.96,1.,1.10),.42*smoothstep(9000.,15000.,alt));}
     col=near*(light+ambient);
     // The whole coast sits under blue air in these pictures.
     float g=dot(col,vec3(.3,.59,.11));
     // Low down the mud keeps its own brown; the air takes over with height.
     float up=smoothstep(15500.,36000.,alt);
     vec3 mud=clamp((col-.10)*1.55+.10,0.,2.);
     col=mix(mix(mud,col*vec3(.72,.95,1.02),sea),mix(vec3(g),col,.45)*mix(vec3(.55,.80,1.15),vec3(.10,.42,1.25),sea)+vec3(.004,.022,.075),mix(.22,1.,up));
     sea*=.35;
    }
    if(show>.5&&alt<75000.)spec*=.12;
    col+=smoothstep(.03,.22,dot(-d,p))*sea*spec*(.02+.55*pow(1.-max(0.,dot(sun,half_)),5.))*sunThrough(0.,dot(p,sun))*4.45*1.3*smoothstep(.06,.22,dot(p,sun));
    col+=sea*fres*vec3(.20,.34,.55)*smoothstep(-.1,.4,dot(p,sun));
    vec2 toward=mat2(.40,-.9165,-.9165,-.40)*sun.xz;
    vec2 up=toward/max(.20,sun.y);
    float od=cover(st,q,px);
    if(show>.5){
     // Fair over the coast, a broken deck well offshore, haze-white far inland.
     float deck=smoothstep(70.,150.,q.x+30.*(texture(field,vec3(q/300.,.4)).r-.5));
     // The deck the ascent camera meets past the shelf, before staging.
     if(rising>.5&&alt>40000.)deck=max(deck,smoothstep(34.,52.,q.x+14.*(texture(field,vec3(q/70.,.4)).r-.5)));
     od=od*max(deck,smoothstep(-420.,-620.,q.x))+deck*bank(q,px);
    }
    float c=1.-exp(-od*2.6);
    // Neighbouring depth toward the sun shades the lee side; farther depth casts on the sea.
    float lee=max(0.,cover(st,q+up*2.6,px)-od*.55)+max(0.,cover(st,q+up*7.,px)-od)*.8;
    float shade=1.-exp(-cover(st,q+up*4.5,px)*2.);if(show>.5){shade*=.0;lee*=.35;}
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
      air*=mix(1.,mix(.92,.40,smoothstep(.05,.55,face)),smoothstep(15.,60.,h))*mix(1.,mix(.95,.55,smoothstep(.35,.8,face)),show*(1.-smoothstep(26.,45.,h)));
      air=mix(air,min(air,vec3(.62,.85,1.35)*.62+air*.22),show*(1.-rising)*(1.-smoothstep(75.,95.,h)));
     }
     else {
      float tangent=max(0.,(RG+h)*sqrt(max(0.,1.-d.y*d.y))-RG);
      air*=mix(1.,exp(-max(0.,tangent-3.)/11.),smoothstep(25.,70.,h));
      air*=mix(vec3(1.),vec3(.42,.68,1.05),show*(1.-rising)*(1.-smoothstep(75.,95.,h)));
     }
     if(halo>0.){
      // Exposed for the dark hull, the air at the limb burns out into a broad blue band.
      if(hit>0.){float face=max(0.,dot(-d,normalize(vec3(0.,RG+h,0.)+d*hit)));
       float lum=dot(ground,vec3(.3,.59,.11));ground=mix(ground,vec3(.035,.10,.33)*.8+lum*vec3(.62,.86,1.22)*(.35+.65*halo),.75);air*=mix(vec3(.28,.52,.95),vec3(1.),halo);
       air+=vec3(.10,.30,.95)*pow(1.-face,5.)*.9*halo;}
      else{float up_=d.y>0.?1e3:max(0.,(RG+h)*sqrt(max(0.,1.-d.y*d.y))-RG);air+=vec3(.05,.22,1.)*(1.1*exp(-up_/13.)+.10*exp(-up_/30.)*smoothstep(h*.95,h*.4,up_));}
     }
     vec3 veil=mix(thr,vec3(dot(thr,vec3(.2,.55,.25))),.5);
     col=mix(col,ground*veil+air,high);
     disc*=thr;
    }
    if(hit<0.)col+=disc*(1.-smoothstep(9000.,14000.,alt)*.2)*sunThrough(h,max(.0,sun.y));
    // Polariser and lens falloff of the programme's cameras darken one side of the sky.
    col*=skyTone*mix(1.,skyLean.w,smoothstep(-.45,.45,dot(d,skyLean.xyz)));
    if(wallOn.x>0.){
     vec2 uv=gl_FragCoord.xy/frame;uv.x=(uv.x-.5)*min(1.,frame.x/frame.y*.5625)+.5;uv.y=1.-uv.y;
     vec2 g=clamp((uv*vec2(1280.,720.)-vec2(30.))/vec2(1220.,540.),0.,1.)*2.;
     // One smooth surface through all nine samples.
     vec3 a=vec3((g.x-1.)*(g.x-2.)*.5,g.x*(2.-g.x),g.x*(g.x-1.)*.5),b=vec3((g.y-1.)*(g.y-2.)*.5,g.y*(2.-g.y),g.y*(g.y-1.)*.5);
     vec3 w=vec3(0.);
     for(int i=0;i<9;i++)w+=wall[i]*a[i%3]*b[i/3];
     // The grade darkens the corners again later, so lift them by the same amount here.
     w=max(w,vec3(0.))/(1.-edge*dot(uv-.5,uv-.5));
     float light;vec2 px=uv*vec2(1280.,720.);
     if(sunSpot.z>0.){
      float r=length(px-sunSpot.xy);
      w+=sunSpot.z*(vec3(6.,5.8,5.4)*smoothstep(46.,14.,r)+vec3(2.1,2.1,2.05)*exp(-r/30.)*(1.+.35*cos(atan(px.y-sunSpot.y,px.x-sunSpot.x)*8.+.6))+vec3(.55,.57,.57)*exp(-r/80.)+vec3(.20,.21,.21)*exp(-r/210.));
     }
     if(wallOn.w>0.){
      // High haze is streaked, never a plain gradient.
      vec2 h=px/vec2(620.,430.);h+=.25*(vec2(texture(field,vec3(h*.4,.1)).r,texture(field,vec3(h*.4,.6)).r)-.5);
      float n=texture(field,vec3(h*.55+clock*.0006,.3)).r*.6+texture(field,vec3(h*1.7,.7)).r*.28+texture(field,vec3(h*4.4,.4)).r*.12;
      w*=mix(1.,.62+.80*n,wallOn.w*smoothstep(350.,900.,px.x+(300.-px.y)*.3));
     }
     float k=puffs(px,light);
     w=mix(w,mix(w*1.15,vec3(.62,.60,.57),clamp(light,0.,1.)*.88),k*.92*wallOn.z);
     if(wallOn.y>-900.){
      // Cloud bank sliding past the long lens.
      vec2 q=px/420.;q.x-=clock*.02;
      float n=texture(field,vec3(q*.34,.2)).r*.66+texture(field,vec3(q*.80,.5)).r*.27+texture(field,vec3(q*1.9,.8)).r*.06+texture(field,vec3(q*4.,.3)).r*.01;
      float d=(wallOn.y-px.x)/190.+(n-.5)*3.;
      float m=(texture(field,vec3(q*.34+vec2(-.02,.02),.2)).r-texture(field,vec3(q*.34,.2)).r)*.7;
      w=mix(w,mix(vec3(.13,.135,.135),vec3(.30,.31,.29),clamp(.35+m*1.6+d*.22,0.,1.)),smoothstep(0.,.62,d));
     }
     col=w;
    }
    gl_FragColor=vec4(col,1.);
   }`,
    }),
  )
  sky.frustumCulled = false
  sky.castShadow = sky.receiveShadow = false
  sky.renderOrder = -99
  return sky
}
