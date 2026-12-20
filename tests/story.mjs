import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'

const local = process.env.TEST_URL ? undefined : await preview({ preview:{ host:'127.0.0.1', port:4197 } })
const url = process.env.TEST_URL || local.resolvedUrls.local[0]
const browser = await chromium.launch({
  channel:process.env.BROWSER_CHANNEL || 'chrome',
  args:['--enable-unsafe-swiftshader'],
})
const errors = []
const mark = (page, p) => page.waitForFunction(p => {
  const pos = Number(document.querySelector('.story-progress').style.getPropertyValue('--progress'))
  return Math.abs(pos-p) < .003
}, p, {timeout:30000})

async function run(width,height,phone) {
  const page = await browser.newPage({ viewport:{width,height}, hasTouch:phone,
    deviceScaleFactor:phone ? 3 : 1, reducedMotion:phone?'reduce':'no-preference' })
  // Count full label repaints and canvas identities across real scroll frames.
  await page.addInitScript(() => {
    const paint = CanvasRenderingContext2D.prototype.fillRect
    const surfaces = new Set()
    window.labelPrints = { paints: 0, surfaces: 0 }
    CanvasRenderingContext2D.prototype.fillRect = function(x, y, w, h) {
      if (w === 3072 && h === 1920) {
        surfaces.add(this.canvas)
        window.labelPrints.paints++
        window.labelPrints.surfaces = surfaces.size
      }
      return paint.call(this, x, y, w, h)
    }
  })
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',msg=>{ if (msg.type()==='error') errors.push(msg.text()) })
  page.on('response',res=>{ if (res.status()>=400) errors.push(res.url()) })
  const button = name=>page.getByRole('button',{name,exact:true})
  const snap = async name=>{
    if (process.env.SHOTS) await page.waitForTimeout(430)
    if (process.env.SHOTS) await page.screenshot({path:'.check/'+width+'-'+name+'.jpg',quality:94})
  }
  await page.goto(url,{waitUntil:'networkidle'})
  await page.waitForSelector('canvas')
  assert.equal(await page.locator('canvas').count(),1)
  assert.ok(await page.locator('canvas').evaluate(el=>!!el.getContext('webgl2')))
  await page.waitForFunction(()=>window.labelPrints.paints > 0)
  assert.equal(await page.locator('canvas').evaluate(el=>el.width),width*(phone?2:1))
  assert.equal(await page.locator('img,video').count(),0)
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth))
  console.log(width,'WebGL OK')
  await snap('home')
  if (!phone) {
    await page.mouse.move(width/2,height/2)
    await page.mouse.down()
    await page.mouse.move(width/2+205,height/2,{steps:5})
    await page.mouse.up()
    assert.ok(Number(await page.getByRole('slider').getAttribute('aria-valuenow'))>120)
    await button('Включить звук').click()
    await button('Выключить звук').waitFor()
  }
  await page.getByRole('button',{name:/SOLAR BLOOD/}).click()
  assert.equal(await page.locator('.taste-name').textContent(),'SOLAR BLOOD')
  await snap('orange')
  await page.waitForFunction(()=>window.labelPrints.paints >= 2)
  assert.deepEqual(await page.evaluate(()=>window.labelPrints),{paints:2,surfaces:1})
  if (phone) await button('Открыть меню').click()
  await button('Состав').click()
  await mark(page,.165)
  if (phone) await button('Пищевая ценность').click()
  await page.getByRole('table').waitFor()
  console.log(width,'Nutrition OK')
  await button('Открыть банку').click()
  await mark(page,.51)
  const action = page.locator('.primary button')
  assert.equal(await action.evaluate(el=>getComputedStyle(el).color!==getComputedStyle(el).backgroundColor),true)
  await snap('lid')
  await button('Налить').click()
  if (!phone) {
    await page.waitForFunction(()=>Number.parseInt(document.querySelector('#gauge')?.textContent) >= 48)
    await snap('pour')
  }
  await mark(page,1)
  assert.deepEqual(await page.evaluate(()=>window.labelPrints),{paints:2,surfaces:1})
  await page.getByRole('button',{name:/HYPER BERRY/}).click()
  await snap('drink')
  console.log(width,'Open and pour OK')
  await page.locator('.primary button').click()
  const modal = page.getByRole('dialog')
  const assemble = modal.getByRole('button',{name:'Собрать дроп'})
  assert.ok(await assemble.isDisabled())
  await button('Поровну').click()
  assert.ok(await assemble.isEnabled())
  await assemble.click()
  await page.getByText('1,98 л',{exact:false}).waitFor()
  await button('Изменить микс').click()
  await modal.getByRole('button',{name:'12 банок'}).click()
  await button('Поровну').click()
  await button('Убрать Кислый лайм').click()
  await button('Добавить Ягодный микс').click()
  await snap('mix')
  await assemble.click()
  await page.getByRole('heading',{name:'Дроп собран'}).waitFor()
  assert.deepEqual(await modal.locator('.mix-row > b').allTextContents(),['3 шт.','4 шт.','5 шт.'])
  await page.keyboard.press('Escape')
  await modal.waitFor({state:'hidden'})
  await button('Сначала').click()
  await mark(page,0)
  await page.getByRole('slider').waitFor()
  assert.deepEqual(await page.evaluate(()=>window.labelPrints),{paints:3,surfaces:1})
  console.log(width,'Mix, texture reuse, DPR and reverse scroll OK')
  await page.close()
}
try {
  await run(1280,800,false)
  await run(390,844,true)
  assert.deepEqual(errors,[])
} finally {
  if (errors.length) console.log(errors)
  await browser.close()
  await local?.close()
}
