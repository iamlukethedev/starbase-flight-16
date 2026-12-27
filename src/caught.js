import * as T from 'three'

// The ship as it hangs in the arms, seen by the drones after the catch. `late` is written by the
// broadcast site every cast frame; free flight hides that site, so nothing here carries over.
export const late = { site: null, v: 0, arms: false }
export const hanging = () => !!late.site?.visible && late.v >= 572.12

// Girth over length, and which side's flaps fold out of sight, measured on the drones' pictures.
const GIRTH = 1.15,
  FOLDED = -1

export function caughtShip(root, hull, flaps, profile) {
  const coat = new T.MeshStandardMaterial({ color: 0x000000 })
  coat.customProgramCacheKey = () => 'caught'
  const morning = { value: 0 }
  coat.onBeforeCompile = (s) => {
    s.uniforms.morning = morning
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSkin;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkin=position;')
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vSkin;uniform float morning;
float grit(vec2 p){
 vec2 i=floor(p),f=fract(p);f*=f*(3.-2.*f);
 float a=fract(sin(dot(i,vec2(12.9898,78.233)))*43758.5453),b=fract(sin(dot(i+vec2(1.,0.),vec2(12.9898,78.233)))*43758.5453),
  c=fract(sin(dot(i+vec2(0.,1.),vec2(12.9898,78.233)))*43758.5453),d=fract(sin(dot(i+1.,vec2(12.9898,78.233)))*43758.5453);
 return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
}`,
      )
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
 {
  // Painted whole in the light of the sky: the drones' pictures give the tones directly.
  float round_=atan(vSkin.x,vSkin.z),up=vSkin.y,nx=normal.x;
  // Scorch runs: narrow and broad, all starting high on the nose and dying away downwards.
  float fine=grit(vec2(round_*24.+grit(vec2(up*.11,round_*3.))*1.7,up*.07));
  float broad=grit(vec2(round_*8.+4.,up*.045));
  float reach=clamp(smoothstep(8.,50.,up)+.35*grit(vec2(round_*5.,up*.12)),0.,1.);
  float pale=smoothstep(.50,.80,fine*.62+broad*.46)*reach;
  // Mottled ash over the nose itself.
  float ash=smoothstep(.40,.72,grit(vec2(round_*14.,up*.9))*.6+grit(vec2(round_*40.,up*2.6))*.4)*smoothstep(38.,46.,up);
  // Far off the mottling is finer than a pixel: it settles to its average rather than sparkle.
  float far=smoothstep(.12,.45,fwidth(up));
  ash=mix(ash,.3*smoothstep(38.,46.,up),far);
  float hoop=smoothstep(.22,.0,abs(fract(up/3.64)-.5)*3.64)*step(up,40.);
  float spine=exp(-(nx+.3)*(nx+.3)/.2),edge=smoothstep(.6,1.,abs(nx));
  float matte=(.05+.11*spine)*(1.-.6*edge)*(.8+.4*grit(vec2(round_*6.,up*.3)));
  matte+=pale*(.07+.17*spine)+ash*(.14+.24*spine);
  matte*=1.+.2*hoop;
  // Over the marsh the sun stands to the left: a bright line down that edge, grey blue shade beyond.
  matte*=mix(1.,.25+.6*smoothstep(.35,-.75,nx),morning);
  matte+=morning*.22*smoothstep(.55,.85,-nx)*(1.-smoothstep(.93,1.,-nx))*step(up,44.);
  vec3 tone=matte*mix(vec3(1.08,.98,.86),vec3(1.02,.98,.95),morning);
  gl_FragColor=vec4(fogColor*tone,1.);
 }`,
      )
  }
  // The payload slot is flat and stands proud of the round hull, so the coat swells over it.
  const shell = new T.LatheGeometry(
    [...profile.map((q) => q.clone()), ...[24.9, 25.2, 26.8, 27.1].map((y) => new T.Vector2(4.5, y))]
      .sort((a, b) => a.y - b.y)
      .map((q) => q.set(q.x * 1.032, q.y)),
    96,
  )
  const at = shell.attributes.position
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i),
      y = at.getY(i),
      z = at.getZ(i)
    if (y > 25.1 && y < 26.9 && z > 0 && Math.abs(x) < 2.6) at.setZ(i, Math.max(z, 4.66))
  }
  const skin = new T.Mesh(shell, coat)
  skin.visible = false
  skin.receiveShadow = true
  hull.add(skin)

  // Runs before the hull's own matrices are worked out, every frame and in every mode.
  const watch = new T.Object3D()
  watch.updateMatrixWorld = function (force) {
    const on = hanging()
    skin.visible = on
    morning.value = on && late.v < 589.57 ? 1 : 0
    hull.scale.set(on ? GIRTH : 1, 1, on ? GIRTH : 1)
    // The last view draws its own ship to the picture's outline (latehead.js).
    if (on && late.arms && late.v >= 605.45) hull.scale.setScalar(0)
    for (const { s, hinge } of flaps) hinge.children[0].visible = !(on && s === FOLDED)
    T.Object3D.prototype.updateMatrixWorld.call(this, force)
  }
  root.add(watch)
  root.children.unshift(root.children.pop())
}
