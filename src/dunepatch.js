import * as T from 'three'
import { develop, exposure } from './hullview'
import { later } from './later'

// The dune, the salt pan and the pad's own ground on liftoff day, drawn as the drone sees them at
// twenty-five seconds and laid on the ground through its pose. The drone only turns on the spot, so
// they stay where they belong; the camera at the tower head looks across the same dune.
const POSE = { pos: [-281.7, 459.2, -115], q: [-0.22073, -0.768385, -0.288934, 0.526669], fov: 32.35 }
// The sheet in the pixels of that picture, reaching past its edges.
const X = -110,
  Y = 90,
  W = 1870,
  H = 910,
  S = 1.25
// The shore as seen from the tower head, in metres: there the ground's own bright edge shows through.
const SHORE = [
  [104, 111],
  [107, 149],
  [107.5, 183],
  [108, 210],
  [119.5, 237],
  [146.5, 276],
  [178, 339],
  [205, 393],
  [233, 481],
  [244, 583],
  [250, 676],
  [247, 777],
]
const pairs = (text) => text.split(' ').map((p) => p.split(',').map(Number))

// Paints the sheet a stretch at a time: all of it in one go would hold the picture up for half a second.
// Each `yield` is a place where it can be left off.
function* sheet(c) {
  const g = c.getContext('2d', { willReadFrequently: true })
  g.setTransform(S, 0, 0, S, -X * S, -Y * S)
  let seed = 41
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  const trace = (p, closed) => {
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    g.beginPath()
    if (closed) {
      g.moveTo(...mid(p.at(-1), p[0]))
      p.forEach((q, i) => g.quadraticCurveTo(...q, ...mid(q, p[(i + 1) % p.length])))
    } else {
      g.moveTo(...p[0])
      for (let i = 1; i < p.length - 1; i++) g.quadraticCurveTo(...p[i], ...mid(p[i], p[i + 1]))
      g.lineTo(...p.at(-1))
    }
  }
  // Edges broken in small bites, finer than the outline they were traced with.
  const torn = (p, rough, closed) => {
    const out = []
    p.forEach((a, i) => {
      if (!closed && i === p.length - 1) return out.push(a)
      const b = p[(i + 1) % p.length],
        long = Math.hypot(b[0] - a[0], b[1] - a[1]),
        n = Math.max(1, Math.round(long / 7))
      for (let k = 0; k < n; k++) {
        const u = k / n,
          j = k || i ? (rnd() - 0.5) * 2 * rough : 0
        out.push([
          a[0] + (b[0] - a[0]) * u - ((b[1] - a[1]) / long) * j,
          a[1] + (b[1] - a[1]) * u + ((b[0] - a[0]) / long) * j,
        ])
      }
    })
    return out
  }
  const area = (text, color, soft = 0, rough = 0) => {
    trace(torn(pairs(text), rough, true), true)
    g.filter = soft ? `blur(${soft * S}px)` : 'none'
    g.fillStyle = color
    g.fill()
    g.filter = 'none'
  }
  const line = (text, color, wide, soft = 0, rough = 0) => {
    trace(torn(pairs(text), rough, false), false)
    g.filter = soft ? `blur(${soft * S}px)` : 'none'
    g.strokeStyle = color
    g.lineWidth = wide
    g.lineCap = g.lineJoin = 'round'
    g.stroke()
    g.filter = 'none'
  }
  // Short strokes scattered along one direction.
  const strew = function* (n, [x, y, w, h], size, turn, colors, inside) {
    for (let i = 0; i < n; i++) {
      if (i % 100 === 99) yield
      const px = x + rnd() * w,
        py = y + rnd() * h,
        k = 0.4 + rnd() * rnd() * 1.6
      if (inside && !inside(px, py)) continue
      g.fillStyle = colors[(rnd() * colors.length) | 0]
      g.beginPath()
      g.ellipse(px, py, size * k * 2.1, size * k * 0.7, turn + (rnd() - 0.5) * 0.5, 0, 7)
      g.fill()
    }
  }
  const at = (row) => (x) => {
    let i = 1
    while (i < row.length - 1 && x > row[i][0]) i++
    const [x0, y0] = row[i - 1],
      [x1, y1] = row[i]
    return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0)
  }

  yield
  // Working ground of the pad: tan, swept by wheels, darker toward the mount.
  area(
    '300,300 470,302 560,304 640,307 668,312 690,380 716,470 740,520 760,600 700,680 560,700 420,640 340,520 300,420',
    'rgb(116,102,86)',
    5,
  )
  yield
  area('460,318 600,312 660,330 676,380 600,372 500,362', 'rgba(130,117,99,.8)', 12)
  yield
  area('500,420 640,400 690,440 700,520 560,560 470,500', 'rgba(94,81,68,.8)', 16)
  yield
  area('340,560 560,540 760,560 780,700 600,800 380,760', 'rgb(70,60,51)', 16)
  yield
  yield* strew(260, [420, 306, 270, 210], 5, 0.12, [
    'rgba(140,125,106,.16)',
    'rgba(74,63,53,.16)',
    'rgba(98,84,70,.2)',
  ])
  yield
  for (const t of [
    '470,392 540,380 610,384 668,398',
    '500,440 580,424 660,436 704,452',
    '560,330 590,390 604,470 596,540',
    '640,318 668,360 684,420 688,480',
  ])
    line(t, 'rgba(76,65,55,.35)', 3, 2)
  yield
  // Olive shallows between the pad and the dune.
  area(
    '712,384 742,360 790,350 826,356 852,378 890,392 940,352 980,302 990,308 978,340 940,378 900,400 850,408 800,424 750,438 716,428 698,404',
    'rgb(101,94,72)',
    4,
  )
  yield
  area('740,386 780,366 820,372 838,392 800,412 756,420', 'rgba(88,84,62,.7)', 8)
  yield
  area('698,412 716,386 744,372 730,410 720,432', 'rgba(112,100,78,.7)', 8)

  yield
  // Industry in the shade at the lower left.
  area(
    '-300,310 -60,300 120,286 250,330 330,420 380,520 420,640 520,740 560,1040 -300,1040',
    'rgb(35,33,32)',
    14,
  )
  yield
  yield* strew(300, [-110, 310, 470, 520], 7, -0.45, [
    'rgba(62,57,52,.4)',
    'rgba(26,25,25,.4)',
    'rgba(74,64,54,.25)',
  ])
  yield
  for (const [x, y, w, h, tone] of [
    [30, 380, 90, 20, 70],
    [70, 430, 70, 26, 58],
    [150, 470, 60, 20, 64],
    [236, 520, 66, 40, 66],
    [40, 520, 90, 24, 52],
    [160, 560, 100, 18, 48],
    [280, 610, 90, 30, 52],
    [190, 640, 60, 26, 62],
  ]) {
    g.save()
    g.translate(x, y)
    g.rotate(0.42)
    g.fillStyle = 'rgba(16,16,17,.7)'
    g.fillRect(-w / 2 + 3, -h / 2 + 5, w, h)
    g.globalAlpha = 0.8
    g.fillStyle = `rgb(${tone - 9},${tone - 12},${tone - 14})`
    g.fillRect(-w / 2, -h / 2, w, h)
    g.fillStyle = 'rgba(20,20,20,.25)'
    for (let i = -w / 2; i < w / 2; i += 7) g.fillRect(i, -h / 2, 1.4, h)
    g.restore()
  }
  yield
  g.save()
  g.translate(20, 690)
  g.rotate(0.3)
  g.fillStyle = 'rgb(60,52,47)'
  g.fillRect(-120, -80, 250, 190)
  g.fillStyle = 'rgba(28,24,23,.7)'
  yield
  for (let i = -120; i < 130; i += 11) g.fillRect(i, -80, 4, 190)
  g.restore()

  // The dune, one long back running up the coast, brown where it meets the pad.
  const crest =
    '690,470 740,447 790,432 840,415 880,404 910,394 934,379 962,354 994,319 1016,294 1050,263 1086,236 1130,213 1190,193 1280,174 1420,150 1600,128 1800,110'
  yield
  area(`${crest} 1900,300 1900,1100 700,1100 690,760 720,600`, 'rgb(49,49,43)', 0, 1.6)
  yield
  area(
    '680,520 700,474 760,452 830,430 900,420 940,440 900,500 860,560 820,640 760,720 680,700',
    'rgba(92,79,68,.92)',
    18,
  )
  yield
  area('830,424 900,400 960,372 1010,330 1030,350 960,430 880,480', 'rgba(74,66,57,.6)', 14)
  const top = at(pairs(crest)),
    dune = (x, y) => x > 700 && y > top(x) + 5
  yield
  // Broad swells along its length, then scrub.
  yield* strew(
    150,
    [700, 150, 1060, 850],
    26,
    -0.42,
    ['rgba(60,60,50,.16)', 'rgba(37,38,34,.18)', 'rgba(72,64,53,.12)'],
    dune,
  )
  yield
  yield* strew(
    5200,
    [700, 110, 1060, 890],
    2,
    -0.45,
    ['rgba(34,36,31,.5)', 'rgba(66,66,54,.34)', 'rgba(82,73,60,.24)', 'rgba(41,43,35,.5)'],
    dune,
  )
  yield
  yield* strew(420, [700, 440, 240, 260], 2.4, -0.4, ['rgba(58,50,43,.5)', 'rgba(118,104,88,.3)'], dune)
  yield
  // Its foot: a dark hem, then the sand track.
  line(
    '840,424 882,410 914,400 940,384 968,360 1000,324 1022,300 1056,269 1092,242 1136,218 1196,198 1280,181 1420,156 1600,134 1800,116',
    'rgba(35,34,30,.8)',
    7,
    1.5,
    1.5,
  )
  yield
  line(
    '690,470 740,446 790,430 840,413 880,402 910,392 934,377 962,352 994,317 1016,292 1050,261 1086,234 1130,211 1190,191 1280,172 1420,148 1600,126 1800,108',
    'rgba(134,124,105,.75)',
    5.5,
    1,
    2,
  )
  yield
  line(
    '930,378 960,350 992,315 1014,290 1048,259 1084,232 1128,208 1190,187 1280,167 1420,143 1600,121 1800,103',
    'rgba(163,158,143,.8)',
    5,
    1,
    2.2,
  )
  // Drifted sand and scrub keep the track from running even.
  const track = at(
    pairs(
      '930,378 960,350 992,315 1014,290 1048,259 1084,232 1128,208 1190,187 1280,167 1420,143 1600,121 1800,103',
    ),
  )
  yield
  for (let i = 0; i < 260; i++) {
    const x = 930 + rnd() * 830,
      y = track(x) + (rnd() - 0.4) * 16
    g.fillStyle = i % 3 ? 'rgba(52,51,44,.55)' : 'rgba(158,152,137,.5)'
    g.beginPath()
    g.ellipse(x, y, 2 + rnd() * 9, 0.8 + rnd() * 1.6, -0.45, 0, 7)
    g.fill()
  }
  yield
  line('1020,284 1060,246 1100,220 1150,198 1200,182 1280,160', 'rgba(150,147,136,.6)', 9, 3)

  yield
  // The salt pan: sea-green shallows that whiten toward the coast.
  area(
    '884,622 916,590 960,560 986,540 1012,514 1050,494 1086,477 1110,462 1140,448 1150,470 1130,505 1100,522 1072,542 1042,572 1020,602 980,642 930,664 890,668 870,650',
    'rgb(84,84,71)',
    5,
    2,
  )
  yield
  area(
    '985,548 1020,516 1080,484 1130,460 1140,480 1090,520 1040,556 1000,590 960,610',
    'rgba(108,107,92,.8)',
    7,
  )
  yield
  area(
    '1104,474 1120,457 1140,438 1166,416 1200,396 1240,386 1282,358 1340,330 1420,300 1560,250 1800,190 1800,250 1560,310 1420,356 1330,392 1282,416 1250,426 1192,460 1144,494 1112,490',
    'rgb(184,183,175)',
    2.5,
    4,
  )
  yield
  area(
    '1150,440 1200,408 1250,394 1290,366 1420,310 1420,330 1290,392 1240,408 1190,440 1160,456',
    'rgba(203,202,196,.9)',
    3,
    3,
  )
  // Wind and tide comb it along the coast.
  const upper = at(pairs('1080,484 1134,440 1200,396 1282,358 1420,300 1560,250 1800,190')),
    lower = at(pairs('1100,480 1140,494 1192,460 1250,426 1330,392 1420,356 1560,310 1800,250'))
  yield
  for (let i = 0; i < 620; i++) {
    const x = 1074 + rnd() * 660,
      y0 = upper(x),
      y1 = lower(x),
      u = rnd() < 0.6 ? rnd() * rnd() * 0.5 : 1 - rnd() * rnd() * 0.45,
      near = 1 - (x - 1074) / 260
    g.fillStyle =
      rnd() < 0.3 + Math.max(0, near) * 0.45
        ? `rgba(112,111,98,${0.18 + rnd() * 0.27})`
        : `rgba(214,213,207,${0.3 + rnd() * 0.4})`
    g.beginPath()
    g.ellipse(x, y0 + (y1 - y0) * u, 4 + rnd() * 20, 0.6 + rnd() * 1.1, -0.5 + (rnd() - 0.5) * 0.3, 0, 7)
    g.fill()
  }
  yield
  // Mud showing through it, and spray of crust along the lower edge.
  for (const t of [
    '1140,470 1160,462 1176,468 1156,478',
    '1086,482 1104,474 1112,480 1094,488',
    '1250,408 1270,398 1286,402 1262,414',
    '1200,446 1222,436 1226,442 1206,452',
    '1168,428 1180,420 1190,424 1176,434',
    '1330,372 1366,356 1376,362 1342,378',
    '1460,322 1500,306 1510,314 1470,330',
  ])
    area(t, 'rgba(84,83,71,.6)', 1.6, 2)
  const lip = at(pairs('1120,512 1192,462 1250,428 1282,418 1330,394 1420,358 1560,312 1800,252'))
  yield
  for (let i = 0; i < 900; i++) {
    const x = 1120 + rnd() * 600,
      d = (rnd() * rnd() - 0.12) * 17
    g.fillStyle = d > 3 && i % 2 ? 'rgba(178,176,168,.8)' : 'rgba(48,48,41,.85)'
    g.fillRect(x, lip(x) + d * (d > 3 && i % 2 ? 0.8 : -0.45), 1 + rnd() * 2.4, 0.8 + rnd() * 1.4)
  }
  yield
  // Pale threads on the seaward side.
  area('1042,574 1064,560 1092,550 1096,554 1070,566 1052,582 1030,592', 'rgba(150,148,136,.8)', 1, 2)
  yield
  line('1196,504 1230,480 1262,464 1290,456 1360,430 1480,390', 'rgba(112,106,92,.65)', 2, 0.7, 1)
  yield
  line('1250,548 1290,524 1360,500 1460,470 1600,420', 'rgba(140,136,122,.5)', 4, 1.5, 2)
  yield
  area(
    '1180,660 1240,600 1300,570 1420,520 1600,460 1800,410 1800,470 1500,560 1340,620 1240,680',
    'rgba(96,92,76,.45)',
    12,
  )
  yield
  // One dark drain down the pad's side, and the small basin at its end.
  line('664,311 672,336 688,384 702,440 714,484', 'rgb(44,40,35)', 2.6, 0.5)
  yield
  area('683,497 712,484 722,500 716,512 696,508', 'rgb(66,78,60)', 0.8)
  yield
  line('470,305 560,306 632,309', 'rgba(62,54,46,.85)', 2, 0.8, 0.8)
}

export function dunePatch(scene, renderer, frame) {
  const cam = new T.PerspectiveCamera(POSE.fov, 16 / 9, 1, 1e5)
  cam.position.set(...POSE.pos)
  cam.quaternion.set(...POSE.q).normalize()
  cam.updateMatrixWorld()
  const seen = cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse)
  const LEVEL = 1
  const corner = (x, y) => {
    const p = new T.Vector3((x / 1280) * 2 - 1, 1 - (y / 720) * 2, 0.5).unproject(cam).sub(cam.position)
    return p.multiplyScalar((LEVEL - POSE.pos[1]) / p.y).add(cam.position)
  }
  // Finely divided, so that its bias in depth stays even across it.
  const n = 12,
    spots = [],
    index = []
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) spots.push(...corner(X + (W * i) / n, Y + (H * j) / n).toArray())
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const a = j * (n + 1) + i
      index.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2)
    }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(spots, 3))
  geo.setIndex(index)
  const lens = exposure()
  const u = {
    ...lens,
    map: { value: null },
    seen: { value: seen },
    frame,
    fade: { value: 1 },
    near: { value: 0 },
  }
  const mesh = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      // Drawn at its own place but tested a little nearer, clear of the ground's own relief.
      vertexShader: `varying vec3 spot;
void main(){
 spot=(modelMatrix*vec4(position,1.)).xyz;
 gl_Position=projectionMatrix*viewMatrix*vec4(spot,1.);
 vec4 near_=projectionMatrix*viewMatrix*vec4(mix(cameraPosition,spot,.985),1.);
 gl_Position.z=near_.z/near_.w*gl_Position.w;
}`,
      fragmentShader: `precision highp float;
uniform sampler2D map;uniform mat4 seen;uniform vec2 frame;uniform float fade,near;varying vec3 spot;
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f*=f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
}
${develop}
float along(vec2 p,vec2 a,vec2 b){vec2 q=p-a,d=b-a;return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.));}
void main(){
 vec4 s=seen*vec4(spot,1.);
 vec2 at=vec2(s.x/s.w*.5+.5,.5-s.y/s.w*.5)*vec2(1280.,720.);
 vec2 k=(at-vec2(${X}.,${Y}.))/vec2(${W}.,${H}.);
 vec4 t=texture2D(map,vec2(k.x,1.-k.y));
 vec2 rim=min(k,1.-k);
 float a=t.a*fade*smoothstep(0.,.03,rim.y)*smoothstep(0.,.015,rim.x);
 float px=length(fwidth(spot.xz));
 float grain=(noise(spot.xz*.55)-.5)*(1.-smoothstep(.6,2.4,px))*.26*smoothstep(.75,.25,t.g)+(noise(spot.xz*.13)-.5)*.10;
 vec3 c=t.rgb*(1.+grain)*mix(1.,.80,near);
 if(near>.5){
  float off=1e4;
${SHORE.slice(1)
  .map((b, i) => {
    const at = (q) => `vec2(${q.map((c) => c.toFixed(1)).join(',')})`
    return `  off=min(off,along(spot.xz,${at(SHORE[i])},${at(b)}));`
  })
  .join('\n')}
  a*=smoothstep(5.,9.,off+(noise(spot.xz*.2)-.5)*5.);
 }
 if(a<.004)discard;
 gl_FragColor=vec4(develop(min(c,1.),gl_FragCoord.xy/frame),a);
}`,
    }),
  )
  mesh.frustumCulled = false
  mesh.renderOrder = -19
  mesh.visible = false
  scene.add(mesh)
  const canvas = document.createElement('canvas')
  canvas.width = W * S
  canvas.height = H * S
  const painting = sheet(canvas),
    ink = () => canvas.getContext('2d').getImageData(0, 0, 1, 1)
  let left = true
  // Paints for about `most` milliseconds; the last turn hands the sheet over.
  const step = (most) => {
    const start = performance.now()
    while (left && performance.now() - start < most) {
      const { done } = painting.next()
      // The canvas only carries out what it was told when it is looked at.
      ink()
      if (!done) continue
      left = false
      const map = new T.CanvasTexture(canvas)
      map.anisotropy = 8
      map.generateMipmaps = true
      map.minFilter = T.LinearMipmapLinearFilter
      renderer.initTexture(map)
      u.map.value = map
    }
  }
  const paint = () => {
    step(15)
    if (left) later(paint)
  }
  later(paint)
  return (s) => {
    const on = s?.cast?.id === 'drone' || s?.cast?.id === 'nose'
    u.fade.value = 1 - T.MathUtils.smoothstep(s?.v ?? 0, 30.5, 32.3)
    mesh.visible = on && u.fade.value > 0
    if (!mesh.visible) return
    // Wanted now: whatever is left is done at once.
    step(Infinity)
    u.near.value = s.cast.id === 'nose' ? 1 : 0
    lens.set(s)
  }
}
