import { chromium } from 'playwright'
const b = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-gpu'],
})
const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
p.on('console', (m) => console.log(m.text().slice(0, 150)))
p.on('pageerror', (m) => console.log('ERROR', m))
await p.goto('http://127.0.0.1:5193/')
await p.waitForSelector('#loader', { state: 'hidden' })
await p.click('[data-start="-8"]')
await p.click('#launch')
await p.click('#rate')
await p.click('#rate')
const result = await p.evaluate(async () => {
  let first = performance.now(),
    last = first,
    dt = [],
    t = -8
  while (!sim.game.done && !sim.game.failed && performance.now() - first < 85000) {
    await new Promise(requestAnimationFrame)
    const now = performance.now()
    dt.push(now - last)
    if (sim.game.t > t + 8) {
      console.log(
        [
          sim.game.t,
          dt.length,
          Math.round((1000 * dt.length) / dt.reduce((a, b) => a + b, 0)),
          Math.max(...dt),
        ].join(' '),
      )
      dt = []
      t = sim.game.t
    }
    last = now
  }
  return JSON.stringify(sim.game)
})
console.log(result)
await p.screenshot({ path: 'review/v3/complete.png' })
await b.close()
