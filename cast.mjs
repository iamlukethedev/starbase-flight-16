// node cast.mjs out-tag v[@json pose],... [WxH] : renders programme frames
import { chromium } from 'playwright'
const [tag, size = '1280x720', ...items] = process.argv.slice(2)
const [width, height] = size.split('x').map(Number)
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu'] })
try {
  const page = await b.newPage({ viewport: { width, height }, deviceScaleFactor: 1 })
  page.on('pageerror', (e) => console.log(String(e)))
  page.on('console', (e) => {
    if (e.type() === 'error') console.log(e.text().slice(0, 900))
  })
  await page.goto('http://127.0.0.1:5193/')
  await page.waitForSelector('#loader', { state: 'hidden', timeout: 25000 })
  for (const item of items) {
    const [v, pose] = item.split('@')
    await page.evaluate(
      async ([v, pose, env]) => {
        sim.cast(+v)
        sim.view.pose = pose ? JSON.parse(pose) : null
        document
          .querySelectorAll('header,#hud' + (env ? '' : ',#frame'))
          .forEach((e) => (e.style.opacity = 0))
        for (let i = 0; i < 26; i++) {
          await new Promise(requestAnimationFrame)
          sim.render()
        }
      },
      [v, pose, process.env.UI],
    )
    await page.screenshot({ path: `${process.env.S}/f/${tag}-${v}.png` })
  }
} finally {
  await b.close()
}
