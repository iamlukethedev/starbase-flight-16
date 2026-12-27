import * as T from 'three'

// The ship as it hangs in the arms, seen by the drones after the catch. `late` is written by the
// broadcast site every cast frame; free flight hides that site, so nothing here carries over.
export const late = { site: null, v: 0, arms: false }
export const hanging = () => !!late.site?.visible && late.v >= 572.12

// Girth over length, and which side's flaps fold out of sight, measured on the drones' pictures.
const GIRTH = 1.15,
  SLIM = 1.02,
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
  // The morning sun finds the nose scoured pale on its left.
  ash=mix(ash,smoothstep(.30,.62,grit(vec2(round_*9.,up*.55))*.6+grit(vec2(round_*26.,up*1.7))*.4)*smoothstep(43.,49.,up)*smoothstep(60.,55.,up)*smoothstep(.6,-.5,nx)*1.5,morning);
  float hoop=smoothstep(.22,.0,abs(fract(up/3.64)-.5)*3.64)*step(up,40.);
  float spine=exp(-(nx+.3)*(nx+.3)/.2),edge=smoothstep(.6,1.,abs(nx));
  float matte=(.05+.11*spine)*(1.-.6*edge)*(.8+.4*grit(vec2(round_*6.,up*.3)));
  matte+=pale*(.07+.17*spine)+ash*(.14+.24*spine);
  matte*=1.+.2*hoop;
  // Over the marsh the sun stands to the left: a bright line down that edge, grey blue shade beyond.
  matte*=mix(1.,.25+.6*smoothstep(.35,-.75,nx),morning);
  matte+=morning*.22*smoothstep(.55,.85,-nx)*(1.-smoothstep(.93,1.,-nx))*step(up,44.);
  // The arm that holds her crosses in front: its deck, the shade under it and a few struts.
  float strut=min(abs(abs(fract(nx*1.1+.2)-.5)*4.4-(43.6-up)*.42),1.);
  float held=smoothstep(45.6,45.2,up)*smoothstep(43.4,43.8,up);
  held=max(held,(1.-smoothstep(.10,.26,strut))*step(up,43.6)*smoothstep(38.,38.6,up)*smoothstep(-.2,.1,nx)*.85);
  matte+=morning*(.035+.05*smoothstep(.75,-.35,nx))*(.7+.6*grit(vec2(round_*5.,up*.16)));
  matte*=1.-morning*max(held*.9,.45*smoothstep(43.6,42.,up)*smoothstep(33.,41.,up)*smoothstep(-.7,.3,nx));
  vec3 tone=matte*mix(vec3(1.08,.98,.86),vec3(.66,.60,.53),morning);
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

  // Over the marsh she reads slim and sharp, a long ogive with one fin standing off the nose.
  const slim = profile.filter((q) => q.y < 39).map((q) => new T.Vector2(q.x * 1.07, q.y)),
    girth = Math.max(...slim.map((q) => q.x))
  for (let i = 0; i <= 24; i++) {
    // Closest together at the tip, where the outline turns fastest.
    const down = (1 - i / 24) ** 1.6
    slim.push(new T.Vector2(girth * down ** 0.62, 59.6 - 12.4 * down))
  }
  const sharp = new T.Mesh(new T.LatheGeometry(slim, 96), coat),
    fin = new T.Mesh(
      new T.ShapeGeometry(
        new T.Shape(
          [
            [1.1, 58.4],
            [6.3, 50.4],
            [7.1, 48.7],
            [4.4, 48.3],
            [2.6, 53],
          ].map((q) => new T.Vector2(...q)),
        ),
      ),
      new T.MeshBasicMaterial({ color: 0x20272e, side: T.DoubleSide }),
    ),
    eye = new T.Vector3()
  // The fin always stands in profile.
  fin.onBeforeRender = (renderer, scene, camera) => {
    hull.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld))
    fin.rotation.y = Math.atan2(eye.x, eye.z)
    fin.updateMatrixWorld()
  }
  sharp.visible = fin.visible = false
  sharp.receiveShadow = true
  hull.add(sharp, fin)

  // Runs before the hull's own matrices are worked out, every frame and in every mode.
  const watch = new T.Object3D()
  watch.updateMatrixWorld = function (force) {
    const on = hanging()
    const early = on && late.v < 589.57,
      wide = early ? SLIM : on ? GIRTH : 1
    skin.visible = on && !early
    sharp.visible = fin.visible = early
    morning.value = early ? 1 : 0
    // Early on, further round and tipped a little away, she looks shorter.
    hull.scale.set(wide, early ? 0.915 + 0.085 * T.MathUtils.smoothstep(late.v, 579, 584.5) : 1, wide)
    // The last view draws its own ship to the picture's outline (latehead.js).
    if (on && late.arms && late.v >= 605.45) hull.scale.setScalar(0)
    for (const { s, hinge } of flaps) hinge.children[0].visible = !(on && s === FOLDED)
    T.Object3D.prototype.updateMatrixWorld.call(this, force)
  }
  root.add(watch)
  root.children.unshift(root.children.pop())
}
