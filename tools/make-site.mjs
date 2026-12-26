// Repaints the launch site in the local aerial and bakes site.png:
// R concrete apron, G distance to the highway centreline, B plant cover.
import { chromium } from 'playwright'
import fs from 'node:fs'
const url =
  'data:image/jpeg;base64,' +
  fs.readFileSync(new URL('../public/fine.jpg', import.meta.url)).toString('base64')
const b = await chromium.launch({ channel: 'chrome' })
const p = await b.newPage()
const out = await p.evaluate(async (url) => {
  const img = new Image()
  img.src = url
  await img.decode()
  const N = 3072
  const make = (n = N) => {
    const c = document.createElement('canvas')
    c.width = c.height = n
    return [c, c.getContext('2d', { willReadFrequently: true })]
  }
  const site = [
    [165, 180],
    [330, 205],
    [470, 250],
    [700, 300],
    [905, 338],
    [916, 430],
    [912, 470],
    [918, 545],
    [905, 548],
    [884, 462],
    [800, 484],
    [790, 530],
    [660, 574],
    [620, 567],
    [540, 512],
    [470, 482],
    [530, 450],
    [380, 400],
    [250, 474],
    [212, 484],
    [156, 440],
    [163, 375],
    [112, 345],
    [150, 280],
  ].map(([x, y]) => [x + 1200, y + 1200])
  const road = [
    [-40, 1914],
    [0, 1900],
    [300, 1800],
    [600, 1685],
    [830, 1565],
    [1000, 1455],
    [1130, 1392],
    [1200, 1372],
    [1260, 1358],
    [1330, 1357],
    [1420, 1372],
    [1530, 1395],
    [1670, 1432],
    [1820, 1462],
    [2000, 1505],
    [2160, 1540],
    [2300, 1572],
    [2372, 1588],
    [2522, 1625],
  ]
  const poly = (g) => {
    g.beginPath()
    site.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
    g.closePath()
  }
  const line = (g) => {
    g.beginPath()
    g.moveTo(...road[0])
    for (let i = 1; i < road.length - 1; i++) {
      const [x, y] = road[i],
        [X, Y] = road[i + 1]
      g.quadraticCurveTo(x, y, (x + X) / 2, (y + Y) / 2)
    }
    g.lineTo(...road.at(-1))
  }
  const [clean, g] = make()
  g.drawImage(img, 0, 0)
  const src = g.getImageData(0, 0, N, N).data
  // Clone tidal sand over the lying tower's shadow, then fill the site and verges.
  const patch = (x, y, w, h, dx, dy, f) => {
    const [t, k] = make()
    k.filter = `blur(${f}px)`
    k.fillRect(x + f, y + f, w - 2 * f, h - 2 * f)
    k.filter = 'none'
    k.globalCompositeOperation = 'source-in'
    k.drawImage(img, -dx, -dy)
    g.drawImage(t, 0, 0)
  }
  patch(1840, 1700, 300, 110, 20, 105, 14)
  g.lineWidth = 34
  g.lineJoin = g.lineCap = 'round'
  g.filter = 'blur(5px)'
  g.strokeStyle = 'rgb(187,180,168)'
  line(g)
  g.stroke()
  g.filter = 'blur(2px)'
  g.fillStyle = 'rgb(188,183,174)'
  poly(g)
  g.fill()
  g.filter = 'none'
  // Mask channels.
  const [a, A] = make(),
    [r, R] = make()
  A.fillStyle = '#fff'
  A.filter = 'blur(1.5px)'
  poly(A)
  A.fill()
  R.lineJoin = R.lineCap = 'round'
  R.strokeStyle = '#fff'
  const dist = new Uint8Array(N * N)
  for (let k = 0; k < 24; k++) {
    // Concentric strokes give a signed ramp that stays crisp when magnified.
    R.clearRect(0, 0, N, N)
    R.lineWidth = 48 - k * 2
    line(R)
    R.stroke()
    const d = R.getImageData(0, 0, N, N).data
    for (let i = 0; i < N * N; i++) dist[i] += (d[i * 4 + 3] / 255) * 10
  }
  const da = A.getImageData(0, 0, N, N).data
  const [vg, V] = make()
  const veg = V.createImageData(N, N)
  for (let i = 0; i < N * N; i++) {
    const R0 = src[i * 4] / 255,
      G0 = src[i * 4 + 1] / 255,
      B0 = src[i * 4 + 2] / 255
    const l = 0.3 * R0 + 0.59 * G0 + 0.11 * B0
    const x = i % N,
      y = Math.floor(i / N)
    let v =
      Math.min(1, Math.max(0, (0.6 - l) / 0.16)) *
      Math.min(1, Math.max(0, (Math.max(R0, G0) - B0 - 0.018) / 0.05))
    v = Math.max(
      v,
      Math.min(1, Math.max(0, (G0 - R0 + 0.004) / 0.03)) * Math.min(1, Math.max(0, (G0 - B0 - 0.03) / 0.05)),
    )
    if (x > 2515 + (y - 1200) * 0.062) v = 0
    if (dist[i] > 30 || da[i * 4 + 3] > 20) v = 0
    veg.data[i * 4] = veg.data[i * 4 + 1] = veg.data[i * 4 + 2] = v * 255
    veg.data[i * 4 + 3] = 255
  }
  V.putImageData(veg, 0, 0)
  const M = 2048,
    [m, C] = make(M),
    [q, Q] = make(M)
  Q.filter = 'blur(1.2px)'
  Q.drawImage(vg, 0, 0, M, M)
  const vd = Q.getImageData(0, 0, M, M).data
  Q.filter = 'none'
  Q.clearRect(0, 0, M, M)
  Q.drawImage(a, 0, 0, M, M)
  const ad = Q.getImageData(0, 0, M, M).data
  const im = C.createImageData(M, M)
  for (let y = 0; y < M; y++)
    for (let x = 0; x < M; x++) {
      const i = (y * M + x) * 4
      im.data[i] = ad[i + 3]
      im.data[i + 1] = dist[Math.floor(y * 1.5) * N + Math.floor(x * 1.5)]
      im.data[i + 2] = vd[i]
      im.data[i + 3] = 255
    }
  C.putImageData(im, 0, 0)
  return [clean.toDataURL('image/jpeg', 0.86), m.toDataURL('image/png')]
}, url)
for (const [i, n] of ['ground.jpg', 'site.png'].entries())
  fs.writeFileSync(new URL('../public/' + n, import.meta.url), Buffer.from(out[i].split(',')[1], 'base64'))
await b.close()
