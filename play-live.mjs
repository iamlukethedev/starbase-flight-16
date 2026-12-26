// node play-live.mjs [url] : plays the launch broadcast like a viewer, on desktop and phone.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const url = process.argv[2] || 'http://127.0.0.1:5193/'
const out = process.env.OUT
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-gpu', '--autoplay-policy=no-user-gesture-required'],
})
try {
  for (const mobile of [false, true]) {
    const page = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
      deviceScaleFactor: mobile ? 2 : 1,
      isMobile: mobile,
      hasTouch: mobile,
    })
    const errors = []
    page.on('pageerror', (e) => errors.push(String(e)))
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    page.on('response', (r) => r.status() >= 400 && errors.push(r.status() + ' ' + r.url()))
    // Measure what actually reaches the speakers.
    await page.addInitScript(() => {
      const connect = AudioNode.prototype.connect
      window.meters = []
      AudioNode.prototype.connect = function (to, ...rest) {
        if (to === this.context.destination) {
          const a = this.context.createAnalyser()
          a.fftSize = 8192
          connect.call(this, a)
          window.meters.push(a)
        }
        return connect.call(this, to, ...rest)
      }
      window.level = () =>
        Math.max(
          0,
          ...window.meters.map((a) => {
            const d = new Float32Array(a.fftSize)
            a.getFloatTimeDomainData(d)
            return Math.sqrt(d.reduce((s, x) => s + x * x, 0) / d.length)
          }),
        )
    })
    await page.goto(url)
    await page.waitForSelector('#loader', { state: 'hidden', timeout: 45000 })
    const press = (sel) => (mobile ? page.tap(sel) : page.click(sel))
    const snap = (name) =>
      out ? page.screenshot({ path: `${out}/${mobile ? 'touch' : 'desktop'}-${name}.png` }) : null
    const loud = async (ms = 1500) => {
      let top = 0
      for (let t = 0; t < ms; t += 100) {
        top = Math.max(top, await page.evaluate(() => window.level()))
        await page.waitForTimeout(100)
      }
      return top
    }
    const chapter = async (label) => {
      await press('#pause')
      await page.selectOption('#chapter', { label })
      await page.waitForSelector('dialog', { state: 'hidden' })
    }
    await snap('menu')
    await press('#launch')
    await page.waitForTimeout(3600)
    if (!mobile)
      assert.ok(await page.evaluate(() => document.body.classList.contains('idle')), 'controls fade')
    await snap('pad')
    await chapter('Ascent, onboard')
    const flying = await loud(4000)
    await snap('ascent')
    await press('#pause')
    await page.waitForTimeout(900)
    const paused = await loud(400)
    const clock = await page.textContent('#frame')
    await page.waitForTimeout(500)
    assert.equal(await page.textContent('#frame'), clock, 'clock holds while paused')
    await press('dialog .primary')
    const resumed = await loud(2500)
    const toggleSound = async () => {
      if (!mobile) return page.keyboard.press('m')
      await press('#pause')
      await press('text=Settings')
      await page.selectOption('#sfx', { index: (await page.locator('#sfx').inputValue()) === 'On' ? 0 : 1 })
      await press('dialog .primary')
      await press('dialog .primary')
    }
    await toggleSound()
    await page.waitForTimeout(900)
    const muted = await loud(400)
    await toggleSound()
    console.log(mobile ? 'touch' : 'desktop', 'sound', { flying, paused, resumed, muted })
    assert.ok(flying > 0.01 && resumed > 0.01, 'audible in flight')
    assert.ok(paused < 0.001 && muted < 0.001, 'silent when paused or muted')
    for (const name of ['Hot staging', 'Coast', 'Booster catch', 'Ship entry', 'Ship catch']) {
      await chapter(name)
      await page.waitForTimeout(1400)
      await snap(name.replace(/ /g, '-').toLowerCase())
    }
    if (!mobile) {
      await page.setViewportSize({ width: 1024, height: 1000 })
      await page.waitForTimeout(500)
      await snap('resized')
      await page.setViewportSize({ width: 1440, height: 900 })
    }
    await chapter('Recovered')
    await press('#rate')
    await press('#rate')
    await page.waitForSelector('dialog[open]', { timeout: 30000 })
    assert.equal(await page.textContent('dialog h2'), 'Mission complete')
    await snap('results')
    await press('dialog .primary')
    await page.waitForTimeout(600)
    assert.equal(await page.locator('dialog[open]').count(), 0)
    await press('#pause')
    await press('text=Mission menu')
    // The free flight is still there, with its own instruments.
    await press('[data-start="-8"]')
    await press('#launch')
    await page.waitForTimeout(1500)
    assert.ok(await page.isVisible('#instruments'))
    assert.ok(await page.isHidden('#frame'))
    await snap('free-flight')
    assert.deepEqual(errors, [])
    console.log(mobile ? 'touch passed' : 'desktop passed')
    await page.close()
  }
} finally {
  await browser.close()
}
