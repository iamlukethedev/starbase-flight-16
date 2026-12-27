import * as T from 'three'
import { smooth } from './mission'
import { finaleTower } from './finale'
import { longLens } from './longlens'
import { caughtShip } from './caught'
const pi = Math.PI,
  tau = 2 * pi,
  up = new T.Vector3(0, 1, 0)
export function group(p, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  g.position.set(x, y, z)
  p.add(g)
  return g
}
export function mesh(p, geo, mat, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geo, mat)
  m.position.set(x, y, z)
  p.add(m)
  m.castShadow = m.receiveShadow = true
  return m
}
const cube = new T.BoxGeometry(),
  rod = new T.CylinderGeometry(1, 1, 1, 12)
export function box(p, m, x, y, z, a, b, c, rz = 0, ry = 0) {
  const o = mesh(p, cube, m, x, y, z)
  o.scale.set(a, b, c)
  o.rotation.set(0, ry, rz, 'YXZ')
  return o
}
export function cyl(p, m, x, y, z, r, h, top = r, n = 48) {
  const o = mesh(p, top === r && n === 12 ? rod : new T.CylinderGeometry(top / r, 1, 1, n), m, x, y, z)
  o.scale.set(r, h, r)
  return o
}
export function bar(p, m, x, y, z, X, Y, Z, w, d = w, round = false) {
  const v = new T.Vector3(X - x, Y - y, Z - z)
  const o = mesh(p, round ? rod : cube, m, (X + x) / 2, (Y + y) / 2, (Z + z) / 2)
  o.scale.set(w, v.length(), d)
  o.quaternion.setFromUnitVectors(up, v.normalize())
  return o
}
const ball = new T.SphereGeometry(1, 32, 16)
function dome(p, m, x, y, z, r, depth) {
  const o = mesh(p, ball, m, x, y, z)
  o.scale.set(r, r, depth)
  return o
}
// Combine repeated structural parts by geometry and material into one draw call.
export function batch(p) {
  const batches = new Map()
  for (let o of p.children.slice()) {
    if (!o.isMesh) continue
    const key = o.geometry.id + '/' + o.material.id
    if (!batches.has(key)) batches.set(key, [])
    batches.get(key).push(o)
  }
  for (const a of batches.values()) {
    if (a.length < 2) continue
    const mesh = new T.InstancedMesh(a[0].geometry, a[0].material, a.length)
    a.forEach((o, i) => {
      o.updateMatrix()
      mesh.setMatrixAt(i, o.matrix)
      p.remove(o)
    })
    mesh.castShadow = mesh.receiveShadow = true
    p.add(mesh)
  }
}
export function materials() {
  const mat = (color, metalness = 0.2, roughness = 0.72) =>
    new T.MeshStandardMaterial({ color, metalness, roughness })
  return {
    steel: mat(0xd3d5d5, 0.92, 0.28),
    bright: mat(0xe4eaed, 0.74, 0.25),
    frost: mat(0xe9ebef, 0.41, 0.5),
    al: mat(0x9b9ea2, 0.88, 0.36),
    dark: mat(0x272a2d, 0.62, 0.51),
    black: mat(0x111316, 0.24, 0.67),
    iron: mat(0x585959, 0.68, 0.57),
    paint: mat(0x999996, 0.4, 0.6),
    slate: mat(0x41444a, 0.56, 0.6),
    white: mat(0xeee9dd),
    tank: mat(0xb1aea7, 0.21, 0.62),
    pavement: mat(0x918b81, 0.04, 0.94),
    cement: mat(0x958c82, 0.04, 0.92),
    yellow: mat(0xd68736),
    clad: mat(0x5d6064, 0.35, 0.62),
    cladPale: mat(0x7d8084, 0.35, 0.62),
    light: new T.MeshBasicMaterial({ color: new T.Color(0.95, 0.88, 0.76) }),
    bay: new T.MeshBasicMaterial({ color: 0x07090b }),
    red: new T.MeshBasicMaterial({ color: new T.Color(1.6, 0.05, 0.01) }),
  }
}
function engines(p, m, ship) {
  const positions = []
  cyl(p, m.dark, 0, 1.4, 0, 4.45, 0.4)
  for (let [n, R, r] of ship
    ? [
        [3, 0.91, 0.66],
        [3, 2.75, 1.21],
      ]
    : [
        [3, 0.78, 0.59],
        [10, 2.05, 0.61],
        [20, 3.54, 0.55],
      ]) {
    const bell = new T.CylinderGeometry(r * 0.53, r, 1.5, 24, 1, true)
    const inner = new T.CylinderGeometry(r * 0.51, r * 0.979, 1.5, 24, 1, true)
    for (let i = 0; i < n; i++) {
      const a = (tau * i) / n + (R === 2.75 ? pi / 3 : 0),
        x = R * Math.sin(a),
        z = R * Math.cos(a)
      positions.push([x, z, r])
      mesh(p, bell, m.iron, x, 0.75, z)
      mesh(p, inner, m.black, x, 0.75, z)
      cyl(p, m.al, x, 0.08, z, r * 1.01, 0.1, r, 12)
      cyl(p, m.black, x, 0.02, z, r * 0.94, 0.05, r * 0.94, 12)
    }
  }
  return positions
}
export function vehicle(root, m, ship = false) {
  const root_ = group(root),
    // The ship's skin turns independently of the flight axes.
    p = ship ? group(root_) : root_,
    h = ship ? 54 : 71,
    wear = { value: 0 },
    chill = { value: 0 },
    sunlit = { value: 0 },
    painted = { value: 0 },
    flaps = []
  let profileOf
  root_.userData.booster = !ship
  // The long lens never resolves what hangs below the ship's skirt.
  if (ship) p.foot = group(p)
  const enginesAt = engines(p.foot ?? p, m, ship)
  if (!ship) {
    // Tanks full of cold propellant wear a coat of frost, ribbed by the stringers underneath.
    const skin = m.steel.clone()
    skin.customProgramCacheKey = () => 'frosted'
    skin.onBeforeCompile = (s) => {
      m.steel.onBeforeCompile(s)
      s.uniforms.rime = wear
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vHull;')
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvHull=(modelMatrix*vec4(position,1.)).xyz-(modelMatrix*vec4(0.,-.5,0.,1.)).xyz;',
        )
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vHull;uniform float rime;')
        .replace(
          '#include <color_fragment>',
          `float rib=.5+.5*sin(vHull.y*3.45);
    float ang=atan(vHull.x,vHull.z);
    float coat=rime*smoothstep(0.,1.6,vHull.y)*(1.-smoothstep(63.,64.4,vHull.y));
    coat*=1.-.55*smoothstep(.55,.0,abs(vHull.y-41.8));
    float run=.5+.5*sin(ang*31.+sin(vHull.y*.7)*1.4)*sin(ang*13.+vHull.y*.11);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.52,.60,.73)*(.88+.08*rib+.08*run),coat);`,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          '#include <metalnessmap_fragment>\nmetalnessFactor*=1.-coat;roughnessFactor=mix(roughnessFactor,.86,coat);',
        )
    }
    cyl(p, skin, 0, 34.75, 0, 4.5, 66.5, 4.5, 96)
    cyl(p, m.al, 0, 1.84, 0, 4.54, 1.04, 4.54, 96)
    const cap = (p.cap = group(root_))
    for (let i = 0; i < 36; i++) {
      const a = (i * tau) / 36
      box(
        cap,
        m.iron,
        4.13 * Math.sin(a),
        69.48,
        4.13 * Math.cos(a),
        0.28,
        2.98,
        0.48,
        i % 2 ? 0.41 : -0.41,
        a,
      )
    }
    cyl(cap, m.dark, 0, 68, 0, 4.52, 0.48)
    const cover = new T.CylinderGeometry(4.51, 4.51, 0.38, 72, 1, true)
    mesh(cap, cover, m.al, 0, 67.64, 0)
    mesh(cap, new T.CylinderGeometry(4.5, 4.5, 0.4, 72, 1, true), m.steel, 0, 70.8, 0)
    cyl(cap, m.iron, 0, 68.26, 0, 4.36, 0.12)
    cyl(cap, m.dark, 0, 68.36, 0, 3.74, 0.21, 2.73)
    cyl(cap, m.al, 0, 68.49, 0, 2.68, 0.13, 1.96)
    for (let i = 0; i < 18; i++) box(cap, m.iron, 0, 68.64, 0, 8, 0.08, 0.053, 0, (i * pi) / 18)
    p.fins = []
    for (let i = 0; i < 3; i++) {
      const a = (i * tau) / 3 + 0.25
      const f = group(p)
      p.fins.push(f)
      f.rotation.y = a
      box(f, m.dark, 0, 66.45, 5.1, 1.75, 1.2, 1.52)
      for (let j = -7; j <= 7; j++) box(f, m.iron, j * 0.33, 66.45, 7.22, 0.065, 1.05, 3.45)
      for (let j = 0; j <= 10; j++) box(f, m.dark, 0, 66.45, 5.5 + j * 0.345, 4.76, 1.08, 0.064)
      batch(f)
    }
    for (let i = 0; i < 16; i++) {
      let a = (i * tau) / 16
      if (i % 4 === 0) {
        // Chines carry pressure bottles and plumbing, and read clearly in silhouette.
        const b = a + 0.62,
          sx = Math.sin(b),
          sz = Math.cos(b)
        box(p, m.al, 4.62 * sx, 21.5, 4.62 * sz, 1.55, 35, 1.05, 0, b)
        box(p, m.al, 4.5 * sx, 41.2, 4.5 * sz, 1.2, 4.6, 0.72, 0, b)
        box(p, m.al, 4.45 * sx, 45.4, 4.45 * sz, 0.62, 4.2, 0.4, 0, b)
        for (let j = 0; j < 12; j++) box(p, m.iron, 4.64 * sx, 5.5 + j * 3, 4.64 * sz, 1.6, 0.09, 1.09, 0, b)
      }
      box(p, m.dark, 4.48 * Math.sin(a), 2.2, 4.48 * Math.cos(a), 0.53, 0.8, 0.24, 0, a)
    }
  } else {
    const profile = (profileOf = [])
    for (let i = 0; i <= 40; i += 2) profile.push(new T.Vector2(4.5, Math.max(1.45, i)))
    for (let i = 1; i <= 40; i++) {
      // Dense samples toward the tip keep the cap round.
      const f = Math.sin((i / 40) * pi * 0.5)
      profile.push(new T.Vector2(4.5 * Math.pow(Math.max(0, 1 - f * f), 0.6), 40.5 + 13.5 * f))
    }
    const flown = `
    vec3 hullAt=vHull;
    float scar=0.;
    {
     float around=atan(hullAt.x,hullAt.z);
     float up=hullAt.y;
     // Streaks start at the nose and flap roots and thin out along the flow.
     // Three widths of streak, most lanes left empty, so no two gaps match.
     for(int k=0;k<3;k++){
      float lanes=7.+8.*float(k),pos=around*lanes+float(k)*2.7+.5*sin(up*.21+float(k)*2.)+.22*sin(up*.67+around*3.),id=floor(pos);
      float a=fract(sin(id*12.98+float(k)*7.1)*4375.5),b=fract(sin(id*78.2+float(k)*3.3)*1753.3);
      float width=mix(.10,.34,b);
      float line=smoothstep(width,.0,abs(fract(pos)-.3-.4*a))*step(.58,a);
     // Lanes pinch together over the nose. Each one ends at its own height before they crowd.
     float girth=length(hullAt.xz)/4.5;
     float ends=clamp(.30+.18*float(k)+.42*fract(a*17.3+b*5.1),0.,.97);
     line*=smoothstep(ends-.10,ends+.16,girth);
      scar+=line*(smoothstep(54.-30.*b,54.,up)*.55+.35*smoothstep(11.,0.,abs(up-22.-26.*a))*b);
     }
     scar=min(scar,1.);
     // The cap itself is scoured in patches of roughly tile size.
     vec3 cap=hullAt*vec3(1.3,.8,1.3);
     float mottled=.5+.25*sin(cap.x+1.7*sin(cap.y*1.3+cap.z))+.25*sin(cap.z*1.6+1.9*sin(cap.x*.9-cap.y));
     scar=max(scar,(.22+.34*mottled)*smoothstep(44.,53.,up+2.5*mottled));
    }`
    // The long lens sees a sharper cone with a shoulder: radius against distance behind the tip.
    const pointed = `
    float pointed(float d){
     float r=mix(0.,.27,clamp(d/.08,0.,1.));
     r=mix(r,.50,clamp((d-.08)/.3,0.,1.));
     r=mix(r,.76,clamp((d-.38)/.45,0.,1.));
     r=mix(r,1.93,clamp((d-.83)/1.87,0.,1.));
     r=mix(r,2.42,clamp((d-2.7)/.7,0.,1.));
     r=mix(r,3.4,clamp((d-3.4)/2.5,0.,1.));
     r=mix(r,3.95,clamp((d-5.9)/2.7,0.,1.));
     r=mix(r,4.35,clamp((d-8.6)/2.7,0.,1.));
     return mix(r,4.5,clamp((d-11.3)/2.7,0.,1.));
    }`
    // Against a violet sky the skin is painted outright, free of sun and seams.
    p.lens = longLens()
    const age = (shader) => {
      Object.assign(shader.uniforms, p.lens.uniforms)
      shader.uniforms.wear = wear
      shader.uniforms.chill = chill
      shader.uniforms.sunlit = sunlit
      shader.uniforms.painted = painted
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vHull;uniform float chill;' + pointed)
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
    if(chill<-1.5&&position.y>40.){float r=length(position.xz);if(r>.001)transformed.xz*=min(1.,pointed(54.-position.y)/r);}
    vHull=transformed;`,
        )
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec3 vHull;uniform float wear,chill,painted,sunlit;' + p.lens.head,
        )
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n' + p.lens.body)
    }
    const skin = m.steel.clone()
    skin.customProgramCacheKey = () => 'flown-steel'
    skin.onBeforeCompile = (s) => {
      m.steel.onBeforeCompile(s)
      age(s)
      s.fragmentShader = s.fragmentShader.replace(
        '#include <color_fragment>',
        flown +
          `
    float band=.5+.5*sin(vHull.y*.9+2.*sin(vHull.y*.31));
    diffuseColor.rgb*=mix(vec3(1.),mix(vec3(.62,.63,.64),vec3(.022,.024,.027),smoothstep(45.2,45.6,vHull.y-.4*abs(vHull.x)/4.5)),painted);
    diffuseColor.rgb*=mix(vec3(1.),mix(vec3(.62,.55,.47),vec3(.52,.53,.60),band)*(1.-.35*scar),wear);
    // Loaded tanks frost over below the payload bay; long feed lines stay bare.
    float soot=chill>-1.5?clamp(-chill,0.,1.):0.;
    float ice=max(chill,0.)*(1.-smoothstep(30.6,31.2,vHull.y+.3*sin(atan(vHull.x,vHull.z)*23.)));
    float lines=smoothstep(.05,.02,abs(abs(atan(vHull.x,-vHull.z))-.30))*step(5.,vHull.y);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.27,.36,.40)*(1.-.35*lines)*(.96+.04*sin(vHull.y*3.4)),ice);
    diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.060,.060,.057),vec3(.150,.140,.125),.35*band+.5*scar),soot*.88);
    diffuseColor.rgb*=mix(vec3(1.),vec3(.91,1.05,1.24),step(.5,chill));
    diffuseColor.rgb*=1.+1.3*sunlit*painted;
    `,
      )
      s.fragmentShader = s.fragmentShader.replace(
        '#include <metalnessmap_fragment>',
        '#include <metalnessmap_fragment>\nmetalnessFactor*=1.-ice;roughnessFactor=mix(roughnessFactor,.86,ice);metalnessFactor*=1.-.72*soot;roughnessFactor=mix(roughnessFactor,.66,soot);',
      )
    }
    mesh(p, new T.LatheGeometry(profile, 72, -pi * 0.5, pi), skin)
    const tiles = m.black.clone()
    tiles.customProgramCacheKey = () => 'hexagonal'
    tiles.onBeforeCompile = (s) => {
      m.black.onBeforeCompile(s)
      age(s)
      s.fragmentShader = s.fragmentShader.replace(
        '#include <color_fragment>',
        flown +
          `
    vec2 grid=vNormalMapUv*vec2(46.,172.);
    vec2 period=vec2(1.,1.73205);
    vec2 a=mod(grid,period)-period*.5,b=mod(grid+period*.5,period)-period*.5;
    vec2 q=dot(a,a)<dot(b,b)?a:b;
    vec2 tile=grid-q;
    float id=fract(sin(dot(tile,vec2(4.531,18.47)))*413.85);
    q=abs(q);
    float edge=max(q.x,dot(q,vec2(.5,.866)));
    float aa=fwidth(edge);
    float line=smoothstep(.468-aa,.49+aa,edge);
    float strength=1.-smoothstep(.17,1.,length(fwidth(grid)));
    // The grid narrows with the ogive, so let individual tiles merge before they turn into slivers.
    strength*=smoothstep(.55,.92,length(vHull.xz)/4.5);
    diffuseColor.rgb*=mix(1.28,.67+id*.81+line*.99,strength);
    float patchy=fract(sin(floor(vHull.y/3.64)*91.7+floor(atan(vHull.x,vHull.z)*3.)*17.3)*4375.5);
    diffuseColor.rgb*=1.+wear*(1.1+1.5*patchy);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.40,.37),scar*wear*.72);
    `,
      )
    }
    mesh(p, new T.LatheGeometry(profile, 72, pi * 0.485, pi * 1.03), tiles)
    // Fittings the long lens does not resolve: hoops, and the rods of the forward flaps.
    const shy = m.al.clone()
    shy.customProgramCacheKey = () => 'shy'
    shy.onBeforeCompile = (s) => {
      m.al.onBeforeCompile(s)
      s.uniforms.chill = chill
      s.uniforms.look = p.lens.uniforms.look
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float chill,look;')
        .replace(
          '#include <clipping_planes_fragment>',
          '#include <clipping_planes_fragment>\nif(chill<-1.5||look>.5)discard;',
        )
    }
    p.shy = shy
    // The long lens draws its own two pairs of flaps.
    p.flapSkin = m.dark.clone()
    p.flapSkin.customProgramCacheKey = () => 'flap'
    p.flapSkin.onBeforeCompile = (s) => {
      s.uniforms.chill = chill
      Object.assign(s.uniforms, p.lens.uniforms)
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vStation;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvStation=position.y;')
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform float chill;varying float vStation;' + p.lens.head,
        )
        .replace(
          '#include <dithering_fragment>',
          '#include <dithering_fragment>\nif(chill<-1.5)discard;\nif(look>.5)gl_FragColor=vec4(develop(look>1.5?vec3(.075,.10,.12):mix(vec3(.20,.31,.43),vec3(.09,.15,.21),turned.y),vec2(.5)),1.);',
        )
    }
    for (let s of [-1, 1])
      for (let fore of [false, true]) {
        const shape = new T.Shape(),
          a = fore ? 42.6 : 1,
          w = fore ? 2.9 : 3.5,
          len = fore ? 7.6 : 15
        shape.moveTo(3.05, a)
        shape.lineTo(4.5 + w, a + 0.6)
        shape.lineTo(4.5 + w, a + len * 0.5)
        shape.lineTo(fore ? 2.6 : 4.2, a + len)
        shape.lineTo(2.52, a + len)
        shape.closePath()
        const hinge = group(p, 3.56 * s, 0, fore ? 1 : -0.28)
        const flap = mesh(
          hinge,
          new T.ExtrudeGeometry(shape, {
            depth: 0.44,
            bevelSize: 0.18,
            bevelThickness: 0.16,
            bevelSegments: 3,
          }),
          p.flapSkin,
          -3.56 * s,
          0,
          0,
        )
        flaps.push({ s, hinge, fore })
        flap.scale.x = s
        bar(
          p,
          shy,
          s * 4.39,
          a,
          fore ? 1.38 : 0.23,
          s * (fore ? 2.97 : 4.39),
          a + len,
          fore ? 1.38 : 0.23,
          0.28,
          0.28,
          true,
        )
      }
    box(p, m.dark, 0, 26, 4.46, 3.72, 0.68, 0.13)
    for (let s of [-1, 1]) {
      box(p, m.dark, s * 2.25, 11, 3.88, 0.56, 1.1, 0.16, 0, s * 0.524)
      box(p, m.al, s * 3.16, 10, 3.16, 0.24, 16, 0.18, 0, s * 0.786)
      for (let j = 0; j < 11; j++) box(p, m.dark, s * 3.2, 2 + j * 1.5, 3.2, 0.29, 0.06, 0.19, 0, s * 0.786)
    }
    bar(p, m.dark, -0.65, 11.29, 4.51, 0.59, 10.66, 4.51, 0.145, 0.05)
    for (let i = 0; i < 10; i++) {
      const x = i * 0.174 - 0.66
      bar(
        p,
        m.black,
        x,
        10.68 + 0.64 * (1 - (1 - i * 0.1) ** 2),
        4.52,
        x + 0.174,
        10.68 + 0.64 * (1 - (0.9 - i * 0.1) ** 2),
        4.52,
        0.13 - 0.011 * i,
        0.05,
      )
    }
    // Payload slot: frame, dispenser rails and a work light that comes on for deployment.
    for (const j of [-1, 1]) {
      box(p, m.al, 0, 26 + j * 0.42, 4.5, 4, 0.12, 0.2)
      box(p, m.al, j * 1.95, 26, 4.42, 0.12, 0.9, 0.24)
    }
    box(p, m.bay, 0, 26, 4.52, 3.72, 0.66, 0.04)
    for (let i = -3; i <= 3; i++) box(p, m.dark, i * 0.56, 26, 4.545, 0.07, 0.66, 0.03)
    box(p, m.dark, 0, 25.76, 4.545, 3.72, 0.06, 0.03)
  }
  const ring = new T.CylinderGeometry(4.515, 4.515, 0.028, 96, 1, true)
  for (let y = 3; y < (ship ? 36 : 68); y += 1.82) mesh(p, ring, p.shy ?? m.al, 0, y, 0)
  const pins = group(root_ === p ? root_ : p)
  for (let s of [-1, 1]) {
    // Catch pins. On the ship they sit on the flap axis, which turns to meet the arms.
    if (ship) {
      box(pins, m.iron, 5.02 * s, 40, 0, 2.24, 0.58, 1.28)
      box(pins, m.bright, 5.77 * s, 40, 0, 0.52, 0.61, 1.31)
    } else {
      box(pins, m.iron, 0, 66, 5.02 * s, 1.28, 0.58, 2.24)
      box(pins, m.bright, 0, 66, 5.77 * s, 1.31, 0.61, 0.52)
    }
  }
  rigging(p, ship ? { ...m, al: p.shy } : m, ship)
  batch(p)
  if (p.cap) batch(p.cap)
  if (p.foot) batch(p.foot)
  if (ship) caughtShip(root_, p, flaps, profileOf)
  return {
    p: root_,
    hull: p,
    h,
    enginesAt,
    flaps,
    lens: p.lens,
    foot: p.foot,
    wear,
    chill,
    sunlit,
    painted,
    flapSkin: p.flapSkin,
    cap: p.cap,
    pins,
    fins: p.fins,
  }
}
// Deck height of the arms at the ship catch in the programme.
export const LIFT = 12
export function tower(root, m, cast = false) {
  if (cast) return finaleTower(root, m)
  const base = group(root, 29, 0, -3)
  const p = base
  const r = 7
  for (let s of [-1, 1]) {
    for (let q of [-1, 1]) {
      box(p, m.paint, r * s, 80, r * q, 1.52, 151, 1.52)
      box(p, m.dark, r * s + 0.8, 80, r * q, 0.15, 147, 1.55)
      for (let j = 0; j < 12; j++) box(p, m.slate, r * s, 14 + j * 12, r * q, 1.75, 0.52, 1.75)
    }
    for (let j = 0; j < 12; j++) {
      let y = 10 + j * 12
      for (let k of [-1, 1]) {
        bar(p, m.iron, r * k, y, r * s, -r * k, y + 12, r * s, 0.65)
        bar(p, m.iron, r * s, y, r * k, r * s, y + 12, -r * k, 0.65)
      }
      box(p, m.iron, 0, y, r * s, 15, 0.84, 0.7)
      box(p, m.iron, r * s, y, 0, 0.7, 0.84, 15)
    }
  }
  for (let j = 0; j <= 24; j++) box(p, m.slate, 0, 10 + j * 6, 0, 14.8, 0.33, 14.8)
  for (let i = 0; i < 8; i++) cyl(p, i % 2 ? m.al : m.white, -4 + i * 1.03, 79, -3.55, 0.44, 141, 0.44, 12)
  box(p, m.cement, 0, 5, 0, 19, 11, 19)
  box(p, m.paint, 0, 154, 0, 16, 4.6, 16)
  box(p, m.dark, -2, 152, 0, 18, 1, 15)
  for (let i = 0; i < 15; i++) box(p, m.iron, i - 7, 154, 8.1, 0.27, 4.4, 0.24)
  for (let s of [-1, 1]) {
    cyl(p, m.iron, 7 * s, 159, 6, 0.12, 5, 0.12, 12)
    cyl(p, m.red, 7 * s, 161.6, 6, 0.24, 0.34, 0.24, 12)
    cyl(p, m.dark, -9, 136, 6 * s, 0.105, 35, 0.105, 12)
    box(p, m.al, -7.85, 80, 6 * s, 0.34, 148, 0.52)
  }
  detailTower(p, m)
  batch(p)
  const qd = group(base, -8, 88, 6)
  for (let z of [-1.72, 1.72]) {
    box(qd, m.iron, -10, 1, z, 20, 0.8, 0.64)
    for (let i = 0; i < 5; i++) bar(qd, m.iron, -i * 4, -5 + i, z, -i * 4 - 4, 1, z, 0.7)
    bar(qd, m.dark, 0, -5, z, -20, 0.8, z, 0.8)
  }
  box(qd, m.dark, -10, 1, 0, 20, 0.5, 4)
  batch(qd)
  const carriage = group(base, -9, 0, 3)
  box(carriage, m.iron, 0, -6, -3, 3.6, 13, 16)
  const arms = []
  for (let s of [-1, 1]) {
    const arm = group(carriage, 0, 0, s * 5.85)
    arms.push(arm)
    for (let q of [-1, 1]) {
      let z = q * 1.02
      box(arm, m.dark, -17, -0.81, z, 34, 1.15, 0.45)
      bar(arm, m.iron, 0, -10, z, -34, -2, z, 0.84)
      for (let i = 0; i < 9; i++) {
        let x = -i * 3.7,
          y = -10 + i * 0.88
        bar(arm, m.iron, x, y, z, x, -1, z, 0.4)
        bar(arm, m.slate, x, y, z, x - 3.7, -1, z, 0.46)
      }
    }
    box(arm, m.al, -17, -0.25, 0, 34, 0.44, 2.2)
    for (let i = 0; i < 8; i++) box(arm, m.iron, -2 - 4 * i, -1.1, 0, 0.38, 1, 2.4)
    box(arm, m.light, -34, -1, 0, 0.28, 0.42, 0.56)
    rails(arm, m, -12, 0.05, s * 0.85, 12)
    for (let i = 0; i < 15; i++) box(arm, m.al, -2 - i * 2, -0.65, s * 1.24, 1.5, 0.19, 0.32)
    bar(arm, m.paint, -4, -8, 0, -22, -1.2, 0, 0.32, 0.32, true)
    batch(arm)
  }
  return (s, miss) => {
    const opening =
      smooth(-8, -2, s.t) *
      (1 - (s.armGap != null ? smooth(16, 1.45, s.armGap) : smooth(4, 0, s.remaining)) * (1 - (miss || 0)))
    carriage.position.y =
      (s.ship ? 122.74 : 129.74 - 30 * smooth(3, 26, s.t)) +
      0.25 * smooth(6, 3, s.remaining) * (1 - (s.settle ?? smooth(0, -0.7, s.remaining)))
    qd.rotation.y = -smooth(-4, 0, s.t) * 1.54
    arms[0].rotation.y = -opening * 0.46
    arms[1].rotation.y = opening * 0.46
  }
}
export function pad(root, m) {
  const p = group(root)
  for (let s of [-1, 1]) {
    box(p, m.cement, s * 12, 7.9, 0, 7.5, 15.8, 31)
    // Sloped buttress with its foot flat on the pad.
    const side = new T.Shape()
    side.moveTo(14, -0.4)
    side.lineTo(25, -0.4)
    side.lineTo(25, 0.9)
    side.lineTo(16.6, 15.5)
    side.lineTo(14, 15.5)
    const wedge = new T.ExtrudeGeometry(side, {
      depth: 30,
      bevelEnabled: false,
    })
    wedge.translate(0, 0, -15)
    if (s < 0) wedge.rotateY(pi)
    mesh(p, wedge, m.cement)
    // Footing, formwork joints and conduit on the slope.
    box(p, m.slate, s * 25.2, 0.35, 0, 1, 0.8, 30.6)
    for (let i = 1; i < 5; i++) box(p, m.iron, s * 20.83, 8.2, -15 + i * 6, 0.05, 16.8, 0.09, s * 0.522)
    for (const z of [-1, 1]) bar(p, m.al, s * 25, 1, z * 11, s * 16.65, 15.5, z * 11, 0.16, 0.16, true)
    box(p, m.slate, s * 8, 7.5, 0, 1.4, 15, 31)
    for (let i = 0; i < 12; i++) box(p, m.paint, s * 9, 16, -14 + i * 2.5, 8, 0.54, 2.32)
  }
  box(p, m.iron, 0, 16.3, 0, 24, 1.5, 22)
  cyl(p, m.dark, 0, 17.43, 0, 6.4, 1.12)
  for (let i = 0; i < 24; i++) {
    const a = (i * tau) / 24
    box(p, m.iron, 6.3 * Math.sin(a), 17.51, 6.3 * Math.cos(a), 1.21, 1.18, 0.48, 0, a)
    box(p, m.al, 6.3 * Math.sin(a), 17.94, 6.3 * Math.cos(a), 1.21, 0.15, 0.54, 0, a)
  }
  for (let s of [-1, 1]) {
    for (let z of [-1, 1]) {
      for (let j = 0; j < 8; j++)
        box(p, m.paint, (10 + j * 0.43) * s, j * 2 + 0.81, 15.18 * z, 2, 0.125, 0.24)
      box(p, m.slate, 0, 15, 15.48 * z, 18, 0.3, 0.45)
      rails(p, m, -7, 15, 15.68 * z, 14)
      for (let j = 0; j < 4; j++) box(p, m.paint, (13 + j * 0.84) * s, 15.77, 15.44 * z, 0.68, 0.63, 0.55)
    }
    for (let i = 0; i < 5; i++)
      bar(p, m.al, s * (11 + i * 0.5), 15.8, -15, s * (11 + i * 0.5), 15.8, 15, 0.18, 0.18, true)
  }
  batch(p)
}
export function finishes(m, tex) {
  const metal = tex('metal'),
    aggregate = tex('aggregate')
  function finish(mat, t, repeatX, repeatY, strength) {
    const map = t.clone()
    map.repeat.set(repeatX, repeatY)
    mat.normalMap = map
    mat.normalScale.setScalar(strength)
    mat.roughnessMap = map
    mat.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `
     float roughnessFactor=roughness*texture2D(roughnessMap,vRoughnessMapUv).b;
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
     vec2 nxy=(texture2D(normalMap,vNormalMapUv).rg*2.-1.)*normalScale;
     normal=normalize(tbn*vec3(nxy,sqrt(max(.02,1.-dot(nxy,nxy)))));
    `,
        )
    }
  }
  for (const key of ['iron', 'white', 'tank', 'paint', 'slate', 'dark', 'black', 'cement', 'yellow']) {
    m[key].roughness *= 1.23
    finish(m[key], aggregate, 1, 1, key === 'cement' ? 0.9 : 0.33)
  }
  for (const key of ['al', 'bright', 'steel', 'frost']) {
    m[key].roughness *= 1.62
    finish(m[key], metal, 1, key === 'steel' ? 2.3 : 1, key === 'steel' ? 0.75 : 0.42)
  }
  finish(m.pavement, aggregate, 24, 11, 0.53)
  // Trapezoidal steel sheet: 40 ribs a panel, lapped every two metres, with rain streaks.
  const W = 512,
    H = 256,
    albedo = new Uint8Array(W * H * 4),
    bump = new Uint8Array(W * H * 4)
  const hash = (i) => ((Math.imul(i ^ 0x5bd1e995, 0x27d4eb2d) >>> 8) & 1023) / 1023
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const k = (y * W + x) * 4,
        f = ((x * 40) / W) % 1,
        lean = f < 0.16 ? -1 : f > 0.42 && f < 0.58 ? 1 : 0,
        sheet = Math.floor((x * 6) / W),
        lap = (x * 6) % W < 9 ? 0.78 : 1
      const run = hash(Math.floor(x / 5) * 7 + 3) * 0.1 * (1 - y / H) + hash(x + 991) * 0.04
      const foot = y < 5 || y > H - 4 ? 0.72 : 1
      const c = 205 * lap * foot * (0.93 + 0.09 * hash(sheet * 31 + 7)) * (1 - run)
      albedo.set([c, c * 0.995, c * 0.985, 255], k)
      bump.set([127 + lean * 74, 127, 235, 255], k)
    }
  const sheetTex = (data, srgb) => {
    const t = new T.DataTexture(data, W, H)
    t.wrapS = t.wrapT = T.RepeatWrapping
    t.minFilter = T.LinearMipmapLinearFilter
    t.magFilter = T.LinearFilter
    t.generateMipmaps = true
    t.anisotropy = 8
    if (srgb) t.colorSpace = T.SRGBColorSpace
    t.needsUpdate = true
    return t
  }
  const face = sheetTex(albedo, true),
    ribs = sheetTex(bump)
  for (const key of ['clad', 'cladPale']) {
    m[key].map = face
    m[key].normalMap = ribs
  }
  const stone = m.pavement.onBeforeCompile
  m.pavement.onBeforeCompile = (shader) => {
    stone(shader)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
      #include <color_fragment>
      vec2 pavement=(vNormalMapUv/vec2(24.,11.)-.5)*vec2(310.,135.);
      vec2 slab=pavement/6.4;
      vec2 dist=abs(fract(slab+.5)-.5)*6.4;
      float seam=min(dist.x,dist.y);
      float block=fract(sin(dot(floor(slab),vec2(13.13,90.8)))*1388.25);
      float rough=texture2D(normalMap,pavement*.013).b;
      float dirt=texture2D(normalMap,pavement*.076).b;
      float ash=length(pavement*vec2(.37,1.))+(rough-.5)*12.;
      float wash=smoothstep(5.,29.,ash);
      float crack=1.-smoothstep(.02,.09+fwidth(seam),seam);
      float road=abs(pavement.y-41.);
      float stripe=(1.-smoothstep(.04,.17,abs(road-3.8)))+.6*step(.54,fract(pavement.x/6.))*(1.-smoothstep(.03,.13,road));
      diffuseColor.rgb*= (.32+.4*rough+.48*dirt+.16*block)*mix(.37,1.,wash);
      diffuseColor.rgb*=1.-.42*crack*(1.-smoothstep(.07,.46,fwidth(seam)));
      diffuseColor.rgb*=.53+.47*smoothstep(4.,4.6,road);
      diffuseColor.rgb+=vec3(.37,.33,.24)*stripe;
    `,
    )
  }
  m.steel.color.set(0xa6a4a0)
  m.al.color.set(0x8d8884)
  m.iron.color.set(0x494846)
  m.paint.color.set(0x726f6b)
  m.frost.color.set(0xc4c6c5)
}
export function rigging(p, m, ship) {
  const band = new T.CylinderGeometry(4.528, 4.528, 0.13, 96, 1, true)
  for (const y of ship ? [1.8, 20, 32, 35.5] : [2.4, 5, 7.3, 40, 41, 59, 65, 67]) mesh(p, band, m.al, 0, y, 0)
  for (let i = 0; i < 52; i++) {
    let a = (i * tau) / 52,
      x = 4.52 * Math.sin(a),
      z = 4.52 * Math.cos(a)
    box(p.foot ?? p, m.dark, x, 2.7, z, 0.16, 0.3, 0.12, 0, a)
    if (i % 4 === 0) box(p, m.al, x, ship ? 19 : 59, z, 0.35, 0.53, 0.08, 0, a)
    if (!ship) {
      box(p, m.al, x, 4.46, z, 0.067, 3, 0.084, 0, a)
      for (let j = 0; j < 3; j++) box(p, m.iron, x, 66.7 + j * 0.3, z, 0.124, 0.11, 0.1, 0, a)
    }
  }
  if (!ship) {
    for (let a of [-1.23, -0.13, 1.86, 3.6]) {
      const x = Math.sin(a) * 4.574,
        z = Math.cos(a) * 4.574
      cyl(p, m.bright, x, 34, z, 0.086, 55, 0.086, 12)
      for (let j = 0; j < 14; j++) box(p, m.iron, x, 7 + j * 4, z, 0.37, 0.08, 0.24, 0, a)
    }
    for (let j = 0; j < 10; j++) {
      const a = j * 2.4
      box(p, m.black, 4.47 * Math.sin(a), j > 5 ? 60 : 37, 4.47 * Math.cos(a), 0.39, 0.85, 0.14, 0, a)
    }
  }
}
function rails(p, m, x, y, z, width) {
  for (let i = 0; i <= width; i += 2) box(p, m.paint, x + i, y + 0.58, z, 0.065, 1.16, 0.065)
  for (let j = 1; j <= 2; j++) box(p, m.paint, x + width / 2, y + j * 0.56, z, width, 0.06, 0.06)
}
export function detailTower(p, m) {
  for (let i = 0; i < 24; i++) {
    const y = 10 + i * 6
    rails(p, m, -7, y, 7.47, 14)
    box(p, m.iron, -5.2, y + 3, 3.2, 2, 0.21, 8)
    for (let q of [-1, 1]) {
      bar(p, m.paint, -5.2 + q * 0.92, y, 0, -5.2 + q * 0.92, y + 6, 6, 0.13)
      bar(p, m.paint, 7 * q, y, 0, 7 * q, y + 6, 6, 0.28)
    }
    for (let j = 0; j < 12; j++) box(p, m.slate, -5.2, y + j * 0.5, j * 0.5, 1.75, 0.12, 0.52)
    box(p, m.light, -5, y + 1.7, 6, 0.6, 0.12, 0.25)
    if (i < 15) {
      box(p, i % 5 === 2 ? m.cladPale : m.clad, 0, y + 2.9, 7.52, 11.9, 5.79, 0.11)
      box(p, m.paint, -0.13, y, 7.7, 11.83, 0.15, 0.22)
      box(p, m.al, 3.6, y + 3, 7.75, 0.19, 6, 0.23)
      box(p, m.dark, -4.3, y + 2, 7.76, 1.2, 1.35, 0.18)
      box(p, m.light, -4.32, y + 2.45, 7.88, 0.6, 0.1, 0.13)
    }
    for (let j = 0; j < 6; j++) box(p, m.iron, -6 + j * 2, y + 3, 7.62, 0.13, 5.96, 0.16)
  }
  for (let j = 0; j < 7; j++) cyl(p, j % 2 ? m.steel : m.paint, -7.8, 80, -5 + j * 1.14, 0.31, 142, 0.31, 12)
  for (let s of [-1, 1]) {
    for (let i = 0; i < 4; i++) cyl(p, m.dark, -9.5 + i * 0.52, 125, s * 6, 0.087, 58, 0.087, 12)
    box(p, m.dark, -8, 72, s * 7, 1.3, 127, 0.32)
  }
  rails(p, m, -8, 156.2, 8, 16)
}
// Everything that makes a plain box read as a working building.
function dress(p, m, x, z, h, pale) {
  const w = 10.5,
    d = 11.5,
    trim = pale ? m.cladPale : m.clad
  box(p, m.cement, x, 0.3, z, 21.5, 0.6, 23.5)
  for (const s of [-1, 1]) {
    // Standing-seam cladding, corner flashing, gutters and downpipes.
    for (let i = 0; i < 24; i++) box(p, trim, x + s * (w + 0.04), h / 2, z - d + 0.5 + i * 0.98, 0.1, h, 0.09)
    for (let i = 0; i < 22; i++) box(p, trim, x - w + 0.25 + i * 0.96, h / 2, z - d - 0.04, 0.09, h, 0.1)
    for (const q of [-1, 1]) box(p, m.paint, x + s * w, h / 2, z + q * d, 0.36, h, 0.36)
    box(p, m.al, x + s * (w + 0.7), h - 0.3, z, 0.3, 0.28, 24)
    for (const q of [-1, 1]) cyl(p, m.al, x + s * (w + 0.5), h / 2, z + q * 9.4, 0.13, h - 0.5, 0.13, 12)
    // Louvred intakes and a wall-mounted cooling unit.
    for (let j = 0; j < 7; j++) box(p, m.dark, x + s * (w + 0.12), h * 0.52 + j * 0.2, z - 4.6, 0.12, 0.1, 3)
    box(p, m.al, x + s * (w + 0.8), 1.5, z + 3.5, 1.4, 1.8, 2.4)
    box(p, m.dark, x + s * (w + 1.52), 1.5, z + 3.5, 0.06, 1.3, 1.8)
  }
  // Two roller doors, a personnel door and lamps on the front.
  const front = z + d
  for (const s of [-1, 1]) {
    const tall = Math.min(4.2, h * 0.56)
    box(p, m.dark, x + s * 5, tall / 2 + 0.3, front + 0.06, 5.4, tall + 0.4, 0.14)
    for (let j = 0; j < 12; j++)
      box(p, m.paint, x + s * 5, 0.5 + ((j + 0.5) * tall) / 12, front + 0.15, 4.9, tall / 12 - 0.06, 0.08)
    for (const q of [-1, 1]) cyl(p, m.yellow, x + s * 5 + q * 3, 0.9, front + 1.2, 0.14, 1.2, 0.14, 12)
    box(p, m.light, x + s * 5, tall + 0.85, front + 0.3, 0.7, 0.14, 0.3)
  }
  box(p, m.slate, x, 1.5, front + 0.08, 1.15, 2.3, 0.14)
  box(p, m.al, x, 2.85, front + 0.6, 1.9, 0.1, 1.2)
  // Roof: parapet, vents and a duct run between the units.
  for (const s of [-1, 1]) {
    box(p, m.al, x + s * 10.8, h + 0.4, z, 0.22, 0.5, 24)
    box(p, m.al, x, h + 0.4, z + s * 11.8, 22, 0.5, 0.22)
  }
  for (let i = 0; i < 4; i++) {
    cyl(p, m.al, x - 7 + i * 4.6, h + 0.9, z - 7.5, 0.42, 1.4, 0.42, 12)
    cyl(p, m.paint, x - 7 + i * 4.6, h + 1.65, z - 7.5, 0.7, 0.24, 0.7, 12)
  }
  box(p, m.al, x, h + 0.75, z + 4.4, 17, 0.55, 0.8)
  for (let i = 0; i < 5; i++) box(p, m.paint, x - 8 + i * 4, h + 0.75, z + 3, 0.6, 0.45, 2.2)
}
export function industry(root, m) {
  const p = group(root)
  for (let i = 0; i < 10; i++) {
    let x = -70 - (i % 5) * 13,
      z = -68 - Math.floor(i / 5) * 14,
      h = 28 + (i % 3) * 3
    cyl(p, m.white, x, h / 2, z, 5.7, h)
    cyl(p, m.paint, x, h, z, 5.8, 1.4, 2.2)
    for (let k = 0; k < 16; k++) {
      let a = (k * tau) / 16
      box(p, m.iron, x + 5.7 * Math.sin(a), h - 1.3, z + 5.7 * Math.cos(a), 0.08, 1.8, 0.14, 0, a)
      box(p, m.iron, x + 5.76 * Math.sin(a), h - 0.52, z + 5.76 * Math.cos(a), 2.35, 0.13, 0.13, 0, a)
    }
    for (let j = 1; j < 5; j++) cyl(p, m.paint, x, (h * j) / 5, z, 5.74, 0.12, 5.74, 12)
    cyl(p, m.al, x + 2, h / 2, z + 5.42, 0.22, h, 0.22, 12)
    box(p, m.iron, x + 3, h / 2, z + 5.21, 0.41, h, 0.32)
    rails(p, m, x - 3, h, z + 3, 6)
    if (i % 2) box(p, m.red, x, h + 1, z, 0.4, 0.5, 0.4)
  }
  for (let s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      let x = (77 + i * 26) * s,
        z = -20 + Math.sin(i * 13) * 29,
        h = 6 + (i % 4) * 2
      box(p, i % 3 ? m.white : m.slate, x, h / 2, z, 21, h, 23)
      box(p, m.paint, x, h, z, 22, 0.5, 24)
      dress(p, m, x, z, h, i % 3 > 0)
      for (let j = 0; j < 5; j++) {
        box(p, m.dark, x - 8 + j * 4, h - 1, z + 11.6, 3.2, 0.62, 0.12)
        box(p, m.iron, x - 8 + j * 4, h + 0.45, z, 2, 0.73, 4)
      }
    }
    for (let i = 0; i < 7; i++) {
      const x = s * (45 + i * 17),
        z = 33 + Math.cos(i * 7) * 10
      cyl(p, m.iron, x, 8, z, 0.17, 16, 0.09, 12)
      box(p, m.dark, x, 16, z, 2, 0.9, 0.5)
      for (let j = -1; j <= 1; j++) box(p, m.light, x + j * 0.58, 16, z + 0.3, 0.42, 0.7, 0.1)
    }
    for (let j = 0; j < 7; j++)
      bar(p, j % 2 ? m.paint : m.white, 24 * s, 1 + j * 0.66, 32, 148 * s, 1 + j * 0.66, 32, 0.28, 0.28, true)
    for (let j = 0; j < 14; j++) box(p, m.slate, (24 + j * 9) * s, 2.6, 32.45, 0.54, 5.2, 1.65)
    for (let i = 0; i < 48; i++) box(p, m.paint, s * 10.3, 14, 14 - i * 0.6, 7, 0.15, 0.28)
  }
  for (let i = 0; i < 7; i++) {
    let x = -84 - i * 12
    bar(p, m.tank, x, 6, 25, x, 6, 3, 4.65, 4.65, true)
    for (const z of [25, 3]) dome(p, m.tank, x, 6, z, 4.65, 1.9)
    for (const z of [22, 14, 6]) bar(p, m.paint, x, 6, z - 0.12, x, 6, z + 0.12, 4.72, 4.72, true)
    box(p, m.iron, x, 1, 13, 9, 2, 19)
  }
  for (let i = 0; i < 80; i++) {
    let x = ((i * 43) % 165) - 80,
      z = ((i * 37) % 106) - 53
    if (Math.abs(x) < 27 || (Math.abs(x - 27) < 15 && Math.abs(z) < 20)) continue
    box(p, i % 3 === 1 ? m.white : m.slate, x, 1.3, z, 4, 2.6, 2.6)
    box(p, m.al, x, 2.8, z, 3, 0.5, 2.2)
  }
  batch(p)
}
// Pipe racks, storage skids, work platforms and ground service vehicles.
export function serviceArea(root, m) {
  const p = group(root)
  for (let i = 0; i < 11; i++) {
    const x = 87 + i * 12,
      z = -155 + i * 0.8
    bar(p, m.tank, x, 5.5, z - 20, x, 5.5, z + 20, 4.54, 4.54, true)
    for (let d = -16; d <= 16; d += 8)
      bar(p, m.paint, x, 5.5, z + d - 0.135, x, 5.5, z + d + 0.135, 4.62, 4.62, true)
    for (const side of [-1, 1]) {
      const end = z + side * 20
      dome(p, m.tank, x, 5.5, end, 4.54, 1.8)
      bar(p, m.paint, x, 5.5, end - side * 0.2, x, 5.5, end, 4.6, 4.6, true)
      bar(p, m.iron, x, 3.4, end, x, 3.4, end + side * 2, 0.4, 0.4, true)
      cyl(p, m.slate, x, 2.17, end + side * 1.28, 0.31, 4.35, 0.31, 12)
      box(p, m.iron, x, 1.57, z + side * 15, 10, 3.14, 2.2)
    }
    for (let end of [-1, 1]) {
      box(p, m.slate, x, 2.3, z + end * 16, 8.5, 4, 1.4)
      cyl(p, m.al, x + 4.7, 6, z + end * 18, 0.18, 11, 0.18, 12)
      box(p, m.iron, x, 9.45, z + end * 16, 9.2, 0.18, 0.34)
    }
  }
  for (let j = 0; j < 6; j++) {
    bar(p, m.al, 71, 0.7 + 0.5 * j, -108, 230, 0.7 + j * 0.5, -108, 0.23, 0.23, true)
    bar(p, m.al, 70, 0.7 + 0.5 * j, -108, 59, 0.7 + j * 0.5, -32, 0.23, 0.23, true)
  }
  for (let i = 0; i < 20; i++) box(p, m.dark, 71 + 8 * i, 1.94, -108, 0.37, 3.88, 1.4)
  for (let j = 0; j < 16; j++) {
    let x = 51 + j * 10,
      z = -51 - j * 2
    box(p, j % 4 === 1 ? m.white : m.slate, x, 1.65, z, 8.4, 3.23, 3.5)
    for (let k = -4; k <= 4; k++) box(p, m.iron, x + k, 1.7, z + 1.76, 0.08, 3, 0.08)
  }
  for (let j = 0; j < 6; j++) {
    let z = 20 - j * 12
    box(p, m.iron, 48, 1.3, z, 4, 2.6, 10)
    box(p, m.al, 48, 2.65, z, 4.3, 0.19, 10.3)
    for (let i = 0; i < 3; i++) cyl(p, m.white, 48, 3.3, z - 3 + i * 3, 1.15, 1.3, 1.15, 12)
  }
  for (let s of [-1, 1]) {
    for (let i = 0; i < 19; i++) {
      const z = i * 6 - 55
      box(p, m.white, s * 64, 0.27, z, 0.13, 0.025, 3.9)
    }
    for (let i = 0; i < 16; i++) box(p, m.yellow, s * (22 + i * 2.4), 0.24, 22, 0.13, 0.02, 2.2, 0.0, 0.44)
  }
  batch(p)
}
