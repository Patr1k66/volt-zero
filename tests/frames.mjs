import { preview } from 'vite'
import { chromium } from 'playwright'

// Run after npm run build. DPR=2 exercises the capped 1920 x 1200 drawing buffer.
// Measure real requestAnimationFrame intervals, including stalls. These are
// browser frame timings, not GPU timestamps or a cross-device performance SLA.
const server = process.env.TEST_URL ? undefined : await preview({ preview: { host: '127.0.0.1', port: 4224 } })
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })

try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: Number(process.env.DPR || 1),
  })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
  await page.goto(process.env.TEST_URL || server.resolvedUrls.local[0], { waitUntil: 'networkidle' })
  await page.waitForSelector('canvas')
  await page.waitForTimeout(1250)
  console.log(await page.locator('canvas').evaluate(canvas => {
    const gl = canvas.getContext('webgl2')
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    return {
      renderer: info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL),
      width: gl.drawingBufferWidth, height: gl.drawingBufferHeight,
    }
  }))
  for (const pass of ['First traversal', 'Repeat traversal']) {
    if (await page.evaluate(() => scrollY > 0)) {
      await page.evaluate(() => scrollTo(0, 0))
      await page.waitForTimeout(2200)
    }
    const result = await page.evaluate(async () => {
      const next = () => new Promise(requestAnimationFrame)
      const frames = []
      const max = document.getElementById('story').offsetHeight - innerHeight
      let previous = await next()
      const start = previous
      do {
        const t = await next()
        scrollTo(0, max * Math.min(1, (t - start) / 8000))
        const p = Number(document.querySelector('.story-progress').style.getPropertyValue('--progress'))
        frames.push({ p, ms: t - previous })
        previous = t
      } while (previous - start < 9600)

      function stats(from, to) {
        const ms = frames.filter(f => f.p >= from && f.p < to).map(f => f.ms).sort((a,b) => a-b)
        if (!ms.length) return null
        return {
          fps: +(1000 * ms.length / ms.reduce((a,b) => a+b, 0)).toFixed(1),
          p95_ms: Math.round(ms[Math.floor(ms.length * .95)]),
          max_ms: Math.round(ms.at(-1)),
          over_20ms: ms.filter(t => t > 20).length,
        }
      }
      return {
        all: stats(0, 1.001), intro: stats(0, .285), lid: stats(.285, .54),
        pour: stats(.54, .84), orbit: stats(.84, 1.001),
      }
    })
    console.log(pass)
    console.table(result)
  }
  if (errors.length) throw new Error(errors.join('\n'))
} finally {
  await browser.close()
  await server?.close()
}
