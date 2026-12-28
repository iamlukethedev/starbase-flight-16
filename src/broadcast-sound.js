// Broadcast soundscape: the rocket as webcast microphones hear it, plus flight-control callouts.
// Everything is scheduled from v, the reference video time in seconds (T+0 is v = 17.05).

const clamp = (x, l = 0, h = 1) => Math.max(l, Math.min(h, x))
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
// Piecewise-linear lookup in [[v, value], ...].
function curve(points, v) {
  if (v <= points[0][0]) return points[0][1]
  for (let i = 1; i < points.length; i++) {
    const [b, y] = points[i]
    if (v < b) {
      const [a, x] = points[i - 1]
      return x + ((y - x) * (v - a)) / (b - a)
    }
  }
  return points[points.length - 1][1]
}
const steps = (table, v) => table.reduce((value, [from, next]) => (v >= from ? next : value), table[0][1])

// [start v, microphone, vehicle in view]
const SHOTS = [
  [0, 'pad', 'booster'],
  [18.16, 'drone', 'booster'],
  [38.4, 'hall', 'booster'],
  [43.31, 'onboard', 'ship'],
  [64.97, 'tracking', 'booster'],
  [92, 'onboard', 'ship'],
  [181, 'tracking', 'ship'],
  [222.66, 'onboard', 'booster'],
  [249.63, 'tracking', 'ship'],
  [309.53, 'onboard', 'booster'],
  [367.88, 'tracking', 'booster'],
  [395.56, 'drone', 'booster'],
  [458.5, 'onboard', 'ship'],
  [486, 'tracking', 'ship'],
  [558.1, 'drone', 'ship'],
  [565.2, 'pad', 'ship'],
  [570.9, 'hall', 'ship'],
  [575.6, 'drone', 'ship'],
]
const BOOSTER = [
  [0, 0],
  [13.5, 3],
  [14.2, 13],
  [15, 33],
  [157.5, 3],
  [170, 13],
  [195, 3],
  [199, 0],
  [384, 13],
  [389, 5],
  [395, 3],
  [404, 2],
  [408, 0],
]
const SHIP = [
  [0, 0],
  [157, 6],
  [445, 0],
  [553, 3],
  [562, 2],
  [569, 1],
  [571, 0],
]
// Kilometres, from the reference telemetry.
const ALTITUDE = {
  booster: [
    [17, 0.1],
    [30, 0.17],
    [43, 0.45],
    [63, 4.5],
    [95, 15],
    [157, 58],
    [250, 89],
    [330, 48],
    [384, 3],
    [406, 0.1],
  ],
  ship: [
    [157, 58],
    [250, 89],
    [420, 156],
    [459, 13],
    [506, 6],
    [538, 2.5],
    [553, 1],
    [571, 0.1],
  ],
}
// The people: [v, cheering, clapping, talking]. They are heard a little beyond their own pictures.
const CROWD = [
  [17, 0, 0, 0],
  [18.6, 0.12, 0, 0],
  [27, 0.16, 0, 0],
  [38.2, 0.12, 0.04, 0],
  [38.6, 0.42, 0.75, 0.15],
  [41, 0.6, 0.8, 0.1],
  [43.2, 0.62, 0.8, 0.1],
  [44, 0, 0, 0],
  [405.8, 0, 0, 0],
  [406.6, 0.3, 0, 0],
  [407.7, 0.6, 0.2, 0],
  [411.8, 0.5, 0.3, 0],
  [413, 0.32, 0.16, 0],
  [420, 0.1, 0.05, 0],
  [426, 0, 0, 0],
  [562, 0, 0, 0],
  [568, 0.08, 0, 0.1],
  [570.5, 0.16, 0, 0],
  [571.1, 1.15, 0.5, 0],
  [575.4, 1.1, 0.8, 0],
  [576.4, 0.5, 0.35, 0],
  [589.3, 0.34, 0.3, 0],
  [589.8, 0.7, 0.75, 0],
  [597.7, 0.9, 0.6, 0],
  [602.3, 0.7, 0.3, 0],
  [605.2, 0.6, 0.6, 0],
  [606.4, 0.24, 0.2, 0],
  [617, 0.12, 0.1, 0],
  [619.6, 0, 0, 0],
]
export const crowdAt = (v) =>
  [1, 2, 3].map((j) =>
    curve(
      CROWD.map((row) => [row[0], row[j]]),
      v,
    ),
  )
// One-off effects: [v, buffer name, gain].
const EFFECTS = [
  [392, 'boom', 0.9],
  [406, 'clank', 0.6],
  [516, 'boom', 0.75],
  [571, 'clank', 0.6],
]

function random(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
// Slow wander in -1..1, a pure function of time.
function wander(t, seed) {
  const i = Math.floor(t)
  const at = (n) => random(Math.imul(n + 4096, 2654435761) ^ seed)() * 2 - 1
  return at(i) + (at(i + 1) - at(i)) * smooth(0, 1, t - i)
}
// RBJ biquad over a plain array.
function biquad(x, rate, type, frequency, q = 0.707) {
  const w = (2 * Math.PI * frequency) / rate
  const cos = Math.cos(w)
  const alpha = Math.sin(w) / (2 * q)
  const a0 = 1 + alpha
  const b1 = type === 'highpass' ? -(1 + cos) : 1 - cos
  const b0 = Math.abs(b1) / 2
  let x1 = 0
  let x2 = 0
  let y1 = 0
  let y2 = 0
  for (let i = 0; i < x.length; i++) {
    const y = (b0 * x[i] + b1 * x1 + b0 * x2 + 2 * cos * y1 - (1 - alpha) * y2) / a0
    x2 = x1
    x1 = x[i]
    y2 = y1
    y1 = y
    x[i] = y
  }
  return x
}
function normalise(x, rms) {
  let sum = 0
  for (let i = 0; i < x.length; i++) sum += x[i] * x[i]
  const gain = rms / Math.sqrt(sum / x.length || 1)
  for (let i = 0; i < x.length; i++) x[i] *= gain
  return x
}
// Folds the overrun back over the head so the loop has no seam.
function seamless(x, length) {
  const fade = x.length - length
  const out = x.slice(0, length)
  for (let i = 0; i < fade; i++) {
    const a = ((i / fade) * Math.PI) / 2
    out[i] = x[i] * Math.sin(a) + x[length + i] * Math.cos(a)
  }
  return out
}
const BEDS = {
  rumble: {
    seconds: 17,
    rms: 0.22,
    make(n, rate, r) {
      const x = Float32Array.from({ length: n }, () => r() * 2 - 1)
      biquad(x, rate, 'highpass', 24)
      biquad(x, rate, 'lowpass', 85)
      return biquad(x, rate, 'lowpass', 90)
    },
  },
  // Pink noise (Paul Kellet's filter), a 1/f slope.
  roar: {
    seconds: 13,
    rms: 0.16,
    make(n, rate, r) {
      let a = 0
      let b = 0
      let c = 0
      const x = Float32Array.from({ length: n }, () => {
        const w = r() * 2 - 1
        a = 0.99765 * a + w * 0.099046
        b = 0.963 * b + w * 0.2965164
        c = 0.57 * c + w * 1.0526913
        return a + b + c + w * 0.1848
      })
      biquad(x, rate, 'highpass', 45)
      // Rolls off early so the crackle owns the top end.
      return biquad(x, rate, 'lowpass', 3000)
    },
  },
  hiss: {
    seconds: 14,
    rms: 0.11,
    make(n, rate, r) {
      const x = Float32Array.from({ length: n }, () => r() * 2 - 1)
      biquad(x, rate, 'highpass', 1400)
      return biquad(x, rate, 'lowpass', 9000)
    },
  },
}
// Crackle: clustered shock-like N-waves, a sharp positive jump then a slower negative swing.
function crackle(length, rate, r, perSecond) {
  const x = new Float32Array(length)
  let t = 0
  let cluster = 1
  while (t < length) {
    if (r() < 0.04) cluster = 0.2 + r() * r() * 4
    t += Math.ceil((-Math.log(1 - r()) * rate) / (perSecond * cluster))
    const normal = Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r())
    const size = Math.min(1.6, 0.22 * Math.exp(1.1 * normal))
    const fall = Math.round(rate * (0.0007 + r() * 0.0025))
    const rest = fall * 2
    for (let i = 0; i < fall; i++) x[(t + i) % length] += size * (1 - (1.45 * i) / fall)
    for (let i = 0; i < rest; i++) x[(t + fall + i) % length] -= size * 0.45 * (1 - i / rest)
  }
  return biquad(x.slice(), rate, 'highpass', 70)
}
function boom(rate, r) {
  const x = new Float32Array(rate * 2)
  // Two shocks, each with a low body and a sharp front.
  for (const [at, size] of [
    [0, 1],
    [0.17, 0.85],
  ]) {
    const start = Math.round(at * rate)
    let low = 0
    for (let i = 0; start + i < x.length; i++) {
      const t = i / rate
      low += 0.04 * (r() * 2 - 1 - low)
      const n = t < 0.022 ? 1 - (2 * t) / 0.022 : 0
      const body = Math.sin(2 * Math.PI * 47 * t) * Math.exp(-t / 0.11) + low * 3 * Math.exp(-t / 0.35)
      x[start + i] += size * (n * 0.6 + body * 0.55) * Math.min(1, t / 0.001)
    }
  }
  return x
}
function clank(rate, r) {
  const x = new Float32Array(rate * 2)
  const modes = [
    [58, 0.22, 0.8],
    [173, 0.35, 0.22],
    [411, 0.55, 0.14],
    [687, 0.4, 0.09],
    [1130, 0.22, 0.06],
  ]
  for (let i = 0; i < x.length; i++) {
    const t = i / rate
    let s = (r() * 2 - 1) * Math.exp(-t / 0.012) * 0.35
    for (const [f, decay, size] of modes) s += Math.sin(2 * Math.PI * f * t) * Math.exp(-t / decay) * size
    x[i] = s * Math.min(1, t / 0.002) * Math.min(1, (2 - t) * 5)
  }
  return x
}
function shaper(ctx, fn) {
  const node = ctx.createWaveShaper()
  node.curve = Float32Array.from({ length: 2049 }, (_, i) => fn(i / 1024 - 1))
  return node
}

// The loops and single sounds as plain samples, one channel at a time, so they can be made in idle moments.
function* synth(rate) {
  const made = { rate, beds: {} }
  let seed = 11
  for (const [name, bed] of Object.entries(BEDS)) {
    const length = rate * bed.seconds
    made.beds[name] = []
    for (let k = 0; k < 2; k++) {
      const raw = bed.make(length + rate, rate, random((seed += 101)))
      made.beds[name].push(normalise(seamless(raw.subarray(rate / 2), length), bed.rms))
      yield
    }
  }
  for (const [name, seconds, perSecond] of [
    ['sparse', 19, 18],
    ['dense', 15, 75],
  ]) {
    made.beds[name] = []
    for (let k = 0; k < 2; k++) {
      made.beds[name].push(crackle(rate * seconds, rate, random((seed += 101)), perSecond))
      yield
    }
  }
  made.boom = [boom(rate, random(5)), boom(rate, random(6))]
  made.clank = [clank(rate, random(7)), clank(rate, random(8))]
  return made
}
const early = synth(48000)
let samples
// One step; true when everything is ready.
export function prepareSound() {
  if (!samples) {
    const { done, value } = early.next()
    if (done) samples = value
  }
  return !!samples
}

// The callouts as files, fetched while the title screen is up so that the first number is not missed.
const fetched = new Map()
export function fetchRadio(url = '/radio/') {
  if (!fetched.has(url)) {
    const work = (async () => {
      const index = await (await fetch(url + 'index.json')).json()
      return Promise.all(
        index.map(async (clip) => ({
          ...clip,
          data: await (await fetch(url + clip.id + '.m4a')).arrayBuffer(),
        })),
      )
    })()
    // A failure is not kept, so the next start tries again.
    work.catch(() => fetched.delete(url))
    fetched.set(url, work)
  }
  return fetched.get(url)
}

// The crowd's loops, made by tools/make-crowd.py.
const PEOPLE = ['cheer', 'clap', 'murmur']
let voices
export function fetchCrowd(url = '/crowd/') {
  voices ??= Promise.all(PEOPLE.map(async (name) => (await fetch(url + name + '.m4a')).arrayBuffer()))
  voices.catch(() => (voices = null))
  return voices
}

// The first number may start a little late, as long as it is over before the second.
const opening = (v) => (v < 0.4 ? 0 : v - 0.03)

export class BroadcastSound {
  // context: an existing (Offline)AudioContext. radioGain / bedGain: 0 gives a single stem.
  constructor({ context, url = '/radio/', radioGain = 1, bedGain = 1 } = {}) {
    this.options = { context, url, radioGain, bedGain }
  }

  start() {
    if (this.ctx) {
      if (this.ctx.resume && !this.options.context) this.ctx.resume()
      return
    }
    const ctx = (this.ctx = this.options.context ?? new AudioContext())
    const gain = (value, to) => {
      const node = ctx.createGain()
      node.gain.value = value
      if (to) node.connect(to)
      return node
    }
    const filter = (type, frequency, to, q = 0.707) => {
      const node = ctx.createBiquadFilter()
      node.type = type
      node.frequency.value = frequency
      node.Q.value = q
      if (to) node.connect(to)
      return node
    }
    // Final ceiling: linear to 0.7, then a soft knee that never passes 0.95.
    const ceiling = shaper(ctx, (x) =>
      Math.abs(x) < 0.7 ? x : Math.sign(x) * (0.7 + 0.25 * Math.tanh((Math.abs(x) - 0.7) / 0.25)),
    )
    ceiling.connect(ctx.destination)
    this.master = gain(0, ceiling)
    this.bed = gain(this.options.bedGain, this.master)
    this.duckLevel = gain(1, this.bed)
    this.duckBand = filter('peaking', 1000, this.duckLevel, 0.45)
    const compressor = ctx.createDynamicsCompressor()
    compressor.threshold.value = -10
    compressor.knee.value = 8
    compressor.ratio.value = 5
    compressor.attack.value = 0.02
    compressor.release.value = 0.25
    // Offsets the node's built-in makeup gain.
    compressor.connect(gain(0.7, this.duckBand))
    // Microphone overload.
    const saturator = shaper(ctx, (x) => Math.tanh(1.15 * x) / 1.15)
    saturator.connect(compressor)
    this.air = filter('lowpass', 16000, saturator)
    this.effects = gain(1, compressor)
    this.radio = gain(this.options.radioGain, this.master)

    // Usually made long ago, on the title screen; the browser converts between sample rates by itself.
    let made
    if (this.options.context) {
      const now = synth(ctx.sampleRate)
      while (!made) made = now.next().value
    } else {
      while (!prepareSound());
      made = samples
    }
    const toBuffer = (channels) => {
      const buffer = ctx.createBuffer(channels.length, channels[0].length, made.rate)
      channels.forEach((data, k) => buffer.copyToChannel(data, k))
      return buffer
    }
    const beds = Object.fromEntries(Object.entries(made.beds).map(([name, data]) => [name, toBuffer(data)]))
    this.buffers = { boom: toBuffer(made.boom), clank: toBuffer(made.clank) }
    this.beds = beds
    this.sources = []
    const loop = (buffer, to) => {
      const source = ctx.createBufferSource()
      source.buffer = buffer
      source.loop = true
      const level = gain(0, to)
      source.connect(level)
      source.start()
      this.sources.push(source)
      return level.gain
    }
    this.levels = {
      rumble: loop(beds.rumble, this.air),
      roar: loop(beds.roar, this.air),
      sparse: loop(beds.sparse, this.air),
      dense: loop(beds.dense, this.air),
      // Water, steam and venting are close to the microphone and skip the air filter.
      hiss: loop(beds.hiss, compressor),
    }

    this.crowd = []
    this.gather(this.duckBand)
    this.clips = []
    this.live = []
    this.previous = undefined
    this.ready = this.load()
  }

  // The crowd joins in once its sounds are here.
  async gather(to) {
    const ctx = this.ctx
    try {
      const loops = await Promise.all((await fetchCrowd()).map((data) => ctx.decodeAudioData(data.slice(0))))
      if (this.ctx !== ctx) return
      this.crowd = loops.map((buffer) => {
        const source = ctx.createBufferSource(),
          level = ctx.createGain()
        source.buffer = buffer
        source.loop = true
        // Clear of the silence that encoding leaves at either end.
        source.loopStart = 0.08
        source.loopEnd = buffer.duration - 0.08
        level.gain.value = 0
        source.connect(level).connect(to)
        source.start(0, 0.08)
        this.sources.push(source)
        return level.gain
      })
    } catch (error) {
      console.warn('Crowd sound unavailable', error)
    }
  }

  async load() {
    const { url } = this.options
    const ctx = this.ctx
    try {
      // Decoding empties what it is given, so it gets a copy.
      const clips = await Promise.all(
        (await fetchRadio(url)).map(async ({ data, ...clip }) => ({
          ...clip,
          buffer: await ctx.decodeAudioData(data.slice(0)),
        })),
      )
      if (this.ctx === ctx) this.clips = clips
    } catch (error) {
      console.warn('Radio callouts unavailable', error)
    }
  }

  // Bed levels and filter cut-off as a pure function of v (plus optional live overrides).
  mix(v, { shot, engines, altitude, speed, distance } = {}) {
    const [, microphone, vehicle] = SHOTS.reduce((found, s) => (v >= s[0] ? s : found), SHOTS[0])
    const kind = ['pad', 'drone', 'onboard', 'tracking', 'hall'].includes(shot) ? shot : microphone
    // Until the ship lights its engines the stack is one structure, driven by the booster.
    const lit = (at) => steps(vehicle === 'ship' && at >= 157 ? SHIP : BOOSTER, at)
    // Distant microphones hear the engines late.
    const delay = kind === 'tracking' ? (v > 367 ? 1.2 : 2.5) : 0
    const count = Number.isFinite(engines) ? engines : lit(v - delay)
    let thrust = count > 0 ? Math.pow(count / 33, 0.45) : 0
    // The ignition sequence builds rather than switching on.
    if (vehicle === 'booster' && v < 16) thrust *= 0.15 + 0.85 * smooth(13.5, 15.5, v)
    const km = Number.isFinite(altitude) ? altitude / 1000 : curve(ALTITUDE[v < 157 ? 'booster' : vehicle], v)
    const metres = Number.isFinite(distance) ? distance : Math.hypot(km * 1000, 300)
    const m = { rumble: 0, roar: 0, sparse: 0, dense: 0, hiss: 0, cutoff: 16000 }
    const heavy = smooth(0.35, 0.95, thrust)
    const fire = (rumble, roar, crack) => {
      m.rumble = thrust * rumble
      m.roar = thrust * roar
      m.sparse = thrust * crack * (1 - 0.6 * heavy)
      m.dense = thrust * crack * heavy
    }
    if (kind === 'pad') {
      const landing = vehicle === 'ship'
      fire(landing ? 1.7 : 1.25, landing ? 1.4 : 1.1, landing ? 1.3 : 1.15)
      if (!landing) {
        const venting = v < 15.5 ? 0.16 * (1 + 0.6 * wander(v * 1.6, 3)) : 0
        const deluge = 0.55 * smooth(7.5, 9, v) * (1 - 0.55 * smooth(14, 16.5, v))
        m.hiss = venting + deluge
        m.rumble += 0.05
        m.roar += 0.035
      } else {
        m.hiss = 0.03
        m.cutoff = 9000
      }
    } else if (kind === 'drone') {
      if (thrust > 0) {
        const near = 1 / (1 + Math.max(0, metres - 320) / 1100)
        const departing = v < 100 ? 1 - 0.3 * smooth(24, 43, v) : 1
        const level = near * departing
        fire(1.05 * level, 0.9 * level, 1.5 * level)
        m.cutoff = clamp(14000 / (1 + Math.max(0, metres - 300) / 380), 900, 14000)
      }
      // Steam and water after a catch.
      if (v > 406 && v < 458) m.hiss = 0.34 * smooth(406, 421, v) * (1 - 0.8 * smooth(428, 458, v))
      if (v > 571) m.hiss = 0.3 * smooth(571, 574, v) * (1 - 0.7 * smooth(585, 605, v))
      m.roar += 0.02
    } else if (kind === 'hall') {
      // Indoors only the lowest notes come through the walls.
      fire(0.34, 0.1, 0)
      m.cutoff = 240
      m.rumble += 0.01
    } else if (kind === 'onboard') {
      // Structure-borne: almost nothing above a few hundred hertz.
      fire(0.95, 0.6, 0.1)
      m.cutoff = 420
      m.rumble += 0.012
      m.roar += 0.008 + (Number.isFinite(speed) ? 0.012 * smooth(1000, 20000, speed) : 0)
    } else {
      const close = v > 367 && vehicle === 'booster'
      fire(close ? 0.7 : 0.14, close ? 0.45 : 0.1, close ? 0.7 : 0.12)
      m.cutoff = close ? 2600 : 700
      m.rumble += 0.012
      m.roar += 0.01
    }
    const slow = 1 + 0.16 * wander(v * 0.8, 17) + 0.09 * wander(v * 3.3, 29)
    m.roar *= slow
    m.sparse *= 1 + 0.35 * wander(v * 2.1, 41)
    m.dense *= slow
    return m
  }

  update({ v, playing = true, enabled = true, rate = 1, ...live }) {
    if (!this.ctx || !Number.isFinite(v)) return
    const ctx = this.ctx
    const now = ctx.currentTime
    this.master.gain.setTargetAtTime(!enabled ? 0 : playing ? 1 : 0, now, 0.065)
    const m = this.mix(v, live)
    for (const [name, param] of Object.entries(this.levels)) param.setTargetAtTime(m[name], now, 0.06)
    const people = crowdAt(v)
    this.crowd.forEach((level, i) => level.setTargetAtTime(people[i], now, 0.05))
    this.air.frequency.setTargetAtTime(m.cutoff, now, 0.05)
    // What is played now is heard a little later, much later over wireless headphones.
    const lag = Math.min(0.4, ctx.outputLatency || ctx.baseLatency || 0)
    const awake = !!this.options.context || ctx.state === 'running'
    this.schedule(v + lag, awake && playing && enabled && rate === 1)
  }

  schedule(v, running) {
    const now = this.ctx.currentTime
    const jumped = this.previous === undefined || v - this.previous > 1 || v < this.previous - 0.25
    if (!running || jumped) {
      this.cancel()
      // Anything due before this moment is skipped, not replayed.
      this.cursor = v - 0.03
      this.spoken = opening(v)
    }
    this.previous = v
    if (!running) return
    const horizon = v + 0.15
    const due = (at, from = this.cursor) => at >= from && at < horizon
    // Until the callouts have loaded, none has been passed over but those whose moment has gone.
    if (!this.clips.length) this.spoken = opening(v)
    for (const clip of this.clips) {
      const at = clip.v - clip.lead
      const when = now + Math.max(0, at - v)
      if (!due(at, this.spoken) || when < this.busy - 0.05) continue
      this.busy = when + clip.duration
      this.play(clip.buffer, this.radio, 1, when)
      this.duck(when, this.busy)
    }
    for (const [at, name, level] of EFFECTS)
      if (due(at)) this.play(this.buffers[name], this.effects, level, now + Math.max(0, at - v))
    this.cursor = Math.max(this.cursor, horizon)
    if (this.clips.length) this.spoken = this.cursor
  }

  play(buffer, to, level, when) {
    const source = this.ctx.createBufferSource()
    const gain = this.ctx.createGain()
    source.buffer = buffer
    gain.gain.value = level
    source.connect(gain).connect(to)
    source.start(when)
    const item = { source, gain: gain.gain }
    this.live.push(item)
    source.onended = () => {
      this.live = this.live.filter((other) => other !== item)
      gain.disconnect()
    }
  }

  duck(from, to) {
    const start = Math.max(this.ctx.currentTime, from - 0.08)
    this.duckBand.gain.setTargetAtTime(-8, start, 0.025)
    this.duckLevel.gain.setTargetAtTime(0.7, start, 0.025)
    this.duckBand.gain.setTargetAtTime(0, to, 0.12)
    this.duckLevel.gain.setTargetAtTime(1, to, 0.12)
  }

  cancel() {
    const now = this.ctx.currentTime
    for (const { source, gain } of this.live) {
      gain.setTargetAtTime(0, now, 0.012)
      source.stop(now + 0.07)
    }
    this.live = []
    this.busy = 0
    for (const [param, rest] of [
      [this.duckBand.gain, 0],
      [this.duckLevel.gain, 1],
    ]) {
      param.cancelScheduledValues(now)
      param.setTargetAtTime(rest, now, 0.05)
    }
  }

  stop() {
    const ctx = this.ctx
    if (!ctx) return
    this.cancel()
    const now = ctx.currentTime
    this.master.gain.setTargetAtTime(0, now, 0.05)
    for (const source of this.sources) source.stop(now + 0.3)
    this.ctx = null
    if (!this.options.context) setTimeout(() => ctx.close(), 400)
  }
}
