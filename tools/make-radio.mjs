// Renders the mission-control callouts into public/radio/ (mono AAC .m4a plus index.json).
//
// The published clips use Kokoro-82M (Apache-2.0), run offline through tools/kokoro.py:
//   uv venv env && uv pip install --python env/bin/python kokoro-onnx soundfile
//   KOKORO_DIR=<model folder> node tools/make-radio.mjs --engine command \
//     --command "env/bin/python tools/kokoro.py {voice} {out} {text}" \
//     --voices director=af_heart,propulsion=am_michael,guidance=am_eric
//
// LICENCE NOTE: without --engine the macOS `say` command is used. It is handy for a quick draft, but
// macOS system voices may not be licensed for publication, so do not publish those clips.
//
// The external command must write an audio file that ffmpeg can read to {out}. Needs ffmpeg on PATH.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const RATE = 24000
const LIMIT = 700 * 1024
const OUT = fileURLToPath(new URL('../public/radio/', import.meta.url))

const args = {}
for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].slice(2)] = process.argv[i + 1]

const engines = {
  say: {
    voices: { director: 'Samantha', propulsion: 'Daniel', guidance: 'Karen' },
    render: (text, voice, out) => execFileSync('say', ['-v', voice, '-r', '190', '-o', out, text]),
  },
  command: {
    voices: { director: 'director', propulsion: 'propulsion', guidance: 'guidance' },
    render(text, voice, out) {
      if (!args.command) throw new Error('--engine command needs --command "program {voice} {out} {text}"')
      const fill = { '{voice}': voice, '{out}': out, '{text}': text }
      const [program, ...rest] = args.command.split(' ').map((a) => fill[a] ?? a)
      execFileSync(program, rest)
    },
  },
}
const engine = engines[args.engine ?? 'say']
if (!engine) throw new Error('Unknown engine: ' + args.engine)
const voices = { ...engine.voices }
for (const pair of (args.voices ?? '').split(',').filter(Boolean)) {
  const [role, voice] = pair.split('=')
  voices[role] = voice
}

// v is the reference video time in seconds. The clock on screen turns to n at v = 15 - n (clockAt in
// src/overlay.js), and each number is said as it appears. The first is there from the opening frame, so
// it waits a moment for the sound to start.
const numbers =
  'Fifteen Fourteen Thirteen Twelve Eleven Ten Nine Eight Seven Six Five Four Three Two One Zero'.split(' ')
const count = numbers.map((word, i) => {
  const n = 15 - i
  return { id: 'count-' + n, v: i ? i + 0.02 : 0.25, role: 'director', text: word + '.', count: true }
})
const call = (id, v, role, text) => ({ id, v, role, text })
const calls = [
  ...count,
  call('liftoff', 18.15, 'director', 'Ignition, and liftoff.'),
  call('tower-clear', 27.8, 'guidance', 'Tower cleared.'),
  call('pitch', 33.5, 'guidance', 'Vehicle pitching downrange.'),
  call('telemetry', 45, 'propulsion', 'Power and telemetry nominal.'),
  call('throttle-down', 58, 'propulsion', 'Engines throttling down.'),
  call('max-q', 69.05, 'guidance', 'Max Q.'),
  call('throttle-up', 80, 'propulsion', 'Throttling back up.'),
  call('booster-nominal', 112, 'propulsion', 'Booster chamber pressures nominal.'),
  call('meco', 157.5, 'propulsion', 'Most engines cutoff.'),
  call('hot-stage', 162, 'director', 'Hot stage separation.'),
  call('boostback-start', 165, 'guidance', 'Boostback startup.'),
  call('ship-engines', 172, 'propulsion', 'Ship engines nominal.'),
  call('boostback-stop', 199.2, 'guidance', 'Boostback shutdown.'),
  call('booster-coast', 228, 'guidance', 'Booster is coasting, inbound to the tower.'),
  call('ship-ascent', 290, 'propulsion', 'Ship still looking good on all six.'),
  call('tower-go', 376, 'director', 'Tower is go for catch.'),
  call('landing-burn', 383.5, 'propulsion', 'Landing burn startup.'),
  call('booster-caught', 407.2, 'director', 'Booster caught!'),
  call('ship-trajectory', 462, 'guidance', 'Ship on a nominal trajectory.'),
  call('ship-transonic', 512, 'guidance', 'Ship is transonic.'),
  call('ship-burn', 553, 'propulsion', 'Landing burn.'),
  call('ship-flip', 555.2, 'guidance', 'Flip maneuver.'),
  call('ship-caught', 572.2, 'director', 'Ship caught!'),
]

const work = mkdtempSync(join(tmpdir(), 'radio-'))
const ffmpeg = (a, input) =>
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...a], { input, maxBuffer: 1 << 28 })
const decode = (file, filter) => {
  const raw = ffmpeg([
    '-i',
    file,
    ...(filter ? ['-af', filter] : []),
    '-ac',
    '1',
    '-ar',
    String(RATE),
    '-f',
    'f32le',
    '-',
  ])
  return Float32Array.from({ length: raw.length / 4 }, (_, i) => raw.readFloatLE(i * 4))
}
const FILTER = [
  'highpass=f=300:p=2',
  'highpass=f=300:p=2',
  'lowpass=f=3200:p=2',
  'lowpass=f=3200:p=2',
  'acompressor=threshold=-24dB:ratio=3.5:attack=4:release=90',
].join(',')

let seed = 7
const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296) * 2 - 1
const peakOf = (x) => x.reduce((m, s) => Math.max(m, Math.abs(s)), 0)
// First 2.5 ms window that reaches a tenth of the loudest sample.
function onset(x, from = 0) {
  const threshold = peakOf(x) * 0.1
  for (let i = from; i < x.length; i++) if (Math.abs(x[i]) > threshold) return i
  return from
}
function trim(x) {
  const threshold = peakOf(x) * 0.02
  let a = 0
  let b = x.length - 1
  while (a < b && Math.abs(x[a]) < threshold) a++
  while (b > a && Math.abs(x[b]) < threshold) b--
  return x.slice(Math.max(0, a - RATE * 0.004), b + RATE * 0.03)
}
// Loudness of the speech itself: RMS over the 20 ms blocks that are not silence.
function activeRms(x) {
  const block = RATE / 50
  const levels = []
  for (let i = 0; i + block <= x.length; i += block) {
    let sum = 0
    for (let k = i; k < i + block; k++) sum += x[k] * x[k]
    levels.push(sum / block)
  }
  const gate = Math.max(...levels) * 0.03
  const live = levels.filter((l) => l > gate)
  return Math.sqrt(live.reduce((a, b) => a + b, 0) / live.length)
}

// Keys the channel around the speech: squelch click in, short tone and noise tail out.
function radio(speech, plain) {
  const lead = plain ? 0 : Math.round(RATE * 0.07)
  const tail = plain ? Math.round(RATE * 0.02) : Math.round(RATE * 0.2)
  const out = new Float32Array(lead + speech.length + tail)
  out.set(speech, lead)
  let low = 0
  for (let i = 0; i < out.length; i++) {
    const fade = Math.min(1, i / (RATE * 0.004), (out.length - i) / (RATE * 0.006))
    low += 0.45 * (random() - low)
    out[i] += low * 0.008 * fade
  }
  if (!plain) {
    for (let i = 0; i < RATE * 0.018; i++) out[i] += random() * 0.22 * Math.exp(-i / (RATE * 0.004))
    const start = lead + speech.length + Math.round(RATE * 0.03)
    const beep = Math.round(RATE * 0.09)
    for (let i = 0; i < beep; i++) {
      const env = Math.min(1, i / 60, (beep - i) / 60)
      out[start + i] += Math.sin((2 * Math.PI * 2475 * i) / RATE) * 0.09 * env
    }
    for (let i = 0; i < RATE * 0.04; i++)
      out[start + beep + i] += random() * 0.12 * Math.exp(-i / (RATE * 0.009))
  }
  // Soft clip, as a slightly overdriven channel would.
  for (let i = 0; i < out.length; i++) out[i] = 0.82 * Math.tanh(out[i] / 0.82)
  return out
}

function wav(samples) {
  const b = Buffer.alloc(44 + samples.length * 2)
  b.write('RIFF', 0)
  b.writeUInt32LE(36 + samples.length * 2, 4)
  b.write('WAVEfmt ', 8)
  b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20)
  b.writeUInt16LE(1, 22)
  b.writeUInt32LE(RATE, 24)
  b.writeUInt32LE(RATE * 2, 28)
  b.writeUInt16LE(2, 32)
  b.writeUInt16LE(16, 34)
  b.write('data', 36)
  b.writeUInt32LE(samples.length * 2, 40)
  samples.forEach((s, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32767), 44 + i * 2))
  return b
}

try {
  mkdirSync(OUT, { recursive: true })
  for (const f of readdirSync(OUT)) if (f.endsWith('.m4a')) rmSync(join(OUT, f))
  const clips = calls.map((c) => {
    const raw = join(work, c.id + '.aiff')
    engine.render(c.text, voices[c.role], raw)
    return { ...c, speech: trim(decode(raw, FILTER)) }
  })
  // One gain per role for the countdown keeps the numbers' natural relative weight.
  const countRms = activeRms(Float32Array.from(clips.filter((c) => c.count).flatMap((c) => [...c.speech])))
  const index = clips.map((c) => {
    let gain = 0.16 / (c.count ? countRms : activeRms(c.speech))
    gain = Math.min(gain, 0.9 / peakOf(c.speech))
    const mixed = radio(
      c.speech.map((s) => s * gain),
      c.count,
    )
    const file = join(OUT, c.id + '.m4a')
    ffmpeg(
      ['-f', 'wav', '-i', '-', '-c:a', 'aac', '-b:a', '48k', '-movflags', '+faststart', file],
      wav(mixed),
    )
    // Speech onset is measured on the encoded file; the squelch click is skipped over.
    const decoded = decode(file)
    let lead = onset(decoded, c.count ? 0 : Math.round(RATE * 0.05)) / RATE
    // A soft leading consonant ("six", "seven") precedes the vowel; split the difference so that both
    // the first sound and the stressed onset stay within 60 ms of the second.
    if (c.count) lead = Math.min(lead, 0.05)
    const { id, v, role, text } = c
    return { id, v, duration: +(decoded.length / RATE).toFixed(3), lead: +lead.toFixed(3), role, text }
  })
  index.sort((a, b) => a.v - b.v)
  index.forEach((c, i) => {
    const next = index[i + 1]
    if (next && c.v - c.lead + c.duration > next.v - next.lead)
      throw new Error(`${c.id} overlaps ${next.id} by ${c.v - c.lead + c.duration - (next.v - next.lead)} s`)
  })
  writeFileSync(join(OUT, 'index.json'), JSON.stringify(index, null, 1) + '\n')
  const size = readdirSync(OUT).reduce((sum, f) => sum + statSync(join(OUT, f)).size, 0)
  if (size > LIMIT) throw new Error(`public/radio is ${size} bytes, over the ${LIMIT} byte limit`)
  console.table(index)
  console.log(`${index.length} clips, ${(size / 1024).toFixed(0)} KB, engine ${args.engine ?? 'say'}`)
} finally {
  rmSync(work, { recursive: true, force: true })
}
