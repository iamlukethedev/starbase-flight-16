// Traces the Gulf waterline in public/delta.jpg into public/shore.json: metres east of the
// tower for 512 rows spanning 81.92 km. Usage: ffmpeg ... -pix_fmt rgb24 delta.rgb, then
// node tools/make-shore.mjs delta.rgb
import fs from 'node:fs'
const N = 4096,
  px = fs.readFileSync(process.argv[2]),
  R = 512,
  raw = []
const at = (e, n) => {
  // Same transform as the terrain shader.
  const x = 0.99989 * e - 0.014 * n,
    y = 0.014 * e + 0.99989 * n
  const i = Math.round((x / 81920 + 0.69995) * N),
    j = Math.round((0.5 - y / 81920) * N)
  if (i < 0 || j < 0 || i >= N || j >= N) return null
  const k = (j * N + i) * 3
  return [px[k], px[k + 1], px[k + 2]]
}
for (let r = 0; r < R; r++) {
  const n = ((r + 0.5) / R - 0.5) * 80000
  let found = null
  for (let e = 9000; e > -9000; e -= 10) {
    const c = at(e, n)
    if (c && c[0] > 96 && at(e - 20, n)?.[0] > 90) {
      found = e
      break
    }
  }
  raw.push(found)
}
// Median filter over inlets and jetties, then a light blur.
const fill = raw.map((v, i) => {
  const w = raw
    .slice(Math.max(0, i - 7), i + 8)
    .filter((q) => q !== null)
    .sort((a, b) => a - b)
  return w.length ? w[w.length >> 1] : null
})
for (let i = 0; i < R; i++) if (fill[i] === null) fill[i] = fill[i - 1] ?? fill.find((v) => v !== null)
const soft = fill.map((_, i) => {
  let s = 0,
    w = 0
  for (let k = -3; k <= 3; k++) {
    const j = Math.min(R - 1, Math.max(0, i + k)),
      g = Math.exp((-k * k) / 5)
    s += fill[j] * g
    w += g
  }
  return Math.round(s / w)
})
fs.writeFileSync('public/shore.json', JSON.stringify(soft))
const show = (n) => soft[Math.round((n / 80000 + 0.5) * R - 0.5)]
console.log(
  [
    -40000, -30000, -20000, -10000, -5000, -3000, -1500, 0, 1500, 3000, 5000, 7000, 9000, 12000, 20000, 30000,
    39000,
  ]
    .map(
      (n) =>
        n +
        ':' +
        show(n) +
        '(' +
        raw[Math.min(511, Math.max(0, Math.round((n / 80000 + 0.5) * R - 0.5)))] +
        ')',
    )
    .join(' '),
)
