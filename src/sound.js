import { smooth } from './mission'
// Procedural effects only. Engine level and air noise follow the vehicle.
export class Soundscape {
  start() {
    if (this.ctx) {
      this.ctx.resume()
      return
    }
    const ctx = (this.ctx = new AudioContext()),
      master = (this.master = ctx.createGain())
    master.gain.value = 0
    const limiter = ctx.createDynamicsCompressor()
    master.connect(limiter).connect(ctx.destination)
    const buf = ctx.createBuffer(2, ctx.sampleRate * 7, ctx.sampleRate)
    for (let k = 0; k < 2; k++) {
      const ch = buf.getChannelData(k)
      let envelope = 0
      for (let i = 0; i < ch.length; i++) {
        if (i % 720 === 0) envelope = 0.34 + Math.random() * 0.66
        ch[i] = (Math.random() * 2 - 1) * envelope
      }
    }
    this.voice = (frequency, q, loop = true) => {
      const src = ctx.createBufferSource(),
        filter = ctx.createBiquadFilter(),
        level = ctx.createGain()
      src.buffer = buf
      src.loop = loop
      filter.frequency.value = frequency
      filter.Q.value = q
      level.gain.value = 0
      src.connect(filter).connect(level).connect(master)
      src.start(0, Math.random() * 2)
      return { src, level: level.gain, filter: filter.frequency }
    }
    this.roar = this.voice(164, 2)
    this.air = this.voice(860, 0)
    this.low = this.voice(56, 4)
  }
  // The vehicle strikes the pad: a crack, a long falling boom, and steel coming down.
  blast(now) {
    const ctx = this.ctx,
      out = ctx.createGain()
    out.gain.value = 1.5
    out.connect(this.master)
    const thump = ctx.createOscillator(),
      body = ctx.createGain()
    thump.frequency.setValueAtTime(74, now)
    thump.frequency.exponentialRampToValueAtTime(23, now + 1.6)
    body.gain.setValueAtTime(0.0001, now)
    body.gain.exponentialRampToValueAtTime(1.5, now + 0.02)
    body.gain.exponentialRampToValueAtTime(0.0001, now + 2.8)
    thump.connect(body).connect(out)
    thump.start(now)
    thump.stop(now + 3)
    const noise = (from, to, sweep, level, at, length, q) => {
      const v = this.voice(from, q, true)
      v.level.setValueAtTime(0.0001, now)
      v.level.setValueAtTime(0.0001, now + at)
      v.level.exponentialRampToValueAtTime(level, now + at + 0.015)
      v.level.exponentialRampToValueAtTime(level * 0.3, now + at + length * 0.5)
      v.level.exponentialRampToValueAtTime(0.0001, now + at + length)
      v.filter.setValueAtTime(from, now + at)
      v.filter.exponentialRampToValueAtTime(to, now + at + sweep)
      v.src.stop(now + at + length + 0.1)
    }
    noise(5200, 260, 0.5, 2.6, 0, 0.9, 0.4)
    noise(620, 58, 2.6, 6.5, 0.01, 5.6, 0.7)
    noise(240, 70, 3, 3.6, 0.35, 6, 1)
    for (let i = 0; i < 16; i++) {
      const at = 0.7 + 3.6 * Math.random()
      noise(500 + 2600 * Math.random(), 300, 0.12, 0.5 / (0.5 + at * 0.5), at, 0.09 + 0.2 * Math.random(), 6)
    }
  }
  chime(f, duration) {
    const ctx = this.ctx,
      osc = ctx.createOscillator(),
      g = ctx.createGain()
    osc.frequency.value = f
    osc.connect(g).connect(this.master)
    g.gain.value = 0.045
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration)
    osc.start()
    osc.stop(ctx.currentTime + duration)
  }
  update(s, enabled, paused, trim) {
    if (!this.ctx) return
    const now = this.ctx.currentTime
    this.master.gain.setTargetAtTime(!enabled ? 0 : paused ? 0.09 : 0.58, now, 0.065)
    const air = smooth(95000, 22000, s.alt),
      wind = smooth(0, 2400, s.speed)
    const thrust = Math.pow(s.engines / 33, 0.45) * smooth(-2, 0, s.t) * (1 + trim * 0.2)
    this.low.level.setTargetAtTime(thrust * 5.6 + 0.05 * air, now, 0.21)
    this.roar.level.setTargetAtTime(thrust * 3.1 + air * wind * 0.38, now, 0.12)
    this.roar.filter.setTargetAtTime(106 + thrust * 94 + Math.sin(s.t * 8) * 15, now, 0.13)
    this.air.level.setTargetAtTime((0.083 + wind * 0.42) * air + 0.44 * thrust, now, 0.17)
    if (this.prev !== undefined && s.t > this.prev && s.t - this.prev < 1 && enabled) {
      if (s.t < 0.05 && Math.floor(this.prev) !== Math.floor(s.t)) this.chime(880, 0.15)
      if ((this.previousLanding && s.settle != null) || (this.prev < 37 && s.t >= 37)) {
        const impact = this.voice(255, 3, false)
        impact.level.value = 4.2
        impact.level.exponentialRampToValueAtTime(0.001, now + 1.8)
        impact.filter.exponentialRampToValueAtTime(56, now + 1)
        this.chime(414, 0.55)
      }
    }
    // Metal tears as the arms fail to hold it; the pad is heard a moment after it is seen.
    if (s.crash && !this.falling && enabled) {
      const tear = this.voice(1400, 5, false)
      tear.level.setValueAtTime(1.6, now)
      tear.level.exponentialRampToValueAtTime(0.001, now + 1.1)
      tear.filter.exponentialRampToValueAtTime(180, now + 1)
    }
    const struck = !!s.crash && s.crash.boom !== null
    if (struck && !this.struck && enabled) this.blast(now + 0.12)
    this.falling = !!s.crash
    this.struck = struck
    this.previousLanding = s.landing
    this.prev = s.t
  }
}
