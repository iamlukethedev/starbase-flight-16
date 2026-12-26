import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
const p = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
p.on('pageerror', console.error)
await p.goto('http://127.0.0.1:5193/')
await p.waitForSelector('#loader', { state: 'hidden' })
const video = spawn(
  'ffmpeg',
  [
    '-loglevel',
    'error',
    '-y',
    '-f',
    'image2pipe',
    '-framerate',
    '30',
    '-i',
    'pipe:0',
    '-vf',
    'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '16',
    '-colorspace',
    'bt709',
    '-color_trc',
    'bt709',
    '-color_primaries',
    'bt709',
    '-movflags',
    '+faststart',
    'review/Flight-16.mp4',
  ],
  { stdio: ['pipe', 'inherit', 'inherit'] },
)
const segments = [
  [-8, 2.5, 0, 0],
  [-2, 5, 1.7, 0],
  [4, 2.4, 1.2, 0],
  [15, 3, 2.3, 0],
  [36.4, 4.6, 1.15, 0],
  [82, 3, 2, 0],
  [88, 8.5, 1.05, 0],
  [115, 2.5, 1.8, 0],
  [145, 2, 0.9, 0],
  [174.8, 4.5, 1.65, 0],
  [186, 9, 1.05, 0],
]
let counter = 0
try {
  for (const [start, len, rate, id] of segments) {
    console.log('Rendering', start, counter)
    await p.evaluate(
      ([start, id]) => {
        if (start === -8) sim.menu()
        else sim.seek(start)
        sim.view.id = id
        sim.view.el = start === 4 ? 1.45 : 0
      },
      [start, id],
    )
    for (let i = -10; i < Math.round(len * 30); i++) {
      const frame = await p.evaluate(
        ([start, i, rate, counter]) => {
          sim.advance(start + (Math.max(0, i) * rate) / 30)
          sim.world.draw(sim.game, start === -8, sim.view, 33 + (counter + Math.min(i, 0)) / 30)
          return i < 0
            ? null
            : document.querySelector('canvas').toDataURL('image/jpeg', 0.955).split(',')[1]
        },
        [start, i, rate, counter],
      )
      if (frame) {
        const buf = Buffer.from(frame, 'base64')
        if (i === Math.floor(len * 15)) fs.writeFileSync('review/film-' + start + '.jpg', buf)
        if (!video.stdin.write(buf)) await once(video.stdin, 'drain')
        counter++
      }
    }
  }
} finally {
  video.stdin.end()
  await browser.close()
}
