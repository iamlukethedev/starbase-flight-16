import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const p = await browser.newPage()
  await p.goto('http://127.0.0.1:5193/')
  await p.waitForSelector('#loader', { state: 'hidden' })
  const length = await p.evaluate(async () => {
    sim.menu()
    const { Soundscape } = await import('/src/sound.js')
    const { Pilot } = await import('/src/mission.js')
    const ctx = new OfflineAudioContext(2, 47 * 48000, 48000)
    window.AudioContext = function () {
      return ctx
    }
    const engine = new Soundscape()
    engine.start()
    const segments = [
      [-8, 2.5, 0],
      [-2, 5, 1.7],
      [4, 2.4, 1.2],
      [15, 3, 2.3],
      [36.4, 4.6, 1.15],
      [82, 3, 2],
      [88, 8.5, 1.05],
      [115, 2.5, 1.8],
      [145, 2, 0.9],
      [174.8, 4.5, 1.65],
      [186, 9, 1.05],
    ]
    let offset = 0
    for (const [start, len, rate] of segments) {
      const craft = new Pilot()
      for (let i = 0; i < Math.round(len * 20); i++) {
        const t = start + (i / 20) * rate
        while (craft.t < t - 1e-7 && !craft.failed && !craft.done)
          craft.step(Math.min(t - craft.t, 1 / 90), { x: 0, z: 0, burn: 0 })
        const s = craft.telemetry()
        ctx.suspend(offset + i / 20).then(() => {
          engine.update(s, true, false, 0)
          ctx.resume()
        })
      }
      offset += len
    }
    const result = await ctx.startRendering()
    const pcm = new Int16Array(result.length * 2)
    for (let ch = 0; ch < 2; ch++) {
      const samples = result.getChannelData(ch)
      for (let i = 0; i < samples.length; i++)
        pcm[i * 2 + ch] = Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767)
    }
    window.raw = new Uint8Array(pcm.buffer)
    return raw.length
  })
  const pcm = Buffer.alloc(length)
  for (let i = 0; i < length; i += 524288) {
    const chunk = await p.evaluate((i) => {
      let s = ''
      for (let j = i; j < Math.min(i + 524288, raw.length); j += 16384)
        s += String.fromCharCode(...raw.slice(j, j + 16384))
      return btoa(s)
    }, i)
    Buffer.from(chunk, 'base64').copy(pcm, i)
  }
  execFileSync(
    'ffmpeg',
    [
      '-loglevel',
      'error',
      '-y',
      '-i',
      'review/Flight-16.mp4',
      '-f',
      's16le',
      '-ar',
      '48000',
      '-ac',
      '2',
      '-i',
      'pipe:0',
      '-map',
      '0:v',
      '-map',
      '1:a',
      '-c:v',
      'copy',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-af',
      'afade=t=in:d=0.35,afade=t=out:st=46:d=1,loudnorm=I=-18:TP=-2:LRA=10',
      '-ar',
      '48000',
      '-movflags',
      '+faststart',
      'review/sound.mp4',
    ],
    { input: pcm },
  )
  fs.renameSync('review/sound.mp4', 'review/Flight-16.mp4')
} finally {
  await browser.close()
}
