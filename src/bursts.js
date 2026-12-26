import * as T from 'three'
import { smooth } from './mission'
import { smoothNoise } from './column'
// Fire, smoke and water that flash across the programme's long lenses for a second or two.
// Each entry is keyed in the picture's own 1280 by 720 pixels:
// time, x, y, half width, half height, turn (deg), opacity.
const kinds = { fire: 0, glow: 1, dust: 2, water: 3 }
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
  [
    'fire',
    [
      [387.72, 700, 330, 60, 50, 0, 0],
      [387.88, 800, 345, 160, 80, 10, 1],
      [388.02, 880, 360, 210, 90, 12, 0.95],
      [388.2, 1000, 390, 240, 90, 15, 0],
    ],
  ],
  [
    'fire',
    [
      [388.72, 610, 330, 40, 90, 0, 0],
      [388.88, 620, 330, 80, 190, -8, 0.95],
      [389.02, 650, 350, 100, 250, -10, 0.9],
      [389.2, 700, 360, 130, 260, -10, 0],
    ],
  ],
  // Leftover methane burns under the skirt as the arms close.
  [
    'fire',
    [
      [403.3, 648, 474, 5, 10, 0, 0],
      [403.8, 645, 488, 8, 22, 14, 0.75],
      [404.5, 642, 496, 8, 19, 18, 0.8],
      [405.1, 639, 496, 8, 19, 12, 0.9],
      [406, 636, 498, 7, 22, 4, 0.95],
      [406.6, 634, 500, 5, 14, 0, 0],
    ],
  ],
  // The ship's last engine shuts down and its fuel drifts burning into the tower.
  [
    'fire',
    [
      [569, 698, 462, 8, 16, 0, 0],
      [569.4, 704, 466, 16, 16, 0, 0.85],
      [570, 722, 472, 34, 17, 0, 1],
      [570.5, 736, 474, 36, 18, 4, 0.7],
      [571, 748, 474, 30, 16, 6, 0],
    ],
  ],
  [
    'fire',
    [
      [568.6, 692, 445, 6, 4, 0, 0],
      [569.2, 691, 446, 16, 6, 0, 0.8],
      [570.2, 691, 446, 16, 5, 0, 0.7],
      [571, 691, 446, 10, 4, 0, 0],
    ],
  ],
  // Deluge plate test jet beside the mount.
  [
    'water',
    [
      [5.9, 893, 600, 14, 20, 0, 0],
      [6.7, 893, 545, 20, 70, 0, 0.6],
      [8, 894, 510, 27, 92, 0, 0.72],
      [9.2, 898, 515, 34, 92, 0, 0.5],
      [10.4, 905, 540, 48, 80, 0, 0],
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
    kind: { value: 0 },
  }
  const geometry = new T.PlaneGeometry(2, 2)
  const all = list.map(([kind, keys]) => {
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
        depthTest: false,
        depthWrite: false,
        premultipliedAlpha: true,
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
        vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader: `precision highp sampler3D;
uniform sampler3D field;uniform vec2 size,turn;uniform vec4 at;uniform float now;uniform int kind;out vec4 color;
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
 float n=puff(p+vec2(now*90.,now*40.),z),n2=puff(p+vec2(9.,-13.)+vec2(now*90.,now*40.),z);
 float d=(kind==0?1.28:1.)-r+(n-.5)*(kind==0?2.3:3.1);
 float relief=clamp((n-n2)*4.5+.5,0.,1.);
 vec3 c;float a;
 if(kind==0){
  a=smoothstep(.10,.34,d);
  c=mix(vec3(.62,.17,.035),vec3(1.65,.95,.44),smoothstep(.15,.85,d*.6+relief*.5));
  c=mix(c,vec3(2.7,2.2,1.45),smoothstep(.7,1.35,d*.7+relief*.6)/(1.+.12*(fine-1.)));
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
