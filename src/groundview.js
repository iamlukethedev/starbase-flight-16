import * as T from 'three'
import { develop, exposure, points, random } from './hullview'

// The ship's return as the ground cameras see it: what its relight leaves behind, then the
// tower that waits for it. Everything is laid out in the programme's own 1280 by 720 picture and painted
// in the colours seen there. The tower camera stands still, so its tower is drawn, not built.

const haze = `varying vec2 at;
uniform vec4 smudge;
float hash(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
float heap(vec2 p){float s=0.,a=.56;for(int i=0;i<5;i++){s+=a*noise(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.7;a*=.44;}return s/.984;}
${develop}
void main(){
 vec2 px=at,uv=vec2(at.x/1280.,1.-at.y/720.);
 vec3 c=vec3(0.);float a=0.;
 if(smudge.w>.001){
  // What is left of the relight: a thin dark arc, torn unevenly.
  vec2 o=(px-smudge.xy)/smudge.z;
  float bend=o.y-22.+.0062*(o.x-8.)*(o.x-8.)+.36*(o.x-20.);
  float n=heap(o/26.+3.),along=smoothstep(-86.,-30.,o.x)*smoothstep(86.,40.,o.x);
  float wide=11.+15.*smoothstep(-40.,50.,o.x);
  float s=smoothstep(2.3,.0,abs(bend+(n-.5)*34.)/wide)*along*smoothstep(.22,.72,n)*smudge.w;
  c=mix(c,vec3(.25,.33,.42),s/max(.001,s+a*(1.-s)));
  a=s+a*(1.-s);
 }
 // The film's curve lifts thin veils; thin them out again first.
 a=pow(a,1.55);
 if(a<.004)discard;
 gl_FragColor=vec4(develop(c,uv)*a,a);
}`

// A card that hangs in front of the lens, given in picture pixels.
function card(root, u, k, [x, y, w, h], away, fine, draw) {
  const c = document.createElement('canvas').getContext('2d')
  c.canvas.width = w * fine
  c.canvas.height = h * fine
  c.scale(fine, fine)
  c.translate(-x, -y)
  c.lineCap = 'round'
  draw(c)
  const map = new T.CanvasTexture(c.canvas)
  map.anisotropy = 4
  map.premultiplyAlpha = true
  const s = away / k
  const o = new T.Mesh(
    new T.PlaneGeometry(w * s, h * s).translate((x + w / 2 - 640) * s, (360 - y - h / 2) * s, -away),
    new T.ShaderMaterial({
      uniforms: { ...u, map: { value: map } },
      transparent: true,
      premultipliedAlpha: true,
      vertexShader: `varying vec2 at;varying vec2 px;void main(){at=uv;px=vec2(uv.x*${w}.+${x}.,(1.-uv.y)*${h}.+${y}.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 at,px;uniform sampler2D map;
${develop}
void main(){vec4 t=texture2D(map,at);if(t.a<.12)discard;gl_FragColor=vec4(develop(t.rgb/t.a,vec2(px.x/1280.,1.-px.y/720.))*t.a,t.a);}`,
    }),
  )
  o.frustumCulled = false
  root.add(o)
  return o
}
const rgb = (r, g, b, a = 1) => `rgba(${r},${g},${b},${a})`
const line = (c, x0, y0, x1, y1, w, tone) => {
  c.strokeStyle = tone
  c.lineWidth = w
  c.beginPath()
  c.moveTo(x0, y0)
  c.lineTo(x1, y1)
  c.stroke()
}
const shape = (c, text, tone) => {
  c.fillStyle = tone
  c.beginPath()
  points(text).forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
  c.closePath()
  c.fill()
}
const DARK = rgb(20, 26, 29),
  STEEL = rgb(44, 49, 51)

// Tower, its cabin and the arm that waits behind the ship.
function mastworks(c) {
  const rnd = random(23)
  // Edges of the tower lean with the lens: x at height y.
  const left = (y) => 740 + (y - 385) * 0.0333,
    right = (y) => 789 + (y - 300) * 0.069
  shape(
    c,
    `${left(385) + 1},372 ${left(720) + 1},722 ${right(720)},722 ${right(300)},300 776,298 742,300`,
    rgb(39, 44, 46),
  )
  // Open framework: sky shows between the braces.
  c.save()
  c.globalCompositeOperation = 'destination-out'
  for (let y = 306; y < 488; y += 12.4)
    for (const [u, v] of [
      [0.24, 0.5],
      [0.55, 0.76],
    ])
      for (const down of [0, 1]) {
        const a = left(y) + (right(y) - left(y)) * u,
          b = left(y) + (right(y) - left(y)) * v,
          m = (a + b) / 2
        c.globalAlpha = 0.35 + rnd() * 0.5
        c.beginPath()
        c.moveTo(m, y + (down ? 6.8 : 5))
        c.lineTo(a + 2.4, y + (down ? 10.6 : 1.6))
        c.lineTo(b - 2.4, y + (down ? 10.6 : 1.6))
        c.fill()
      }
  c.restore()
  for (let y = 300, i = 0; y < 492; y += 6.2, i++) {
    const a = left(y) + 5,
      b = right(y) - 12
    line(c, a, y, b, y - 1.5, 1.1, rgb(30, 35, 37))
    line(c, i % 2 ? a : b, y, i % 2 ? b : a, y + 6, 0.9, rgb(66, 72, 72, 0.9))
    line(c, a + 12, y, a + 19, y + 6, 0.7, rgb(92, 99, 98, 0.8))
    // Lamps, cable clips and hand rails catch the sun.
    if (rnd() > 0.25) line(c, a + 1.5, y + 1, a + 1.8, y + 3.2, 1, rgb(214, 214, 200, 0.55 + rnd() * 0.4))
    if (rnd() > 0.5)
      line(
        c,
        a + 8 + rnd() * 20,
        y + rnd() * 5,
        a + 9 + rnd() * 20,
        y + rnd() * 5,
        0.8,
        rgb(166, 172, 168, 0.7),
      )
  }
  // Pipes, brackets and glints break up the pattern.
  for (let i = 0; i < 190; i++) {
    const y = 302 + rnd() * 186,
      x = left(y) + 5 + rnd() * 31,
      way = rnd() * 3.14,
      len = 1.5 + rnd() * 6,
      t = rnd() > 0.62 ? 110 + rnd() * 70 : 14 + rnd() * 30
    line(
      c,
      x,
      y,
      x + Math.cos(way) * len,
      y + Math.sin(way) * len,
      0.6 + rnd() * 1.1,
      rgb(t, t + 5, t + 4, 0.5 + rnd() * 0.4),
    )
  }
  // Long struts beside the climbing column.
  for (let y = 408; y < 575; y += 19.5)
    line(c, 767 + (y - 408) * 0.06, y + 15, 784 + (y - 408) * 0.05, y - 1, 1.5, rgb(122, 124, 117))
  // Cast panels fill the lower half, stepping up to the right.
  const stair = [
    [488, 764],
    [510, 770],
    [532, 776],
    [553, 783],
    [576, 786],
    [600, 790],
    [625, 793],
    [660, 796],
    [722, 800],
  ]
  for (let i = 0; i < stair.length - 1; i++) {
    const [y0, x1] = stair[i],
      [y1] = stair[i + 1],
      x0 = left(y0) + 4
    const cut = x0 + (x1 - x0) * (0.36 + 0.24 * rnd())
    for (const [a, b] of [
      [x0, cut],
      [cut, x1],
    ]) {
      const t = 44 + rnd() * 22 + (a === cut ? 17 : 0)
      c.fillStyle = rgb(t, t, t - 7)
      c.fillRect(a, y0, b - a + 0.3, y1 - y0 + 0.3)
      for (let j = 0; j < 7; j++) {
        c.fillStyle = rgb(rnd() > 0.5 ? 104 : 32, rnd() > 0.5 ? 102 : 33, 88, 0.1)
        c.fillRect(a + rnd() * (b - a - 2), y0, 1 + rnd() * 2.5, y1 - y0)
      }
      line(c, a, y0, b, y0, 0.6, rgb(28, 30, 29, 0.8))
      line(c, a, y0, a, y1, 0.5, rgb(28, 30, 29, 0.6))
    }
  }
  // Dark wells beside the panels, and the cable ladder below them.
  for (let i = 0; i < 4; i++) {
    const y = 489 + i * 21.5,
      x = 764 + i * 6
    shape(c, `${x},${y} ${x + 23 - i * 2},${y} ${x + 24 - i * 2},${y + 19} ${x},${y + 19}`, rgb(24, 28, 29))
    line(c, x + 7, y + 18, x + 23, y + 2, 1.6, rgb(128, 128, 118))
    for (let j = 0; j < 4; j++)
      line(
        c,
        x + 4 + rnd() * 14,
        y + 3 + rnd() * 12,
        x + 6 + rnd() * 14,
        y + 4 + rnd() * 12,
        0.7,
        rgb(150, 154, 150, 0.6),
      )
  }
  for (let y = 548; y < 576; y += 3.4) line(c, 785 + rnd() * 2, y, 790, y + 2, 1.4, rgb(76, 100, 122, 0.8))
  // Climbing column down the right side, lit along one flank.
  shape(c, '776,274 782.5,274 796,440 814,722 803,722 787,440', rgb(58, 62, 61))
  shape(c, '784,416 787.2,416 799,620 805,722 801,722 795,620', rgb(166, 158, 142))
  shape(c, '776,300 779,300 789,430 786,430', rgb(92, 96, 93))
  shape(c, '789,300 791,300 799,430 811,620 818,722 813,722 806,620 795,430', rgb(27, 34, 38))
  for (let y = 380; y < 720; y += 9)
    line(
      c,
      794 + (y - 380) * 0.058,
      y,
      795 + (y - 380) * 0.058,
      y + 3,
      1,
      rgb(132, 134, 128, 0.35 + rnd() * 0.4),
    )
  line(c, 797, 430, 797.4, 434, 4, DARK)
  line(c, 806, 512, 817, 700, 0.5, rgb(60, 80, 92, 0.6))
  // The sunlit corner: one clean bright edge all the way down.
  shape(
    c,
    `${left(385) - 0.4},382 ${left(385) + 3.4},382 ${left(722) + 4.4},722 ${left(722) - 1},722`,
    rgb(238, 240, 230),
  )
  line(c, left(385) + 4, 385, left(720) + 5, 720, 1.2, rgb(150, 143, 126))
  // Rings where the sections join.
  for (const [y, x0, x1] of [
    [321, 744, 791],
    [376, 727, 795],
  ]) {
    line(c, x0, y, x1, y - 1, 3.2, DARK)
    line(c, x0 + 6, y - 1.4, x1 - 6, y - 2.4, 0.7, rgb(110, 118, 118, 0.7))
  }
  shape(c, '727,372 742,374 744,400 734,392 730,380', DARK)
  // Cabin on top: a plain ribbed box under a flat roof.
  shape(c, '720.5,277 727,275 727,300 724,300 720.5,296', rgb(140, 144, 137))
  for (let y = 279; y < 298; y += 3) line(c, 721, y, 726.5, y - 0.6, 0.8, rgb(70, 76, 76))
  shape(c, '727,278 777,277.5 777,299.5 727,299.5', rgb(50, 56, 56))
  for (let x = 728; x < 777; x += 1.7)
    line(c, x, 279, x, 299, 0.5, rgb(x > 744 && x < 754 ? 88 : 72, 82, 78, 0.55))
  line(c, 723, 274.6, 782, 273.4, 1.6, rgb(56, 68, 76))
  line(c, 724, 277, 777, 276.6, 1.2, rgb(28, 35, 40))
  line(c, 781, 273, 782, 273, 2.4, rgb(48, 56, 60))
  line(c, 777, 276, 778, 300, 1.4, rgb(92, 100, 98))
  // Carriage and the root of both arms, almost black against the light.
  shape(c, '706,302 724,299 750,300 752,318 740,326 739,352 731,354 723,331 706,326', rgb(18, 23, 26))
  shape(c, '734,350 745,350 746,372 734,374', rgb(52, 62, 70))
  for (let y = 352; y < 372; y += 3) line(c, 735, y, 745, y + 2, 0.8, rgb(92, 108, 118))
  line(c, 738, 308, 738.4, 320, 3.4, rgb(196, 200, 194))
  line(c, 751, 314, 752, 314, 1.6, rgb(190, 194, 188))
  line(c, 709, 336, 719, 354, 3.2, rgb(30, 44, 58))
  line(c, 717, 325, 727, 372, 2.4, DARK)
  line(c, 712, 322, 727, 326, 2, DARK)
  line(c, 722, 326, 741, 343, 1.3, rgb(58, 66, 70))
  // The far arm shows beyond the ship on the left.
  shape(c, '639,311.5 646,311 673,316 673,322 650,320 641,317', rgb(38, 45, 50))
  line(c, 640, 311, 672, 315.5, 0.9, rgb(122, 134, 142))
  for (const [a, b, d, e, w] of [
    [641, 316, 651, 350, 1.8],
    [651, 337, 661, 326, 1.4],
    [661, 326, 673, 341, 1.4],
    [651, 337, 674, 343, 1.2],
    [649, 353, 673, 346, 1.1],
    [651, 337, 649.5, 353, 1.2],
    [647, 318, 651, 337, 1.1],
    [668, 318, 664, 344, 1.2],
  ])
    line(c, a, b, d, e, w, rgb(22, 30, 36))
}

// What crosses in front of the ship: the near arm, and the lower arm that ends the exhaust.
function nearArm(c) {
  const rnd = random(5)
  line(c, 665, 291, 672, 291.5, 4, DARK)
  line(c, 668, 291, 696, 288.5, 3.4, rgb(28, 33, 36))
  line(c, 694, 289, 706, 295, 3.6, DARK)
  line(c, 704, 295, 727, 301, 4.6, rgb(24, 30, 34))
  line(c, 667, 289.4, 690, 288, 0.7, rgb(140, 146, 146))
  line(c, 700, 291, 722, 298.6, 0.8, rgb(104, 114, 118))
  shape(c, '679,293 707,297 709,322 700,325 690,319 684,304', rgb(15, 19, 22, 0.94))
  line(c, 670, 293, 682.5, 322, 1.8, DARK)
  line(c, 682.5, 322, 688, 303, 1.4, DARK)
  line(c, 676, 292, 690, 308, 1.2, DARK)
  line(c, 695.6, 305, 696, 317, 1.7, rgb(168, 174, 172))
  line(c, 699.4, 294.6, 700.4, 295.4, 2, rgb(214, 216, 208))
  line(c, 686, 291, 687, 291, 1.4, rgb(170, 174, 168))
  line(c, 703, 300, 712, 326, 1.6, rgb(22, 28, 32))
  line(c, 712, 326, 727, 318, 1.4, DARK)
  line(c, 713, 303, 714, 330, 2, DARK)
  for (let i = 0; i < 16; i++)
    line(
      c,
      672 + rnd() * 46,
      291 + rnd() * 22,
      673 + rnd() * 46,
      291 + rnd() * 22,
      0.7,
      rgb(120, 128, 128, 0.28),
    )
  // Lower arm.
  shape(c, '673.5,519 704,511 744.5,511 745,527 709,526 677,533.5 673.5,527', STEEL)
  line(c, 672.5, 518, 703.5, 510.8, 1.6, rgb(150, 146, 134))
  line(c, 703.5, 510.8, 744.5, 510.6, 1.4, rgb(98, 97, 91))
  line(c, 676, 533.6, 705, 527, 1.6, rgb(26, 30, 31))
  for (let i = 0; i < 11; i++) {
    const x = 675.5 + i * 2.7,
      y = 519.5 - i * 0.68
    line(c, x, y + 1, x + 1.6, y + 11.5, 0.8, i % 2 ? rgb(108, 108, 100) : rgb(20, 23, 24))
  }
  for (let i = 0; i < 9; i++)
    line(c, 706 + i * 4.3, 514, 708 + i * 4.3, 524, 0.8, i % 3 ? rgb(24, 27, 29) : rgb(118, 118, 110))
  line(c, 726, 522, 733, 518.6, 1.8, rgb(150, 150, 140))
  line(c, 712, 528, 745, 538.5, 2, rgb(24, 34, 40))
  for (const x of [719, 727, 735]) line(c, x, 526, x + 3.4, 530 + (x - 712) * 0.33, 1.2, rgb(28, 38, 44))
  line(c, 727, 532, 735, 527, 1, rgb(28, 38, 44))
}

// Top of a lightning mast in the corner: a pale tube with weather instruments.
function weatherMast(c) {
  // Boom arms and their cups.
  line(c, 1237, 55, 1191, 74, 0.8, rgb(158, 156, 150))
  line(c, 1191, 74, 1189.4, 70.6, 0.9, rgb(150, 150, 146))
  line(c, 1187.4, 69, 1190.6, 68.6, 1.6, rgb(206, 208, 204))
  line(c, 1249, 45, 1266, 10.6, 0.9, rgb(170, 164, 152))
  line(c, 1266, 10.6, 1265, 6.4, 0.9, rgb(150, 150, 146))
  line(c, 1262, 5.4, 1266.4, 4.2, 1.6, rgb(206, 208, 204))
  line(c, 1225, 13, 1234.4, 42, 0.5, rgb(120, 140, 154, 0.6))
  line(c, 1256, 56, 1282, 65, 1, rgb(70, 76, 80))
  // The tube, lit from the left.
  c.save()
  c.beginPath()
  points('1237.6,46 1248.6,41 1284,133 1284,170 1279,158').forEach(([x, y], i) =>
    i ? c.lineTo(x, y) : c.moveTo(x, y),
  )
  c.closePath()
  c.clip()
  for (let i = 0; i < 26; i++) {
    const u = i / 25,
      t = 0.24 + 0.86 * Math.sin(Math.PI * Math.min(1, u * 0.86 + 0.18)) ** 0.8
    const x = 1236.6 + i * 0.62
    line(c, x, 40 - u * 4, x + 47, 164 - u * 4, 1.1, rgb(198 * t, 180 * t, 146 * t))
  }
  c.restore()
  c.strokeStyle = rgb(74, 58, 50)
  c.lineWidth = 1.7
  c.beginPath()
  c.moveTo(1236.6, 46.6)
  c.quadraticCurveTo(1240, 40, 1249.4, 40)
  c.stroke()
  line(c, 1240, 54.6, 1242.6, 54, 1.6, rgb(52, 44, 40))
  // A cable loops round it above the clamp.
  c.strokeStyle = rgb(92, 78, 62)
  c.lineWidth = 0.9
  c.beginPath()
  c.moveTo(1248, 75)
  c.quadraticCurveTo(1256, 69, 1264, 72)
  c.quadraticCurveTo(1269, 75, 1268, 82)
  c.stroke()
  const knob = (x, y, r, tone) => {
    const q = c.createRadialGradient(x - r * 0.4, y - r * 0.4, 0, x, y, r)
    q.addColorStop(0, rgb(...tone))
    q.addColorStop(1, rgb(...tone.map((n) => n * 0.36)))
    c.fillStyle = q
    c.beginPath()
    c.arc(x, y, r, 0, 7)
    c.fill()
  }
  // Small red lamp on a stalk.
  line(c, 1240, 79.6, 1249, 78.6, 3.6, rgb(84, 50, 48))
  knob(1239.6, 79.4, 3.7, [132, 96, 88])
  knob(1236.8, 77.6, 1.7, [206, 196, 180])
  // Junction boxes clamped below.
  shape(c, '1254,93 1268,88 1280,90 1282,103 1264,99 1257,101', rgb(38, 33, 29))
  knob(1272.6, 82, 5.2, [178, 184, 186])
  line(c, 1270, 88, 1269, 91, 3.4, rgb(118, 116, 110))
  knob(1252.8, 98, 4.6, [206, 194, 174])
  knob(1253.4, 103.6, 3.2, [150, 138, 120])
  knob(1256.6, 113.4, 5, [138, 142, 146])
  knob(1258, 107, 2.6, [96, 82, 66])
  for (const [y, w] of [
    [106.4, 1.1],
    [111.2, 1.5],
    [115, 1.2],
  ]) {
    c.strokeStyle = rgb(62, 52, 42)
    c.lineWidth = w
    c.beginPath()
    c.moveTo(1262 + (y - 106) * 0.3, y + 1.6)
    c.quadraticCurveTo(1268 + (y - 106) * 0.3, y - 2.6, 1279, y - 2)
    c.stroke()
  }
}

export function groundView(root, renderer, view) {
  const shared = exposure()
  const smudge = new T.Vector4()
  const sky = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: {
        ...shared,
        smudge: { value: smudge },
        view,
      },
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
      vertexShader: `varying vec2 at;uniform vec4 smudge;uniform vec2 view;
void main(){at=smudge.xy+position.xy*vec2(90.,140.)*smudge.z;gl_Position=vec4((at.x/640.-1.)/min(1.,view.x/view.y*.5625),1.-at.y/360.,.99999,1.);}`,
      side: T.DoubleSide,
      fragmentShader: haze,
    }),
  )
  sky.frustumCulled = false
  sky.renderOrder = -97.5
  root.add(sky)
  const g = new T.Group(),
    k = 360 / Math.tan((20.05 * Math.PI) / 180)
  root.add(g)
  const cards = [
    card(g, shared, k, [600, 262, 240, 460], 900, 4, mastworks),
    card(g, shared, k, [656, 280, 96, 264], 60, 6, nearArm),
    card(g, shared, k, [1180, 0, 100, 172], 59, 6, weatherMast),
  ]
  cards.forEach((o, i) => {
    o.renderOrder = i ? 6 + i : -97
    renderer.initTexture(o.material.uniforms.map.value)
  })
  return (s, cam) => {
    const v = s.v,
      flip = s.cast?.id === 'flip',
      ground = s.cast?.id === 'ground'
    sky.visible = false
    g.visible = ground
    if (!flip && !ground) return
    shared.set(s)
    const age = flip ? Math.max(0, v - 555) : 0
    smudge.set(
      655 + age * 8,
      306 + age * 6,
      0.62 + age * 0.19,
      flip ? 0.62 * Math.min(1, age) * Math.max(0, 1 - Math.max(0, v - 558) / 3) : 0,
    )
    sky.visible = smudge.w > 0.001
    g.position.copy(cam.position)
    g.quaternion.copy(cam.quaternion)
  }
}
