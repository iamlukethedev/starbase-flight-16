import { clamp, lerp, smooth } from './mission.js'

// Broadcast mode replays the mission on the running time of the launch webcast.
// `v` counts seconds from the first frame, and liftoff is at v = 17.05.
export const LIFTOFF = 17.05
export const LENGTH = 619.8
export const table = (text) => text.split('|').map((row) => row.split(' ').map(Number))
// Seconds, km/h, km read at the skirt.
const ascent = table(
  '17 0|19 2|20 10|21 22|22 36|23 51|25 84|27 119|28 136|30 171|32 208|34 245|36 284|39 344|42 405|46 494|49 565|50 590|54 691|58 804|63 953|68 1116|70 1184|75 1358|80 1519|85 1698|90 1918|95 2162|100 2368|106 2774|112 3151|118 3552|124 3962|130 4382|136 4802|142 5231|148 5559|154 5755|158 5821|162 5822',
)
const climb = table(
  '30 .3|34 .4|36 .6|39 .8|42 1.1|46 1.5|49 1.9|50 2.1|54 2.7|58 3.4|63 4.5|68 5.7|70 6.3|75 7.7|80 9.4|85 11.1|90 13|95 15.1|100 16.8|106 20.2|112 23.5|118 27|124 30.9|130 35.1|136 39.5|142 44.3|148 49.2|154 54.3|162 60.8|172 69|186 78.6|198 84|210 86.5|218 88.2|226 89.3|234 89.8|242 89.7|250 89|258 87.7|266 85.7|274 83.2|282 80.1|290 76.3|298 71.9|306 67|314 61.4|322 55.1|330 48.2|338 40.9|346 33.1|354 24.4|360 18.1|367 11.2|374 5.4|380 2.6|384 1.5|388 .72|391 .4|393 .27|396 .165|399 .099|402 .058|405 .037|406.6 .034|640 .034',
)
const fall = table(
  '162 5822|166 5000|172 4000|182 2900|196 1990|210 1855|218 1749|226 1681|234 1656|242 1676|250 1739|258 1841|266 1976|274 2137|282 2320|290 2520|298 2735|306 2955|314 3188|322 3427|330 3668|338 3892|346 4094|354 4125|360 3764|367 2900|374 2010|380 1430|384 1210|388 640|391 400|393 250|396 120|399 64|402 32|405 7|406.6 0|640 0',
)
const shipSpeed = table(
  '162 5822|164.5 5853|170 5936|175 6017|182 6136|188 6246|195 6384|202 6530|210 6708|218 6897|226 7098|234 7311|242 7534|250 7768|258 8016|266 8280|274 8559|282 8854|290 9167|298 9501|306 9846|314 10214|322 10604|330 11013|338 11423|346 11887|354 12362|360 12734|366 13115|374 13647|382 14207|390 14787|398 15386|404 15850|410 16336|420 17186|435 18526|440 18980|458.4 20700|458.5 597|462 584|470 564|480 537|488 514|494 498|498 486|502 472|506 455|510 443|514 435|518 428|522 423|540 402|553 330|556 260|559 168|562 92|565 45|568 18|570.6 0|640 0',
)
const shipHeight = table(
  '162 60.8|190 92|220 121|260 144|330 156|420 156|435 153|440 152|458.4 149|458.5 13.1|462 12.6|470 11.3|480 9.8|488 8.7|494 7.8|498 7.3|502 6.7|506 6.2|510 5.7|514 5.2|518 4.7|522 4.3|526 3.8|530 3.4|534 2.9|538 2.5|542 2.1|546 1.7|550 1.3|553 .98|555 .74|557 .54|559 .38|561 .265|563 .19|565 .137|567 .106|569 .088|570.6 .083|640 .083',
)
// Monotone Hermite interpolation: readings never overshoot between two samples.
export function curve(rows, v, j = 1) {
  const n = rows.length
  if (v <= rows[0][0]) return rows[0][j]
  if (v >= rows[n - 1][0]) return rows[n - 1][j]
  let lo = 0,
    hi = n - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (rows[mid][0] <= v) lo = mid
    else hi = mid
  }
  const slope = (i) => {
    if (i < 1 || i > n - 2) return 0
    const l = (rows[i][j] - rows[i - 1][j]) / (rows[i][0] - rows[i - 1][0]),
      r = (rows[i + 1][j] - rows[i][j]) / (rows[i + 1][0] - rows[i][0])
    return l * r <= 0 ? 0 : (2 * l * r) / (l + r)
  }
  const a = rows[lo],
    b = rows[hi],
    d = b[0] - a[0],
    u = (v - a[0]) / d
  return lerp(a[j], b[j], u * u * (3 - 2 * u)) + d * u * (1 - u) * ((1 - u) * slope(lo) - u * slope(hi))
}
// Effects and structures are keyed to the game's compressed clock.
const simulated = table(
  '0 -17.05|17.05 0|43 25.95|92 29|146 33|157.4 35.99|157.6 36|162 37|166 41|172 43|196 47.9|200 48.2|222 52|300 58|350 64|378 68.9|384 73.5|389 77.9|393 81|406.6 94.6|412 98.6|458.4 99.9|458.5 158|494 162|526 167|553 175|571 193|589 198.4|640 198.9',
)
export function simulate(v) {
  let i = 0
  while (i < simulated.length - 2 && v >= simulated[i + 1][0]) i++
  const [a, b] = [simulated[i], simulated[i + 1]]
  return lerp(a[1], b[1], clamp((v - a[0]) / (b[0] - a[0])))
}
const lit = [
  [0, 0],
  [14.6, 33],
  [157.5, 3],
  [165.5, 13],
  [195, 3],
  [199, 0],
  [382.3, 13],
  [387.6, 3],
  [404, 2],
  [407, 0],
]
const shipLit = [
  [0, 0],
  [159.5, 6],
  [446, 0],
  [553, 3],
  [562, 2],
  [569, 1],
  [570.8, 0],
]
// Where the nose sits in the drone's 1280 by 720 frame while the operator follows the climb.
const framing = table(
  '24 640 308 2.7|25.5 641 292 2.7|27 641 255 1.6|29 642 182 .2|30 642 150 0|31.5 640 122 0|33 640 120 0|34.5 640 198 0|36 637 328 0|38 633 450 0|40 624 400 0|41.1 622 351 0|41.15 624 246 0|41.2 626 102 0|41.25 636 -290 0|41.32 640 -900 0|43.4 640 -900 0',
)
export function follow(v) {
  return [1, 2, 3].map((j) => curve(framing, v, j))
}
const step = (rows, v) => rows.findLast((row) => v >= row[0])[1]

// The skirt leaves the mount about a second after the clock reaches zero.
const rise = (T) => 18 + (T > 1.3 ? 0.672 * (T - 1.3) ** 2.396 : 0)
export function stackHeight(v) {
  const T = v - LIFTOFF
  if (v < 30) return rise(T)
  return lerp(rise(T), curve(climb, v) * 1000, smooth(30, 46, v))
}
export function flight(v) {
  const early = v < 162
  const speed = curve(early ? ascent : fall, v),
    shipKmh = v < 162 ? speed : curve(shipSpeed, v)
  return {
    v,
    stack: early,
    boosterAlt: early ? stackHeight(v) : curve(climb, v) * 1000,
    boosterSpeed: speed,
    boosterEngines: step(lit, v),
    shipAlt: early ? stackHeight(v) + 71 : curve(shipHeight, v) * 1000,
    shipSpeed: shipKmh,
    shipEngines: step(shipLit, v),
  }
}

// Every shot of the programme, cut on the same frame. Poses are metres and degrees in the
// pad's local axes: yaw 0 looks along +x (south), 90 along +z (inland).
const cleared = table('418 0|419.4 .1|421 .08|424 .1|428 .16|432.2 .24|451.3 .24|454 .16|458.5 .1')
const overPerch = (v) =>
  v > 458.2 ? [1.3, 1.3, 1.3, 1] : v < 418 || v >= 451.28 ? null : [0.42, 0.44, 0.45, curve(cleared, v)]
// The flats turn pale and blue as the drone's lens lifts to the horizon.
const hazier = (v) => {
  const u = smooth(28.5, 32.5, v)
  return [0.6 + 1.25 * u, 0.57 + 1.3 * u, 0.52 + 1.28 * u, 1 - 0.7 * u]
}
const FLAT = [1, 0.47, 1, 0],
  AIR = [1, 0.47, 1.1, 0.3],
  SHADE = [1, 0.47, 1, 0.1, 0.36]
// The people watching, full screen (src/crowd.js). `time` is the moment of their own film that
// opens the shot.
const watchers = (from, crowd, time) => ({
  from,
  id: 'crowd',
  crowd,
  time,
  kind: 'move',
  fov: 22,
  look: FLAT,
  land: [0.8, 0.82, 0.74, 0.7],
  paint: 1,
  path: [
    [from, -258, 7, 1593, -81, 4.32],
    [from + 20, -258, 7, 1593, -81, 4.32],
  ],
})
const drone = {
  id: 'drone',
  kind: 'keys',
  paint: 1,
  pos: [-281.7, 459.2, -115],
  fov: 32.35,
  look: [0.85, 0.5, 0.85, 0.5],
  land: hazier,
  sea: [0.78, 0.74, 0.62],
}
const booster = {
  id: 'catch',
  kind: 'perch',
  fov: 39.6,
  away: 303,
  land: [0.55, 0.52, 0.47, 0.6],
  look: SHADE,
  paint: 1,
  mistAt: overPerch,
}
export const shots = [
  {
    from: 0,
    id: 'pad',
    kind: 'fixed',
    paint: 1,
    pos: [219.3, 1.4, 86.4],
    yaw: 202.06,
    pitch: 16.34,
    roll: 0,
    fov: 36.75,
    look: [0.47, 0.5, 1.0, 0.9, 0.36],
  },
  {
    from: 18.16,
    id: 'nose',
    kind: 'fixed',
    pos: [-19.4, 145.8, -8.4],
    yaw: 24.9,
    pitch: -32.7,
    roll: 3.6,
    fov: 59.3,
    look: [0.85, 0.5, 0.85, 0.5],
    land: [0.64, 0.63, 0.61, 1],
  },
  { from: 24.1, ...drone },
  watchers(38.4, 'hall', 589.8),
  {
    from: 43.31,
    id: 'aft',
    kind: 'aft',
    fov: 75,
    look: AIR,
    land: (v) => {
      const u = smooth(52, 60, v)
      return [0.27 + 0.15 * u, 0.275 + 0.145 * u, 0.27 + 0.16 * u, 0.78]
    },
    sea: [0.42, 0.5, 0.8],
  },
  { from: 64.97, id: 'track', kind: 'tele', keys: 'stack', look: FLAT, dim: 0.1, veil: 0.3, light: 100 },
  {
    from: 92,
    id: 'aft',
    kind: 'aft',
    fov: 75,
    look: [0.74, 0.5, 1.0, 0.35],
    land: [0.46, 0.45, 0.47, 0.42],
    sea: [0.42, 0.5, 0.8],
  },
  { from: 181, id: 'track', kind: 'tele', keys: 'booster', look: FLAT, dim: 0.35, veil: 0.35, light: 150 },
  { from: 222.66, id: 'fins', kind: 'fins', fov: 75, look: AIR },
  { from: 249.63, id: 'track', kind: 'tele', keys: 'booster', look: FLAT, dim: 1, veil: 0.1, light: 160 },
  { from: 309.53, id: 'fins', kind: 'fins', fov: 75, look: AIR },
  { from: 367.88, id: 'track', kind: 'tele', keys: 'fallTele', look: FLAT, dim: 0.5, veil: 0.12, light: 150 },
  { from: 381.15, id: 'track', kind: 'tele', keys: 'burnTele', look: FLAT, dim: 0.8, veil: 0.06, light: 165 },
  { from: 395.56, ...booster },
  {
    from: 432.22,
    id: 'ring',
    kind: 'fixed',
    pos: [-11.5, 142, -4.2],
    yaw: 34.9,
    pitch: -37.7,
    roll: 2.7,
    fov: 60,
    look: SHADE,
    land: [2.45, 2.45, 2.4, 0.8],
  },
  {
    from: 451.28,
    id: 'catch',
    kind: 'perch',
    fov: 39.6,
    away: 208,
    land: [0.25, 0.24, 0.2, 0.7],
    look: SHADE,
    paint: 1,
    mistAt: overPerch,
  },
  {
    from: 458.5,
    id: 'split',
    kind: 'split',
    look: FLAT,
    parts: [
      { id: 'track', kind: 'tele', keys: 'shipTele', look: FLAT, dim: 0.4, veil: 0.55, light: 100 },
      { id: 'shipaft', kind: 'shipaft', fov: 75, look: AIR },
    ],
  },
  { from: 476, id: 'shipaft', kind: 'shipaft', fov: 75, look: AIR },
  { from: 486, id: 'track', kind: 'tele', keys: 'shipTele', look: FLAT, dim: 0.4, veil: 0.55, light: 100 },
  { from: 538.79, id: 'flip', kind: 'tele', keys: 'flipTele', look: FLAT, dim: 0.5, veil: 0.12, light: 240 },
  {
    // From the air: down out of the blue to the open arms. The flats, the sky and the tower are
    // dressed as in the drone's look after the catch.
    from: 558.1,
    id: 'flats',
    kind: 'move',
    dress: 572.3,
    fov: 40.1,
    look: FLAT,
    land: [0.8, 0.82, 0.74, 0.7],
    paint: 1,
    path: [
      [558.1, 330, 97, -25.4, 176, 24.5],
      [558.6, 329, 97.1, -25.4, 175.9, 21.3],
      [559.2, 328, 97.3, -25.3, 175.7, 17.4],
      [560.2, 326, 97.6, -25.1, 175.4, 10.8],
      [561.2, 323, 98, -24.9, 175.1, 5],
      [562.4, 319.5, 98.6, -24.6, 174.8, 0.9],
      [563.8, 316, 99.2, -24.3, 174.7, -1.3],
      [565.4, 312, 99.5, -24, 174.6, -1.85],
    ],
  },
  {
    from: 565.2,
    id: 'ground',
    kind: 'fixed',
    pos: [196.5, 8.6, -73],
    yaw: 156.5,
    pitch: 28.08,
    roll: -0.4,
    fov: 40.1,
    look: SHADE,
    paint: 1,
  },
  watchers(570.9, 'hall', 594.7),
  {
    from: 575.6,
    id: 'flats',
    kind: 'move',
    fov: 40.1,
    look: FLAT,
    land: [0.8, 0.82, 0.74, 0.7],
    paint: 1,
    path: [
      [572.12, 312, 99.5, -24, 174.57, -1.85],
      [574, 310.6, 99.7, -23.86, 174.57, -1.85],
      [576, 309.1, 99.5, -23.74, 174.6, -1.85],
      [579, 306.75, 100.5, -23.56, 175.29, -1.85],
      [580, 306, 101.5, -23.5, 175.41, -1.85],
      [582, 297, 103.55, -22.75, 175.26, -1.68],
      [584, 288, 105.6, -22, 175.1, -1.5],
      [586, 254.4, 111.4, -19.8, 174.66, -1.85],
      [587, 237.6, 113, -18.7, 174.74, -1.85],
      [589.6, 194, 118.2, -15.8, 174.95, -1.85],
    ],
  },
  {
    from: 589.57,
    id: 'split',
    kind: 'split',
    look: FLAT,
    parts: [
      {
        id: 'near',
        // The left picture cuts from a hall to a control room (src/crowd.js).
        crowd: true,
        kind: 'move',
        fov: 22,
        look: FLAT,
        land: [0.8, 0.82, 0.74, 0.7],
        paint: 1,
        path: [
          [589.57, -258, 7, 1593, -81, 4.32],
          [605.5, -258, 7, 1593, -81, 4.32],
        ],
      },
      {
        id: 'far',
        kind: 'move',
        fov: 40.1,
        look: FLAT,
        land: [0.8, 0.82, 0.74, 0.7],
        paint: 1,
        path: [
          [589.57, 164.0, 133.0, -284.1, 118.0, -9.6],
          [605.5, 164.0, 133.0, -284.1, 118.0, -9.6],
        ],
      },
    ],
  },
  {
    from: 605.45,
    id: 'arms',
    kind: 'move',
    fov: 40.1,
    look: SHADE,
    land: [0.42, 0.43, 0.4, 0.74],
    paint: 1,
    path: [
      [605.45, -23.3, 132.6, -144.2, 84.06, -1.6],
      [606, -27.5, 132, -145, 82.16, -1.44],
      [607, -34, 132.3, -145.8, 79.43, -1.55],
      [608, -39.1, 134, -146, 77.3, -2.44],
      [609, -42.8, 136.5, -145.9, 75.86, -3.86],
      [610, -45.3, 139.5, -145.9, 74.78, -5.13],
      [611, -46.4, 142.7, -146.1, 74.26, -6.49],
      [612, -46.4, 145.8, -146.7, 74.41, -7.83],
      [613, -45.2, 148.6, -147.8, 74.47, -8.87],
      [614, -42.8, 151, -149.4, 74.9, -9.7],
      [615, -39.3, 153.1, -151.5, 75.95, -9.86],
      [616, -34.7, 154.7, -154.1, 77.34, -9.86],
      [617, -29.1, 156, -157, 79.39, -9.96],
      [618, -22.4, 157.1, -160.1, 81.28, -9.94],
      [619, -14.8, 158.3, -163, 83.65, -10.04],
      [619.8, -7.9, 159.6, -165.1, 86.1, -10.53],
    ],
  },
]
export const shotAt = (v) => shots.findLastIndex((s) => v >= s.from)

export class Broadcast {
  constructor(v = 0) {
    this.v = v
    this.x = this.z = this.vx = this.vz = this.dy = this.vy = 0
    this.bank = this.pitch = this.trim = 0
    this.failed = this.done = false
    this.catches = []
    this.cast = true
  }
  get t() {
    return simulate(this.v)
  }
  step(dt, input) {
    if (this.done || dt <= 0) return
    const before = this.v
    this.v = Math.min(this.v + dt, LENGTH)
    // The arms take whatever offset the pilot is still holding as they close.
    for (const [at, ship] of [
      [404.5, false],
      [568, true],
    ])
      if (before < at && this.v >= at) {
        const error = Math.hypot(this.x, this.z)
        this.catches.push({ ship, error, score: Math.round(100 - Math.min(60, error * 18)) })
      }
    if (this.v >= LENGTH) this.done = true
    // The pilot leans the vehicle against a guidance loop that always brings it home.
    this.bank += (clamp(input.x, -1, 1) - this.bank) * (1 - Math.exp(-dt * 2.4))
    this.pitch += (clamp(input.z, -1, 1) - this.pitch) * (1 - Math.exp(-dt * 2.4))
    this.vx += (this.bank * 2.4 - this.x * 0.65 - this.vx * 1.66) * dt
    this.vz += (this.pitch * 2.4 - this.z * 0.65 - this.vz * 1.66) * dt
    this.x += this.vx * dt
    this.z += this.vz * dt
  }
  telemetry() {
    const v = this.v,
      f = flight(v),
      ship = v >= 458.5,
      t = this.t,
      end = ship ? 193 : 94
    return {
      ...f,
      t,
      ship,
      end,
      remaining: end - t,
      mission: v - LIFTOFF,
      alt: ship ? f.shipAlt : f.boosterAlt,
      speed: ship ? f.shipSpeed : f.boosterSpeed,
      engines: ship ? f.shipEngines : f.boosterEngines,
      tilt: v < 60 ? 6.5 * smooth(33, 42.5, v) ** 1.3 : 0,
      phase: '',
      landing: false,
      cast: shots[shotAt(v)],
      index: shotAt(v),
    }
  }
}
