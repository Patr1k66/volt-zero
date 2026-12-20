import { chromium } from 'playwright'
import { preview } from 'vite'
import assert from 'node:assert/strict'

const server = process.env.TEST_URL ? null : await preview({preview:{host:'127.0.0.1',port:4218}})
const browser = await chromium.launch({channel:'chrome'})
try {
  for (const reducedMotion of ['no-preference','reduce']) {
    const page = await browser.newPage({ viewport:{width:1920,height:1080}, reducedMotion })
    await page.addInitScript(()=>{
      const proto = WebGL2RenderingContext.prototype
      const draw = proto.drawElements
      const matrix = proto.uniformMatrix4fv
      let frame = 0, transform
      function count(){ frame++; requestAnimationFrame(count) }
      count()
      window.drawn = new Map()
      proto.uniformMatrix4fv = function(...args){
        transform = args[2][0]
        return matrix.apply(this,args)
      }
      proto.drawElements = function(...args){
        if (args[1]===160*14*6 && this.canvas.closest('.studio,.lineup')) window.drawn.set(frame,transform)
        return draw.apply(this,args)
      }
    })
    await page.goto(process.env.TEST_URL || server.resolvedUrls.local[0],{waitUntil:'networkidle'})
    await page.waitForSelector('canvas')
    await page.waitForTimeout(1200)
    const enable = page.getByRole('button',{name:'Включить анимацию'})
    await page.evaluate(()=>window.drawn.clear())
    await page.mouse.wheel(0,120)
    await page.waitForTimeout(900)
    const poses = await page.evaluate(()=>new Set(window.drawn.values()).size)
    console.log(reducedMotion,'single wheel poses',poses)
    assert.ok(poses>10)
    if(await enable.isVisible()) await enable.click()
    await page.evaluate(()=>window.drawn.clear())
    for(let i=0;i<7;i++){
      await page.mouse.wheel(0,120)
      await page.waitForTimeout(100)
    }
    await page.waitForTimeout(800)
    const sample = await page.evaluate(()=>({draws:window.drawn.size, transforms:new Set(window.drawn.values()).size, width:document.querySelector('canvas').width}))
    console.log(reducedMotion,sample)
    assert.ok(sample.transforms>20)
    await page.getByRole('button',{name:'Вкусы', exact:true}).click()
    await page.waitForSelector('.lineup canvas')
    await page.waitForTimeout(1600)
    await page.evaluate(()=>window.drawn.clear())
    await page.getByRole('button',{name:'Ягодный микс',exact:true}).click()
    await page.waitForTimeout(1200)
    const rotations = await page.evaluate(()=>new Set(window.drawn.values()).size)
    console.log('Carousel poses',rotations)
    assert.ok(rotations>12)
    await page.close()
  }
} finally {
  await browser.close()
  await server?.close()
}
