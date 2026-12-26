import { chromium } from 'playwright'
const [name = 'test', list = 'menu', size = '1280x800'] = process.argv.slice(2)
const [width, height] = size.split('x').map(Number)
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-gpu', '--disable-background-timer-throttling'],
})
try {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 })
  page.on('pageerror', (e) => console.log(e))
  page.on('console', (e) => {
    if (e.type() !== 'debug') console.log(e.text().slice(0, 900))
  })
  await page.goto('http://127.0.0.1:5193/')
  await page.waitForSelector('#loader', { state: 'hidden', timeout: 25000 })
  for (let item of list.split(',')) {
    console.log(
      item,
      await page.evaluate(async (str) => {
        let [t, zoom, yaw, el, id] = str.split(':')
        if (t === 'menu' || t === 'matched') sim.menu()
        else sim.seek(+t)
        if (t === 'matched') sim.view.baseline = true
        if (id) sim.view.id = +id
        if (zoom) sim.view.zoom = +zoom
        if (yaw) sim.view.yaw = +yaw
        if (el) sim.view.el = +el
        for (let i = 0; i < 26; i++) {
          await new Promise(requestAnimationFrame)
          sim.render()
        }
        return sim.world.renderer.info.render
      }, item),
    )
    await page.screenshot({ path: (process.env.OUT || 'review/') + name + '-' + item.replaceAll(':', '_') + '.png' })
  }
} finally {
  await browser.close()
}
