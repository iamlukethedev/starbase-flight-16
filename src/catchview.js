import * as T from 'three'
import { track } from './aftview'
import { develop, exposure } from './hullview'
import { later, warm } from './later'

// The country and sky behind the wide view of the catch, painted as one picture that is looked at
// through the live camera: the sky by bearing and height above the horizon, the land and water by
// where the eye's ray meets the ground, so both stay put behind the tower and the steam. It stands
// in for the true sky and terrain from the cut at 395.56 s to the cut at 432.22 s, and writes the
// depth of flat ground so the steam still ends there. Colours are the finished picture's own.

const FROM = 395.56,
  // The cut before, from which everything here is made ready.
  WARM = 381.15,
  TO = 432.22,
  // The camera jumps to its second stand just after this, and the painted country with it.
  MOVE = 418.65,
  RAD = Math.PI / 180

// Heights above the horizon, in degrees, at which the sky's three columns are keyed.
const ELS = [0, 2, 4.5, 8.6, 12, 16, 22, 30, 38]
// Sky colours, each as height and colour, for the left of the picture, its middle and the veiled
// right: the columns stand 24 degrees left of the camera's heading, on it, and 24 degrees right.
const SKY = [
  [
    396.5,
    '0 112 124 126|2 108 122 128|6 82 110 129|8.6 72 100 125|12 61 89 118|16 53 80 108|22 45 69 99|30 38 62 90|38 35 56 82',
    '0 140 150 154|2 120 134 143|6 89 116 138|8.6 87 116 140|12 77 108 138|16 67 97 130|22 70 99 129|30 81 103 126|38 58 82 108',
    '0 174 184 186|8.6 162 178 188|16 161 178 192|22 163 178 188|30 183 191 201|38 139 153 168',
  ],
  [
    401,
    '0 108 118 121|1.2 116 129 133|2.3 106 124 133|4.6 89 114 130|8.6 70 98 124|11 63 89 120|15 56 82 113|19 47 71 99|27 43 62 90|38 38 56 82',
    '0 142 153 156|2.3 132 150 161|4.6 113 139 155|8.6 82 106 128|12 80 108 136|15 78 108 138|19 74 103 133|27 67 91 121|38 56 78 106',
    '0 165 170 170|2.3 171 177 175|4.6 175 181 180|8.6 176 186 189|15 162 177 188|19 162 177 188|27 190 200 204|38 160 172 186',
  ],
  [
    404,
    '0.3 119 134 132|2 110 128 135|4.3 93 118 135|7.2 78 106 133|10.6 67 95 125|15 56 82 112|23 48 68 94|38 38 56 82',
    '0.3 138 149 151|2 124 142 150|4.3 104 129 144|7.2 87 116 140|10.6 82 110 137|15 83 114 145|23 73 100 130|38 58 80 108',
    '0.3 173 176 176|2 169 180 178|4.3 167 177 180|7.2 175 185 188|10.6 172 185 195|15 163 180 193|23 166 179 191|38 150 164 180',
  ],
  [
    409,
    '0 142 148 144|1 140 146 147|3.4 111 132 142|6 92 121 140|10 81 109 137|14 67 94 119|22 56 80 110|38 42 62 90',
    '0 158 166 166|1 152 161 162|3.4 123 143 153|6 101 129 144|10 84 114 140|14 74 102 130|22 61 87 116|38 50 72 100',
    '0 170 174 172|1 168 174 172|3.4 162 173 175|6 175 186 185|10 178 189 192|14 162 178 190|22 139 157 173|38 122 142 164',
  ],
  [
    418,
    '0.8 162 176 172|4 129 152 163|8.6 107 136 157|16 88 116 142|30 70 98 128',
    '0.8 175 187 186|4 136 160 171|8.6 114 143 166|16 98 126 152|30 78 106 138',
    '0.8 173 184 185|4 174 185 186|8.6 150 170 184|12 118 148 172|16 96 126 154|30 76 104 136',
  ],
  [
    422,
    '0 172 184 186|4 130 157 171|8 113 144 167|11.8 109 137 161|30 82 110 142',
    '0 176 190 192|4 131 159 171|8 114 145 168|11.8 108 140 161|30 80 110 142',
    '0 158 170 173|4 143 162 173|8.4 90 121 148|11.8 77 106 139|30 58 88 124',
  ],
  [
    427,
    '0 172 180 181|3.7 145 168 178|8 120 151 173|11.4 113 144 168|30 84 114 144',
    '0 170 182 182|3.7 138 162 173|8 113 144 167|11.4 104 136 157|30 76 108 138',
    '0 126 142 148|3.7 117 139 151|8 79 110 142|11.4 68 99 127|30 52 82 116',
  ],
].map(([v, ...columns]) => {
  const row = [v]
  for (const [side, column] of columns.entries()) {
    // The blue runs deeper than the first reading had it from 401 to 409.
    const deep =
      v > 400 && v < 410 && side < 2
        ? [
            [0.9, 0.93, 0.96],
            [0.93, 0.95, 0.97],
          ][side]
        : [1, 1, 1]
    const stops = column.split('|').map((s) => s.split(' ').map(Number))
    for (const el of ELS) {
      let i = stops.findIndex((s) => s[0] >= el)
      if (i < 0) i = stops.length - 1
      const b = stops[i],
        a = stops[Math.max(0, i - 1)],
        k = b === a ? 0 : Math.min(1, Math.max(0, (el - a[0]) / (b[0] - a[0])))
      const warmth = el < 1.5 && side < 2 ? [5, 3, 0] : [0, 0, 0]
      for (let c = 1; c < 4; c++)
        row.push((a[c] + (b[c] - a[c]) * k) * (el >= 2 ? deep[c - 1] : 1) + warmth[c - 1])
    }
  }
  return row
})
const table = (text) =>
  text
    .trim()
    .split(/[|\n]/)
    .map((row) => row.trim().split(/\s+/).map(Number))
// The veil's soft edge: degrees right of the heading at the horizon, its lean per degree of height,
// its softness and how strongly it billows.
const veil = table(
  '396.5 18 0 14 .7|398 17 -.05 13 .7|401 15 -.25 11 .8|404 12 -.3 9 .85|409 8 -.35 9 .9|415 13 -.1 11 .8|418 18 .1 12 .6|422 18 0 12 .5',
)
// The round bank of smoke on the right: time, centre x and y, half width, half height and strength,
// in the picture's 1280 by 720.
const bank = table(`
411 1290 320 260 120 0
415 1230 300 260 140 .6
418 1175 255 270 155 1
418.6499 1175 255 270 155 1
418.65 1140 245 210 155 1
422 1130 240 185 155 1
425 1145 245 175 140 .75
427 1150 250 170 130 .55
432.2 1180 260 150 100 .25`)
// Dark smoke left of the veil near the booster: time and strength.
const smudge = table('396.5 1|399 .8|401 .4|403 0')
// Glitter on the water: bearing, height, half width, half height (degrees) and strength.
const glitter = table(`
399.4 70 -3 8 1.6 .6
401 69.9 -2.9 7.5 1.6 .95
404 70.3 -2.7 7 1.5 1.05
406 68.9 -2.4 6 1.3 1.05
409 61 -1.7 3.2 1 1.4
415 61 -1.8 4.5 .9 .7
418.6499 61 -1.8 4.5 .9 .4
418.65 74 -4.6 5 2.2 .9
422 73.6 -4.6 5 2.4 1.2
425 66.4 -5.1 7 3.6 1.4
427 62.6 -5.3 6.6 3.8 1.35
430 56 -5.5 5.4 3.8 1.25
432.2 52.4 -5.5 5 3.8 1.15`)
// How far the country has slid round to the left since its chart was traced, in degrees.
const slid = table('418.65 0|422 0|425 7|427 11.4|432.2 17')
// Ground colours: the dark country, its rust patches, far off, pale flats, the dark bank, and water
// far and near.
const country = table(`
396 50 51 46  64 60 52  66 80 88  140 144 142  40 45 47  118 136 148  88 104 114
409 50 51 46  64 60 52  66 80 88  146 149 146  40 45 47  122 140 150  90 106 116
418 86 88 83  106 102 91  92 108 118  168 170 163  56 62 64  130 152 166  104 122 132
422 124 123 113  150 146 134  118 134 142  176 176 166  66 69 66  120 136 150  100 116 130
425 112 113 106  136 135 127  112 126 135  170 171 163  66 70 68  108 122 136  94 107 121
427 106 108 103  128 128 121  108 122 132  158 159 153  70 76 77  98 110 122  90 102 114
430 108 110 106  128 128 123  104 118 128  150 151 146  74 81 84  86 97 108  80 91 103`)
// How strongly the country is mottled, and how far the right of it lies in shade.
const grain = table('418 1 0|418.6499 1 0|418.65 .35 1|432.2 .3 1')
// How far the picture sits below where the camera would put it, in its own 720-line pixels.
const sag = table('418.6499 0|418.65 30|422 33|425 4|427 6')

// The camera where shorelines were traced: its place, and its right, up and back axes.
const STAND = {
  404: [
    [-225.7, 92.2, -239.6],
    [-0.7192, 0, 0.6948, -0.0455, 0.9979, -0.0471, -0.6933, -0.0655, -0.7177],
  ],
  422: [
    [-11, 141, -313.5],
    [-0.9986, 0.0001, -0.0527, -0.0066, 0.992, 0.1264, 0.0523, 0.1265, -0.9906],
  ],
}
// Shapes traced over the programme's pictures as x and y in 1280 by 720, painted in order. Red is
// water, green pale flats, blue the dark bank and dark ground.
const WATER = '#f00',
  FLAT = '#0f0',
  BANK = '#00f',
  LAND = '#000',
  // Shallow water, the ground showing through.
  CREEK = '#b00',
  // Half as dark as the bank.
  SOFT = '#008'
// Water that shines silver between dark banks: red for water, blue for bank.
const CANAL = '#f0f'
const FIRST = [
  // Far water along the horizon and the band behind the left-hand country.
  [WATER, '166,448 330,444 520,446 690,440 700,452 520,455 330,456 170,454'],
  [WATER, '-80,430 40,431 90,437 -80,442'],
  [WATER, '900,433 1000,428 1150,431 1300,430 1420,428 1420,443 1280,445 1100,441 960,442'],
  [WATER, '-80,441 120,438 300,441 180,447 -80,449'],
  [WATER, '460,434 560,430 700,433 620,438 500,438'],
  // The big lagoon to the right of the tower.
  [
    WATER,
    '800,486 880,468 920,452 1000,444 1100,441 1200,444 1290,452 1420,460 1420,496 1200,499 1135,503 1080,510 1040,520 990,512 940,498 880,490 830,492',
  ],
  [
    FLAT,
    '826,492 880,496 940,500 1000,516 1080,512 1120,520 1060,546 990,552 930,540 900,566 860,600 820,590 800,552 812,520',
  ],
  [WATER, '768,540 806,538 845,548 855,572 820,592 786,585 760,566'],
  // The dark bank, and the canals that run beside it toward the lower right.
  [
    BANK,
    '826,590 900,546 1000,534 1100,520 1200,502 1300,494 1420,488 1420,512 1200,536 1100,552 1054,590 1014,620 930,646 866,620',
  ],
  [
    CANAL,
    '1040,594 1100,567 1166,547 1233,536 1300,532 1420,522 1420,530 1300,541 1233,545 1166,557 1100,578 1046,604',
  ],
  [CANAL, '1066,614 1133,586 1200,567 1280,550 1420,536 1420,540 1280,557 1200,574 1133,595 1074,624'],
  [CANAL, '1133,620 1200,594 1280,580 1420,556 1420,572 1280,594 1200,612 1140,634'],
  // The left-hand country: a river and long thin channels.
  [WATER, '226,546 300,541 373,539 433,540 466,543 400,549 300,552 232,551'],
  [CREEK, '-20,484 100,486 200,483 280,489 200,491 100,490 -20,488'],
  [CREEK, '-20,534 53,526 140,521 150,523 60,531 -20,540'],
  [CREEK, '60,590 160,581 290,578 420,570 430,573 300,583 170,587 70,594'],
  [CREEK, '250,606 350,596 470,598 560,588 564,591 470,603 360,601 260,611'],
  [BANK, '-40,556 120,552 250,562 330,578 180,576 40,572'],
  [BANK, '200,500 340,497 470,503 520,512 360,514 240,510'],
  [FLAT, '430,470 560,466 700,470 640,478 500,478'],
]
const SECOND = [
  [WATER, '-80,298 160,297 320,300 450,296 520,302 300,306 100,305 -80,304'],
  // The wide pale flats, then the lagoon that carries the glitter.
  [
    FLAT,
    '-900,318 -500,318 -100,320 200,322 290,345 430,370 700,372 1100,380 1500,500 1500,800 1500,1100 700,1100 -100,1100 -900,1100 -900,700',
  ],
  [
    WATER,
    '-80,322 60,317 180,312 300,306 420,301 520,304 610,312 650,340 620,385 540,395 440,386 340,377 272,372 260,362 288,346 270,338 190,343 120,352 60,340 -80,333',
  ],
  [BANK, '-80,315 75,311 200,309 300,312 350,315 280,320 200,324 84,325 -80,325'],
  // The meander and the pools in the tidal flat.
  [WATER, '262,358 284,340 297,338 294,348 278,370 262,372'],
  [WATER, '210,378 232,377 270,383 250,388 222,386'],
  [SOFT, '125,405 165,392 200,395 190,412 130,418'],
  [SOFT, '-40,365 20,362 30,372 -40,378'],
  [SOFT, '150,455 230,446 280,450 200,461'],
  [WATER, '398,470 415,465 442,475 420,477'],
  [WATER, '355,550 380,545 376,558 360,556'],
]
// The charts run over bearings from the first of these for the second, and over ground distance
// from NEAR to FAR on a logarithmic scale.
const BEARING = [-20, 180],
  NEAR = 150,
  FAR = 40000,
  SIZE = [2048, 1024]
// Draws one stand's shapes, as seen from above by bearing and distance.
function chart(shapes, [eye, m], drop) {
  const canvas = document.createElement('canvas')
  ;[canvas.width, canvas.height] = SIZE
  const g = canvas.getContext('2d'),
    k = 360 / Math.tan(19.8 * RAD)
  g.fillStyle = LAND
  g.fillRect(0, 0, ...SIZE)
  const place = (x, y) => {
    const a = (x - 640) / k,
      // Nothing may reach the horizon, where distance runs away.
      b = (360 - y + drop) / k,
      d = [0, 1, 2].map((i) => m[i] * a + m[3 + i] * b - m[6 + i]),
      level = Math.hypot(d[0], d[2]),
      r = (eye[1] * level) / Math.max(-d[1], level * 0.0022)
    return [
      ((Math.atan2(d[2], d[0]) / RAD - BEARING[0]) / BEARING[1]) * SIZE[0],
      (Math.log(Math.max(r, NEAR) / NEAR) / Math.log(FAR / NEAR)) * SIZE[1],
    ]
  }
  for (const [colour, text] of shapes) {
    const p = text.split(' ').map((s) => s.split(',').map(Number))
    const at = (i) => p[(i + p.length) % p.length]
    g.beginPath()
    for (let i = 0; i < p.length; i++)
      for (let j = 0; j < 10; j++) {
        // A closed Catmull-Rom curve through the traced points.
        const t = j / 10,
          q = [0, 1].map((c) => {
            const [a, b, d, e] = [at(i - 1)[c], at(i)[c], at(i + 1)[c], at(i + 2)[c]]
            return (
              0.5 *
              (2 * b +
                (d - a) * t +
                (2 * a - 5 * b + 4 * d - e) * t * t +
                (3 * b - a - 3 * d + e) * t * t * t)
            )
          })
        g.lineTo(...place(...q))
      }
    g.closePath()
    g.fillStyle = colour
    g.fill()
  }
  const map = new T.CanvasTexture(canvas)
  map.flipY = false
  map.anisotropy = 4
  return map
}

const vertex = `out vec2 ndc;uniform float shown;
void main(){ndc=position.xy;gl_Position=vec4(position.xy*shown,0.,1.);}`

const fragment = `precision highp float;
precision highp sampler2D;
in vec2 ndc;out vec4 colour;
uniform mat4 projectionMatrix,viewMatrix;uniform vec3 cameraPosition;
uniform sampler2D chart;
uniform vec3 skyL[${ELS.length}],skyM[${ELS.length}],skyR[${ELS.length}],land[7];
uniform vec4 veil,glit;uniform float heading,shine,drop,rough,side,slew,smudged,clumped;uniform vec4 lump;uniform vec2 sunAt;
${develop}
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
float fbm(vec2 p){return noise(p)*.55+noise(p*2.17+7.)*.3+noise(p*4.9+19.)*.15;}
// A pattern of this size fades to its mean before it is finer than the pixels.
float fine(vec2 p){return smoothstep(.9,.25,length(fwidth(p)));}
void main(){
 vec3 view=vec3((ndc.x+projectionMatrix[2][0])/projectionMatrix[0][0],(ndc.y+projectionMatrix[2][1])/projectionMatrix[1][1],-1.);
 mat3 turn=transpose(mat3(viewMatrix));
 vec3 truth=normalize(turn*view);
 // The painted picture may sit a little lower than the camera's own.
 view.y+=drop;
 vec3 d=normalize(turn*view);
 float el=degrees(asin(d.y)),az=degrees(atan(d.z,d.x));
 float ra=mod(az-heading+180.,360.)-180.;
 // The sky.
 float e=max(el,0.);
 vec3 L=skyL[0],M=skyM[0],R=skyR[0];
 ${ELS.slice(1)
   .map(
     (top, i) =>
       `if(e>${ELS[i].toFixed(1)}){float k=clamp((e-${ELS[i].toFixed(1)})/${(top - ELS[i]).toFixed(1)},0.,1.);L=mix(skyL[${i}],skyL[${i + 1}],k);M=mix(skyM[${i}],skyM[${i + 1}],k);R=mix(skyR[${i}],skyR[${i + 1}],k);}`,
   )
   .join('\n ')}
 vec2 c=vec2(az*.11,el*.19);
 vec2 bend=vec2(fbm(c*.8+31.),fbm(c*.8+67.))-.5;
 float billow=fbm(c+bend*.9);
 vec3 sky=mix(L,M,smoothstep(-25.,1.,ra));
 float edge=veil.x+veil.y*el;
 float wisp=fbm(vec2(az*.17+el*.08,el*.24-az*.03)+bend);
 float fluff=fbm(c*2.7+bend);
 float cover=smoothstep(-veil.z,veil.z,ra-edge+(billow-.5)*11.*veil.w+(fluff-.5)*5.);
 // Thin wisps run on ahead of the thick of it.
 float thin=smoothstep(-veil.z,veil.z,ra-edge+11.)*smoothstep(.3,.82,wisp);
 cover=cover+(1.-cover)*thin*.45*veil.w;
 sky=mix(sky,R,cover);
 sky*=1.+((wisp-.5)*.07+(fluff-.5)*.04)*smoothstep(.04,.5,cover);
 // Deeper toward the top left corner.
 sky*=1.-.13*smoothstep(-18.,-33.,ra)*smoothstep(8.,28.,el);
 // The second picture's blue is deeper above the bank.
 sky*=1.-vec3(.13,.1,.08)*side*smoothstep(3.,9.,el)*smoothstep(-2.,14.,ra)*(1.-cover*.5);
 // Faint dark patches of smoke hang left of the veil.
 vec2 q1=(vec2(ra,el)-vec2(-3.,20.))/vec2(9.,6.),q3=(vec2(ra,el)-vec2(8.,31.))/vec2(10.,6.);
 float dim=max(exp(-dot(q1,q1)),exp(-dot(q3,q3))*.8)*smoothstep(.3,.7,fluff);
 sky*=1.-.13*dim*smudged;
 vec3 o=sky;
 float depth=1.,burnt=0.;
 // The ground, where the ray comes down.
 if(d.y<.002){
  float level=max(length(d.xz),1e-4),slope=max(-d.y/level,4e-4);
  float r=cameraPosition.y/slope;
  vec2 g=cameraPosition.xz+d.xz/level*r;
  vec2 uv=vec2((az-(${BEARING[0]}.))/${BEARING[1]}.,log(max(r,${NEAR}.)/${NEAR}.)/${Math.log(FAR / NEAR).toFixed(5)});
  // Ragged shores: the chart is read a little to one side, by an amount fixed to the ground.
  vec2 w=g/vec2(170.);
  vec2 torn=vec2(fbm(w),fbm(w+53.))-.5;
  vec2 w2=g/34.;
  vec2 crumb=(vec2(noise(w2+9.),noise(w2+71.))-.5)*fine(w2);
  vec2 w1=g/65.;
  vec2 ragged=(vec2(fbm(w1+23.),fbm(w1+47.))-.5)*fine(w1);
  // The programme's camera drifted round as it flew, which the country on the chart follows.
  vec2 read=uv+vec2(slew/${BEARING[1]}.,0.)+torn*vec2(.012,.02)+ragged*vec2(.009,.016)+crumb*vec2(.0025,.004);
  vec3 map=texture(chart,read).rgb;
  // The shores are eaten into at smaller sizes still.
  float bite=(fbm(g/vec2(150.,70.)+torn*2.)-.5)*1.3*fine(g/70.)+(noise(g/22.)-.5)*.5*fine(g/22.);
  map.r=smoothstep(.34,.66,map.r+bite*step(.02,map.r));
  map.b*=clamp(1.+bite*1.6,0.,1.);
  // Broad patches and finer mottling of the country, kept even in bearing and distance.
  vec2 q=vec2(az*.24,uv.y*30.);
  vec2 q2=q+torn*1.6;
  float broad=fbm(q2*vec2(.9,.8)+3.),mid=.5+(fbm(q2*2.7+17.)-.5)*rough,small=.5+(noise(g/26.)-.5)*rough;
  vec3 ground=mix(land[0],land[1],smoothstep(.46,.68,broad)*rough);
  ground*=1.+(mid-.5)*.55*fine(q2*2.7)+(small-.5)*.22*fine(g/26.);
  ground=mix(ground,land[0]*.72,smoothstep(.56,.7,fbm(q2*1.7+41.))*.8*rough);
  ground=mix(ground,land[1]*1.22,smoothstep(.62,.74,fbm(q2*2.1+87.))*.55*rough);
  // Fine silver tidal channels and pools.
  float vein=abs(fbm(g/vec2(230.)+torn*2.)-.5);
  float silver=smoothstep(.022,.004,vein)*fine(g/90.)*smoothstep(.46,.66,fbm(g/700.+5.))*.4;
  silver=max(silver,smoothstep(.7,.8,fbm(g/vec2(300.,90.)+torn*1.5+29.))*fine(g/90.)*.45);
  silver*=rough;
  // Long thin water bands far off.
  float bands=smoothstep(.55,.66,fbm(vec2(az*.11+torn.x,uv.y*70.)))*smoothstep(.53,.68,uv.y);
  vec3 water=mix(land[6],land[5],smoothstep(.35,.75,uv.y));
  water*=1.+(fbm(vec2(az*.35,uv.y*130.))-.5)*.16;
  ground=mix(ground,mix(land[5],land[3],.25),max(silver*.75,bands*.8));
  float flats=map.g;
  vec3 sand=land[3]*(1.+(mid-.5)*.34+(small-.5)*.2*fine(g/26.));
  // From the second stand the gutters are lost in the glare.
  sand=mix(sand,water,smoothstep(.03,.004,vein)*fine(g/90.)*.8*(1.-side));
  sand=mix(sand,land[0],smoothstep(.6,.72,fbm(q2*3.3+61.))*.45);
  // Wind and tide have combed the flats into long soft streaks, duller close under the camera.
  vec2 comb=vec2(dot(g,vec2(.8,.6))/420.,dot(g,vec2(-.6,.8))/90.)+torn*3.;
  sand=mix(sand,land[0],smoothstep(.42,.7,fbm(comb+13.))*.5*fine(comb*2.));
  sand*=1.-.14*smoothstep(-8.,-19.,el)+(fbm(g/240.+torn)-.5)*.3;
  if(side>0.){
   // Mud and shallow water lie over each other there in long level drifts.
   vec2 lie=vec2(az*.16+torn.x*1.4,uv.y*26.+torn.y*2.);
   float drift=fbm(lie*vec2(1.,1.)+5.),film=fbm(lie*vec2(1.7,2.6)+31.);
   sand*=mix(1.,.72+.56*drift,side);
   sand=mix(sand,land[4]*1.25,smoothstep(.56,.70,film)*.42*side);
   sand=mix(sand,land[3]*1.16,smoothstep(.60,.74,drift)*.5*side);
  }
  ground=mix(ground,sand,flats);
  ground=mix(ground,land[4]*(1.+(mid-.5)*.3),map.b);
  // On the left the small pools only glint through the grass.
  float open=texture(chart,read,3.).r;
  ground=mix(ground,water,map.r*mix(.55,1.,max(smoothstep(.2,.7,open),smoothstep(-10.,4.,ra)))*(1.-.4*side*smoothstep(-6.,-12.,el)));
  vec3 ruled=texture(chart,uv+vec2(slew/${BEARING[1]}.,0.)+crumb*vec2(.0025,.004)).rgb;
  float canal=smoothstep(.45,.85,min(ruled.r,ruled.b));
  ground=mix(ground,vec3(.7,.73,.74)*(.86+.28*fbm(vec2(az*.7+torn.x,uv.y*240.))),canal*.9);
  // To the right in the second picture lies darker sea and marsh, under its own blue air.
  float shade=side*smoothstep(4.,17.,ra+(fbm(vec2(el*.7,az*.1))-.5)*10.);
  vec3 dusk=mix(vec3(.21,.2,.18),vec3(.31,.38,.42),smoothstep(-13.,-2.5,el));
  // Long slanting banks in the marsh.
  dusk*=1.+(fbm(vec2(az*.16+el*.9,el*.5-az*.02)*2.3)-.5)*.34*smoothstep(-5.,-11.,el);
  dusk*=1.+(fbm(vec2(az*.2+el*.5,uv.y*55.))-.5)*.2;
  dusk*=1.+(noise(vec2((el+az*.34)*2.1+torn.x*3.,az*.16))-.5)*.26*smoothstep(-4.,-9.,el);
  ground=mix(ground,dusk,shade);
  // Warm haze that closes to the sky's own colour at the horizon.
  vec3 air=mix(mix(skyL[0],skyM[0],smoothstep(-25.,1.,ra)),skyR[0],cover)*vec3(1.01,1.,.985);
  float low=max(-el,0.);
  ground=mix(ground,land[2],.75*exp(-low/2.6)*(1.-.75*shade*smoothstep(1.,6.,low)));
  ground=mix(ground,air,exp(-low*low/.32));
  o=mix(sky,ground,smoothstep(.12,-.1,el));
  vec3 hit=cameraPosition+truth*((cameraPosition.y+.6)/max(-truth.y,1e-5));
  if(truth.y<-1e-4){vec4 p=projectionMatrix*viewMatrix*vec4(hit,1.);depth=clamp(p.z/p.w*.5+.5,0.,.9999999);}
  // Glitter on the water under the sun, in short level streaks.
  // The lagoon is read a little blurred here, so that the light on it has no drawn edge.
  float wet=max(mix(map.r,open,.6),max(silver*.6,flats*.45))*(1.-shade);
  vec2 away=vec2(mod(az-glit.x+180.,360.)-180.,el-glit.y)/glit.zw;
  float spread=dot(away,away);
  float ripple=fbm(vec2(az*.55+torn.x*2.,uv.y*210.));
  float g1=exp(-spread*1.1)*shine,g2=exp(-spread*.25)*shine;
  o=mix(o,vec3(.47,.43,.42),min(1.,g2)*(1.-wet)*(1.-side)*.3);
  o=mix(o,vec3(.81,.83,.82),min(1.,g2*(.3+ripple*.75))*wet*.6);
  float core=(1.-exp(-g1*mix(.4+ripple*1.2,1.5,.6*smoothstep(.5,1.3,g1))))*wet;
  o=mix(o,vec3(.86,.77,.63),smoothstep(.1,.4,g1)*(1.-smoothstep(.45,.85,g1))*wet*.25);
  o=mix(o,vec3(.99,.98,.94),core);
  float spark=step(.82,noise(vec2(az*7.,uv.y*700.)))*g2*map.r*fine(vec2(az*7.,uv.y*700.));
  o=mix(o,vec3(.95),spark*.6);
  burnt=core;
 }
 // A round soft bank of smoke, over the sky and the country alike.
 if(clumped>0.){
  vec2 at=vec2(ndc.x*projectionMatrix[1][1]/projectionMatrix[0][0]*360.+640.,360.-ndc.y*360.);
  vec2 e2=(at-lump.xy)/lump.zw;
  vec2 lie=vec2(az,el);
  float lumpy=fbm(lie/4.3+bend*1.5),grit=fbm(lie/1.55+bend*3.);
  float body=smoothstep(1.35,.45,length(e2)+(lumpy-.5)*.75+(grit-.5)*.16)*clumped;
  // It is thickest along the horizon, which it hides.
  o=mix(o,vec3(.69,.73,.75)*(1.+(lumpy-.5)*.12),body*(.75+.22*exp(-el*el/5.)));
 }
 // The sun: a burnt core, short uneven rays and a wide glow that whitens the smoke about it. It
 // is measured in the picture, so that it stays round at the edge of the lens.
 vec2 from=(ndc-sunAt)*vec2(projectionMatrix[1][1]/projectionMatrix[0][0],1.)*360.;
 float a=length(from);
 vec2 way=from/max(a,1e-3);
 float ragged=noise(way*5.+11.)-.5,spike=pow(noise(way*11.+37.),3.);
 float disc=smoothstep(43.,28.,a*(1.+ragged*.4));
 float rays=spike*.55*exp(-a/44.)*smoothstep(26.,52.,a);
 float glow=.66*exp(-a/66.)+.36*exp(-a*a/24000.)+rays;
 o=mix(o,vec3(.975,.975,.965),min(glow,1.));
 o=mix(o,vec3(1.),disc);
 o+=(hash(gl_FragCoord.xy)-.5)/255.;
 // The very brightest parts are pushed past what the grade can reach, so that the lens blooms.
 vec3 burn=vec3(2.1,2.05,1.9)*disc+vec3(.5,.49,.46)*(.6*exp(-a/36.)+rays*1.6)+vec3(.7,.67,.6)*burnt*burnt*burnt;
 colour=vec4(develop(o,ndc*.5+.5)+burn,1.);
 gl_FragDepth=depth;
}`

export function catchView(scene, renderer) {
  const exposed = exposure()
  const vectors = () => ELS.map(() => new T.Vector3())
  const uniforms = {
    ...exposed,
    chart: { value: null },
    skyL: { value: vectors() },
    skyM: { value: vectors() },
    skyR: { value: vectors() },
    land: { value: Array.from({ length: 7 }, () => new T.Vector3()) },
    veil: { value: new T.Vector4() },
    glit: { value: new T.Vector4() },
    heading: { value: 0 },
    shine: { value: 0 },
    drop: { value: 0 },
    rough: { value: 1 },
    side: { value: 0 },
    slew: { value: 0 },
    smudged: { value: 0 },
    clumped: { value: 0 },
    lump: { value: new T.Vector4() },
    sunAt: { value: new T.Vector2() },
    shown: { value: 0 },
  }
  const card = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.RawShaderMaterial({
      glslVersion: T.GLSL3,
      uniforms,
      vertexShader: 'in vec3 position;\n' + vertex,
      fragmentShader: fragment,
      depthFunc: T.AlwaysDepth,
    }),
  )
  card.frustumCulled = false
  card.renderOrder = -98.5
  card.visible = false
  scene.add(card)
  const dir = new T.Vector3(),
    // Where the sun stands: bearing 68.6, height 27.4 degrees.
    sunward = new T.Vector3().setFromSphericalCoords(1, (90 - 27.4) * RAD, (90 - 68.6) * RAD)
  let charts
  // The charts are drawn and the program built in an idle moment long before the shot.
  const ready = later(() => {
    charts = [chart(FIRST, STAND[404], 0), chart(SECOND, STAND[422], 33)]
    charts.forEach((map) => renderer.initTexture(map))
    warm(renderer, card, scene)
  })
  return (s, camera) => {
    const v = s.v
    // Not the panels of a split screen, which count from a hundred.
    const mine = !!s.cast && s.index < 100
    const covered = mine && s.cast.id === 'catch' && v < TO
    // Built and drawn to nothing during the shot before, so that the cut does not wait for it.
    const early = mine && v >= WARM && v < FROM
    card.visible = covered || early
    uniforms.shown.value = covered ? 1 : 0
    if (!card.visible) return false
    ready()
    const at = Math.max(v, FROM)
    uniforms.chart.value = charts[at >= MOVE ? 1 : 0]
    if (s.cast.look) exposed.set(s)
    camera.getWorldDirection(dir)
    uniforms.heading.value = Math.atan2(dir.z, dir.x) / RAD
    const sky = track(SKY, at)
    ;[uniforms.skyL, uniforms.skyM, uniforms.skyR].forEach((u, col) =>
      u.value.forEach((c, i) => c.fromArray(sky, (col * ELS.length + i) * 3).divideScalar(255)),
    )
    const b = track(bank, at)
    uniforms.lump.value.fromArray(b)
    uniforms.clumped.value = b[4]
    uniforms.smudged.value = track(smudge, at)[0]
    // The sun's place in the lens; behind the camera it is put far outside.
    const sun = dir.copy(sunward).transformDirection(camera.matrixWorldInverse)
    if (sun.z < -0.2) uniforms.sunAt.value.copy(sun.applyMatrix4(camera.projectionMatrix))
    else uniforms.sunAt.value.set(9, 9)
    camera.getWorldDirection(dir)
    const tone = track(country, at)
    uniforms.land.value.forEach((c, i) => c.fromArray(tone, i * 3).divideScalar(255))
    uniforms.veil.value.fromArray(track(veil, at))
    ;[uniforms.rough.value, uniforms.side.value] = track(grain, at)
    const g = track(glitter, at)
    uniforms.glit.value.fromArray(g)
    uniforms.shine.value = g[4]
    // The glitter's drift from where it stood when each chart was traced.
    uniforms.slew.value = at >= MOVE ? track(slid, at)[0] : 70.3 - g[0]
    // In the lens's own units: the tangent of half the view is one.
    uniforms.drop.value = (track(sag, at)[0] / 360) * Math.tan(19.8 * RAD)
    return covered
  }
}
