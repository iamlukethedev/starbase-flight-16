import * as T from 'three'
import { develop, exposure, flow, points, random } from './hullview'
import { soften } from './flats'
import { later } from './later'
// The flats against the sun, as the first camera on the tower has them from 18 to 24 seconds. It never
// moves, so they are painted in its own 1280 by 720 picture: the lagoon burnt out at the upper right, the
// wet flat silver below it, and the pools along the beach.
const X = 720,
  Y = 0,
  W = 560,
  H = 720,
  S = 2
function sheet() {
  const c = document.createElement('canvas')
  c.width = W * S
  c.height = H * S
  const g = c.getContext('2d')
  g.setTransform(S, 0, 0, S, -X * S, -Y * S)
  g.lineCap = g.lineJoin = 'round'
  const rnd = random(77)
  const trace = (p) => {
    g.beginPath()
    p.forEach((q) => g.lineTo(...q))
  }
  const area = (text, color, soft = 0) => {
    const p = points(text)
    soften(g, soft * S, () => {
      trace(flow([...p, p[0]]))
      g.fillStyle = color
      g.fill()
    })
  }
  const line = (text, wide, color, soft = 0) =>
    soften(g, soft * S, () => {
      trace(flow(points(text)))
      g.strokeStyle = color
      g.lineWidth = wide
      g.stroke()
    })
  // Short broken strokes strung along a run: wet mud and the light between it.
  const crumbs = (text, n, spread, color, long = 5, thick = 1.3) => {
    const p = flow(points(text), 12)
    g.fillStyle = color
    for (let i = 0; i < n; i++) {
      const [x, y] = p[(rnd() * p.length) | 0],
        a = (rnd() + rnd() - 1) * spread,
        b = (rnd() + rnd() - 1) * spread * 0.45,
        l = long * (0.25 + rnd() * rnd() * 1.9)
      g.beginPath()
      g.ellipse(x + a, y + b, l, thick * (0.25 + 0.7 * rnd()), -0.12 + (rnd() - 0.5) * 0.6, 0, 7)
      g.fill()
    }
  }
  // The flat brightens toward the sun.
  area('900,70 1010,20 1300,-20 1300,240 1160,262 1060,300 1010,250 960,190', 'rgba(158,159,156,.75)', 26)
  area('985,20 1120,60 1300,100 1300,215 1180,235 1090,262 1030,225 1040,140', 'rgba(196,197,195,.8)', 17)
  area('1090,62 1300,118 1300,160 1190,176 1100,140', 'rgba(228,229,229,.8)', 11)
  area(
    '1015,205 1075,196 1130,205 1100,235 1062,262 1056,292 1040,292 1034,262 1020,236',
    'rgba(214,214,212,.85)',
    7,
  )
  area('925,300 1000,270 1034,300 1012,340 1004,398 960,412 925,380', 'rgba(126,125,120,.85)', 9)
  for (const [t, w, k] of [
    ['1085,88 1150,96 1220,112 1290,130', 9, 0.55],
    ['1020,150 1100,150 1190,158', 8, 0.4],
    ['1130,182 1160,188 1200,196', 7, 0.6],
    ['1090,128 1140,122 1195,130', 7, 0.5],
    ['1240,146 1290,150', 5, 0.6],
  ])
    line(t, w, `rgba(240,240,239,${k})`, 3)
  // Low drifts of damp sand lie across it.
  for (const [t, w, k] of [
    ['960,72 1020,84 1090,94', 7, 0.5],
    ['1062,113 1095,108 1128,98', 5, 0.75],
    ['1055,120 1085,125 1112,136', 5, 0.5],
    ['1105,143 1122,142', 7, 0.6],
    ['1118,165 1145,172', 12, 0.55],
    ['1165,126 1185,128', 4, 0.3],
    ['1228,134 1255,140 1290,138', 11, 0.6],
    ['1240,155 1250,163', 6, 0.5],
    ['1180,184 1192,186', 7, 0.95],
    ['1193,176 1202,172', 4, 0.7],
    ['1213,189 1226,190', 7, 0.9],
    ['1158,196 1170,200', 5, 0.6],
    ['1235,195 1290,180', 20, 0.55],
    ['940,120 1000,128 1050,126', 9, 0.35],
  ])
    line(t, w, `rgba(136,137,135,${k})`, 2.4)
  // Lagoon: white water, and blue slate where a dune keeps the sun off it.
  area('985,14 1060,14 1138,24 1141,33 1105,42 1076,56 1040,50 1000,34', 'rgba(222,226,230,.85)', 4)
  const slate = g.createLinearGradient(1130, 0, 1212, 10)
  slate.addColorStop(0, '#8d99a8')
  slate.addColorStop(0.35, '#a9b4c1')
  slate.addColorStop(0.75, '#e6edf4')
  slate.addColorStop(1, '#fafcfd')
  area(
    '985,-4 1050,5 1105,13 1136,21 1143,29 1137,35 1112,39 1096,46 1080,55 1100,61 1130,66 1165,78 1212,90 1246,98 1272,107 1300,113 1300,-8 1100,-8',
    slate,
    0.7,
  )
  line('990,2 1050,8 1100,16', 5, 'rgba(150,162,178,.7)', 2)
  line('1082,56 1126,65 1165,78 1212,90 1246,98 1272,107 1290,110', 1.4, 'rgba(112,118,124,.9)')
  // The creek that drains it.
  line('1290,112 1255,112 1226,114 1204,113', 3.6, '#77828e')
  line('1222,117 1207,124 1203,134 1208,142', 5.5, '#77828e')
  area('1163,142 1186,143 1206,138 1222,148 1200,151 1176,151', '#84909c')
  line('1222,118 1240,123 1290,124', 1.6, '#8c959d')
  area('1210,122 1218,122 1216,136 1209,134', '#fbfcfd')
  line('1246,119 1290,117', 5, '#f4f7fa', 0.6)
  line('1100,152 1132,153 1152,155 1164,151', 1.2, '#8c8e8d')
  crumbs('1168,146 1190,147 1218,147', 24, 7, '#eef2f5', 3, 0.8)
  // A small dark pond, its spillway, and the maze of mud and light down to the shore.
  crumbs('1025,215 1050,232 1070,246 1100,232', 230, 27, 'rgba(249,250,250,.95)', 5, 1.7)
  crumbs('1048,240 1052,262 1050,290', 120, 13, 'rgba(249,250,250,.95)', 4, 1.8)
  crumbs('1100,214 1150,212 1190,206', 80, 10, 'rgba(249,250,250,.9)', 5, 1.4)
  area('1062,178 1078,180 1092,178 1088,188 1094,196 1090,206 1072,202 1062,206 1066,192', '#66717b')
  area('1069,196 1088,196 1094,207 1104,214 1096,219 1082,212 1072,208', '#e9eff4', 1)
  line('1062,202 1068,210 1074,214 1066,219 1046,222 1034,219', 3.4, '#6a6e6f')
  line('1078,213 1090,218 1096,224 1112,222 1122,224', 2.6, '#6a6e6f')
  line('1034,226 1044,234 1060,236 1070,246', 2.6, '#6e7070')
  line('1100,212 1122,213 1142,212 1162,211 1180,206 1198,203', 2.2, '#6e7070')
  line('990,199 998,194 1006,195 1014,198', 2, '#707577')
  crumbs('1035,220 1070,238 1088,230', 130, 20, 'rgba(98,102,102,.9)', 4, 1.1)
  crumbs('1052,262 1050,278 1054,290', 90, 9, 'rgba(92,96,95,.92)', 5, 1.5)
  crumbs('1140,212 1170,209 1196,204', 22, 6, 'rgba(98,102,102,.9)', 5, 1.1)
  // The dark dune comes up to a pale, smooth lip of sand.
  area(
    '1290,214 1230,226 1170,242 1120,262 1090,292 1078,324 1060,352 1046,382 1030,406 1010,424 970,436 900,452 850,482 800,560 760,760 1330,760',
    'rgba(54,52,46,.8)',
    6,
  )
  for (const [t, w, k] of [
    ['1290,330 1180,372 1090,430 1000,520 960,640', 34, 0.35],
    ['1290,470 1160,520 1060,610', 40, 0.3],
    ['1010,440 960,490 930,560', 18, 0.35],
  ])
    line(t, w, `rgba(78,69,57,${k})`, 9)
  const lip =
    '1290,204 1230,216 1172,232 1118,252 1086,276 1071,304 1064,332 1055,356 1041,384 1025,406 1000,420 950,430 905,441 868,460'
  line(lip, 13, '#8b8b87', 1.2)
  line(lip, 5, '#a3a39f', 1.6)
  crumbs(lip, 90, 9, 'rgba(120,120,115,.55)', 6, 0.8)
  // Behind it the water stands in solid sheets, each beside its strip of wet mud.
  line(
    '1040,296 1050,302 1046,312 1034,322 1014,340 1024,354 1031,362 1030,378 1012,396 1004,410',
    5,
    '#6f726f',
    0.5,
  )
  line('1024,312 1036,313 1046,308', 1.6, '#6f726f')
  area(
    '1052,302 1058,310 1056,324 1058,340 1054,350 1038,360 1029,350 1022,341 1034,333 1040,322 1046,311',
    '#ffffff',
  )
  line('1048,301 1056,302 1059,312', 1.7, '#ffffff')
  line('1036,322 1012,340 1018,352 1031,363 1030,376', 1.2, '#f6f7f7')
  area('1021,386 1021,392 1010,404 1004,401 1010,393', '#ffffff')
  // The long pool by the marsh breaks into sparkle at its near end.
  area('980,415 982,421 940,428 912,434 906,430 930,421 960,416', '#edebe2', 0.6)
  crumbs('918,428 900,436 880,446 866,456', 170, 11, 'rgba(240,238,226,.9)', 1.7, 0.9)
  line('982,424 940,431 908,440 872,456', 1.6, 'rgba(84,83,70,.9)')
  // Pools beyond the lip.
  line('1108,276 1120,270 1129,262 1137,256', 3.4, '#f1f2f1')
  line('1088,295 1094,290', 3.6, '#ffffff')
  line('1073,314 1075,309', 4, '#f6f6f5')
  line('1134,297 1149,301', 2, '#b9bab6', 0.4)
  area('1064,305 1071,306 1072,318 1067,322', '#33342f', 0.6)
  return c
}
export function shoreShine(scene, renderer, frame) {
  const lens = exposure(),
    // One metre before the lens, so many metres to a pixel.
    k = Math.tan((59.3 * Math.PI) / 360) / 360
  const mesh = new T.Mesh(
    new T.PlaneGeometry(W * k, H * k).translate((X + W / 2 - 640) * k, (360 - Y - H / 2) * k, -1),
    new T.ShaderMaterial({
      uniforms: { ...lens, map: { value: null }, frame },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `precision highp float;
uniform sampler2D map;uniform vec2 frame;varying vec2 v;
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f*=f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
}
${develop}
void main(){
 vec2 at=vec2(v.x*${W}.,(1.-v.y)*${H}.);
 // Banks wander; nothing here is ruled.
 vec2 q=at*vec2(.16,.30),stray=vec2(noise(q),noise(q+37.))-.5+(vec2(noise(q*2.7+9.),noise(q*2.7+71.))-.5)*.6;
 at+=stray*vec2(3.4,2.2);
 vec4 t=texture2D(map,vec2(at.x/${W}.,1.-at.y/${H}.));
 if(t.a<.01)discard;
 vec3 c=t.rgb/t.a;
 float g=dot(c,vec3(.33));
 c*=1.+(noise(at*vec2(.05,.16))*.6+noise(at*vec2(.21,.5))*.4-.5)*.16*(1.-smoothstep(.75,.95,g));
 float a=t.a*smoothstep(4.,15.,at.y)*smoothstep(0.,60.,at.x);
 // Open water in the sun is far brighter than the film can hold.
 gl_FragColor=vec4(develop(min(c,vec3(1.)),gl_FragCoord.xy/frame)*(1.+.5*smoothstep(.93,1.,g)),a);
}`,
    }),
  )
  mesh.frustumCulled = false
  mesh.renderOrder = -18
  mesh.visible = false
  scene.add(mesh)
  let paint
  const job = () => {
    const map = new T.CanvasTexture(sheet())
    map.premultiplyAlpha = true
    map.anisotropy = 4
    renderer.initTexture(map)
    mesh.material.uniforms.map.value = map
  }
  return (s, cam, early) => {
    mesh.visible = s?.cast?.id === 'nose'
    // Painted on the title screen or during the opening shot, for the cut that follows it.
    if (mesh.visible || s?.cast?.id === 'pad' || early) paint ??= later(job)
    if (!mesh.visible) return
    paint()
    mesh.position.copy(cam.position)
    mesh.quaternion.copy(cam.quaternion)
    lens.set(s)
  }
}
