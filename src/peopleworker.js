// Bakes every movement of the modelled people, off the main thread: a row for each twentieth of a
// second, two texels a bone (the turn and the shift that skinning applies). All avatars of one sex
// share a skeleton, so one baked table serves them all.
import * as T from 'three'
import { binary } from './peoplebin'
import { FPS, PRE, POST, CLAP, CLAPS, RISES, HOLD, HOLDS } from './peoplemoves'

const smooth = (a, b, x) => {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return u * u * (3 - 2 * u)
}
// Forth and back through a stretch of a clip, so that it never jumps.
const pingpong = (t, len) => len - Math.abs((((t % (2 * len)) + 2 * len) % (2 * len)) - len)
// The part of each raising clip in which the body is at its liveliest.
const HELD = { m: { up: [0.4, 2.8], upB: [0, 2.3] }, f: { up: [0.2, 1.3], upB: [0.2, 1.5] } }

function bake(mesh, clips, sex) {
  const { names, parent } = mesh,
    count = names.length
  const node = (end) => names.findIndex((n) => n.endsWith(end))
  const bindPos = [],
    unbind = [],
    bindLocal = [],
    localPos = []
  for (let i = 0; i < count; i++) {
    bindPos.push(new T.Vector3().fromArray(mesh.bind, i * 7).multiplyScalar(0.01))
    unbind.push(new T.Quaternion().fromArray(mesh.bind, i * 7 + 3).invert())
    localPos.push(new T.Vector3().fromArray(mesh.local, i * 7).multiplyScalar(0.01))
    bindLocal.push(new T.Quaternion().fromArray(mesh.local, i * 7 + 3))
  }
  const column = names.map((n) => clips.names.indexOf(n))
  const moving = clips.names.length
  const roots = clips.root.map((n) => names.indexOf(n))
  const base = names.indexOf('Bip01'),
    chest = node('_Spine2')
  let hip = 0
  for (let i = node('_Pelvis'); i >= 0; i = parent[i]) hip += mesh.local[i * 7 + 1]
  const scale = hip / clips.hip
  // Each clip is held over one spot: its mean drift is taken out.
  const drift = {}
  for (const [key, c] of Object.entries(clips.clips)) {
    const p = clips[key + '_p'],
      mean = [0, 0, 0, 0, 0, 0]
    for (let f = 0; f < c.frames; f++)
      for (let k = 0; k < 6; k++) if (k % 3 !== 1) mean[k] += p[f * 6 + k] / c.frames
    drift[key] = mean
  }
  const length = (key) => (clips.clips[key].frames - 1) / FPS
  // One clip at time t, as local turns and root shifts.
  const pose = () => ({ q: names.map(() => new T.Quaternion()), p: [new T.Vector3(), new T.Vector3()] })
  const qa = new T.Quaternion(),
    qb = new T.Quaternion(),
    a = pose(),
    b = pose()
  // ...and turned so that, on the whole, its chest faces straight ahead.
  const square = {}
  const sample = (key, t, out) => {
    const n = clips.clips[key].frames,
      f = Math.min(n - 1.001, Math.max(0, t * FPS)),
      i = Math.floor(f),
      u = f - i,
      q = clips[key + '_q'],
      p = clips[key + '_p'],
      mean = drift[key]
    for (let k = 0; k < count; k++) {
      const c = column[k]
      if (c < 0) out.q[k].copy(bindLocal[k])
      else
        out.q[k]
          .fromArray(q, (i * moving + c) * 4)
          .normalize()
          .slerp(qb.fromArray(q, ((i + 1) * moving + c) * 4).normalize(), u)
    }
    roots.forEach((r, j) =>
      out.p[j]
        .set(
          ...[0, 1, 2].map((d) => {
            const at = j * 3 + d
            return (p[i * 6 + at] * (1 - u) + p[(i + 1) * 6 + at] * u - mean[at]) * 0.01 * scale
          }),
        )
        .add(localPos[r]),
    )
    if (square[key]) {
      out.q[base].premultiply(square[key])
      out.p[roots.indexOf(base)].applyQuaternion(square[key])
    }
  }
  const worldQ = names.map(() => new T.Quaternion()),
    worldP = names.map(() => new T.Vector3())
  const UP = new T.Vector3(0, 1, 0),
    ahead = new T.Vector3()
  for (const key of Object.keys(clips.clips)) {
    let x = 0,
      z = 0
    for (let s = 0; s < 8; s++) {
      sample(key, (length(key) * (s + 0.5)) / 8, a)
      const line = []
      for (let i = chest; i >= 0; i = parent[i]) line.unshift(i)
      qa.identity()
      for (const i of line) qa.multiply(a.q[i])
      ahead.set(0, 0, 1).applyQuaternion(qa.multiply(unbind[chest]))
      x += ahead.x
      z += ahead.z
    }
    square[key] = new T.Quaternion().setFromAxisAngle(UP, -Math.atan2(x, z))
  }

  // The arms. The character faces +z; `s` is the side of x an arm hangs on.
  const arms = ['L', 'R'].map((letter) => {
    const upper = node(letter + '_UpperArm'),
      fore = node(letter + '_Forearm'),
      hand = node(letter + '_Hand'),
      middle = node(letter + '_Finger2')
    const fingers = names.map((n, i) => i).filter((i) => new RegExp(letter + '_Finger[1-4]').test(names[i]))
    // Which way a finger joint turns to close: the one that brings the tip back toward the hand.
    const tip = node(letter + '_Finger22')
    const reach = (turn) => {
      const q = new T.Quaternion(),
        at = new T.Vector3()
      for (const i of [middle, node(letter + '_Finger21'), tip]) {
        at.add(localPos[i].clone().applyQuaternion(q))
        q.multiply(bindLocal[i]).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), turn))
      }
      return at.length()
    }
    const curl = new T.Quaternion().setFromAxisAngle(
      new T.Vector3(0, 0, 1),
      reach(1.2) < reach(-1.2) ? 1.2 : -1.2,
    )
    return { s: Math.sign(bindPos[upper].x), upper, fore, hand, middle, fingers, curl }
  })
  const armOf = names.map((n, i) => arms.find((arm) => i === arm.upper || i === arm.fore || i === arm.hand))
  const fingerOf = names.map((n, i) => arms.find((arm) => arm.fingers.includes(i)))
  const upperLength = localPos[arms[0].fore].length(),
    foreLength = localPos[arms[0].hand].length()

  const lengths = [...CLAPS.map(() => CLAP), ...RISES.map(() => PRE + POST), ...HOLDS.map(() => HOLD)].map(
    (s) => Math.round(s * FPS),
  )
  const rows = lengths.reduce((s, n) => s + n, 0)
  const data = new Uint16Array(count * 8 * rows)
  const half = T.DataUtils.toHalfFloat
  const stretches = []
  const aim = new T.Vector3(),
    now = new T.Vector3(),
    want = new T.Vector3(),
    axis = new T.Vector3(),
    turn = new T.Quaternion(),
    none = new T.Quaternion(),
    shift = new T.Vector3()
  // Turns bone i so that what points along `from` points along `aim`, by `much`.
  const point = (i, from, much) => {
    now.copy(from).applyQuaternion(worldQ[i]).normalize()
    turn.setFromUnitVectors(now, want.copy(aim).normalize())
    worldQ[i].premultiply(qa.copy(none).slerp(turn, much))
  }
  // Where the forearm has to point, for the wrist to come `x` out from the middle of the body.
  const toward = (arm, x, up, forward) => {
    const elbow = worldP[arm.fore].x * arm.s,
      dx = Math.max(-0.92, Math.min(0.92, (x - elbow) / foreLength)),
      rest = Math.sqrt(1 - dx * dx) / Math.hypot(up, forward)
    return aim.set(arm.s * dx, up * rest, forward * rest)
  }

  let row = 0
  for (let which = 0; which < lengths.length; which++) {
    const rise = RISES[which - CLAPS.length]
    const hold = HOLDS[which - CLAPS.length - RISES.length]
    const low = rise ? rise.clap : (hold ?? CLAPS[which])
    stretches.push([row, lengths[which]])
    for (let f = 0; f < lengths[which]; f++, row++) {
      const tau = f / FPS - PRE,
        t = rise ? tau + PRE + which * 0.37 : f / FPS
      sample(low.clip, pingpong(t, length(low.clip)), a)
      let k = 0
      if (rise) {
        k = smooth(-0.1, 0.7, tau)
        if (k > 0) {
          const key = rise.body ?? 'up',
            [from, to] = HELD[sex][key]
          sample(key, from + pingpong(Math.max(0, tau - 0.5) + (to - from) * 0.5, to - from), b)
          for (let i = 0; i < count; i++) a.q[i].slerp(b.q[i], k * 0.6)
          a.p.forEach((v, j) => v.lerp(b.p[j], k * 0.6))
        }
      }
      // Claps come two or three a second; hands meet at the bottom of the curve.
      const beat = hold ? 0 : Math.abs(Math.sin(Math.PI * t * low.rate + which)),
        pump = rise?.pump ? rise.pump * Math.sin(tau * 11 + which * 1.7) : 0
      for (let i = 0; i < count; i++) {
        const up = parent[i],
          r = roots.indexOf(i)
        shift.copy(r < 0 ? localPos[i] : a.p[r])
        const finger = fingerOf[i]
        if (finger && rise?.fist && k && !(rise.arm && finger.s !== rise.arm))
          a.q[i].multiply(qa.copy(none).slerp(finger.curl, k))
        if (up >= 0) {
          worldP[i].copy(shift).applyQuaternion(worldQ[up]).add(worldP[up])
          worldQ[i].multiplyQuaternions(worldQ[up], a.q[i])
        } else {
          worldP[i].copy(shift)
          worldQ[i].copy(a.q[i])
        }
        const arm = armOf[i]
        if (!arm) continue
        const raised = k > 0 && !(rise.arm && arm.s !== rise.arm),
          lift = raised ? k : 0
        const apart = 0.035 + 0.1 * beat
        if (hold && i !== arm.hand) {
          const way = hold.side?.[arm.s] ?? hold,
            u = i === arm.upper ? way.upper : way.fore
          aim.set(arm.s * u[0], u[1], u[2])
          point(i, localPos[i === arm.upper ? arm.fore : arm.hand], 0.95)
        } else if (i === arm.upper) {
          // Clapping: elbows forward of the ribs, higher for those who hold their hands up.
          aim.set(arm.s * low.upper[0], low.upper[1], low.upper[2])
          point(i, localPos[arm.fore], 0.92)
          if (lift) {
            const u = rise.upper
            aim.set(arm.s * u[0], u[1] + 0.07 * pump, u[2])
            point(i, localPos[arm.fore], lift)
          }
        } else if (i === arm.fore) {
          toward(arm, apart, low.fore[0], low.fore[1])
          point(i, localPos[arm.hand], 0.95)
          if (lift) {
            const u = rise.fore
            if (rise.join) toward(arm, rise.join + (rise.clapping ? 0.1 * beat : 0), u[1], u[2])
            else aim.set(arm.s * u[0], u[1], u[2] + 0.25 * pump)
            point(i, localPos[arm.hand], lift)
          }
        } else {
          // The hand follows the forearm, fingers straight on, and shows its palm the right way.
          const along = axis.copy(localPos[arm.hand]).applyQuaternion(worldQ[arm.fore]).normalize()
          aim.copy(along)
          point(i, localPos[arm.middle], 0.85)
          const fingers = now.copy(localPos[arm.middle]).applyQuaternion(worldQ[i]).normalize()
          axis.copy(fingers)
          // In the bind pose, arms out, the palms face down.
          const palm = want.set(0, -1, 0).applyQuaternion(qb.multiplyQuaternions(worldQ[i], unbind[i]))
          aim.set(lift > 0.5 && !rise.join ? arm.s * 0.2 : -arm.s, 0, lift > 0.5 && !rise.join ? 1 : 0)
          aim.addScaledVector(axis, -aim.dot(axis)).normalize()
          palm.addScaledVector(axis, -palm.dot(axis)).normalize()
          const angle = Math.atan2(shift.crossVectors(palm, aim).dot(axis), palm.dot(aim))
          worldQ[i].premultiply(turn.setFromAxisAngle(axis, angle * 0.9))
        }
      }
      for (let i = 0; i < count; i++) {
        turn.multiplyQuaternions(worldQ[i], unbind[i])
        shift.copy(bindPos[i]).applyQuaternion(turn).negate().add(worldP[i])
        const at = (row * count + i) * 8
        data[at] = half(turn.x)
        data[at + 1] = half(turn.y)
        data[at + 2] = half(turn.z)
        data[at + 3] = half(turn.w)
        data[at + 4] = half(shift.x)
        data[at + 5] = half(shift.y)
        data[at + 6] = half(shift.z)
      }
    }
  }
  const neck = node('_Neck')
  return { data, width: count * 2, rows, stretches, neck, neckAt: bindPos[neck].toArray() }
}

self.onmessage = async ({ data: { base, sex, id } }) => {
  try {
    const [mesh, clips] = await Promise.all([binary(base + id + '.bin'), binary(`${base}clips_${sex}.bin`)])
    const baked = bake(mesh, clips, sex)
    self.postMessage(baked, [baked.data.buffer])
  } catch (e) {
    self.postMessage({ error: String(e.stack || e) })
  }
}
