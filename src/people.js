// Modelled people for the hall: twelve avatars from Microsoft Rocketbox (MIT, see
// public/people/LICENSE.txt), converted offline to public/people. Every movement is baked once into
// a texture of bone transforms (peopleworker.js), and each instance only says which stretch it plays
// and from when, so that a frame depends on the programme's time alone.
import * as T from 'three'
import { binary } from './peoplebin'
import { lean } from './lean'
import { FPS, PRE, CLAPS, RISES } from './peoplemoves'

export { PRE, CLAPS, RISES }
// How long before the present the ghost of a moving arm is drawn.
export const LAG = 1 / 50
export const MEN = ['m017', 'm027', 'm002', 'm006', 'm013', 'm001', 'm019', 'm022'],
  WOMEN = ['f008', 'f001', 'f005', 'f019']
const LODS = ['index', 'mid', 'far']

function bakeApart(base, sex, id) {
  return new Promise((done, fail) => {
    const worker = new Worker(new URL('./peopleworker.js', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }) => {
      worker.terminate()
      if (data.error) return fail(new Error(data.error))
      const texture = new T.DataTexture(data.data, data.width, data.rows, T.RGBAFormat, T.HalfFloatType)
      texture.needsUpdate = true
      done({ ...data, data: null, texture, neckAt: new T.Vector3(...data.neckAt) })
    }
    worker.onerror = (e) => fail(new Error(e.message))
    worker.postMessage({ base: new URL(base, location.href).href, sex, id })
  })
}
// Decoded away from the main thread.
async function picture(url, srgb) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${response.status} ${url}`)
  let bitmap = await createImageBitmap(await response.blob(), {
    imageOrientation: 'flipY',
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'none',
  })
  if (lean) {
    const full = bitmap
    bitmap = await createImageBitmap(full, {
      resizeWidth: full.width / 2,
      resizeHeight: full.height / 2,
      premultiplyAlpha: 'none',
      colorSpaceConversion: 'none',
    })
    full.close()
  }
  const t = new T.Texture(bitmap)
  t.flipY = false
  if (srgb) t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}

const HAIRY = ['m017', 'm002', 'm006', 'm013', 'f008', 'f001', 'f005', 'f019']
async function loadModel(base, id) {
  const image = (name, srgb = true) => picture(`${base}${id}_${name}.webp`, srgb)
  const [mesh, body, head, hair, mask, hm] = await Promise.all([
    binary(base + id + '.bin'),
    image('body'),
    image('head'),
    HAIRY.includes(id) ? image('hair') : null,
    image('mask', false),
    image('hm', false),
  ])
  const n = mesh.pos.length / 3
  // How much of each vertex goes with the forearm, and with the forearm or hand.
  const share = (which) => {
    const is = mesh.names.map((name) => which.test(name))
    return Float32Array.from({ length: n }, (_, i) => {
      let sum = 0
      for (let k = 0; k < 4; k++) if (is[mesh.bi[i * 4 + k]]) sum += mesh.bw[i * 4 + k] / 255
      return sum
    })
  }
  const thick = share(/_Forearm/),
    moving = share(/(Forearm|Hand|Finger)/)
  const position = new T.BufferAttribute(
      Float32Array.from(mesh.pos, (v) => v / 10000),
      3,
    ),
    normal = new T.BufferAttribute(mesh.nor, 3, true),
    uv = new T.BufferAttribute(mesh.uv, 2, true),
    bones = new T.BufferAttribute(mesh.bi, 4),
    weights = new T.BufferAttribute(mesh.bw, 4, true),
    // how much it follows the head, which part it is, how much it follows the jaw and the forearm
    meta = new T.BufferAttribute(
      Float32Array.from({ length: n * 4 }, (_, i) => {
        const k = i % 4,
          at = Math.floor(i / 4)
        if (k === 3) return thick[at]
        const v = mesh.extra[at * 4 + k]
        return k === 1 ? v : v / 255
      }),
      4,
    )
  const lods = LODS.map((name) => {
    const g = new T.BufferGeometry()
    for (const [key, a] of Object.entries({ position, normal, uv, bones, weights, meta }))
      g.setAttribute(key, a)
    g.setIndex(new T.BufferAttribute(mesh[name], 1))
    return g
  })
  // The arms alone, for the ghost that trails a moving one.
  const arms = lods.slice(0, 2).map((whole) => {
    const from = whole.index.array,
      keep = []
    for (let t = 0; t < from.length; t += 3)
      if (moving[from[t]] > 0.5 && moving[from[t + 1]] > 0.5 && moving[from[t + 2]] > 0.5)
        keep.push(from[t], from[t + 1], from[t + 2])
    const g = new T.BufferGeometry()
    for (const [key, a] of Object.entries(whole.attributes)) g.setAttribute(key, a)
    g.setIndex(keep)
    return g
  })
  return {
    lods,
    arms,
    body,
    head,
    hair: hair ?? head,
    mask,
    hm,
    sex: mesh.sex,
    eye: mesh.eye / 100,
    eyeZ: mesh.eyeZ / 100,
    neckY: mesh.neck / 100,
    jaw: mesh.jaw.map((v) => v / 100),
    cap: mesh.cap.map((v) => v / 100),
    skinTone: mesh.skinTone,
    hairTone: mesh.hairTone,
  }
}

let loading
// Everything, once; the two baked tables come from two workers.
export function loadModels(base) {
  return (loading ??= (async () => {
    const ids = [...MEN, ...WOMEN]
    const [men, women, ...list] = await Promise.all([
      bakeApart(base, 'm', MEN[0]),
      bakeApart(base, 'f', WOMEN[0]),
      ...ids.map((id) => loadModel(base, id)),
    ])
    const models = {}
    ids.forEach((id, i) => (models[id] = { ...list[i], ...(list[i].sex === 'f' ? women : men) }))
    const textures = [men.texture, women.texture]
    for (const m of list) textures.push(...new Set([m.body, m.head, m.hair, m.mask, m.hm]))
    return { models, textures }
  })())
}

const VERTEX_HEAD = `
  attribute vec4 bones, weights, meta;
  uniform highp sampler2D uAnim, uPeople; uniform float uTime, uNeck; uniform vec3 uNeckAt; uniform vec4 uCap;
  uniform vec2 uJaw, uEye;
  varying vec3 vBind; varying vec2 vUv2; varying float vPart, vFront;
  vec4 own(int k){ return texelFetch(uPeople,ivec2(k,gl_InstanceID),0); }
  vec3 spin(vec4 q, vec3 v){ return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v); }
  void boneAt(int bone, int row, float u, out vec4 q, out vec3 t){
    vec4 q0=texelFetch(uAnim,ivec2(bone*2,row),0), q1=texelFetch(uAnim,ivec2(bone*2,row+1),0);
    q=normalize(mix(q0, dot(q0,q1)<0.?-q1:q1, u));
    t=mix(texelFetch(uAnim,ivec2(bone*2+1,row),0).xyz, texelFetch(uAnim,ivec2(bone*2+1,row+1),0).xyz, u);
  }
  // Texels of a person: 0 first row, rows, time of the first row, speed. 1 head turn, head lift,
  // what is worn (1 vest, 2 cap, 4 tail of hair, 8 bald, 16 glasses), amber.
  void pose(vec3 p, vec3 n, out vec3 outP, out vec3 outN){
    vec4 play=own(0), look=own(1);
    float f=clamp((uTime-play.z)*play.w*${FPS}., 0., play.y-1.001);
    int row=int(play.x)+int(floor(f)); float u=fract(f);
    int worn=int(look.z+.5);
    float part=meta.y, headed=meta.x;
    bool vest=(worn&1)>0, cap=(worn&2)>0, tail=(worn&4)>0, bald=(worn&8)>0, specs=(worn&16)>0, phone=(worn&32)>0;
    bool hairy=part<2.5 || (part>4.5 && part<6.5);
    // Under a cap, and on a shaved head, the hair lies close to the skull.
    if((cap||bald) && hairy && headed>.9 && (p.y>uCap.x || (bald && p.y>uEye.x && p.z<uEye.y-.07))){
      p.xz=uCap.yz+(p.xz-uCap.yz)*(bald?.92:.9);
      p.y=min(p.y,uCap.w-(bald?.022:.012));
    }
    // A tail that is not worn is drawn up into a knot, which covers the bare place under it.
    if(!tail && part>4.5 && part<5.5){ p.y=max(p.y,uEye.x-.025); p.z=max(p.z,uEye.y-.19); }
    // A mouth opens for a shout.
    if(meta.z>0.){
      float a=own(4).w*meta.z*(.6+.4*sin(uTime*5.+own(0).z*7.))*smoothstep(0.,1.,uTime-play.z-${PRE}./play.w);
      vec2 d=p.yz-uJaw;
      p.yz=uJaw+vec2(d.x*cos(a)-d.y*sin(a), d.x*sin(a)+d.y*cos(a));
    }
    // Forearms a little fuller.
    p+=n*.006*meta.w;
    outP=vec3(0.); outN=vec3(0.);
    for(int i=0;i<4;i++){
      float w=weights[i]; if(w<=0.) continue;
      vec4 q; vec3 t; boneAt(int(bones[i]),row,u,q,t);
      outP+=w*(spin(q,p)+t); outN+=w*spin(q,n);
    }
    if(headed>0.){
      vec4 q; vec3 t; boneAt(int(uNeck),row,u,q,t);
      vec3 pivot=spin(q,uNeckAt)+t;
      float a=look.x*headed, b=-look.y*headed;
      mat3 turn=mat3(cos(a),0.,-sin(a), 0.,1.,0., sin(a),0.,cos(a))*mat3(1.,0.,0., 0.,cos(b),sin(b), 0.,-sin(b),cos(b));
      outP=pivot+turn*(outP-pivot); outN=turn*outN;
    }
    // What is not worn shrinks to nothing.
    if((part>2.5 && part<3.5 && !vest) || (part>3.5 && part<4.5 && !cap) || (part>5.5 && part<6.5 && !tail)
      || (part>6.5 && part<7.5 && !specs) || (part>7.5 && !phone) || (bald && part>1.5 && part<2.5)) outP=vec3(0.);
  }`

const TEXELS = 7
// Draws one avatar's people at one level of detail. `light` is the hall's own figure lighting.
// With `ghost`, only the arms, half there: drawn with a clock a moment behind.
export function crowdModel(model, level, light, people, uTime, { ghost = false, away = [6, 17] } = {}) {
  const count = people.length
  // What differs from one person to the next: attributes would run out.
  const data = new Float32Array(count * TEXELS * 4)
  people.forEach((p, i) => {
    const rows = [
      [...model.stretches[p.stretch], p.from, p.speed],
      [p.lookTurn, p.lookUp, p.worn, p.amber],
      [...new T.Color(p.shirt).multiplyScalar(p.dim).toArray(), p.print],
      [...p.trousers.map((v) => v * p.dim), p.beard],
      [...p.tan.map((v) => v * p.dim), p.mouth],
      [...(p.dye ?? model.hairTone).map((v) => v * p.dim), 0],
      [...new T.Color(p.capColor).multiplyScalar(p.dim).toArray(), p.phase],
    ]
    rows.forEach((row, k) => data.set(row, (i * TEXELS + k) * 4))
  })
  const own = new T.DataTexture(data, TEXELS, count, T.RGBAFormat, T.FloatType)
  own.needsUpdate = true

  const uniforms = {
    uAnim: { value: model.texture },
    uPeople: { value: own },
    uTime,
    uNeck: { value: model.neck },
    uNeckAt: { value: model.neckAt },
    uCap: { value: new T.Vector4(...model.cap) },
    uJaw: { value: new T.Vector2(...model.jaw) },
    uEye: { value: new T.Vector2(model.eye, model.eyeZ) },
    uBody: { value: model.body },
    uHead: { value: model.head },
    uStrands: { value: model.hair },
    uMask: { value: model.mask },
    uHairMask: { value: model.hm },
    uNeckY: { value: model.neckY },
    uSkinTone: { value: new T.Vector3(...model.skinTone) },
    uHairTone: { value: new T.Vector3(...model.hairTone) },
    uAway: { value: new T.Vector2(...away) },
  }
  const material = new T.MeshLambertMaterial({
    side: level < 2 ? T.DoubleSide : T.FrontSide,
  })
  material.userData.people = true
  // A ghost is every other point of an arm, which the soft focus turns into a half-seen one. Where the
  // arm has not moved it changes nothing.
  if (ghost) material.defines = { GHOST: '' }
  material.customProgramCacheKey = () => `people ${level < 2} ${ghost}`
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, {
      shade: light.shade,
      topCloth: { value: light.top.cloth },
      topSkin: { value: light.top.skin },
      rimLight: { value: light.rim },
    })
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        ${VERTEX_HEAD}
        varying vec3 wp; flat varying vec4 vShirt, vTrousers, vSkin, vHair, vCap; flat varying vec2 vWorn;
        vec3 posed, turned;`,
      )
      // The bones are read once, ahead of the normal, which three wants first.
      .replace(
        '#include <beginnormal_vertex>',
        `pose(position, normal, posed, turned); vec3 objectNormal=normalize(turned);`,
      )
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed=posed; vBind=position; vUv2=uv; vPart=meta.y; vFront=normal.z;`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        wp=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
        vShirt=own(2); vTrousers=own(3); vSkin=own(4); vHair=own(5); vCap=own(6); vWorn=own(1).zw;`,
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uBody, uHead, uStrands, uMask, uHairMask; uniform float uNeckY; uniform vec2 uEye;
        uniform vec3 uSkinTone, uHairTone, shade, topCloth, topSkin, rimLight; uniform vec2 uAway;
        varying vec3 wp, vBind; varying vec2 vUv2; varying float vPart, vFront;
        flat varying vec4 vShirt, vTrousers, vSkin, vHair, vCap; flat varying vec2 vWorn;
        float luma(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
        float hash(vec3 p){ return fract(sin(dot(p,vec3(12.99,78.23,37.72)))*43758.5); }
        float vnoise(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
        // Skin under these lamps is duller and pinker than in the studio it was photographed in.
        vec3 flesh(vec3 c){ return mix(vec3(luma(c)),c,.76)*vec3(1.04,.97,.98); }
        // Strands keep their own light and dark, in another colour.
        vec3 dyed(vec3 c){ return clamp(luma(c)/max(luma(uHairTone),.004),.35,2.6)*vHair.rgb; }`,
      )
      .replace(
        '#include <color_fragment>',
        `#ifdef GHOST
        if(mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),2.)<1.) discard;
        #endif
        int worn=int(vWorn.x+.5);
        bool cap=(worn&2)>0, bald=(worn&8)>0;
        float bare=0., part=vPart;
        vec3 at=vBind-vec3(0.,uEye.x,uEye.y);
        if(part<.5){
          vec3 body=texture2D(uBody,vUv2).rgb, mask=texture2D(uMask,vUv2).rgb;
          // The shirt's atlas holds only its folds, about a middle grey.
          float fold=body.g/.2158;
          vec3 shirt=vShirt.rgb*fold;
          // Pale shapes printed on some backs and chests: blobs and bars that spell nothing.
          if(vShirt.w>0. && luma(vShirt.rgb)<.03 && abs(at.x)<.13){
            // A faded splash with a ragged edge, broken and mottled, here tall, there wide.
            float down=uNeckY-vBind.y, k=fract(vShirt.w*7.31);
            vec2 q=vec2(at.x+.015*(k-.5), down-.2-.05*fract(vShirt.w*3.7));
            vec2 wob=vec2(vnoise(vec3(q*34.,vShirt.w*19.)), vnoise(vec3(q*34.,vShirt.w*41.)))-.5;
            float r=length((q+wob*.05)/vec2(.055+.05*k, .095-.05*k));
            float patchy=(1.-smoothstep(.75,1.,r))*(.35+.65*vnoise(vec3(q*120.,vShirt.w*5.)));
            patchy*=smoothstep(.3,.6,vnoise(vec3(q.x*48.,q.y*75.,vShirt.w*29.)));
            shirt=mix(shirt,vec3(.2,.195,.18)*fold,patchy);
          }
          diffuseColor.rgb=body;
          diffuseColor.rgb=mix(diffuseColor.rgb,shirt,mask.r);
          diffuseColor.rgb=mix(diffuseColor.rgb,flesh(body*vSkin.rgb),mask.g);
          diffuseColor.rgb=mix(diffuseColor.rgb,body*vTrousers.rgb,mask.b);
          bare=mask.g;
        } else if(part<1.5 || (part>4.5 && part<5.5)){
          vec3 head=texture2D(uHead,vUv2).rgb;
          float hair=texture2D(uHairMask,vUv2).r;
          vec3 skin=flesh(head*vSkin.rgb);
          if(bald){
            // Shaved to the skin, a shadow of stubble left where the hair was.
            vec3 scalp=flesh(uSkinTone*vSkin.rgb)*(.82+.3*vnoise(vBind*420.));
            diffuseColor.rgb=mix(skin,mix(scalp,vHair.rgb,.12),smoothstep(.15,.55,hair));
          } else diffuseColor.rgb=mix(skin,dyed(head),hair);
          // Stubble and beards grow round the mouth and along the jaw.
          if(vTrousers.w>0.){
            float chin=smoothstep(-.14,-.105,at.y)*(1.-smoothstep(-.066,-.05,at.y))*smoothstep(-.1,-.055,at.z);
            float tache=(1.-smoothstep(.022,.034,abs(at.x)))*(1.-smoothstep(.004,.009,abs(at.y+.053)))*step(-.03,at.z);
            float lips=(1.-smoothstep(.02,.03,abs(at.x)))*(1.-smoothstep(.007,.012,abs(at.y+.069)))*step(-.035,at.z);
            float grow=max(chin,tache)*(1.-lips)*(1.-hair);
            diffuseColor.rgb=mix(diffuseColor.rgb,vHair.rgb*(.6+.8*vnoise(vBind*600.)),grow*vTrousers.w);
          }
          bare=1.-hair;
          // Deep shade under the chin, and under the brim of a cap.
          diffuseColor.rgb*=1.-.45*smoothstep(-.105,-.14,at.y);
          if(cap) diffuseColor.rgb*=1.-.55*smoothstep(-.035,.0,at.y)*smoothstep(-.09,-.04,at.z);
        } else if(part<2.5 || (part>5.5 && part<6.5)){
          vec4 strand=texture2D(uStrands,vUv2);
          if(strand.a<.45) discard;
          diffuseColor.rgb=dyed(strand.rgb);
        } else if(part<3.5){
          // A hi-vis vest, open down the front: two bands round the chest, two over the shoulders.
          float down=uNeckY-vBind.y;
          float band=step(abs(down-.27),.017)+step(abs(down-.36),.017);
          band=max(band,step(abs(abs(vBind.x)-.09),.019)*step(down,.27));
          vec3 cloth=mix(vec3(.43,.55,.035),vec3(.66,.31,.024),vWorn.y)*(.8+.4*fract(vCap.w*3.7));
          cloth=mix(cloth,vec3(.5,.1,.01),min(band,1.));
          float mid=step(abs(down-.27),.006)+step(abs(down-.36),.006);
          mid=max(mid,step(abs(abs(vBind.x)-.09),.007)*step(down,.27));
          float crease=vnoise(vec3(vBind.x*28.,vBind.y*9.+vnoise(vBind*14.)*2.,vBind.z*28.));
          diffuseColor.rgb=mix(cloth,vec3(.42,.44,.43),min(mid,1.))*(.55+.85*crease);
          float gap=abs(vBind.x)-.022-max(0.,.14-down)*.45;
          if(vFront>.35 && gap<0.) diffuseColor.rgb=vShirt.rgb;
          else if(vFront>.35 && gap<.006) diffuseColor.rgb*=.45;
        } else if(part<4.5) diffuseColor.rgb=vCap.rgb*(.8+.4*vnoise(vBind*70.));
        else diffuseColor.rgb=vec3(.008);
        float low=mix(shade.z,1.,smoothstep(shade.x,shade.y,wp.y));
        // Far off, the hall is dim and brownish.
        float away=smoothstep(uAway.x,uAway.y,-wp.z);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(luma(diffuseColor.rgb))*vec3(1.08,.96,.84),.55*away);
        diffuseColor.rgb*=low*(1.-.46*away);`,
      )
      .replace(
        '#include <opaque_fragment>',
        `vec3 upward=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);
        vec3 behind=normalize((viewMatrix*vec4(.3,.65,-.7,0.)).xyz);
        float up=dot(normal,upward), lit=max(up,0.);
        float edge=1.-abs(dot(normal,normalize(vViewPosition)));
        outgoingLight*=1.-.62*max(-up,0.);
        outgoingLight+=diffuseColor.rgb*mix(topCloth,topSkin,bare*.5)*lit*lit*low;
        outgoingLight+=rimLight*edge*edge*low*smoothstep(-.1,.75,dot(normal,behind))*(1.-.7*away);
        #include <opaque_fragment>`,
      )
  }
  const mesh = new T.InstancedMesh(model.lods[level], material, count)
  const m = new T.Matrix4(),
    q = new T.Quaternion(),
    at = new T.Vector3(),
    size = new T.Vector3(),
    UP = new T.Vector3(0, 1, 0)
  people.forEach((p, i) => {
    q.setFromAxisAngle(UP, p.face)
    // Eyes at the height the hand-made figures have theirs, men and women a little apart.
    const tall = p.height * (1.69 / model.eye) * (model.sex === 'f' ? 0.965 : 1),
      wide = tall * (0.45 + 0.55 * p.build) * p.broad
    mesh.setMatrixAt(i, m.compose(at.set(p.x, p.y, p.z), q, size.set(wide, tall, wide * 1.04)))
  })
  mesh.frustumCulled = false
  // Only the nearest cast and take shadows.
  mesh.castShadow = mesh.receiveShadow = level < 1 && !ghost
  if (mesh.castShadow) {
    // Shadows are cast by the posed figures, not by the pose they were modelled in.
    const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide })
    depth.customProgramCacheKey = () => 'people-depth'
    depth.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms)
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\n' + VERTEX_HEAD)
        .replace(
          '#include <begin_vertex>',
          `vec3 posed, turned; pose(position, normal, posed, turned);
          vec3 transformed=posed; vBind=position; vUv2=uv; vPart=meta.y; vFront=normal.z;`,
        )
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\n uniform sampler2D uStrands; varying vec2 vUv2; varying float vPart;',
        )
        .replace(
          '#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>
          if(((vPart>1.5 && vPart<2.5) || (vPart>5.5 && vPart<6.5)) && texture2D(uStrands,vUv2).a<.45) discard;`,
        )
    }
    mesh.customDepthMaterial = depth
  }
  return mesh
}
