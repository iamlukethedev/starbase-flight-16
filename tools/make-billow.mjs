// Bakes the tiling 3D noise used by steam, clouds, plumes and plasma.
// R: billowing Perlin-Worley shapes. G: finer Worley octaves that erode the edges.
import fs from 'node:fs'
const N = 96
const hash = (x, y, z, s) => {
  let h =
    Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647) ^ Math.imul(s, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h = Math.imul(h ^ (h >>> 16), 2246822519)
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}
const mod = (a, n) => ((a % n) + n) % n
function cells(freq, seed) {
  const pts = new Float32Array(freq ** 3 * 3)
  for (let z = 0; z < freq; z++)
    for (let y = 0; y < freq; y++)
      for (let x = 0; x < freq; x++)
        for (let k = 0; k < 3; k++)
          pts[(z * freq * freq + y * freq + x) * 3 + k] = hash(x, y, z, seed + k * 7)
  return (px, py, pz) => {
    px *= freq
    py *= freq
    pz *= freq
    const ix = Math.floor(px),
      iy = Math.floor(py),
      iz = Math.floor(pz)
    let best = 9
    for (let dz = -1; dz < 2; dz++)
      for (let dy = -1; dy < 2; dy++)
        for (let dx = -1; dx < 2; dx++) {
          const i = (mod(iz + dz, freq) * freq * freq + mod(iy + dy, freq) * freq + mod(ix + dx, freq)) * 3
          const a = ix + dx + pts[i] - px,
            b = iy + dy + pts[i + 1] - py,
            c = iz + dz + pts[i + 2] - pz
          const d = a * a + b * b + c * c
          if (d < best) best = d
        }
    return 1 - Math.min(1, Math.sqrt(best))
  }
}
const grads = Array.from({ length: 64 }, (_, i) => {
  const a = hash(i, 1, 2, 5) * 6.28318,
    z = hash(i, 3, 4, 6) * 2 - 1,
    r = Math.sqrt(1 - z * z)
  return [r * Math.cos(a), r * Math.sin(a), z]
})
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10)
function perlin(freq, seed) {
  return (x, y, z) => {
    x *= freq
    y *= freq
    z *= freq
    const ix = Math.floor(x),
      iy = Math.floor(y),
      iz = Math.floor(z),
      fx = x - ix,
      fy = y - iy,
      fz = z - iz
    let sum = 0
    for (let c = 0; c < 8; c++) {
      const a = c & 1,
        b = (c >> 1) & 1,
        d = c >> 2
      const g = grads[Math.floor(hash(mod(ix + a, freq), mod(iy + b, freq), mod(iz + d, freq), seed) * 64)]
      const w = (a ? fade(fx) : 1 - fade(fx)) * (b ? fade(fy) : 1 - fade(fy)) * (d ? fade(fz) : 1 - fade(fz))
      sum += w * (g[0] * (fx - a) + g[1] * (fy - b) + g[2] * (fz - d))
    }
    return sum
  }
}
const w1 = [cells(4, 11), cells(8, 23), cells(16, 37)],
  w2 = [cells(9, 51), cells(18, 67), cells(32, 83)],
  p = [perlin(3, 3), perlin(6, 9), perlin(12, 15), perlin(24, 21)]
const R = new Float32Array(N ** 3),
  G = new Float32Array(N ** 3)
let i = 0
for (let z = 0; z < N; z++)
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++, i++) {
      const u = (x + 0.5) / N,
        v = (y + 0.5) / N,
        w = (z + 0.5) / N
      const worley = w1[0](u, v, w) * 0.6 + w1[1](u, v, w) * 0.27 + w1[2](u, v, w) * 0.13
      const per = p[0](u, v, w) + p[1](u, v, w) * 0.5 + p[2](u, v, w) * 0.25 + p[3](u, v, w) * 0.125
      R[i] = worley * 0.72 + (per * 0.62 + 0.5) * 0.28
      G[i] = w2[0](u, v, w) * 0.55 + w2[1](u, v, w) * 0.3 + w2[2](u, v, w) * 0.15
    }
const out = new Uint8Array(N ** 3 * 2)
for (const [k, a] of [R, G].entries()) {
  // Equalize so that thresholds in the shaders read as coverage fractions.
  const sorted = Float32Array.from(a).sort()
  const lo = sorted[Math.floor(sorted.length * 0.001)],
    hi = sorted[Math.floor(sorted.length * 0.999)]
  for (let j = 0; j < a.length; j++)
    out[j * 2 + k] = Math.max(0, Math.min(255, (255 * (a[j] - lo)) / (hi - lo)))
}
fs.writeFileSync(new URL('../public/billow.bin', import.meta.url), out)
