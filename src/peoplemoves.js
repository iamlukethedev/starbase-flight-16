// What the modelled people do: clapping stretches, and stretches that end with arms raised. An arm
// is aimed by the direction of its upper arm and forearm as (out, up, ahead).
export const FPS = 20
export const HOLD = 8
// How long before its own moment a rising stretch begins, and the stretches' lengths.
export const PRE = 7,
  POST = 8.4,
  CLAP = 12
// `rate` is claps a second; `fore` is (up, ahead), the sideways part following from the hands meeting.
const low = { clip: 'clapA', rate: 2.6, upper: [0.22, -0.86, 0.46], fore: [0.5, 0.75] }
const lower = { clip: 'clapB', rate: 3.1, upper: [0.24, -0.9, 0.36], fore: [0.35, 0.85] }
const high = { clip: 'clapA', rate: 2.8, upper: [0.3, -0.42, 0.86], fore: [0.8, 0.55] }
const higher = { clip: 'clapB', rate: 2.4, upper: [0.36, -0.15, 0.92], fore: [0.92, 0.35] }
export const CLAPS = [low, lower, high, higher]
// arm: -1 or 1 for one arm only. join: how far apart the wrists stay overhead.
export const RISES = [
  { clap: high, upper: [0.36, 0.9, 0.22], fore: [0.1, 1, 0.12] },
  { clap: low, upper: [0.8, 0.4, 0.36], fore: [-0.2, 1, 0.14], fist: true, pump: 1 },
  { clap: higher, upper: [0.5, 0.8, 0.24], fore: [0, 1, 0.08], join: 0.045 },
  { clap: low, upper: [0.24, 0.95, 0.2], fore: [0.02, 1, 0.12], fist: true, pump: 0.6 },
  { clap: lower, upper: [0.34, 0.88, 0.32], fore: [-0.06, 1, 0.16], fist: true, pump: 0.8, arm: -1 },
  { clap: high, upper: [0.45, 0.84, 0.26], fore: [0.05, 1, 0.1], arm: 1, body: 'upB' },
  { clap: higher, upper: [0.52, 0.66, 0.52], fore: [0, 1, 0.22], join: 0.05, clapping: true },
  { clap: lower, upper: [0.55, 0.5, 0.66], fore: [-0.22, 1, 0.1], fist: true, pump: 1, body: 'upB' },
  { clap: high, upper: [0.72, 0.22, 0.64], fore: [-0.04, 1, 0.22], body: 'upB' },
]
// Standing and looking, for the crowd out of doors: the arms are simply held. `side` is for one arm.
const rest = { upper: [0.14, -0.99, 0.02], fore: [0.08, -0.95, 0.22] }
export const HOLDS = [
  { clip: 'clapA', ...rest }, // arms down
  { clip: 'clapB', upper: [0.84, 0.42, 0.2], fore: [-0.82, 0.55, -0.05] }, // hands on the head
  { clip: 'clapA', ...rest, side: { [-1]: { upper: [0.22, -0.36, 0.9], fore: [-0.3, 0.9, 0.3] } } }, // a phone
  { clip: 'clapB', upper: [0.24, -0.34, 0.9], fore: [-0.5, 0.8, 0.34] }, // a phone held in both hands
]
