import test from 'node:test'
import assert from 'node:assert/strict'
import { Broadcast, shots, shotAt, flight, LENGTH, simulate } from '../src/broadcast.js'
const run = (b, stick, until = LENGTH, dt = 1 / 60) => {
  for (let i = 0; i < 60000 && !b.done && b.v < until; i++) b.step(dt, stick(b))
  return b
}
test('the programme plays to its end and scores both catches', () => {
  const b = run(new Broadcast(), () => ({ x: 0, z: 0, burn: 0 }))
  assert.equal(b.done, true)
  assert.deepEqual(
    b.catches.map((c) => c.ship),
    [false, true],
  )
  assert.ok(b.catches.every((c) => c.score === 100))
})
test('holding the stick through contact costs points but never strands the programme', () => {
  const b = run(new Broadcast(395), () => ({ x: 1, z: 1, burn: 0 }))
  assert.equal(b.done, true)
  assert.ok(b.catches.every((c) => c.score < 100 && c.score >= 40 && c.error > 0.5 && c.error < 6))
})
test('starting at a later chapter only scores the catches still ahead', () => {
  assert.deepEqual(
    run(new Broadcast(500), () => ({ x: 0, z: 0 })).catches.map((c) => c.ship),
    [true],
  )
})
test('shots run in order without gaps', () => {
  assert.equal(shots[0].from, 0)
  shots.forEach((s, i) => {
    if (i) assert.ok(s.from > shots[i - 1].from)
    assert.equal(shotAt(s.from), i)
  })
})
test('readings stay finite and mission time never runs backwards within a leg', () => {
  let before = flight(0),
    t = simulate(0)
  for (let v = 0; v <= LENGTH; v += 0.1) {
    const f = flight(v)
    for (const [k, x] of Object.entries(f))
      if (typeof x === 'number') assert.ok(Number.isFinite(x), `${k} at ${v}`)
    assert.ok(Math.abs(f.boosterAlt - before.boosterAlt) < 200, `booster jumps at ${v}`)
    assert.ok(simulate(v) >= t - 1e-6, `clock at ${v}`)
    before = f
    t = simulate(v)
  }
})
