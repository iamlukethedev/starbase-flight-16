// Renders the highlight film: 3840 x 2160 frames at 60 fps, scaled down to 2560 x 1440.
//   node film-v3.mjs            all shots, three browsers at a time, then sound and join
//   node film-v3.mjs --test     six frames of every shot, to check framing
import { chromium } from 'playwright'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs'
const test = process.argv.includes('--test')
const FPS = 60
// start, seconds, mission seconds per second, camera, orbit height, zoom, yaw
const shots = [
  [-8, 3, 0, 0, 0],
  [-2, 6.5, 1.3, 0, 0],
  [2.5, 3, 1, 1, 0],
  [15, 4, 2, 0, 0],
  [36.4, 5, 1.1, 0, 0],
  [82, 3, 2, 0, 0],
  [88, 8.5, 1, 0, 0],
  [116, 4, 1.8, 0, 0],
  [149, 4, 1, 0, 0],
  [172, 4.5, 1.6, 0, 0],
  [186, 6.8, 1, 0, 0],
  [192.5, 4.5, 0.9, 0, -0.35, 1.5, 0.5],
]
const out = test ? process.env.S + '/film' : 'review/v3/film'
fs.mkdirSync(out, { recursive: true })
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-gpu'],
})
async function shoot(n) {
  const [start, seconds, rate, id, el, zoom = 1, yaw = 0] = shots[n]
  const p = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
  p.on('pageerror', (e) => console.error('page', e.message))
  p.on('console', (m) => m.type() === 'error' && console.error('console', m.text()))
  await p.addInitScript('window.filmScale=2')
  await p.goto('http://127.0.0.1:5193/')
  await p.waitForSelector('#loader', { state: 'hidden' })
  const name = `${out}/${String(n).padStart(2, '0')}`
  const total = Math.round(seconds * FPS)
  const enc = spawn(
    'ffmpeg',
    // prettier-ignore
    ['-loglevel','error','-y','-f','image2pipe','-framerate',String(FPS),'-c:v','mjpeg','-i','pipe:0',
     '-vf','scale=2560:1440:flags=lanczos:in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
     '-c:v','libx264','-preset','slow','-crf','15','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709',
     name + '.mp4'],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  )
  await p.evaluate(
    ([start, id, el, zoom, yaw]) => {
      start === -8 ? sim.menu() : sim.seek(start)
      sim.view.id = id
      Object.assign(sim.view, { el, zoom, yaw })
    },
    [start, id, el, zoom, yaw],
  )
  const step = test ? Math.floor(total / 6) : 1
  for (let i = -24; i < total; i += i < 0 ? 1 : step) {
    const frame = await p.evaluate(
      async ([start, i, rate, fps]) => {
        sim.advance(start + (Math.max(0, i) * rate) / fps)
        sim.world.draw(sim.game, start === -8, sim.view, 40 + start + i / fps)
        if (i < 0) return null
        const canvas = document.querySelector('canvas')
        if (i === 0 && canvas.width !== 3840) throw new Error('canvas is ' + canvas.width)
        return canvas.toDataURL('image/jpeg', 0.97).slice(23)
      },
      [start, i, rate, FPS],
    )
    if (!frame) continue
    const buf = Buffer.from(frame, 'base64')
    if (!enc.stdin.write(buf)) await once(enc.stdin, 'drain')
  }
  enc.stdin.end()
  await once(enc, 'close')
  await p.close()
  console.log('shot', n, 'done')
}
const queue = shots.map((_, i) => i).sort((a, b) => shots[b][1] - shots[a][1])
await Promise.all(
  [0, 1, 2].map(async () => {
    while (queue.length) await shoot(queue.shift())
  }),
)
if (!test) {
  // The game's own synthesized sound, rendered offline against the same cut.
  const p = await browser.newPage()
  await p.goto('http://127.0.0.1:5193/')
  await p.waitForSelector('#loader', { state: 'hidden' })
  const size = await p.evaluate(async (shots) => {
    sim.menu()
    const { Soundscape } = await import('/src/sound.js')
    const { Pilot } = await import('/src/mission.js')
    const ctx = new OfflineAudioContext(2, shots.reduce((n, s) => n + s[1], 0) * 48000, 48000)
    window.AudioContext = function () {
      return ctx
    }
    const engine = new Soundscape()
    engine.start()
    let offset = 0
    for (const [start, len, rate] of shots) {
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
    const sound = await ctx.startRendering()
    const pcm = new Int16Array(sound.length * 2)
    for (let ch = 0; ch < 2; ch++) {
      const samples = sound.getChannelData(ch)
      for (let i = 0; i < samples.length; i++)
        pcm[i * 2 + ch] = Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767)
    }
    window.raw = new Uint8Array(pcm.buffer)
    return raw.length
  }, shots)
  const pcm = Buffer.alloc(size)
  for (let i = 0; i < size; i += 524288) {
    const chunk = await p.evaluate((i) => {
      let s = ''
      for (let j = i; j < Math.min(i + 524288, raw.length); j += 16384)
        s += String.fromCharCode(...raw.slice(j, Math.min(j + 16384, i + 524288)))
      return btoa(s)
    }, i)
    Buffer.from(chunk, 'base64').copy(pcm, i)
  }
  fs.writeFileSync(
    out + '/list.txt',
    shots.map((_, i) => `file '${String(i).padStart(2, '0')}.mp4'`).join('\n'),
  )
  const end = shots.reduce((n, s) => n + s[1], 0)
  // prettier-ignore
  execFileSync('ffmpeg', ['-loglevel','error','-y','-f','concat','-i',out + '/list.txt','-f','s16le','-ar','48000','-ac','2','-i','pipe:0',
    '-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','224k','-af',`afade=t=in:d=0.35,afade=t=out:st=${end - 1}:d=1,loudnorm=I=-18:TP=-2:LRA=10`,
    '-ar','48000','-movflags','+faststart','review/v3/Flight-16-v3.mp4'], { input: pcm })
}
await browser.close()
