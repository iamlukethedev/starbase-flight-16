import * as T from 'three'
import { develop, exposure } from './hullview'
import { read } from './shots'

// The frosted stack as the liftoff drone sees it: a sleeve over the booster and the tanks of the
// ship, painted in the tones of the broadcast picture by the way the skin turns to the lens.
const TOP = 71 + 38.6,
  R = 4.78
// From the left edge to the right one, eight stops: the ship's tanks first, then the booster's.
const rows = [
  [
    25,
    '104,104,106 88,90,98 78,82,96 84,90,108 92,102,116 84,92,102 136,142,148 178,178,176',
    '126,127,130 98,103,116 84,92,112 88,97,116 114,122,134 140,147,154 184,187,191 206,204,200',
  ],
  [
    29,
    '92,100,108 60,72,86 48,64,84 64,82,100 60,75,90 60,73,86 92,102,112 172,177,180',
    '122,126,131 96,108,122 70,89,109 60,82,106 72,94,117 92,111,129 136,151,163 196,202,205',
  ],
  [
    33,
    '50,72,95 43,60,78 39,56,72 45,63,78 48,64,80 43,60,76 66,82,96 146,160,168',
    '88,113,132 58,78,95 50,67,83 43,61,77 39,57,72 48,64,80 86,101,117 176,184,188',
  ],
  [
    36,
    '84,108,134 64,86,113 62,84,111 78,100,127 92,108,131 104,121,141 160,176,188 220,234,241',
    '82,107,134 68,92,121 61,83,108 76,97,118 80,98,120 86,98,114 150,155,162 236,240,243',
  ],
  [
    40,
    '96,118,150 84,106,138 88,110,142 104,124,154 122,138,164 146,160,180 200,214,222 240,243,246',
    '96,118,150 84,106,138 88,110,142 104,124,154 122,138,164 146,160,180 200,214,222 244,246,248',
  ],
].map(([t, ...parts]) => [t, ...parts.flatMap((p) => p.split(/[ ,]/).map(Number))])

export function frostView(booster, frame) {
  const lens = exposure(),
    many = () => ({ value: Array.from({ length: 8 }, () => new T.Vector3()) })
  const u = { ...lens, upper: many(), lower: many(), frame, now: { value: 0 }, far: { value: 0 } }
  const geo = new T.CylinderGeometry(R, R, TOP - 1.2, 96, 1, true).translate(0, (TOP + 1.2) / 2, 0)
  const sleeve = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms: u,
      vertexShader: `varying vec3 skin;varying float turned;
void main(){skin=position;turned=normalize(normalMatrix*normal).x;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `precision highp float;
uniform vec3 upper[8],lower[8];uniform vec2 frame;uniform float now,far;
varying vec3 skin;varying float turned;
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f*=f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
}
${develop}
vec3 across(vec3 t[8],float x){
 float k=clamp(x,0.,.999)*7.;int i=int(k);
 return mix(t[i],t[i+1],smoothstep(0.,1.,fract(k)));
}
void main(){
 float a=atan(skin.x,skin.z),y=skin.y;
 // The frost ends raggedly below the payload bay.
 if(y>${TOP.toFixed(1)}-1.2*noise(vec2(a*14.,1.)))discard;
 // Runs of ice bend the light a little, long and upright on the ship, torn lower down.
 float torn=smoothstep(66.,20.,y);
 float run=noise(vec2(a*17.,y*mix(.018,.05,torn)-now*torn*1.6))-.5,fine=noise(vec2(a*47.,y*mix(.05,.22,torn)-now*torn*5.))-.5;
 run*=mix(1.,far,.6);fine*=far;
 float x=turned*.5+.5+run*mix(.10,.16,torn)+fine*.04;
 vec3 c=mix(across(upper,x),across(lower,x),smoothstep(84.,48.,y));
 c*=1.+run*mix(.30,.22,torn)+fine*mix(.10,.16,torn);
 // The joints between the stages.
 c*=1.-.16*smoothstep(.5,.1,abs(y-70.6))-.10*smoothstep(.4,.1,abs(y-41.));
 gl_FragColor=vec4(develop(clamp(c,0.,250.)/255.,gl_FragCoord.xy/frame),1.);
}`,
    }),
  )
  sleeve.visible = false
  sleeve.castShadow = sleeve.receiveShadow = false
  booster.add(sleeve)
  return Object.assign(
    (s) => {
      sleeve.visible = !!s
      if (!s) return
      lens.set(s)
      u.now.value = s.v
      // The finest runs are lost as the stack draws off.
      u.far.value = 1 - 0.75 * T.MathUtils.smoothstep(s.v, 32, 36)
      const row = read(rows, s.v)
      for (let i = 0; i < 8; i++) {
        u.upper.value[i].fromArray(row, i * 3)
        u.lower.value[i].fromArray(row, 24 + i * 3)
      }
    },
    { sleeve },
  )
}
