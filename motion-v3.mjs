import { chromium } from 'playwright'
import fs from 'node:fs'
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-gpu'],
})
const p = await browser.newPage({ viewport: { width: 960, height: 540 } })
p.on('pageerror', console.error)
await p.goto('http://127.0.0.1:5193/')
await p.waitForSelector('#loader', { state: 'hidden' })
fs.mkdirSync('review/v3/motion', { recursive: true })
for (const start of [-8, 5, 18, 37, 80.94, 90, 93.76, 175, 180.94, 192.55]) {
  const frames = await p.evaluate(async (t) => {
    if (t === -8) sim.menu()
    else sim.seek(t - 9 / 60)
    const out = []
    for (let i = -9; i < 10; i++) {
      await new Promise(requestAnimationFrame)
      sim.advance(t === -8 ? t : t + i / 60)
      let s = sim.world.draw(sim.game, t === -8, sim.view, 25 + i / 60)
      if (i >= 0) out.push(document.querySelector('canvas').toDataURL('image/png').split(',')[1])
    }
    return out
  }, start)
  frames.forEach((f, i) =>
    fs.writeFileSync('review/v3/motion/' + start + '-' + i + '.png', Buffer.from(f, 'base64')),
  )
}
await browser.close()
