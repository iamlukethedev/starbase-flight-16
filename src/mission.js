// Simulation seconds, mission clock, engine skirt altitude (m), speed (km/h), tilt (degrees).
// Time is compressed between events. Near the pad one simulation metre is one world metre.
export const events = [
  [-8, -8, 18, 0, 0, 'Countdown'],
  [-2, -2, 18, 0, 0, 'Ignition'],
  [0, 0, 18, 0, 0, 'Liftoff'],
  [5, 5, 65, 76, 0],
  [10, 12, 357, 236, 2, 'Tower clear'],
  [16, 31, 2110, 678, 9, 'Ascent'],
  [22, 58, 8140, 1380, 19, 'Max Q'],
  [32, 110, 37100, 4170, 47, 'Ascent'],
  [36, 138, 58000, 5680, 63, 'Engine cutoff'],
  [37, 140, 59600, 5820, 65, 'Hot staging'],
  [41, 145, 64200, 5750, -61, 'Boostback burn'],
  [48, 182, 88600, 2010, -83, 'Coast'],
  [52, 219, 98200, 1130, -49],
  [58, 273, 73600, 2410, -9, 'Reentry'],
  [64, 326, 32100, 4221, -2],
  [69, 364, 6200, 3800, 4, 'Landing burn'],
  [73, 368, 2910, 2245, 7],
  [77, 372, 1140, 1145, 6],
  [81, 376, 405, 408, 5, 'Tower approach'],
  [85, 380, 145, 118, 2],
  [89, 384, 65, 39, 0, 'Final approach'],
  [92, 387, 39, 16, 0],
  [94, 389, 34, 0, 0, 'Booster caught'],
  [100, 395, 34, 0, 0],
  [100.01, 395, 150000, 21940, 83, 'Ship ascent'],
  [105, 488, 177000, 27230, 89, 'Engine cutoff'],
  [109, 1556, 262000, 26720, 90, 'Orbit insertion'],
  [112, 1576, 265000, 26910, 90, 'Orbital coast'],
  [115, 2087, 276000, 27020, 90, 'Payload deployment'],
  [127, 4510, 279000, 27090, 90, 'Orbital coast'],
  [134, 77727, 276000, 27010, -90, 'Deorbit burn'],
  [137, 77737, 272000, 26680, -90, 'Return coast'],
  [142, 79801, 106000, 26700, -60, 'Atmospheric entry'],
  [151, 80402, 56200, 18500, -56],
  [158, 80810, 20300, 4110, -72, 'Glide'],
  [162, 80947, 9700, 1230, -84, 'Transonic'],
  [166, 80987, 5650, 939, -87, 'Belly flop'],
  [171, 81054, 1900, 395, -83],
  [175, 81067, 840, 321, -71, 'Landing flip'],
  [178, 81070, 463, 302, 12],
  [181, 81073, 242, 167, 9, 'Tower approach'],
  [185, 81077, 129, 61, 3],
  [188, 81080, 97, 23, 0, 'Final approach'],
  [191, 81083, 85, 9, 0],
  [193, 81085, 83, 0, 0, 'Ship caught'],
  [199, 81091, 83, 0, 0],
]
export const clamp = (x, l = 0, h = 1) => Math.max(l, Math.min(h, x))
export const smooth = (a, b, x) => {
  let v = clamp((x - a) / (b - a))
  return v * v * (3 - 2 * v)
}
export const lerp = (a, b, x) => a + (b - a) * x
// Shape-preserving Hermite interpolation keeps quick changes of scale from overshooting the pad.
function slope(i, j) {
  let a = events[i - 1],
    b = events[i],
    c = events[i + 1]
  if (!a || !c || b[0] - a[0] < 0.1 || c[0] - b[0] < 0.1) return 0
  let l = (b[j] - a[j]) / (b[0] - a[0]),
    r = (c[j] - b[j]) / (c[0] - b[0])
  return l * r <= 0 ? 0 : (2 * l * r) / (l + r)
}
export function sample(t) {
  let i = 0
  while (i < events.length - 2 && t >= events[i + 1][0]) i++
  let a = events[i],
    b = events[i + 1],
    d = b[0] - a[0],
    u = clamp((t - a[0]) / d)
  const curve = (j) =>
    lerp(a[j], b[j], u * u * (3 - 2 * u)) + d * u * (1 - u) * ((1 - u) * slope(i, j) - u * slope(i + 1, j))
  let k = i
  while (!events[k][5]) k--
  let ship = t >= 100.01,
    end = ship ? 193 : 94,
    remaining = end - t
  let engines =
    t < -2
      ? 0
      : t < 36
        ? 33
        : t < 41
          ? 0
          : t < 48
            ? 13
            : t < 69
              ? 0
              : t < 74
                ? 13
                : t < 78
                  ? 5
                  : t < 94
                    ? 3
                    : !ship
                      ? 0
                      : t < 105
                        ? 6
                        : (t >= 109 && t < 112) || (t >= 134 && t < 137)
                          ? 1
                          : t < 175
                            ? 0
                            : t < 185
                              ? 3
                              : t < 192
                                ? 2
                                : t < 193
                                  ? 1
                                  : 0
  return {
    t,
    ship,
    end,
    remaining,
    engines,
    mission: lerp(a[1], b[1], u),
    alt: curve(2),
    speed: curve(3),
    tilt: curve(4),
    phase: events[k][5],
    landing: t >= (ship ? 171 : 69) && remaining > 0,
  }
}
import { Body, properties, target } from './dynamics.js'
export const approachX = (s) => {
  const v = s.ship ? properties.ship : properties.booster
  const x = -(
    smooth(6, 23, s.t) * smooth(8, 34, s.remaining) * 450 +
    smooth(40, 27, s.remaining) * Math.min(280, Math.max(0, s.alt - 120) * 0.14)
  )
  return lerp(x, target(v, s.t).x, smooth(v.start - 4, v.start, s.t))
}
export class Pilot {
  constructor(start = -8, manual = false) {
    this.t = start
    this.manual = manual
    this.catches = []
    this.failed = false
    this.done = false
    this.resetBody()
  }
  resetBody() {
    this.x = this.z = this.vx = this.vz = this.dy = this.vy = this.bank = this.pitch = this.trim = 0
    this.body = null
    this.latched = null
  }
  telemetry() {
    const s = sample(this.t),
      b = this.body
    if (!b) {
      // Match height, approach velocity and the speed readout at the handoff.
      const v = s.ship ? properties.ship : properties.booster
      if (this.t > v.start - 2.5 && this.t <= v.start) {
        const path = target(v, this.t),
          w = smooth(v.start - 2.5, v.start, this.t)
        s.alt = lerp(s.alt, path.y, w)
        s.speed = lerp(s.speed, 3.6 * Math.hypot(path.vy, path.vx), w)
      }
      return s
    }
    const blend = b.launch ? smooth(9, 6, this.t) : 1
    s.alt = lerp(s.alt + this.dy, b.y, blend)
    s.speed = lerp(s.speed, 3.6 * Math.hypot(b.vx, b.vy, b.vz), blend)
    s.x = lerp(approachX(s) + this.x, b.x, blend)
    s.tilt *= 1 - blend
    s.dynamic = true
    s.throttle = b.throttle
    s.fuel = b.fuel
    s.vertical = b.vy
    if (b.launch) return s
    const c = b.contact()
    s.pins = c
    s.remaining = this.latched ? this.latched.time - this.t : Math.max(0.01, s.remaining)
    s.landing = !this.latched
    if (s.landing) {
      s.engines = s.engines || (s.ship ? 1 : 3)
      if (s.t >= s.end) s.phase = 'Final approach'
      s.armGap = c.gap
      s.trackX = c.x - target(b.vehicle, this.t).x
      s.trackZ = c.z
      s.abort = smooth(2.1, 3.7, Math.hypot(s.trackX, s.trackZ))
    } else {
      if (this.failed) {
        s.armGap = c.gap
        s.abort = smooth(2.1, 3.7, Math.hypot(c.x - target(b.vehicle, this.t).x, c.z))
      }
      s.engines = 0
      s.speed = 0
      s.throttle = 0
      s.vertical = 0
      s.phase = this.failed ? 'Missed catch' : s.ship ? 'Ship caught' : 'Booster caught'
      if (!this.failed) {
        const settle = smooth(0, 0.74, -s.remaining)
        s.alt = b.vehicle.capture + 0.25 * (1 - settle)
        s.x = b.x * (1 - settle)
        s.settle = settle
      }
    }
    return s
  }
  step(dt, input) {
    if (this.failed || this.done || dt <= 0) return
    const prev = this.t
    this.t = Math.min(this.t + dt, 199)
    if (prev <= 100 && this.t > 100) {
      this.t = Math.max(this.t, 100.01)
      this.resetBody()
    }
    const s = sample(this.t)
    if (this.t <= 0) return
    if (this.t >= 199) {
      this.done = true
      return
    }
    if (this.latched) return
    const i = {
      x: clamp(input.x, -1, 1),
      z: clamp(input.z, -1, 1),
      burn: clamp(input.burn, -1, 1),
    }
    let kind =
      this.t < 9 ? 'stack' : s.ship ? (this.t >= 181 ? 'ship' : null) : this.t >= 81 ? 'booster' : null
    if (kind) {
      const v = properties[kind]
      if (!this.body) this.body = new Body(kind, Math.max(prev, v.start || 0), this)
      const body = this.body
      const elapsed = Math.min(dt, this.t - (v.start || 0))
      if (elapsed > 0)
        body.advance(elapsed, this.t, s.engines || (s.ship ? 1 : 3), i, this.manual && !body.launch)
      const ref = target(v, this.t)
      this.x = body.x - ref.x
      this.z = body.z
      this.dy = body.y - ref.y
      this.vx = body.vx - ref.vx
      this.vz = body.vz
      this.vy = body.vy - ref.vy
      this.bank = body.roll / 0.11
      this.pitch = body.pitch / 0.11
      this.trim = body.trim
      if (!body.launch) {
        const p = body.contact()
        if (p.gap <= 0.25 || this.t >= s.end + 2 || body.fuel <= 0) {
          const error = Math.hypot(p.x, p.z)
          const cause =
            body.fuel <= 0
              ? 'Propellant depleted'
              : p.gap > 0.25
                ? 'Capture window expired'
                : error > 2
                  ? 'Pins outside arms'
                  : p.angle > 2.5
                    ? 'Excess tilt'
                    : p.speed > 2.4
                      ? 'Hard contact'
                      : ''
          this.failed = !!cause
          this.latched = {
            ship: s.ship,
            time: this.t,
            error,
            height: p.gap,
            velocity: p.speed,
            angle: p.angle,
            cause,
            fuel: body.fuel,
            score: clamp(
              Math.round(100 - 21 * error - 10 * Math.max(0, p.speed - 0.9) - 6 * p.angle),
              0,
              100,
            ),
          }
          this.catches.push(this.latched)
        }
      }
      return
    }
    this.body = null
    // During the accelerated coast, fly relative to the compressed mission path.
    const manual = this.manual && s.landing
    const density = Math.exp(-s.alt / 8500)
    const pressure = Math.min(1, density * (s.speed / 1160) ** 2)
    const authority = (s.engines ? 4.8 : 0.16) + pressure * 2.25
    const wind = (manual ? 0.72 : 0.16) * density
    this.bank += (i.x - this.bank) * (1 - Math.exp(-dt * 3.8))
    this.pitch += (i.z - this.pitch) * (1 - Math.exp(-dt * 3.8))
    this.trim += ((s.engines ? i.burn : 0) - this.trim) * (1 - Math.exp(-dt * 4))
    this.vx +=
      (this.bank * authority +
        wind * (0.45 + Math.sin(s.t * 0.77)) -
        this.x * (manual ? 0 : 0.65) -
        this.vx * 1.66) *
      dt
    this.vz +=
      (this.pitch * authority + wind * Math.cos(s.t * 0.83) - this.z * (manual ? 0 : 0.65) - this.vz * 1.66) *
      dt
    this.vy += (this.trim * 5 - this.dy * 0.95 - this.vy * 1.68) * dt
    this.x += this.vx * dt
    this.z += this.vz * dt
    this.dy += this.vy * dt
  }
}
