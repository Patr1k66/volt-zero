import { useState, useRef, forwardRef, useLayoutEffect } from 'react'
import type { ButtonHTMLAttributes, CSSProperties } from 'react'
import gsap from 'gsap'
import { ArrowUpRight, Check, Minus, Plus, X } from 'lucide-react'
import { flavors } from './flavors'

export function Magnetic({children, ...props}: ButtonHTMLAttributes<HTMLButtonElement>) {
  const box = useRef<HTMLSpanElement>(null)
  return (
    <span ref={box} className="magnet" onPointerMove={event=>{
      if (event.pointerType!=='mouse' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
      const {x,y,width,height} = box.current!.getBoundingClientRect()
      gsap.to(box.current!.firstChild, {
        x:(event.clientX-x-width/2)*.11, y:(event.clientY-y-height/2)*.18,
        duration:.22,overwrite:true,
      })
    }} onPointerLeave={()=>{
      gsap.to(box.current!.firstChild,{x:0,y:0,duration:.48,ease:'elastic.out(1, .6)', overwrite:true})
    }}>
      <button {...props}>{children}</button>
    </span>
  )
}

export type Preset = { size:number; mix:number[] }
export const Mixer = forwardRef<HTMLDialogElement, {preset: Preset | null}>(function Mixer({preset},ref) {
  const [size,setSize] = useState(6)
  const [mix,setMix] = useState([0,0,0])
  const [complete,setComplete] = useState(false)
  const count = mix.reduce((sum,n)=>sum+n,0)
  const style = { '--slots':size } as CSSProperties
  const slots = flavors.flatMap((f,i)=>Array<string>(mix[i]).fill(f.color))

  useLayoutEffect(() => {
    if (!preset) return
    setMix(preset.mix)
    setSize(preset.size)
    setComplete(false)
  }, [preset])

  function change(index: number, step: number) {
    if (count+step>size || mix[index]+step<0) return
    setMix(mix.map((n,i)=>n+(i===index?step:0)))
  }

  return (
    <dialog ref={ref} className="mixer" aria-labelledby="mix-title"
      onClick={e=>{ if (e.target===e.currentTarget) e.currentTarget.close() }}>
      <div className="mix-inner">
        <form method="dialog" className="mix-close"><button aria-label="Закрыть"><X size={25} /></button></form>
        <h2 id="mix-title">{complete ? 'Дроп собран' : 'Свой дроп'}</h2>
        {!complete ? (
          <div className="pack-size">
            {[6,12].map(n=><button key={n} aria-pressed={size===n} onClick={()=>{
              if (size===n) return
              if (n<count) setMix([0,0,0])
              setSize(n)
            }}>{n} банок</button>)}
          </div>
        ) : <p className="volume">{size} × 330 мл ／ {(size*.33).toFixed(2).replace('.',',')} л</p>}
        <div className="slots" style={style} aria-hidden>
          {Array.from({length:size},(_,i)=><i key={i} style={{backgroundColor:slots[i]}}/>)}
        </div>
        {!complete && <div className="balance mix-count">
          <span aria-live="polite">В наборе {count} из {size}</span>
          <button onClick={()=>setMix([size/3,size/3,size/3])}>Поровну</button>
        </div>}
        {flavors.map((flavor,i)=>(
          <div key={flavor.name} className="mix-row">
            <span className="flavor-dot" style={{backgroundColor:flavor.color}} />
            <div className="flex-1"><b>{flavor.name}</b><span>{flavor.title}</span></div>
            {complete ? <b>{mix[i]} шт.</b> : (
              <div className="quantity">
                <button aria-label={'Убрать '+flavor.title} disabled={!mix[i]} onClick={()=>change(i,-1)}><Minus size={17} /></button>
                <span>{mix[i]}</span>
                <button aria-label={'Добавить '+flavor.title} disabled={count===size} onClick={()=>change(i,1)}><Plus size={17}/></button>
              </div>
            )}
          </div>
        ))}
        <Magnetic className="solid" disabled={count !== size} onClick={()=>setComplete(!complete)}>
          {complete ? <>Изменить микс <Check size={18}/></> : <>Собрать дроп <ArrowUpRight size={20}/></>}
        </Magnetic>
        <p className="disclaimer">Концепт для портфолио. Заказ и оплата не предусмотрены.</p>
      </div>
    </dialog>
  )
})
