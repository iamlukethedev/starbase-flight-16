import { lean } from './lean'
import * as T from 'three'
import { later } from './later'
import { X, Y, W, H, low, high } from './climbsheets'
export { X, Y, W, H }

// Takes the soft shapes of climbsheets.js; the graphics card breaks their edges into inlets and lobes,
// fills the masses with their own grain and lays the surf, once for each painting.
const SIZE = lean ? [1560, 960] : [3120, 1920]

const bake = `precision highp float;
uniform sampler2D base,wet,land,fen,over;uniform vec2 shore[16],ridge[8];uniform int ns,nr;uniform vec2 fray;uniform float tight;
uniform vec3 pond,rim,scrub,pale,field[4],sea[3],foam;varying vec2 at;
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f*=f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
}
float fbm(vec2 p){
 float v=0.,a=.5;
 for(int i=0;i<5;i++){v+=a*noise(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}
 return v/.97;
}
vec2 uvOf(vec2 p){return vec2((p.x-(${X}.))/${W}.,1.-(p.y-(${Y}.))/${H}.);}
// Distance from a traced line, signed by the side of it, and how far along it.
vec3 along(vec2 p,vec2 a,vec2 b,vec3 best,inout float run){
 vec2 e=b-a;float l=length(e),h=clamp(dot(p-a,e)/(l*l),0.,1.);vec2 d=p-a-e*h;
 float q=length(d);
 if(q<best.x)best=vec3(q,run+h*l,sign(e.x*d.y-e.y*d.x));
 run+=l;return best;
}
// The nearest of the round lobes scattered over a grid, only where the mask allows them.
float lobes(vec2 p,float cell,float seed,float swell){
 vec2 i=floor(p/cell);float m=0.;
 for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
  vec2 c=i+vec2(x,y);
  vec2 o=(c+vec2(hash(c+seed),hash(c+seed+19.)))*cell;
  float k=texture2D(wet,uvOf(o)).g;
  float h=hash(c+seed+41.);
  if(k<.12||hash(c+seed+7.)>k*.62-.04)continue;
  float r=cell*(.22+.74*h*h)*swell;
  vec2 d=p-o;
  // Drawn out across the line of the chain.
  d=vec2(dot(d,vec2(.45,.89))*.68,dot(d,vec2(-.89,.45))*1.12);
  m=max(m,smoothstep(1.,-1.,length(d)-r));
 }
 return m;
}
void main(){
 vec2 p=vec2(${X}.,${Y}.)+vec2(at.x,1.-at.y)*vec2(${W}.,${H}.);
 // Three depths of warping: the sweep of a shore, its inlets, and the fray of its edge.
 vec2 w1=(vec2(fbm(p*.011),fbm(p*.011+37.))-.5)*30.;
 vec2 w2=(vec2(fbm(p*.045+5.),fbm(p*.045+53.))-.5)*13.;
 vec2 w3=(vec2(noise(p*.23),noise(p*.23+11.))-.5)*4.;
 vec2 w=p+w1+w2+w3;
 vec3 c=texture2D(base,uvOf(p+w1*1.5+w2)).rgb;
 // Smooth tonal drift over the open ground, warmer and cooler, and a fine sensor grain.
 float t=fbm((p+w1*3.)*.006+3.);
 c*=mix(vec3(.93,.93,.97),vec3(1.08,1.04,.98),smoothstep(.3,.7,t));
 c*=1.+(fbm((p+w2*3.)*.022)-.5)*.16+(noise(p*.6)-.5)*.05;
 vec3 land3=texture2D(land,uvOf(p+w2+w3)).rgb;
 // Creek country: thin branching channels where a warped field crosses its middle.
 float marsh=texture2D(fen,uvOf(p+w1)).r;
 if(marsh>0.){
  vec2 q=p+w1*2.2+w2*1.6;
  float k=fbm(q*.017);
  float creek=smoothstep(.022,.006,abs(k-.5))+smoothstep(.03,.008,abs(fbm(q*.05+9.)-.5))*.6*smoothstep(.16,.02,abs(k-.5));
  float pool=smoothstep(.60,.64,fbm(q*.028+71.));
  c=mix(c,c*vec3(1.22,1.18,1.10),marsh*smoothstep(.45,.7,fbm(q*.03+4.)));
  c=mix(c,pond*1.05,marsh*clamp(creek*.85+pool*.8,0.,1.));
 }
 // Field and track lines, parallel to the ridge and bending with it.
 if(land3.r>.02){
  vec3 best=vec3(1e5,0.,1.);float run=0.;
  for(int i=0;i<7;i++){if(i+1>=nr)break;best=along(p+w3*.6,ridge[i],ridge[i+1],best,run);}
  float n=best.x*best.z;
  float k=noise(vec2(n*.085,best.y*.0008));
  float k2=noise(vec2(n*.29+31.,best.y*.0012));
  vec3 f=mix(field[0],field[1],smoothstep(.35,.65,k));
  f=mix(f,field[2],smoothstep(.55,.75,noise(vec2(n*.04+7.,best.y*.001))));
  f=mix(f,field[3],smoothstep(.72,.82,k2));
  f=mix(f,field[0]*.75,smoothstep(.24,.14,k2));
  c=mix(c,f*(.97+.06*noise(p*.12)),smoothstep(.2,.8,land3.r)*.6);
 }
 // Flats the ebb has marked: darker swirls drawn out down the slope, and hair-thin silver runs.
 vec3 fen3=texture2D(fen,uvOf(p+w1)).rgb;
 if(fen3.b>.02){
  vec2 q=mat2(.8,.6,-.6,.8)*(p+w1*3.+w2*1.5);
  float k=fbm(q*vec2(.022,.008)+19.);
  c=mix(c,c*vec3(.78,.81,.90),fen3.b*smoothstep(.50,.68,k));
  c=mix(c,c*vec3(1.14,1.14,1.15),fen3.b*smoothstep(.48,.30,k));
  float run_=abs(fbm(q*vec2(.03,.014)+w2*.02+5.)-.5);
  c=mix(c,vec3(.64,.69,.74),fen3.b*smoothstep(.016,.003,run_)*smoothstep(.45,.65,fbm(q*.012+31.))*.75);
 }
 vec3 m=texture2D(wet,uvOf(w)).rgb;
 // Sediment: a pale sheet with a soft outline and faint veins.
 float s=m.b+(fbm(p*.035+13.)-.5)*.75;
 float sheet=smoothstep(.24,.76,s+(fbm(p*.11+w2*.02)-.5)*.3);
 vec3 silt=pale*(.93+.16*fbm((p+w2*4.)*.03+2.));
 silt=mix(silt,c,smoothstep(.028,.0,abs(fbm(p*.04+w1*.04+61.)-.5))*.55);
 c=mix(c,silt,sheet*(.45+.35*fbm(p*.02+29.)));
 c*=1.-.04*smoothstep(.12,.0,abs(s-.40));
 // Ponds: scalloped by rounded bites, pale at the brim, deeper in the middle.
 float v=texture2D(wet,uvOf(p+w1*.35+w2*.8+w3)).r;
 if(v>.02){
  float bite=noise(p*.075)+.5*noise(p*.17+3.);
  float e=v+(bite-.75)*.34;
  float brim=smoothstep(.22,.40,e)*(1.-smoothstep(.47,.52,e));
  c=mix(c,rim*(.92+.16*noise(p*.3)),brim*.8);
  vec3 deep=mix(pond*1.18,pond*.78,smoothstep(.55,1.,v+(fbm(p*.03)-.5)*.6));
  deep*=1.+(fbm((p+w1*4.)*.05)-.5)*.22;
  c=mix(c,deep,smoothstep(.47,.53,e));
 }
 // Mangroves: chains of dark round lobes, large and small.
 float g=m.g*(.55+.9*fbm(p*.018+66.));
 if(texture2D(wet,uvOf(p)).g>.01||g>.01){
  vec2 q=p+w2*.3+w3;
  float clump=max(lobes(q,27.,1.,1.),max(lobes(q,13.,2.,1.),lobes(q,6.,3.,1.05)));
  clump=max(clump,smoothstep(.93,1.08,g+(fbm(p*.09)-.5)*.9));
  vec3 leaf=scrub*(.82+.4*noise(q*.21))*(1.+.25*smoothstep(.55,.75,fbm(q*.07+8.)));
  c=mix(c,c*vec3(.84,.88,.84),smoothstep(.05,.5,g)*(1.-clump)*smoothstep(.4,.6,fbm(q*.08)));
  c=mix(c,leaf,clump*.95);
 }
 // Islands of scrub: torn at every size, brown violet, a little olive here and there.
 {
  float g=texture2D(fen,uvOf(p+w2*.45+w3*1.3)).g;
  if(g>.02){
   float e=g+(noise(p*.085)-.5)*.62+(noise(p*.21+7.)-.5)*.44+(noise(p*.5+3.)-.5)*.3;
   vec3 leaf=mix(scrub,scrub*vec3(1.08,1.11,.93),smoothstep(.60,.80,fbm(p*.022+55.)));
   leaf*=.78+.34*noise(p*.4)+.18*noise(vec2(dot(p,vec2(.7,.7))*.09,dot(p,vec2(-.7,.7))*.4));
   c=mix(c,c*vec3(.84,.83,.86),smoothstep(.12,.45,e)*.6);
   c=mix(c,leaf,smoothstep(.42,.54,e)*.96);
  }
 }
 // The belt behind the beach: brown grey scrub in soft streaks along the shore.
 if(land3.g>.02){
  vec2 q=mat2(.73,.68,-.68,.73)*(p+w2+w3);
  float k=fbm(q*vec2(.018,.11));
  float d=clamp(land3.g*(.3+1.7*smoothstep(.3,.7,fbm(q*.03+44.))),0.,1.);
  c=mix(c,vec3(.27,.25,.28)*(.45+1.15*k),d*.85);
  c*=1.+(noise(p*.55)-.5)*.3*d;
 }
 vec4 o=texture2D(over,uvOf(p+w3*fray.x+w2*fray.y));
 c=mix(c,o.rgb*(.94+.12*noise(p*.4)),o.a);
 // The smoke's shadow, painted where the low sun laid it.
 if(land3.b>.0){
  float k=texture2D(land,uvOf(p+w1*.8+w2*1.4)).b+(fbm(p*.03+23.)-.5)*.5;
  c*=mix(vec3(1.),vec3(.40,.50,.82),smoothstep(.25,.75,k));
 }
 // The coast. Out from it: beach, shallow water, deep water, and the surf in ragged rows.
 {
  vec3 best=vec3(1e5,0.,1.);float run=0.;
  vec2 q=p+w2*.55+w3*.6;
  for(int i=0;i<15;i++){if(i+1>=ns)break;best=along(q,shore[i],shore[i+1],best,run);}
  float d=-best.x*best.z,u=best.y;
  if(d>-30.){
   float wide=noise(vec2(u*.012,2.));
   float beach=smoothstep(-13.-12.*wide,-7.,d);
   c=mix(c,rim*(.86+.22*noise(vec2(u*.05,d*.3))),beach*.9);
   c=mix(c,c*.6,smoothstep(.64,.74,noise(q*.42))*beach*smoothstep(1.,-6.,d));
   if(d>-3.){
    float far=d+(fbm(p*.008+90.)-.5)*60.;
    vec3 water=mix(sea[0],sea[1],smoothstep(10.,95.,far));
    water=mix(water,sea[2],smoothstep(90.,330.,far));
    water*=1.+(fbm(vec2(u*.02,d*.075)+w1*.05)-.5)*.17+(noise(vec2(u*.09,d*.27))-.5)*.07;
    c=mix(c,water,smoothstep(-2.,3.,d));
    float white=0.;
    // Three breaker rows, each wandering, swelling and torn, with its foam dragging shoreward.
    for(int k=0;k<3;k++){
     float f=float(k);
     float mid=mix(k==0?5.:k==1?22.:43.,k==0?3.:k==1?13.:24.,tight)+(fbm(vec2(u*.016,f*9.+1.))-.5)*(k==0?9.:20.)*(1.-.75*tight);
     float half_=(k==0?3.6:k==1?2.6:4.4)*(.25+1.7*noise(vec2(u*.027,f*5.+3.)))*(1.-.15*tight);
     float torn=smoothstep(.40,.56,fbm(vec2(u*.03,f*17.+40.))+(k==0?.16:0.))*(.45+.55*smoothstep(.3,.65,noise(q*.19+f*3.)));
     float x=d-mid+(fbm(q*.13+f*7.)-.5)*8.;
     float crest=smoothstep(half_,half_*.35,abs(x-half_*.25))*torn;
     float wash=smoothstep(-24.,-1.,x)*smoothstep(1.,-2.,x)*torn*smoothstep(.45,.72,fbm(vec2(u*.11,d*.05+f)+w3*.12));
     white=max(white,max(crest*(.62+.5*noise(q*.45)),wash*.62*(1.-.35*tight)));
    }
    float small=smoothstep(.70,.80,fbm(vec2(u*.033,d*.11)+w3*.1))*smoothstep(52.,66.,d)*smoothstep(150.,90.,d);
    white=max(white,small*.75*(1.-tight));
    // Broken water all across the surf zone, ragged at every size.
    float froth=fbm(vec2(u*.055,d*.085)+w2*.09)*.6+noise(q*.3)*.4;
    white=max(white,smoothstep(.50,.72,froth)*smoothstep(-2.,6.,d)*smoothstep(62.,18.,d)*.82*(1.-.45*tight));
    white=max(white,smoothstep(.62,.8,fbm(vec2(u*.08,d*.16)))*.3*smoothstep(0.,8.,d)*smoothstep(60.,42.,d)*(1.-tight));
    c=mix(c,foam,clamp(white*(1.+.55*tight),0.,1.));
   }
  }
 }
 gl_FragColor=vec4(c,1.);
}`

// The two paintings, made a piece at a time in idle moments so that no frame waits long for them.
// Gives back their textures at once, empty until painted, and `finish` for whoever needs them now.
const TILES = [4, 3]
export function paintings(renderer) {
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const u = {
    base: { value: null },
    wet: { value: null },
    land: { value: null },
    fen: { value: null },
    over: { value: null },
    shore: { value: Array.from({ length: 16 }, () => new T.Vector2()) },
    ridge: { value: Array.from({ length: 8 }, () => new T.Vector2()) },
    ns: { value: 0 },
    nr: { value: 0 },
    fray: { value: new T.Vector2() },
    tight: { value: 0 },
    pond: { value: new T.Vector3() },
    rim: { value: new T.Vector3() },
    scrub: { value: new T.Vector3() },
    pale: { value: new T.Vector3() },
    foam: { value: new T.Vector3() },
    field: { value: [0, 1, 2, 3].map(() => new T.Vector3()) },
    sea: { value: [0, 1, 2].map(() => new T.Vector3()) },
  }
  const material = new T.ShaderMaterial({
    uniforms: u,
    depthTest: false,
    depthWrite: false,
    vertexShader: `varying vec2 at;
void main(){at=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: bake,
  })
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), material)
  quad.frustumCulled = false
  scene.add(quad)
  // Colours are used as written, so they are taken apart by hand.
  const tone = (hex, out) => {
    const n = parseInt(hex.slice(1), 16)
    out.set((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255)
  }
  const compile = () => {
    const before = renderer.getRenderTarget()
    renderer.setRenderTarget(targets[0])
    renderer.compile(scene, camera)
    renderer.setRenderTarget(before)
  }
  const targets = [low, high].map(() => {
    const target = new T.WebGLRenderTarget(...SIZE, {
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
    })
    target.texture.anisotropy = 4
    // Ground beyond the edge of a painting is its own reflection, not a smear.
    target.texture.wrapS = target.texture.wrapT = T.MirroredRepeatWrapping
    return target
  })
  // Sheets as the worker hands them over. Without one that can paint they are drawn when their turn comes.
  const sheets = []
  let worker
  if (typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined') {
    worker = new Worker(new URL('./climbworker.js', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }) => sheets.push(data)
    worker.onerror = () => (worker = null)
  }
  const jobs = [compile]
  ;[low, high].forEach((paint, n) => {
    const target = targets[n]
    let drawn, maps
    jobs.push(
      Object.assign(() => (drawn = sheets[n] ?? paint()), { waits: () => worker && !sheets[n] }),
      () => {
        maps = drawn.canvases.map((c) => {
          const map = c.data ? new T.DataTexture(c.data, c.width, c.height) : new T.CanvasTexture(c)
          map.flipY = true
          map.magFilter = T.LinearFilter
          map.needsUpdate = true
          map.generateMipmaps = false
          map.minFilter = T.LinearFilter
          renderer.initTexture(map)
          return map
        })
        // Room for the smaller copies is set aside before the tiles are laid.
        renderer.initRenderTarget(target)
      },
    )
    const [across, down] = TILES,
      w = SIZE[0] / across,
      h = SIZE[1] / down
    for (let k = 0; k < across * down; k++)
      jobs.push(() => {
        const { shore, ridge, colours, sea, foam } = drawn
        ;[u.base.value, u.wet.value, u.land.value, u.fen.value, u.over.value] = maps
        shore.forEach((p, i) => u.shore.value[i].set(...p))
        ridge.forEach((p, i) => u.ridge.value[i].set(...p))
        u.ns.value = shore.length
        u.nr.value = ridge.length
        u.fray.value.set(...drawn.fray)
        u.tight.value = drawn.tight
        for (const name of ['pond', 'rim', 'scrub', 'pale']) tone(colours[name], u[name].value)
        colours.field.forEach((c, i) => tone(c, u.field.value[i]))
        sea.forEach((c, i) => tone(c, u.sea.value[i]))
        tone(foam, u.foam.value)
        const last = k === across * down - 1,
          before = renderer.getRenderTarget(),
          clear = renderer.autoClear
        target.scissor.set((k % across) * w, Math.floor(k / across) * h, w, h)
        target.scissorTest = true
        target.texture.generateMipmaps = last
        renderer.autoClear = false
        renderer.setRenderTarget(target)
        renderer.render(scene, camera)
        renderer.setRenderTarget(before)
        renderer.autoClear = clear
        if (last) for (const map of maps) map.dispose()
      })
  })
  jobs.push(() => {
    material.dispose()
    quad.geometry.dispose()
    worker?.terminate()
  })
  // One at a time, each asking for the next: `later` would start all of them together.
  let done = 0
  const step = () => done < jobs.length && jobs[done++]()
  const idle = () => {
    if (jobs[done]?.waits?.()) return later(idle)
    step()
    if (done < jobs.length) later(idle)
  }
  // Some drivers take half a second to get a shader this long ready, and only when it first draws. A single
  // point of it behind the loading cover costs nobody a frame.
  step()
  const before = renderer.getRenderTarget()
  targets[0].scissor.set(0, 0, 1, 1)
  targets[0].scissorTest = true
  targets[0].texture.generateMipmaps = false
  renderer.setRenderTarget(targets[0])
  renderer.render(scene, camera)
  renderer.setRenderTarget(before)
  later(idle)
  return {
    textures: targets.map((t) => t.texture),
    finish: () => {
      while (done < jobs.length) step()
    },
  }
}
