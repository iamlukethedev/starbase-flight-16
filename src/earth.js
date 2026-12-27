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
        `varying vec3 dir;uniform mat3 gaze;uniform sampler2D earth,cloud,noiseTex;uniform highp sampler3D field;
   uniform float alt,day;uniform vec3 sun,skyTone;uniform vec4 skyLean;
   uniform float clock;uniform sampler2D deltaMap;uniform highp sampler2D shoreTex;uniform float show,rising,halo;uniform vec4 landTone;uniform vec3 sunSpot;uniform float edge;uniform vec3 wall[9];uniform vec4 wallOn;uniform vec2 frame;uniform vec4 puff[6];
   float puffs(vec2 p,out float light){
    // Distant cumulus painted at its measured place: heaped tops, flat grey bases, lit from the upper left.
    float a=0.;light=0.;
    for(int i=0;i<6;i++){
     vec4 b=puff[i];
     if(b.z<1.)continue;
     vec2 o=p-b.xy;
     // Stubby clouds lean up to the right, long ones lie level.
     o.y+=o.x*.17*smoothstep(4.4,2.2,b.z/b.w);
     vec2 q=o/b.zw;
     if(dot(q,q)>5.)continue;
     // The detail belongs to the cloud and travels with it.
     vec2 w=o/clamp(b.w*9.,190.,460.)+float(i)*3.17+.4;
     float n1=texture(field,vec3(w,.3)).r-.5,n2=texture(field,vec3(w*2.3,.6)).r-.5,n3=texture(field,vec3(w*5.3+n2*.2,.2)).r-.5,n4=texture(field,vec3(w*12.,.8)).r-.5;
     vec2 e=vec2(-.030,-.045);
     float up=(texture(field,vec3(w+e,.3)).r-.5-n1)*1.1+(texture(field,vec3((w+e*.5)*2.3,.6)).r-.5-n2)*.55;
     float d=1.30-length(q*vec2(1.,q.y>0.?1.30:1.))+n1*.95+n2*.50+n3*.19+n4*.06;
     float k=smoothstep(-.10,1.02,d);k*=(.62+.38*k)*mix(.58,1.,smoothstep(13.,46.,b.w));
     float l=clamp(.63-q.y*.42-q.x*.12-up*1.7+n3*.15,.24,1.02)*(1.55-p.x*(1.25-p.x*.00039)/1280.)*mix(1.,1.4,smoothstep(58.,72.,b.w));
     light=mix(light,l,k);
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
   vec2 w_(vec2 q){return q+(vec2(texture(field,vec3(q/140.,.33)).r,texture(field,vec3(q/140.,.83)).r)-.5)*22.;}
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
    float falling=step(.3,halo)*step(halo,.4);
    if(show>.5&&length(q)<1500.){
     vec3 near=coastland(q,px,sea);
     {float g=dot(near,vec3(.3,.59,.11));near=mix(near,vec3(g)*vec3(.96,1.,1.10),.42*smoothstep(9000.,15000.,alt));}
     // Farm blocks inland, and shoals and channels showing through the bay.
     if(falling>0.){
      // Holdings of no two shapes: nearest of scattered seeds, on ground bent out of true.
      vec2 bent=q+4.5*(vec2(texture(field,vec3(q/19.,.12)).r,texture(field,vec3(q/19.+.4,.58)).r)-.5);
      vec2 f=mat2(.91,.41,-.41,.91)*bent/3.,cell=floor(f);
      float best=9.,k=0.;
      for(int i=-1;i<2;i++)for(int j=-1;j<2;j++){
       vec2 id=cell+vec2(i,j);
       vec3 r=fract(sin(vec3(dot(id,vec2(127.1,311.7)),dot(id,vec2(269.5,183.3)),dot(id,vec2(12.9,78.2))))*43758.5453);
       vec2 o=f-id-r.xy;
       // Boxy distances keep the straight fence lines of fields.
       float far=max(abs(o.x)*(.7+.6*r.z),abs(o.y)*(1.3-.6*r.z));
       if(far<best){best=far;k=fract(r.z*7.31);}
      }
      float off_=q.x-shoreKm(q.y),farm=smoothstep(-14.,-24.,off_)*smoothstep(.36,.52,texture(field,vec3(q/47.,.66)).r)*(1.-smoothstep(1.,3.,px));
      near*=mix(1.,.52+1.6*k*k,farm*(.55+.45*texture(field,vec3(q/9.,.44)).r));
      float relief_=texture(field,vec3(q/13.,.24)).r*.65+texture(field,vec3(q/4.3,.91)).r*.35;
      near*=1.+2.4*(relief_-.5)*smoothstep(-26.,-12.,off_)*smoothstep(1.,-3.,off_);
      // The lagoon behind the barrier island, ragged on its landward side, with pale shoals.
      float wide_=off_+(relief_-.5)*13.,bay=smoothstep(-13.,-11.,wide_)*smoothstep(-1.,-2.2,off_);
      float shoal=smoothstep(.46,.68,texture(field,vec3(vec2(off_/23.,q.y/131.),.47)).r*.75+relief_*.25);
      near=mix(near,mix(vec3(0.,.004,.02),vec3(.20,.19,.16),shoal),bay);
      near=mix(near,vec3(.36,.33,.26),smoothstep(-2.2,-1.6,off_)*smoothstep(0.,-.5,off_)*smoothstep(.3,.6,relief_));
     }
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
    // From the booster's camera at altitude the deck is almost unbroken: granules and thin streaks.
    float high_=step(.9,halo),crumple=.5;
    if(high_>0.){
     vec2 a_=mat2(.86,.51,-.51,.86)*w_(q),b_=mat2(.96,-.28,.28,.96)*w_(q);
     vec3 fade=1.-smoothstep(vec3(3.,1.2,.5),vec3(11.,4.5,2.),vec3(px));
     float grain_=mix(.5,texture(field,vec3(a_/27.,.31)).r,fade.x)*.5+mix(.5,texture(field,vec3(b_/10.,.63)).r,fade.y)*.32+mix(.5,texture(field,vec3(a_.yx/4.1,.87)).r,fade.z)*.18;
     float body_=texture(field,vec3(q/390.,.53)).r;
     float streak=texture(field,vec3(a_.x/540.,a_.y/34.,.19)).r*.65+texture(field,vec3(a_.x/170.,a_.y/11.,.44)).r*.35;
     float puff_=smoothstep(.49,.60,grain_+(body_-.5)*.5);
     od=od*.18+puff_*(.55+.6*body_)+smoothstep(.5,.78,streak)*.3+smoothstep(.45,.75,body_)*.14;
     // Crumpled cells a few kilometres across, clumped, faded out before they alias toward the limb.
     vec2 crinkle=mix(q,w_(q),.35);
     float clump=smoothstep(.38,.62,texture(field,vec3(a_/58.,.57)).r);
     crumple=mix(.5,texture(field,vec3(mat2(.96,-.28,.28,.96)*crinkle/6.4,.27)).r,1.-smoothstep(.5,1.5,px))*.6+mix(.5,texture(field,vec3(mat2(.86,.51,-.51,.86)*crinkle/2.4,.71)).r,1.-smoothstep(.18,.65,px))*.4;
     crumple=mix(.5,crumple,.35+.65*clump);
     od=od*(.45+1.1*smoothstep(.36,.62,crumple))+smoothstep(.55,.70,crumple)*.3;
    }
    // The long bank off the coast has a torn, hard edge at this exposure.
    if(falling>0.&&od>.01){
     float torn=texture(field,vec3(q/17.,.37)).r*.6+texture(field,vec3(q/5.5,.71)).r*.4;
     od=smoothstep(.02,.22,od+(torn-.53)*.9)*(.5+od);
    }
    float c=1.-exp(-od*2.6);
    // Neighbouring depth toward the sun shades the lee side; farther depth casts on the sea.
    float lee=max(0.,cover(st,q+up*2.6,px)-od*.55)+max(0.,cover(st,q+up*7.,px)-od)*.8;
    float shade=1.-exp(-cover(st,q+up*4.5,px)*2.);if(show>.5){shade*=.0;lee*=.35;}
    col*=1.-.60*shade;
    if(high_>0.)col=col*.6+vec3(.022,.064,.21)*light*.5;
    float lit=mix(.60,1.12,smoothstep(.05,.9,od))*exp(-lee*1.25);
    vec3 top=vec3(.90,.92,.95)*(light*1.15*lit+ambient*1.15);
    if(high_>0.)top*=vec3(.84,.91,1.08)*(.55+.9*texture(field,vec3(q/13.,.9)).r)*(.55+.9*smoothstep(.3,.7,crumple));
    return mix(col,top,c*.97);
   }
   // Entry, seen back along the hull: colour by distance from the limb, in picture pixels,
   // positive out to space. One broken wedge of cloud lies on a plain azure sea.
   // The grade deepens saturated blues, so they go in a little greyer than they were read.
   vec3 tone(vec3 c){c=mix(c,vec3(dot(c,vec3(.3,.59,.11))),.22);return pow(c/255.,vec3(2.2))*.9;}
   // Smooth value noise in picture space; the baked field steps visibly when stretched.
   float soft(vec2 p){
    vec2 i=floor(p),f=fract(p),u=f*f*(3.-2.*f);
    #define H(o) fract(sin(dot(i+o,vec2(127.1,311.7)))*43758.5453)
    return mix(mix(H(vec2(0.,0.)),H(vec2(1.,0.)),u.x),mix(H(vec2(0.,1.)),H(vec2(1.,1.)),u.x),u.y);
   }
   vec3 entrySky(float s,vec3 d,vec3 q){
    vec2 uv=gl_FragCoord.xy/frame;uv.x=(uv.x-.5)*min(1.,frame.x/frame.y*.5625)+.5;
    vec2 px=vec2(uv.x,1.-uv.y)*vec2(1280.,720.);
    vec3 c=tone(vec3(196.,212.,232.));
    s+=28.*smoothstep(0.,30.,s);
    if(s>0.){
     c=mix(c,tone(vec3(142.,188.,236.)),smoothstep(3.,34.,s));
     c=mix(c,tone(vec3(80.,136.,216.)),smoothstep(30.,80.,s));
     c=mix(c,tone(vec3(38.,82.,170.)),smoothstep(72.,150.,s));
     c=mix(c,tone(vec3(14.,41.,114.)),smoothstep(140.,255.,s));
     c=mix(c,tone(vec3(5.,17.,66.)),smoothstep(250.,380.,s));
     c=mix(c,tone(vec3(1.,4.,22.)),smoothstep(370.,520.,s));
     c+=vec3(.16,.09,.02)*exp(-pow((s-4.)/6.,2.));
     return c;
    }
    float in_=-s;
    c=mix(c,tone(vec3(156.,192.,230.)),smoothstep(2.,30.,in_));
    c=mix(c,tone(vec3(100.,150.,204.)),smoothstep(25.,100.,in_));
    c=mix(c,tone(vec3(70.,118.,174.)),smoothstep(90.,230.,in_));
    c=mix(c,tone(vec3(38.,78.,126.)),smoothstep(220.,500.,in_));
    float n=texture(field,q/97.).r*.55+texture(field,q/31.+.3).r*.3+texture(field,q/11.+.7).r*.15;
    c*=.94+.12*n;
    // Right-hand edge of the wedge, traced row by row, then torn by noise.
    float y=px.y,right=mix(830.,735.,smoothstep(300.,390.,y));
    right=mix(right,690.,smoothstep(390.,430.,y));right=mix(right,545.,smoothstep(430.,485.,y));
    right=mix(right,420.,smoothstep(485.,560.,y));right=mix(right,318.,smoothstep(560.,625.,y));
    vec2 way=vec2(-.83,.56),at=vec2(dot(px,way),dot(px,vec2(.56,.83)));
    // Fibres drawn out along the wind, bent gently so that no two run quite parallel.
    float bend=soft(px/140.)-.5,fine=soft(px/23.+4.);
    vec2 w=at+vec2(30.*(fine-.5),34.*bend+9.*(soft(px/47.+9.)-.5));
    float row=soft(w/vec2(150.,24.))*.5+soft(w/vec2(70.,9.)+17.)*.32+soft(w/vec2(34.,4.5)+31.)*.18;
    float fleck=texture(field,vec3(px/54.,.83)).r*.55+texture(field,vec3(px/19.,.11)).r*.45;
    float tuft=soft(px/38.+2.)*.6+fine*.4;
    float inside=(right-px.x)/110.+(row-.5)*2.6+(tuft-.5)*1.6;
    // Small soft tufts in rows, finer toward the limb, fraying into single threads at the edge.
    float grain=soft(w/vec2(17.,7.)+51.)*.55+soft(w/vec2(8.,4.)+77.)*.3+soft(px/3.5)*.15;
    inside+=(grain-.5)*2.4;
    float deck=smoothstep(-.5,1.6,inside)*smoothstep(4.,45.,in_)*(1.-smoothstep(590.,665.,y));
    deck*=.2+.8*smoothstep(.30,.68,row*.34+tuft*.16+grain*.5);
    // A few lone puffs low on the right.
    float puffs_=0.;
    vec3 lone[7]=vec3[7](vec3(1068.,568.,17.),vec3(1092.,578.,12.),vec3(1052.,549.,8.),vec3(1192.,451.,12.),vec3(1216.,486.,8.),vec3(984.,606.,11.),vec3(874.,662.,19.));
    for(int i=0;i<7;i++){vec2 o=(px-lone[i].xy)/lone[i].z;puffs_=max(puffs_,smoothstep(.15,.85,1.2-length(o*vec2(.85,1.15))+(fleck-.5)*3.));}
    vec3 cream=mix(tone(vec3(232.,230.,222.)),tone(vec3(158.,176.,200.)),smoothstep(380.,800.,px.x+(row-.5)*260.));
    c=mix(c,cream,clamp(deck,0.,1.)*.95);
    return mix(c,tone(vec3(150.,168.,190.)),puffs_*.8);
   }
   void main(){
    // The hull camera's fit turns and magnifies what lies behind the ship; elsewhere it is one.
    vec3 d=normalize(gaze*dir);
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
       air+=vec3(.10,.30,.95)*pow(1.-face,5.)*.9*halo;
       // Over-exposed toward the limb, where the whole deck turns white-cyan.
       air+=vec3(.12,.26,.46)*pow(1.-face,2.4)*step(.9,halo);}
      else{float up_=d.y>0.?1e3:max(0.,(RG+h)*sqrt(max(0.,1.-d.y*d.y))-RG);air+=vec3(.05,.22,1.)*(1.1*exp(-up_/13.)+.10*exp(-up_/30.)*smoothstep(h*.95,h*.4,up_));
       // A veil of blue scattered inside the lens beyond the limb.
       float tangent_=max(0.,(RG+h)*sqrt(max(0.,1.-d.y*d.y))-RG);
       if(d.y<0.)air+=vec3(.004,.012,.055)*exp(-max(0.,tangent_-10.)/34.)*step(.9,halo);}
     }
     vec3 veil=mix(thr,vec3(dot(thr,vec3(.2,.55,.25))),.5);
     col=mix(col,ground*veil+air,high);
     disc*=thr;
     if(abs(halo-.8)<.05){
      float above=asin(clamp(d.y,-1.,1.))+acos(RG/(RG+h));
      col=entrySky(above/max(1e-6,length(dFdx(d))*frame.x/1280.),d,vec3(normalize(vec3(0.,RG+h,0.)+d*max(hit,0.)).xz*6371.,.4));
      disc*=0.;
     }
    }
    if(hit<0.)col+=disc*(1.-smoothstep(9000.,14000.,alt)*.2)*sunThrough(h,max(.0,sun.y));
    // The camera on the hull climbing away exposes the ground well up, with a thin bright beach,
    // air that thickens to the right and, near staging, the sun coming off the water at the top right.
    float hull=step(.5,show)*step(.5,rising)*step(landTone.a,.5)*step(landTone.r,.5)*smoothstep(12000.,17000.,alt);
    if(hull>0.){
     vec2 uv=gl_FragCoord.xy/frame;uv.x=(uv.x-.5)*min(1.,frame.x/frame.y*.5625)+.5;
     vec2 at=vec2(uv.x,1.-uv.y)*vec2(1280.,720.);
     if(hit>0.){
      vec3 p=normalize(vec3(0.,RG+h,0.)+d*hit);
      vec2 q=mat2(.40,-.9165,-.9165,-.40)*p.xz*6371.+vec2(day*40000.,0.);
      float wide=hit*.0011/max(.05,dot(-d,p)),off=q.x-shoreKm(q.y);
      float line=1.-smoothstep(wide*.35,wide*1.25+.03,abs(off));
      // Toward staging the country keeps more of its darks than the water beside it.
      float inland=step(off,0.)*smoothstep(27000.,40000.,alt);
      vec3 up_=col*mix(vec3(1.50,1.62,1.68),vec3(1.34,1.40,1.48),inland);
      up_=max(vec3(0.),mix(up_,vec3(.09,.17,.40)+(up_-vec3(.09,.17,.40))*1.3,inland));
      // Toward the right the thick air is already pale, and only turns bluer.
      up_=mix(up_,col*vec3(1.0,1.08,1.42),smoothstep(750.,1200.,at.x));
      col=mix(col,up_,hull);
      col=mix(col,vec3(.40,.47,.60),line*.8*hull);
     }
     vec2 o=(at-vec2(1245.,-5.))/vec2(175.,75.);
     col=mix(col,vec3(.95,.97,1.),.88*exp(-dot(o,o))*smoothstep(27000.,33000.,alt)*(1.-smoothstep(36000.,41000.,alt))*hull);
     vec2 side=(at-vec2(1290.,255.))/vec2(110.,130.);
     col=mix(col,vec3(.15,.19,.34),exp(-dot(side,side))*smoothstep(36000.,41000.,alt)*hull);
    }
    // Polariser and lens falloff of the programme's cameras darken one side of the sky.
    col*=skyTone*mix(1.,skyLean.w,smoothstep(-.45,.45,dot(d,skyLean.xyz)));
    if(wallOn.x>0.){
     vec2 uv=gl_FragCoord.xy/frame;uv.x=(uv.x-.5)*min(1.,frame.x/frame.y*.5625)+.5;uv.y=1.-uv.y;
     vec2 g=clamp((uv*vec2(1280.,720.)-vec2(30.))/vec2(1220.,540.),0.,1.)*2.;
     // One smooth surface through all nine samples.
     vec3 a=vec3((g.x-1.)*(g.x-2.)*.5,g.x*(2.-g.x),g.x*(g.x-1.)*.5),b=vec3((g.y-1.)*(g.y-2.)*.5,g.y*(2.-g.y),g.y*(g.y-1.)*.5);
     vec3 w=vec3(0.);
     for(int i=0;i<9;i++)w+=wall[i]*a[i%3]*b[i/3];
     // Where the light climbs steeply the parabola dips below both neighbours; hold it up.
     vec2 q=clamp(g,0.,1.999),e=fract(q);int at=int(q.x)+3*int(q.y);
     vec3 flat4=mix(mix(wall[at],wall[at+1],e.x),mix(wall[at+3],wall[at+4],e.x),e.y);
     w=max(w,flat4*.74);
     // The grade darkens the corners again later, so lift them by the same amount here.
     w=max(w,vec3(0.))/(1.-edge*dot(uv-.5,uv-.5));
     float light;vec2 px=uv*vec2(1280.,720.);
     if(sunSpot.z>0.){
      float r=length(px-sunSpot.xy);
      float a=atan(px.y-sunSpot.y,px.x-sunSpot.x);
      // Aperture blades: seven thin, uneven rays around a small burnt-out core.
      float ray=pow(.5+.5*cos(a*7.+1.1),4.)*(.55+.45*sin(a*3.+.7))+pow(.5+.5*cos(a*14.+.4),6.)*.14;
      // A broad burnt disc in a soft wide bloom; the blades barely show.
      w+=sunSpot.z*(vec3(6.,5.8,5.4)*smoothstep(46.,20.,r)+vec3(1.9,1.86,1.7)*exp(-max(0.,r-30.)/13.)+vec3(.3,.29,.26)*ray*exp(-max(0.,r-28.)/30.)+vec3(.22,.226,.232)*exp(-r/95.)+vec3(.085,.09,.096)*exp(-r/300.));
     }
     if(wallOn.w>0.){
      // High haze is streaked, never a plain gradient.
      vec2 h=px/vec2(620.,430.);h+=.25*(vec2(texture(field,vec3(h*.4,.1)).r,texture(field,vec3(h*.4,.6)).r)-.5);
      float n=texture(field,vec3(h*.55+clock*.0006,.3)).r*.6+texture(field,vec3(h*1.7,.7)).r*.28+texture(field,vec3(h*4.4,.4)).r*.12;
      w*=mix(1.,.62+.80*n,wallOn.w*smoothstep(350.,900.,px.x+(300.-px.y)*.3));
     }
     if(wallOn.w<0.){
      float n=texture(field,vec3(px/vec2(520.,900.),.4+clock*.004)).r;
      w*=1.-vec3(.10,.11,.14)*smoothstep(135.,0.,abs(px.x-745.+(n-.5)*70.))*(.6+.8*n);
      if(wallOn.w<-1.5)w*=.03+.97*smoothstep(55.,165.,px.y+70.*pow((px.x-640.)/640.,2.)+18.*n);
     }
     float k=puffs(px,light);
     w=mix(w,mix(w*1.15,vec3(.62,.60,.57),clamp(light,0.,1.6)*.88),k*.94*wallOn.z);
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
