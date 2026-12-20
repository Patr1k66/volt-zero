import { CanvasTexture, SRGBColorSpace } from 'three'
import type { Flavor } from '../flavors'

export function seedRandom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export function printSurface(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas.getContext('2d')!
}

export function inkTexture(c: CanvasRenderingContext2D) {
  const texture = new CanvasTexture(c.canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

export function lettering(c: CanvasRenderingContext2D, text: string, x: number, y: number,
  width: number, height: number, font = '400 320px Anton', shear = 0, spacing = 0) {
  c.save()
  c.font = font
  c.textAlign = 'left'
  c.textBaseline = 'alphabetic'
  c.letterSpacing = spacing + 'px'
  const metrics = c.measureText(text)
  const stretchX = width / (metrics.actualBoundingBoxRight + metrics.actualBoundingBoxLeft)
  const stretchY = height / (metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent)
  c.translate(x, y + height)
  c.transform(1, 0, -shear, 1, 0, 0)
  c.scale(stretchX, stretchY)
  c.fillText(text, metrics.actualBoundingBoxLeft, -metrics.actualBoundingBoxDescent)
  c.restore()
}

const ink = '#0a0a0a'
const mono = 'bold 64px "IBM Plex Mono"'
const sans = '900 128px Arial'
const block = '700 200px "Oswald Variable"'

function textureDistress(c: CanvasRenderingContext2D, count: number, accent: string) {
  const rng = seedRandom(974)
  for (let i=0; i<count; i++) {
    c.globalAlpha = 0.12 + rng() * 0.55
    c.fillStyle = rng() > .5 ? ink : accent
    const size = 0.7 + Math.pow(rng(), 8) * 4
    c.fillRect(rng()*3072, rng()*1920, size, size*(.25+rng()))
  }
  c.globalAlpha = 1
}

function graffiti(c: CanvasRenderingContext2D, color: string) {
  const rng = seedRandom(811)
  function streak(x: number, y: number, w: number, h: number, thickness: number) {
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x + w * .19, y + h * .19 - thickness * .69)
    c.lineTo(x + w, y + h)
    c.lineTo(x + w * .66, y + h * .66 + thickness * .42)
    c.lineTo(x, y + thickness)
    c.fill()
  }
  c.save()
  c.fillStyle = ink
  c.fill(new Path2D('M480 0H1420L960 274L1210 218L644 718L947 585L485 1170Z'))
  c.fill(new Path2D('M2592 1920H1375L2213 1356L1967 1440L2442 804L2152 978L2592 382Z'))
  c.fill(new Path2D('M2670 0H2332L1870 717L2108 615L1940 956L2584 395Z'))
  for (let i=0; i<270; i++) {
    const right = i % 2 === 0
    const x = right ? 2020+rng()*560 : 440+rng()*450
    const y = rng()*2230
    c.fillStyle = rng() > .35 ? ink : color
    const length = (right ? -1 : 1)*(120+rng()*520)
    streak(x, y, length, -length*(.6+rng()*.52), 1 + 70*rng()**4)
  }
  for (let i = 0; i < 1450; i++) {
    const x = rng() > .5 ? 2215 : 810
    c.fillStyle = rng() > .28 ? ink : color
    c.beginPath()
    c.ellipse(x+(rng()+rng()-1)*400, rng()*1940, 1+rng()**4*13, 1+rng()**6*24, .81, 0, 2*Math.PI)
    c.fill()
  }
  c.restore()
}

function reversePanel(c: CanvasRenderingContext2D, flavor: Flavor) {
  c.save()
  c.fillStyle = ink
  c.fillRect(-436, 112, 872, 1684)
  c.fillStyle = flavor.color
  lettering(c,'VOLT // ZERO',-353,208,652,128,undefined,.12)
  lettering(c,'КРАФТОВАЯ ГАЗИРОВКА',-348,394,693,54,block)
  lettering(c,flavor.title.toUpperCase(),-348,484,473,53,block)
  const rows = [
    ['НА БАНКУ','330 МЛ'],['Энергия','10 ккал'],['Сахар','0 г'],
    ['Кофеин','0 мг'],['Витамины','B6 + B12'],['Электролиты','Na + K'],
  ]
  c.font = 'bold 42px Arial'
  rows.forEach(([label, amount], index) => {
    const y = 620+index*92
    c.fillRect(-348, y-18, 696, index ? 2 : 9)
    c.fillText(label,-348,y+42)
    c.textAlign = 'right'
    c.fillText(amount,348,y+42)
    c.textAlign = 'left'
  })
  c.font = '32px Arial'
  c.fillText('Состав: газированная вода, регулятор',-348,1240)
  c.fillText('кислотности, ароматизаторы, соли натрия',-348,1290)
  c.fillText('и калия, витамины B6 и B12.',-348,1340)
  const rng = seedRandom(835)
  for (let i=-346; i<346; i+=6+Math.round(rng()*12)) c.fillRect(i,1450,2+rng()*7,137)
  lettering(c,'V Z     0 3 3 0    /    0 0 0    /   2 0 2 6',-344,1612,692,30,mono)
  c.restore()
}

// The canvas and its GPU texture stay paired for the entire life of the can.
export function createLabel(scale = 1) {
  const surface = printSurface(3072*scale,1920*scale)
  surface.scale(scale,scale)
  return { surface, texture: inkTexture(surface) }
}

export function printLabel(c: CanvasRenderingContext2D, flavor: Flavor) {
  const color = flavor.color
  c.fillStyle = color
  c.fillRect(0,0,3072,1920)
  graffiti(c,color)
  c.fillStyle = ink
  // Tall type on the front follows the long axis of the can.
  c.save()
  c.translate(1160,1390)
  c.rotate(-Math.PI/2)
  lettering(c,'VOLT',0,0,1060,577,undefined,.105,-6)
  c.fillRect(70,600,1010,118)
  c.fillStyle = color
  lettering(c,'// ZERO',100,611,476,97,undefined,.14)
  lettering(c,'CRAFT SODA',680,636,358,44,sans)
  c.restore()
  c.fill(new Path2D('M1422 135L1566 135L1509 193L1612 175L1395 312L1457 225L1349 245Z'))
  lettering(c,'B6 + B12',1642,200,189,33,mono)
  c.save()
  c.translate(1190,1408)
  c.transform(1,-.073,-.16,1,0,0)
  c.fillRect(0,0,700,178)
  c.fillStyle = color
  lettering(c,flavor.name,35,22,619,133,undefined,.03)
  c.restore()
  c.fillStyle = ink
  lettering(c,'ELECTROLYTES + VITAMINS',1202,1612,584,37,sans)
  lettering(c,'0 SUGAR    /    0 CAFFEINE    /    330 ML',1192,1684,600,36,mono)
  c.save()
  c.translate(1000,1390)
  c.rotate(-Math.PI/2)
  lettering(c,'SPARKLING   •   ZERO SUGAR   •   330 ML',0,0,1020,36,mono)
  for (let i=0;i<38;i++) c.fillRect(28*i,70,19,27)
  c.restore()
  reversePanel(c,flavor)
  c.save()
  c.translate(3072,0)
  reversePanel(c,flavor)
  c.restore()
  textureDistress(c, 49500, color)
}
