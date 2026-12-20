import { preview } from 'vite'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const local = process.env.TEST_URL ? undefined : await preview({ preview:{ host:'127.0.0.1', port:4215 } })
const browser = await chromium.launch({ channel:process.env.BROWSER_CHANNEL || 'chrome' })
try {
  for (const [width,height] of [[1280,800],[390,844],[320,640]]) {
    const page = await browser.newPage({ viewport:{width,height}, hasTouch: width < 800 })
    const errors = []
    page.on('pageerror',err=>errors.push(err.message))
    page.on('console',msg=>{if (msg.type()==='error') errors.push(msg.text())})
    const shot = async name => {
      if (process.env.SHOTS) await page.screenshot({path:'.check/'+width+'-'+name+'.jpg',quality:90})
    }
    const button = name => page.getByRole('button',{ name,exact:true })
    await page.goto(process.env.TEST_URL || local.resolvedUrls.local[0], {waitUntil:'networkidle'})
    await page.waitForSelector('.studio canvas')
    if (width<800) await button('Открыть меню').click()
    await button('Вкусы').click()
    await page.waitForSelector('.lineup canvas')
    await page.waitForTimeout(1800)
    await shot('catalog')
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth))
    await button('Ягодный микс').click()
    await page.waitForTimeout(1000)
    await shot('berry')
    assert.equal(await page.locator('.taste-name').textContent(),'HYPER BERRY')
    await page.locator('.catalog nav a[href="#formula"]').click()
    await button('На 100 мл').click()
    await page.getByText('≈ 3 ккал').waitFor()
    await shot('formula')
    await page.locator('#packs').evaluate(el=>el.scrollIntoView())
    await button('12 банок').click()
    await shot('packs')
    await page.getByRole('button',{name:/Больше цитруса/}).click()
    const modal = page.getByRole('dialog')
    assert.deepEqual(await modal.locator('.quantity span').allTextContents(),['6','4','2'])
    await page.keyboard.press('Escape')
    await button('Собрать с нуля').click()
    await modal.getByText('В наборе 0 из 12').waitFor()
    await page.keyboard.press('Escape')
    await page.locator('summary').last().click()
    await page.locator('details[open] p').waitFor()
    await page.locator('footer').evaluate(el=>el.scrollIntoView())
    await shot('faq')
    await page.getByRole('link',{name:'Наверх'}).click()
    await page.waitForFunction(()=>scrollY===0 && Number(document.querySelector('.story-progress').style.getPropertyValue('--progress'))===0)
    assert.deepEqual(errors,[])
    console.log(width, 'Catalog, nutrition, presets, FAQ and return OK')
    await page.close()
  }
} finally {
  await browser.close()
  await local?.close()
}
