import * as T from 'three'
import { smooth } from './mission'
import { smoothNoise } from './column'
import { read, burnTele } from './shots'
// Fire, smoke and water that flash across the programme's long lenses for a second or two.
// Each entry is keyed in the picture's own 1280 by 720 pixels:
// time, x, y, half width, half height, turn (deg), opacity.
const kinds = { fire: 0, glow: 1, dust: 2, water: 3, ragged: 4, haze: 5, soot: 6, ball: 7, lilac: 8 }
const list = [
  // Ignition: leftover gas flashes up the hull, then the jet blows it away.
  [
    'glow',
    [
      [382.05, 480, 330, 90, 60, 20, 0],
      [382.2, 330, 300, 270, 120, 25, 0.75],
      [382.4, 330, 170, 330, 130, 35, 0.8],
      [382.62, 300, 200, 340, 150, 35, 0],
    ],
  ],
  [
    'fire',
    [
      [382.2, 420, 370, 120, 70, 10, 0],
      [382.3, 300, 420, 320, 95, 14, 1],
      [382.4, 300, 440, 400, 100, 16, 1],
      [382.52, 400, 470, 440, 140, 22, 1],
      [382.64, 640, 470, 330, 140, 30, 0.8],
      [382.8, 860, 520, 240, 120, 35, 0],
    ],
  ],
  [
    'dust',
    [
      [383.6, 640, 300, 120, 100, 0, 0],
      [383.95, 760, 300, 230, 190, 0, 0.5],
      [384.4, 790, 330, 380, 290, 0, 0.62],
      [385, 760, 330, 560, 330, 0, 0.34],
      [386, 800, 330, 700, 360, 0, 0],
    ],
  ],
  // Two late puffs of methane at the skirt.
  [
    'fire',
    [
      [382.24, 560, 470, 60, 50, 0, 0],
      [382.32, 580, 476, 110, 74, 12, 1],
      [382.44, 610, 482, 120, 84, 18, 1],
      [382.6, 700, 500, 170, 110, 26, 0.5],
      [382.72, 780, 520, 190, 120, 30, 0],
    ],
  ],
  // Leftover methane burns under the skirt as the arms close.
  [
    'ragged',
    [
      [404.1, 644, 490, 5, 10, 0, 0],
      [404.6, 642, 496, 8, 19, 18, 0.8],
      [405.1, 639, 496, 8, 19, 12, 0.9],
      [406, 636, 497, 8, 22, 4, 0.8],
      [406.6, 634, 500, 5, 14, 0, 0],
    ],
  ],
  // A last lick of it drops below the tongue.
  [
    'ragged',
    [
      [404.3, 641, 512, 3, 3, 0, 0],
      [404.8, 640, 515, 7, 6, 0, 0.8],
      [406.1, 642, 514, 7, 6, 0, 0.8],
      [406.6, 640, 515, 4, 4, 0, 0],
    ],
  ],
  // The ship's last engine shuts down and its fuel drifts burning into the tower.
  [
    'ragged',
    [
      [569, 698, 462, 8, 16, 0, 0],
      [569.4, 704, 466, 16, 16, 0, 0.85],
      [570, 722, 472, 34, 17, 0, 1],
      [570.5, 736, 474, 36, 18, 4, 0.7],
      [571, 748, 474, 30, 16, 6, 0],
    ],
  ],
  [
    'glow',
    [
      [568.6, 692, 447, 8, 6, 0, 0],
      [569.2, 691, 450, 26, 15, 0, 1],
      [570.2, 691, 450, 26, 14, 0, 0.9],
      [571, 691, 449, 14, 9, 0, 0],
    ],
  ],
]
export function bursts(scene, field) {
  const uniforms = {
    field: { value: field },
    size: { value: new T.Vector2(1, 1) },
    at: { value: new T.Vector4() },
    turn: { value: new T.Vector2() },
    now: { value: 0 },
    jet: { value: new T.Vector2() },
    kind: { value: 0 },
  }
  const geometry = new T.PlaneGeometry(2, 2)
  // The exhaust is drawn later and stops at the scene's depth, so a second copy of the fireball
  // writes only depth: thick fire stands before the jet, thin fire lies behind it. The long lens
  // is always 1800 m from the skirt, with its near plane at 400 m, and the jet leans toward it.
  const masks = list.filter(([kind]) => kind === 'ball').map((one) => [...one, true])
  const all = [...list, ...masks].map(([kind, keys, hides]) => {
    const u = {
      ...uniforms,
      at: { value: new T.Vector4() },
      turn: { value: new T.Vector2() },
      kind: { value: kinds[kind] },
    }
    const o = new T.Mesh(
      geometry,
      new T.ShaderMaterial({
        uniforms: u,
        glslVersion: T.GLSL3,
        transparent: true,
        depthTest: !!hides,
        depthFunc: T.AlwaysDepth,
        depthWrite: !!hides,
        premultipliedAlpha: true,
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
        vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader: `precision highp sampler3D;
uniform sampler3D field;uniform vec2 size,turn,jet;uniform vec4 at;uniform float now;uniform int kind;out vec4 color;
${smoothNoise}
float puff(vec2 p,float z){
 float s=0.,a=.5;vec3 q=vec3(p*.0092,z*2.);
 for(int i=0;i<5;i++){s+=a*grad(q);q=vec3(mat2(1.6,1.2,-1.2,1.6)*q.xy+7.3,q.z*1.3+3.1);a*=.46;}
 return .5+s*.42;
}
void main(){
 vec2 p=vec2((gl_FragCoord.x-size.x*.5)*720./size.y+640.,gl_FragCoord.y/size.y*720.);p.y=720.-p.y;
 vec2 q=p-at.xy;q=vec2(q.x*turn.x+q.y*turn.y,-q.x*turn.y+q.y*turn.x);
 q/=at.zw;
 float r=length(q),z=now*.35;
 if(r>1.9)discard;
 // Small flames need small eddies, or they read as plain ovals.
 float fine=clamp(150./max(at.z,1.),1.,14.);p*=fine;
 float n=.5,n2=.5;
 if(kind<7){n=puff(p+vec2(now*90.,now*40.),z);n2=puff(p+vec2(9.,-13.)+vec2(now*90.,now*40.),z);}
 float d=(kind==0?1.28:1.)-r+(n-.5)*(kind==0?2.3:3.1);
 float relief=clamp((n-n2)*4.5+.5,0.,1.);
 vec3 c;float a;
 if(kind==0){
  a=smoothstep(.10,.34,d);
  c=mix(vec3(.62,.17,.035),vec3(1.65,.95,.44),smoothstep(.15,.85,d*.6+relief*.5));
  c=mix(c,vec3(2.7,2.2,1.45),smoothstep(.7,1.35,d*.7+relief*.6)/(1.+.12*(fine-1.)));
 }else if(kind>=7){
  // Eddies ride with the gas and are drawn out along the exhaust.
  vec2 w=vec2(q.x*at.z-now*60.,q.y*at.w)*vec2(.0105,.0150);
  float slow=now*1.6;
  vec2 bend=vec2(grad(vec3(w*.8,slow)),grad(vec3(w*.8+11.,slow)));
  w+=bend*.45;
  float a1=grad(vec3(w*.85,slow+3.)),a2=grad(vec3(w*1.9+a1*.35,slow*1.3)),a3=grad(vec3(w*4.2+a2*.4,slow*1.8)),a4=grad(vec3(w*9.+a3*.4,slow*2.6)),a5=grad(vec3(w*19.,slow*4.));
  float m=a1*.95+a2*.60+a3*.30+a4*.11+a5*.03;
  vec2 o=w+vec2(.06,-.13);
  float up=grad(vec3(o*1.9+a1*.35,slow*1.3))*.60+grad(vec3(o*4.2+a2*.4,slow*1.8))*.34-a2*.60-a3*.34;
  // Narrow where it leaves the engines, widest past the middle.
  vec2 k=vec2(q.x,(q.y+bend.y*.35)/mix(.42,1.,smoothstep(-1.1,.15,q.x)));
  float s=1.02-length(k)+m*(kind==7?.85:1.);
  if(kind==7){
   a=max(smoothstep(-.16,.60,s),.85*smoothstep(.95,.45,length(k)))*smoothstep(-1.04,-.86,q.x);
   float heat=clamp(.34+s*.34+m*.38-up*.75-.24*q.x,0.,1.);
   c=mix(vec3(.46,.25,.18),vec3(.95,.52,.20),smoothstep(.10,.45,heat));
   c=mix(c,vec3(1.45,1.08,.52),smoothstep(.38,.92,heat));
  }else{
   a=smoothstep(-.05,.62,s)*.88*smoothstep(-1.15,-.5,q.x);
   c=mix(vec3(.140,.130,.165),vec3(.37,.34,.41),clamp(.5+m*.45-up*.9,0.,1.));
  }
 }else if(kind==4){
  // Burning gas that has left the engine: torn into tongues with gaps between them.
  float n3=puff(p*2.3+vec2(now*140.,-now*60.),z*1.7);
  d=1.02-r+(n-.5)*3.3+(n3-.5)*2.1;
  a=smoothstep(.12,.55,d);
  c=mix(vec3(.55,.11,.015),vec3(1.7,.62,.07),smoothstep(.2,.9,d*.55+relief*.55));
  c=mix(c,vec3(2.6,1.7,.55),smoothstep(.75,1.4,d*.6+relief*.7));
 }else if(kind==5||kind==6){
  // Thin old smoke: no rim, only slow billows of tone.
  float body=1.-r*r*.8+(n-.5)*1.7;
  a=smoothstep(0.,1.1,body)*(kind==5?.62:.42);
  c=kind==5?mix(vec3(.075,.082,.080),vec3(.185,.175,.150),relief*.6+n2*.4):vec3(.022,.028,.042);
 }else if(kind==1){
  a=smoothstep(.0,1.1,d)*.62;c=vec3(.95,.19,.05)*(.35+1.3*relief);
 }else if(kind==2){
  float ring=smoothstep(.15,.75,r)*.65+.35;
  a=smoothstep(.05,.6,1.-r+(n-.5)*1.5)*ring*(.5+.7*relief);c=mix(vec3(.34,.27,.15),vec3(.85,.66,.33),relief);
 }else{
  a=smoothstep(0.,.9,1.-r+(n-.5)*2.)*(.55+.45*relief);c=mix(vec3(.08,.10,.115),vec3(.30,.33,.35),relief);
 }
 a*=SHOWN;
 color=vec4(c*a,a);
}`
          .replace(
            'color=vec4(c*a,a);',
            hides
              ? `if(a<=0.)discard;
 float away=1800.-(p.x-jet.x)*jet.y+mix(4.5,-4.5,smoothstep(0.,.8,a))+9000.*pow(max(0.,1.-a*4.),4.);
 gl_FragDepth=(1.-400./away)/(1.-400./300000.);
 color=vec4(0.);`
              : 'color=vec4(c*a,a);',
          )
          .replace('SHOWN', 'clamp(shown,0.,1.)')
          .replace('uniform int kind;', 'uniform int kind;uniform float shown;'),
      }),
    )
    u.shown = o.material.uniforms.shown = { value: 0 }
    o.frustumCulled = false
    o.renderOrder = 60
    o.castShadow = o.receiveShadow = false
    scene.add(o)
    return { o, u, keys }
  })
  return (s, renderer) => {
    renderer.getDrawingBufferSize(uniforms.size.value)
    uniforms.now.value = s.v ?? 0
    if (s.cast?.keys === 'burnTele') {
      const [x, , , tail, scale] = read(burnTele, s.v)
      uniforms.jet.value.set(x, Math.tan((tail * Math.PI) / 180) / scale)
    }
    for (const { o, u, keys } of all) {
      const v = s.cast && s.index < 100 ? s.v : -1
      o.visible = v > keys[0][0] && v < keys.at(-1)[0]
      if (!o.visible) continue
      let i = 0
      while (i < keys.length - 2 && v >= keys[i + 1][0]) i++
      const [a, b] = [keys[i], keys[i + 1]],
        k = smooth(a[0], b[0], v),
        [x, y, w, h, turn, shown] = [1, 2, 3, 4, 5, 6].map((j) => a[j] + (b[j] - a[j]) * k)
      u.at.value.set(x, y, w, h)
      u.turn.value.set(Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180))
      u.shown.value = shown
    }
  }
}
