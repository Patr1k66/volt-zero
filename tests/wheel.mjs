import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'

const server = process.env.TEST_URL ? undefined : await preview({ preview: { host: '127.0.0.1', port: 4198 } })
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 })
  await page.goto(process.env.TEST_URL || server.resolvedUrls.local[0], { waitUntil: 'networkidle' })
  await page.waitForSelector('canvas')
  await page.waitForTimeout(1200)
  const canvas = page.locator('.studio canvas')
  const width = await canvas.evaluate(el => el.width)
  const range = await page.evaluate(() => document.getElementById('story').offsetHeight - innerHeight)
  console.log({ width, range })
  await page.evaluate(() => {
    window.samples = []
    const record = time => {
      const progress = Number(document.querySelector('.story-progress').style.getPropertyValue('--progress'))
      if (scrollY || progress) window.samples.push({ time, progress })
      window.recording = requestAnimationFrame(record)
    }
    window.recording = requestAnimationFrame(record)
  })
  await page.mouse.wheel(0, 120)
  await page.waitForFunction(() => scrollY > 0)
  await page.waitForFunction(range =>
    Math.abs(window.samples.at(-1)?.progress - scrollY/range) < .00001, range)
  const samples = await page.evaluate(() => {
    cancelAnimationFrame(window.recording)
    return window.samples.map(s => s.progress)
  })
  const target = await page.evaluate(() => scrollY) / range
  const steps = samples.map((p, i) => p - (samples[i - 1] ?? 0))
  console.log({ target, peakStep: Math.max(...steps), movingFrames: steps.filter(x => x > 0).length })
  assert.equal(width, 1920)
  assert.ok(range >= 8000)
  assert.ok(steps.every(x => x >= 0) && Math.max(...steps) < target * .25)
  assert.ok(Math.abs(samples.at(-1) - target) < .00001)
  await page.mouse.wheel(0, -120)
  await page.waitForFunction(() => scrollY === 0 && Number(document.querySelector('.story-progress').style.getPropertyValue('--progress')) === 0)
  await page.setViewportSize({ width: 1024, height: 800 })
  await page.waitForFunction(() => document.querySelector('canvas').width === 2048)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.waitForFunction(() => document.querySelector('canvas').width === 1920)
  console.log('Wheel, reverse and DPR resize OK')
} finally {
  await browser.close()
  await server?.close()
}
