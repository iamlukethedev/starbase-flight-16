// Local Cartesian flight model. SI units. Vehicle properties tune the simulation,
// they are not manufacturer telemetry. Origin is the pad centre at grade.
const G = 9.80665
const exhaustVelocity = 3290
const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
const gravity = (y) => G * (6371000 / (6371000 + Math.max(0, y))) ** 2
const air = (y) => 1.225 * Math.exp(-Math.max(y, 0) / 8500)
const drag = (v, rho, cdA) => -0.5 * rho * cdA * v * Math.abs(v)
export const properties = {
  stack: {
    dry: 1660000,
    propellant: 3680000,
    motor: 2640000,
    cdA: 27,
    side: 617,
    height: 125,
  },
  booster: {
    dry: 219000,
    propellant: 24200,
    motor: 2650000,
    cdA: 55,
    side: 394,
    height: 71,
    lug: 66,
    capture: 34,
    start: 81,
    duration: 13,
    range: 59,
    drop: 371,
    power: 3.03,
  },
  ship: {
    dry: 119000,
    propellant: 11200,
    motor: 2340000,
    cdA: 49,
    side: 273,
    height: 54,
    lug: 40,
    capture: 83,
    start: 181,
    duration: 12,
    range: 34,
    drop: 159,
    power: 2.93,
  },
}
export function target(vehicle, t) {
  if (vehicle === properties.stack) {
    return {
      y: 18 + 1.76 * t * t + 0.024 * t ** 3,
      vy: 3.52 * t + 0.072 * t * t,
      ay: 3.52 + 0.144 * t,
      x: 0,
      vx: 0,
      ax: 0,
    }
  }
  const { duration: D, drop: H, range: X, power: n } = vehicle
  const r = D + vehicle.start - t,
    a = Math.max(0, r / D)
  const b = H - 0.9 * D
  // Approach the capture plane with finite vertical speed. The guidance curve
  // supplies the commanded acceleration only. Position is always integrated.
  return {
    y: vehicle.capture + 0.9 * r + b * a ** n,
    vy: -0.9 - (b * n * a ** (n - 1)) / D,
    ay: (b * n * (n - 1) * a ** (n - 2)) / (D * D),
    x: -X * a ** 2.4,
    vx: (X * 2.4 * a ** 1.4) / D,
    ax: (-X * 3.36 * a ** 0.4) / (D * D),
  }
}
export class Body {
  constructor(kind, t, pilot) {
    this.vehicle = properties[kind]
    this.launch = kind === 'stack'
    const route = target(this.vehicle, t)
    this.x = route.x + pilot.x
    this.z = pilot.z
    this.y = route.y + pilot.dy
    this.vx = route.vx + pilot.vx
    this.vz = pilot.vz
    this.vy = route.vy + pilot.vy
    this.fuel = this.vehicle.propellant
    this.throttle = 0
    this.roll = pilot.bank * 0.11
    this.pitch = pilot.pitch * 0.11
    this.rollRate = this.pitchRate = 0
    this.trim = pilot.trim
  }
  // `skill` is one of the levels in mission.js, `wind` the air's own speed over the pad.
  advance(dt, t, n, input, skill, wind) {
    const v = this.vehicle
    const path = target(v, t - dt)
    const mass = v.dry + this.fuel
    const g = gravity(this.y),
      rho = air(this.y)
    const dx = this.x - path.x,
      dvx = this.vx - path.vx
    const lateralHold = skill.hold
    const thrustLimit = v.motor * n
    // Fin and engine control loops. Damping arrests rotation after release.
    const response = 1 - Math.exp(-dt / 0.17)
    this.trim += (input.burn - this.trim) * response
    const scale = this.launch ? clamp((t - 0.5) / 5, 0, 1) : 1
    const ax = path.ax + input.x * skill.push * scale - lateralHold * dx - 1.46 * dvx
    const az = input.z * skill.push * scale - lateralHold * this.z - 1.46 * this.vz
    const ay = path.ay + g - (this.y - path.y) * skill.climb - (this.vy - path.vy) * skill.sink
    const dragY = drag(this.vy, rho, v.cdA)
    const vertical = Math.max(0, ay - dragY / mass)
    const tx = clamp(Math.atan2(ax, Math.max(6, vertical)), -0.27, 0.27)
    const tz = clamp(Math.atan2(az, Math.max(6, vertical)), -0.27, 0.27)
    // Attitude lags thrust vectoring. Saturate angular acceleration and gimbal travel.
    const inertia = (mass * v.height * v.height) / 12
    const limit = (thrustLimit * v.height * 0.051) / inertia
    // The tall booster leans less, so its pins swing no farther than the ship's.
    const attitude = this.launch ? 0.39 : (skill.lean * 40) / v.lug
    this.rollRate += dt * clamp((tx * attitude - this.roll) * 23 - 8.2 * this.rollRate, -limit, limit)
    this.pitchRate += dt * clamp((tz * attitude - this.pitch) * 23 - 8.2 * this.pitchRate, -limit, limit)
    this.roll += dt * this.rollRate
    this.pitch += dt * this.pitchRate
    const gx = this.roll + clamp(tx - this.roll, -0.2, 0.2)
    const gz = this.pitch + clamp(tz - this.pitch, -0.2, 0.2)
    const up = Math.cos(gx) * Math.cos(gz)
    const command =
      ((vertical * mass) / Math.max(1, thrustLimit * up)) * (1 + this.trim * (this.launch ? 0.155 : 0.255))
    const demand = clamp(command, 0.2, 1)
    this.throttle += (demand - this.throttle) * (this.throttle === 0 ? 1 : 1 - Math.exp(-dt / 0.086))
    const thrust = Math.min(thrustLimit * this.throttle, (this.fuel * exhaustVelocity) / dt)
    this.fuel = Math.max(0, this.fuel - (thrust * dt) / exhaustVelocity)
    // Relative airspeed sets drag on each axis. No position clamps.
    const fx = thrust * Math.sin(gx) * Math.cos(gz) + drag(this.vx - wind.x, rho, v.side)
    const fz = thrust * Math.sin(gz) + drag(this.vz - wind.z, rho, v.side)
    const fy = thrust * up + dragY - mass * g
    this.vx += (fx * dt) / mass
    this.vz += (fz * dt) / mass
    this.vy += (fy * dt) / mass
    this.x += this.vx * dt
    this.z += this.vz * dt
    this.y += this.vy * dt
  }
  contact() {
    // The load points move with pitch and roll, independently of engine height.
    const lug = this.vehicle.lug
    return {
      x: this.x + lug * Math.sin(this.roll) * Math.cos(this.pitch),
      z: this.z + lug * Math.sin(this.pitch),
      gap: this.y - this.vehicle.capture - lug * (1 - Math.cos(this.pitch) * Math.cos(this.roll)),
      speed: Math.hypot(this.vx + lug * this.rollRate, this.vz + lug * this.pitchRate, this.vy),
      angle: (Math.hypot(this.pitch, this.roll) * 180) / Math.PI,
    }
  }
}
