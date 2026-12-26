import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-gpu'],
})
try {
  for (let mobile of [false, true]) {
    const page = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
      deviceScaleFactor: mobile ? 2 : 1,
      isMobile: mobile,
      hasTouch: mobile,
    })
    const errors = []
    page.on('pageerror', (e) => {
      console.log(e)
      errors.push(e)
    })
    page.on('console', (m) => {
      if (m.type() === 'error') {
        console.log(m.text())
        errors.push(m.text())
      }
    })
    await page.goto(process.argv[2] || 'http://127.0.0.1:5193/')
    await page.waitForSelector('#loader', { state: 'hidden', timeout: 45000 })
    await page.waitForTimeout(550)
    const press = async (sel) => (mobile ? page.tap(sel) : page.click(sel))
    const snap = async (name) =>
      page.screenshot({
        path: 'review/v3/' + (mobile ? 'touch' : 'desktop') + name + '.png',
      })
    await snap('Menu')
    await press('#help')
    await snap('Controls')
    await press('#close')
    await press('#audio')
    await press('#config')
    await page.selectOption('#assist', { label: 'Precision' })
    await press('dialog .primary')
    await press('[data-start="171"]')
    await press('#launch')
    await page.waitForTimeout(500)
    await snap('Ship')
    if (mobile) {
      const rect = await page.locator('#stick').boundingBox()
      assert.ok(rect)
      const cdp = await page.context().newCDPSession(page)
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [
          {
            x: rect.x + rect.width * 0.85,
            y: rect.y + rect.height * 0.5,
            id: 1,
          },
        ],
      })
      await page.waitForTimeout(650)
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      })
    } else {
      await page.keyboard.down('a')
      await page.waitForTimeout(700)
      await page.keyboard.up('a')
    }
    console.log('movement', mobile, await page.locator('#signal').textContent())
    await press('#pause')
    await page.waitForTimeout(200)
    const t = await page.locator('#timer').textContent()
    await page.waitForTimeout(350)
    assert.equal(await page.locator('#timer').textContent(), t)
    await press('dialog .primary')
    await press('#camera')
    await press('#camera')
    await press('#camera')
    await snap('Cam')
    await press('#camera')
    await press('#pause')
    await press('text=Mission menu')
    await press('[data-start="69"]')
    await press('#launch')
    await press('#rate')
    await press('#rate')
    await page.waitForSelector('dialog[open]', { timeout: 17000 })
    await snap('Fail')
    assert.equal(await page.locator('dialog h2').textContent(), 'Missed catch')
    await press('dialog .primary')
    await press('#pause')
    await press('text=Settings')
    await page.selectOption('#assist', { label: 'Assisted' })
    await press('dialog .primary')
    await press('dialog .primary')
    await press('#rate')
    await press('#rate')
    await page.waitForFunction(
      () => document.getElementById('phase').textContent === 'Booster caught',
      null,
      { timeout: 18000 },
    )
    await snap('Caught')
    assert.equal(errors.length, 0)
    console.log(mobile ? 'touch passed' : 'desktop passed')
    await page.close()
  }
} finally {
  await browser.close()
}
