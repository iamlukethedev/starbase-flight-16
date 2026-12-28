import test from 'node:test'
import assert from 'node:assert/strict'
import { sample, Pilot, events, levels } from '../src/mission.js'
const idle = { x: 0, z: 0, burn: 0 }
function fly(p, stick = () => idle, dt = 1 / 90) {
  for (let i = 0; i < 210 / dt && !p.done && !p.failed; i++) p.step(dt, stick(p))
  return p
}
test('assisted full mission and both practice starts', () => {
  for (let t of [-8, 69, 171]) {
    let p = fly(new Pilot(t))
    assert.equal(p.done, true)
    assert.deepEqual(
      p.catches.map((c) => c.ship),
      t > 100 ? [true] : [false, true],
    )
    assert.ok(p.catches.every((c) => c.error < 0.3))
  }
})
test('trajectory interpolation respects measured endpoints and does not penetrate pad', () => {
  for (let [t, met, y] of events) {
    assert.equal(sample(t).alt, y)
    assert.equal(sample(t).mission, met)
  }
  for (let t = -8; t < 199; t += 0.025) {
    assert.ok(sample(t).alt >= 18 && Number.isFinite(sample(t).speed))
  }
})
test('a missed catch stops play and requires a retry', () => {
  for (let t of [69, 171])
    for (let axis of ['x', 'z', 'burn']) {
      let p = fly(new Pilot(t), () => ({ ...idle, [axis]: 1 }))
      assert.equal(p.failed, true, axis)
      assert.ok(p.latched.cause)
      const stopped = p.t
      p.step(0.1, idle)
      assert.equal(p.t, stopped)
    }
})
test('a lost vehicle falls, strikes the pad and burns before the result', () => {
  for (const t of [69, 171]) {
    const p = fly(new Pilot(t, 'pilot', 4))
    assert.ok(p.failed && !p.over && p.crash.boom === null)
    const from = p.crash.y
    let steps = 0
    while (p.crash.boom === null && steps++ < 1200) p.step(1 / 90, idle)
    assert.ok(p.crash.y < from - 10 && p.crash.y >= 1)
    assert.ok(Math.hypot(...p.crash.lean) > 0.1)
    assert.ok(p.crash.x < 14, 'clear of the tower')
    assert.match(p.telemetry().phase, /lost/)
    assert.equal(p.over, false)
    for (let i = 0; i < 90 * 7; i++) p.step(1 / 90, idle)
    assert.equal(p.over, true)
  }
})
test('unassisted landings are lost without a pilot and won with a steady one', () => {
  const steady = (s) => {
    const lead = (k, v) => Math.max(-1, Math.min(1, -(s[k] + s[v]) * 1.5))
    return { x: lead('x', 'vx'), z: lead('z', 'vz'), burn: 0 }
  }
  for (const level of ['pilot', 'expert'])
    for (const start of [69, 171]) {
      let won = 0
      for (let seed = 1; seed <= 12; seed++) {
        const alone = fly(new Pilot(start, level, seed), () => idle, 1 / 60)
        assert.ok(start === 69 ? alone.failed : !alone.done)
        const p = fly(
          new Pilot(start, level, seed),
          (s) => (start === 69 && s.t > 100 ? idle : steady(s)),
          1 / 60,
        )
        const c = p.catches[0]
        if (!c.cause) {
          won++
          assert.ok(c.error <= levels[level].reach)
        }
      }
      assert.ok(won >= (level === 'pilot' ? 9 : 4), level + ' ' + start + ' ' + won)
    }
})
test('the wind is the same for a seed and differs between seeds', () => {
  const at = (seed) => new Pilot(171, 'pilot', seed).windAt(185)
  assert.deepEqual(at(2), at(2))
  assert.notDeepEqual(at(2), at(3))
})
test('engine transitions', () => {
  assert.deepEqual(
    [-4, 0, 38, 43, 70, 75, 84, 95, 102, 111, 132, 176, 187, 192, 194].map((t) => sample(t).engines),
    [0, 33, 0, 13, 13, 5, 3, 0, 6, 1, 0, 3, 2, 1, 0],
  )
})
test('thrust changes time of flight, propellant use and contact speed', () => {
  for (const start of [69, 171]) {
    const coast = fly(new Pilot(start)).catches[0]
    const low = fly(new Pilot(start), () => ({ ...idle, burn: -1 })).latched
    const high = fly(new Pilot(start), () => ({ ...idle, burn: 1 })).latched
    assert.equal(low.cause, 'Hard contact')
    assert.ok(low.velocity > 2.4 && low.time < coast.time && low.fuel > coast.fuel)
    assert.equal(high.cause, 'Capture window expired')
    assert.ok(high.height > 0.25 && high.time > coast.time && high.fuel < coast.fuel)
  }
})
test('captures converge with smaller integration steps', () => {
  const base = fly(new Pilot(), () => idle, 1 / 120).catches
  for (const hz of [30, 60, 90]) {
    const result = fly(new Pilot(), () => idle, 1 / hz)
    assert.ok(result.done)
    for (const [i, c] of result.catches.entries()) {
      assert.ok(c.height <= 0.25 && c.height > 0.19)
      assert.ok(Math.abs(c.time - base[i].time) < 0.06)
      assert.ok(Math.abs(c.velocity - base[i].velocity) < 0.05)
      assert.ok(Math.abs(c.error - base[i].error) < 0.01)
    }
  }
})
test('attitude shifts the pins without moving the skirt and an empty tank cuts thrust', () => {
  const p = new Pilot(81)
  p.step(1 / 90, idle)
  const b = p.body
  b.roll = 0
  const flat = b.contact()
  b.roll = 0.05
  const tilted = b.contact()
  assert.ok(tilted.x - flat.x > 3 && tilted.gap < flat.gap && tilted.angle > 2.5)
  b.fuel = 0
  const vy = b.vy
  p.step(1 / 90, idle)
  assert.ok(b.vy < vy && p.failed)
  assert.equal(p.latched.cause, 'Propellant depleted')
})
test('powered launch responds to gimbal and thrust inputs', () => {
  const trial = (x, burn) => {
    const p = new Pilot(0)
    for (let n = 0; n < 450; n++) p.step(1 / 90, { x, z: 0, burn })
    return p.body
  }
  const left = trial(-1, -1),
    right = trial(1, 1)
  assert.ok(left.x < 0 && right.x > 0 && right.y > left.y && right.fuel < left.fuel)
})
