import * as T from 'three'
import { shots, follow } from './broadcast'
import { lerp, smooth } from './mission'
import * as keys from './shots'
import { LIFT } from './models'
import { K as rad, read } from './shots'

// Puts the cameras of the launch programme on the running mission. Every pose is worked out
// from positions measured in the recorded picture, so each frame lands where it should.
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const forward = V(),
  target = V(),
  right = V(),
  up = V(),
  tmp = V(),
  roll = new T.Quaternion(),
  face = new T.Quaternion(),
  axis = V(0, 0, 1),
  Y = V(0, 1, 0),
  hinge = V(-0.9272, 0, -0.3746),
  basis = new T.Matrix4(),
  other = new T.Matrix4()
export const HEAD = V(-26.9, 149, -10.9)

export function aimCamera(cam, { pos, yaw, pitch, roll: r = 0, fov }, high = 0) {
  cam.position.set(pos[0], pos[1] - high, pos[2])
  forward.set(
    Math.cos(pitch * rad) * Math.cos(yaw * rad),
    Math.sin(pitch * rad),
    Math.cos(pitch * rad) * Math.sin(yaw * rad),
  )
  cam.up.set(0, 1, 0)
  cam.lookAt(target.copy(cam.position).add(forward))
  // Positive roll lifts the right-hand side of the horizon in the solver's convention.
  cam.quaternion.multiply(roll.setFromAxisAngle(axis, r * rad))
  cam.fov = fov
}
const lens = (fov) => 360 / Math.tan((fov / 2) * rad)
// A direction on screen, squared up against a unit vector in camera space.
const across = (angle, unit) => {
  const e = V(Math.cos(angle * rad), Math.sin(angle * rad), 0)
  return e.addScaledVector(unit, -e.dot(unit)).normalize()
}
// Camera attitude that shows the ground's nadir along `down` with local +x toward `south`.
function level(cam, down, south) {
  const y = down.clone().negate(),
    x = across(south, y),
    z = V().crossVectors(x, y)
  cam.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, z)).invert()
}
// Hangs the camera on a hull: the axis vanishes at (px, py) and the hull lies toward `side`.
export function mounted(cam, o, { px, py, side, gamma, height, dist }, fov) {
  const k = lens(fov),
    aft = V((px - 640) / k, (360 - py) / k, -1).normalize(),
    inward = across(side, aft)
  const g = gamma * rad,
    radial = V(Math.sin(g), 0, Math.cos(g)),
    turn = V().crossVectors(Y, radial)
  // Matching triads in camera and body space give the hull's attitude.
  basis.makeBasis(aft.clone().negate(), inward.clone().negate(), V().crossVectors(aft, inward))
  other.makeBasis(Y, radial, turn).transpose()
  basis.multiply(other)
  o.quaternion.copy(cam.quaternion).multiply(face.setFromRotationMatrix(basis))
  cam.position
    .copy(radial)
    .multiplyScalar(dist)
    .addScaledVector(Y, height)
    .applyQuaternion(o.quaternion)
    .add(o.position)
}
export const AFT = {
  px: 742,
  py: 432,
  side: 172,
  gamma: -101.5,
  height: 36,
  dist: 6.6,
}
export const FIN = {
  px: 297,
  py: 356,
  side: 180,
  gamma: 100,
  height: 60,
  dist: 4.66,
}
export const BACK = {
  px: 492,
  py: 258,
  side: 35,
  gamma: 78,
  height: 36,
  dist: 6.6,
}

// Sets a vehicle against a long lens at a measured place, angle and size.
function staged(cam, o, row, light, noseLength) {
  const [x, y, angle, tail, scale] = row,
    far = 1800,
    k = scale * far
  cam.fov = (2 * Math.atan(360 / k)) / rad
  cam.near = 400
  aimCamera(cam, { pos: [0, 0, 0], yaw: 69 + light, pitch: 14, fov: cam.fov })
  const a = angle * rad,
    t = tail * rad
  const nose = V(Math.cos(t) * Math.cos(a), Math.cos(t) * Math.sin(a), -Math.sin(t))
  const front = V(0, 0, 1).addScaledVector(nose, -nose.z).normalize()
  basis.makeBasis(V().crossVectors(nose, front), nose, front)
  o.quaternion.copy(cam.quaternion).multiply(face.setFromRotationMatrix(basis))
  const anchor = V((x - 640) / scale, (360 - y) / scale, -far).addScaledVector(nose, -noseLength)
  cam.position.copy(o.position).sub(anchor.applyQuaternion(cam.quaternion))
}
const wobble = (t, f, p) =>
  Math.sin(t * f + p) * 0.5 + Math.sin(t * f * 1.73 + p * 2.1) * 0.3 + Math.sin(t * f * 2.9 + p * 0.7) * 0.2
// Sound pressure rattles the near cameras; operators add a slow drift of their own.
function shake(cam, s, kind) {
  const T0 = s.v - 14.6
  let fast = 0,
    slow = 0
  if (s.cast.id === 'pad') fast = 0.006 * smooth(0, 1.6, T0)
  else if (s.cast.id === 'nose') fast = 0.085 * smooth(24.3, 19, s.v)
  else if (kind === 'aft')
    fast = 0.008 * smooth(170, 60, s.v) + (s.v > 161.8 ? 0.12 * smooth(164, 161.8, s.v) : 0)
  else if (kind === 'fins') fast = 0.006
  else if (kind === 'perch') slow = 0.05
  if (kind === 'tele') slow = cam.fov * 0.006
  if (s.cast.id === 'drone') slow = 0.03
  if (!fast && !slow) return
  const px = fast * wobble(s.v, 71, 1) + slow * wobble(s.v, 2.3, 4),
    py = fast * 0.25 * wobble(s.v, 83, 2) + slow * wobble(s.v, 1.9, 7)
  cam.quaternion.multiply(roll.setFromAxisAngle(tmp.set(1, 0, 0), px * rad))
  cam.quaternion.multiply(roll.setFromAxisAngle(tmp.set(0, 1, 0), py * rad))
}
// The programme's lens squeezes the far side of the hull; a plane through the eye trims it
// to the edge measured in the picture. Parked far below, it cuts nothing.
export const trim = new T.Plane(V(0, 1, 0), 1e9)
function trimHull(cam, k) {
  const a = V((272 - 640) / k, (360 - 624) / k, -1).applyQuaternion(cam.quaternion),
    b = V((706 - 640) / k, (360 - 468) / k, -1).applyQuaternion(cam.quaternion)
  const n = b.cross(a).normalize()
  const keep = V((400 - 640) / k, (360 - 300) / k, -1).applyQuaternion(cam.quaternion)
  if (n.dot(keep) < 0) n.negate()
  trim.setFromNormalAndCoplanarPoint(n, cam.position)
}
// Smooth path through the solved poses, so the turn never kinks at a key.
const aloft = V()
function overhead(cam, v, high) {
  const t = keys.overhead
  let i = 0
  while (i < t.length - 2 && v >= t[i + 1][0]) i++
  const a = t[i],
    b = t[i + 1],
    p = t[i - 1] || a,
    n = t[i + 2] || b,
    span = b[0] - a[0],
    f = (v - a[0]) / span,
    g = f * f * (3 - 2 * f)
  const at = [1, 2, 3, 4, 5, 6, 7].map((j) => {
    const ma = ((b[j] - p[j]) / (b[0] - p[0])) * span,
      mb = ((n[j] - a[j]) / (n[0] - a[0])) * span
    return a[j] * (1 - g) + b[j] * g + f * (1 - f) * ((1 - f) * ma - f * mb)
  })
  aloft.set(at[0], at[1] - high, at[2])
  cam.quaternion.set(at[3], at[4], at[5], at[6]).normalize()
}
function through(path, v) {
  return read(path, v)
}
export function direct({ s, game, cam, booster, ship, high, view, shot }) {
  if (import.meta.env.DEV && view.pose) shot = { ...shot, ...view.pose }
  // A shot may wear another moment's paint; where things are goes by the real time.
  const v = s.real ?? s.v,
    kind = shot.kind,
    k = lens(shot.fov || 40)
  cam.clearViewOffset()
  trim.normal.set(0, 1, 0)
  trim.constant = 1e9
  cam.near = 0.4
  const range = keys.downrange && read(keys.downrange, v)[0] * 1000
  const drift = v > 43 && v < 390 ? range : 0
  const stackUp = v < 162
  // From the ship's own camera the hot-stage ring hides the booster until they part.
  booster.p.visible = v < 458.5 && !(kind === 'aft' && v < 162)
  ship.p.visible = v < 181 || v >= 458.5
  ship.hull.rotation.y = 0
  // The long climb away from the drone is measured in the picture: the stack shrinks faster than the haze.
  const away = shot.id === 'drone' ? read(keys.dwindle, v)[0] : 1
  booster.p.scale.setScalar(away)
  ship.p.scale.setScalar(away)
  booster.p.position.set(game.x + drift * 0.4, s.boosterAlt - high, game.z - drift * 0.9165)
  booster.p.quaternion.setFromAxisAngle(hinge, s.tilt * rad)
  ship.p.position.set(
    game.x + (v < 400 ? drift * 0.4 : 0),
    s.shipAlt - high,
    game.z - (v < 400 ? drift * 0.9165 : 0),
  )
  ship.p.quaternion.identity()
  const joined = () => {
    ship.p.position
      .copy(booster.p.position)
      .add(target.set(0, 71 * away, 0).applyQuaternion(booster.p.quaternion))
    ship.p.quaternion.copy(booster.p.quaternion)
  }
  // Past the tower camera the stack climbs as measured against the fixed frame.
  if (shot.id === 'nose') booster.p.position.y = 18 + read(keys.passing, v)[0] - high
  if (stackUp) {
    joined()
    ship.hull.rotation.y = shot.hull ?? -1.955
  }
  const lead = s.ship ? ship : booster
  if (kind === 'keys') {
    const [x, y, r] = follow(v)
    target.set(0, 125 * away, 0).applyQuaternion(booster.p.quaternion)
    const dx = booster.p.position.x + target.x - shot.pos[0],
      dz = booster.p.position.z + target.z - shot.pos[2],
      flat = Math.hypot(dx, dz)
    const pitch = Math.atan2(s.boosterAlt + target.y - shot.pos[1], flat) + Math.atan((y - 360) / k)
    const yaw = Math.atan2(dz, dx) - Math.atan(((x - 640) / k) * Math.cos(pitch))
    aimCamera(cam, { ...shot, yaw: yaw / rad, pitch: pitch / rad, roll: r }, high)
  } else if (kind === 'aft') {
    const south = read(keys.heading, v)[0],
      tilt = read(keys.lean, v)[0] * rad
    const aft = V((AFT.px - 640) / k, (360 - AFT.py) / k, -1).normalize(),
      sea = across(south + 90 + read(keys.veer, v)[0], aft)
    level(cam, aft.multiplyScalar(Math.cos(tilt)).addScaledVector(sea, Math.sin(tilt)), south)
    if (v < 64.97) overhead(cam, v, high)
    ship.hull.rotation.y = 0
    mounted(cam, ship.p, AFT, shot.fov)
    if (v < 64.97) {
      ship.p.position.add(tmp.copy(aloft).sub(cam.position))
      cam.position.copy(aloft)
    }
    trimHull(cam, k)
    if (stackUp) {
      // Keep the stack joined at the interstage, whichever half carries the camera.
      booster.p.quaternion.copy(ship.p.quaternion)
      tmp.set(0, 71, 0).applyQuaternion(ship.p.quaternion)
      booster.p.position.copy(ship.p.position).sub(tmp)
      // Seen this close to the skin the booster is only a few hoops, drawn with the frost.
      if (s.v < 156) booster.p.visible = false
    } else {
      const [ax, ay, az, bx, by, bz] = read(keys.parting, v)
      const top = V(((ax - 640) / k) * az, ((360 - ay) / k) * az, -az),
        foot = V(((bx - 640) / k) * bz, ((360 - by) / k) * bz, -bz)
      const nose = top.clone().sub(foot).normalize()
      booster.p.quaternion.setFromUnitVectors(Y, nose.clone().applyQuaternion(cam.quaternion))
      booster.p.position
        .copy(top)
        .addScaledVector(nose, -71)
        .applyQuaternion(cam.quaternion)
        .add(cam.position)
      booster.p.visible = v < 172
    }
    cam.fov = shot.fov
  } else if (kind === 'fins') {
    const [off, side, south] = read(keys.limb, v)
    level(
      cam,
      V(
        Math.sin(off * rad) * Math.cos(side * rad),
        Math.sin(off * rad) * Math.sin(side * rad),
        -Math.cos(off * rad),
      ),
      south,
    )
    mounted(cam, booster.p, FIN, shot.fov)
    cam.fov = shot.fov
  } else if (kind === 'shipaft') {
    level(
      cam,
      V(
        Math.sin(51 * rad) * Math.cos(-36 * rad),
        Math.sin(51 * rad) * Math.sin(-36 * rad),
        -Math.cos(51 * rad),
      ),
      100,
    )
    mounted(cam, ship.p, BACK, shot.fov)
    // This camera rides the opposite flank, where tiles and steel swap sides.
    ship.p.scale.x = -1
    cam.fov = shot.fov
  } else if (kind === 'tele') {
    const row = read(keys[shot.keys], v)
    if (shot.keys === 'stack') {
      ship.hull.rotation.y = 0.4
      staged(cam, booster.p, row, shot.light, 0)
      joined()
    } else if (s.ship) {
      staged(cam, ship.p, row, shot.light, 54)
      ship.hull.rotation.y =
        shot.spin ??
        (shot.keys === 'shipTele' ? read(keys.roll, v)[0] : lerp(Math.PI + 0.3, 2.98, smooth(553.4, 557, v)))
    } else staged(cam, booster.p, row, shot.light, 0)
    if (shot.keys === 'fallTele') {
      // Sunlit side: up in the picture and a little toward the lens.
      tmp
        .set(0.1, 0.85, 0.75)
        .applyQuaternion(cam.quaternion)
        .applyQuaternion(booster.p.quaternion.clone().invert())
      booster.sunny = Math.atan2(tmp.x, tmp.z)
    }
  } else if (kind === 'perch') {
    const [tx, ty, hy] = read(
        keys.perch,
        v >= 440 ? 457 : v > 418.6 && v < 418.7 ? (v < 418.65 ? 418.6 : 418.7) : v,
      ),
      late = v > 440
    const [X, YY, H] = late ? [785 + (451.3 - v) * 0.4, 184, 338] : [tx, ty, hy]
    const pitch = Math.atan((H - 360) / k),
      rise = Math.atan((360 - YY) / k) + pitch
    // The perch stays put over the flats; only its height and heading change.
    const bearing = (v >= 418.65 && v < 440 ? 93 : late ? 112 : 49) * rad
    const y = HEAD.y - Math.tan(rise) * shot.away
    const yaw = bearing - Math.atan(((X - 640) / k) * Math.cos(pitch))
    aimCamera(
      cam,
      {
        pos: [HEAD.x - Math.cos(bearing) * shot.away, y, HEAD.z - Math.sin(bearing) * shot.away],
        yaw: yaw / rad,
        pitch: pitch / rad,
        fov: shot.fov,
      },
      high,
    )
  } else if (kind === 'move') {
    const [x, y, z, yaw, pitch] = through(shot.path, v)
    aimCamera(cam, { pos: [x, y, z], yaw, pitch, fov: shot.fov }, high)
  } else if (shot.pos) aimCamera(cam, { yaw: 24, pitch: -30, roll: 0, fov: 40, ...shot }, high)
  // Both catches: the vehicle flies the approach seen in the picture.
  if (v >= 395.5 && !['tele', 'fins', 'shipaft'].includes(kind)) {
    const home = s.ship
    let [h, side, tip] = read(
      home ? (s.cast.id === 'ground' ? keys.underTower : keys.homecoming) : keys.inbound,
      v,
    )
    if (s.cast.id === 'flats' && v >= 572) h += read(keys.sinking, v)[0]
    // The perch's second look has the booster a little to the right of the first.
    if (!home && kind === 'perch' && v >= 451.28) side += 10.5
    right.set(1, 0, 0).applyQuaternion(cam.quaternion)
    right.y = 0
    right.normalize()
    const free = home ? smooth(570, 565, v) : smooth(406.4, 401, v)
    lead.p.position
      .set(game.x * free, h - high + (home ? LIFT : 0), game.z * free)
      .addScaledVector(right, side)
    forward.set(right.z, 0, -right.x)
    lead.p.quaternion.setFromAxisAngle(forward, -tip * rad)
    // Once caught, the ship shows its flaps on the tower's side only.
    const turned = s.cast.id === 'ground' ? -1.31 : v < 589.57 ? 1.25 : v < 605.45 ? 2.3 : 5.45
    ship.hull.rotation.y = home ? turned : Math.PI / 2 + 0.38
    // The lens under the tower draws the barrel a little short.
    if (home)
      ship.hull.scale.y =
        s.cast.id === 'ground' ? 0.91 : s.cast.id === 'flats' ? lerp(1.01, 1.1, smooth(579, 586, v)) : 1
  }
  shake(cam, s, kind)
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld()
}
export { shots }
