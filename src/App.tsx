import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { ArrowUpRight, ArrowDown, Menu, X, RotateCcw } from 'lucide-react'
import { SodaAudio } from './audio'
import { flavors } from './flavors'
import { Magnetic, Mixer, type Preset } from './Mixer'
import { Nutrition } from './Nutrition'
import Studio from './scene/Studio'
import { createMotion, marks } from './scene/motion'
import { useStory } from './useStory'
import { Catalog } from './Catalog'

const links = [
  ['Напиток', marks.home, 'hero'],
  ['Состав', marks.info, 'info'],
  ['Открытие', marks.lid, 'lid'],
  ['Налив', .734, 'pour'],
] as const

export default function App() {
  const [motion] = useState(createMotion)
  const [audio] = useState(()=>new SodaAudio())
  const { phase, go, cancel, percent, offerMotion, enableMotion } = useStory(motion)
  const [flavorIndex,selectFlavor] = useState(0)
  const [sound,setSound] = useState(false)
  const [menu,setMenu] = useState(false)
  const [inView,setInView] = useState(true)
  const [preset,setPreset] = useState<Preset | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const drag = useRef({x:0, spin:0})
  const flavor = flavors[flavorIndex]
  const hero = phase === 'hero'
  const ready = phase === 'ready'
  const pouring = phase === 'pour'
  const active = phase === 'opened' ? 'lid' : ready ? 'pour' : phase
  const showMixer = useCallback((recipe?: Preset) => {
    cancel()
    setMenu(false)
    if (recipe) setPreset(recipe)
    dialog.current?.showModal()
  }, [cancel])

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      setInView(entry.intersectionRatio > .001)
      if (entry.intersectionRatio <= .001) audio.pour(0)
    }, { threshold:.001 })
    observer.observe(document.querySelector('.stage')!)
    return () => observer.disconnect()
  }, [audio])

  const viewFlavors = () => {
    cancel()
    setMenu(false)
    const section = document.getElementById('flavors')!
    section.scrollIntoView()
    section.focus({ preventScroll:true })
  }

  useEffect(() => () => audio.dispose(),[audio])
  useEffect(() => {
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenu(false) }
    window.addEventListener('keydown',key)
    return () => window.removeEventListener('keydown',key)
  },[])

  return (
    <main style={{'--accent':flavor.color} as CSSProperties}>
      <div id="story">
        <div className="stage">
          <h1 className="sr-only">VOLT // ZERO — крафтовая газировка с электролитами и витаминами</h1>
          <div className="studio" aria-hidden="true">
            <Studio flavor={flavor} motion={motion} audio={audio} active={inView} />
          </div>
          <div className={'screen phase-'+phase}>
            <header className="topbar">
              <button className="logo" aria-label="VOLT ZERO — в начало" onClick={()=>{go(0);setMenu(false)}}>
                VOLT<span>//</span>ZERO
              </button>
              <nav className={menu ? 'menu-open':''} aria-label="Этапы">
                {links.map(([label,mark,id])=>
                  <button key={id} aria-current={active===id?'step':undefined}
                    onClick={()=>{go(mark); setMenu(false)}}>{label}</button>
                )}
                <button onClick={viewFlavors}>Вкусы</button>
              </nav>
              <div className="utilities">
                <button type="button" className="sound" aria-label={sound?'Выключить звук':'Включить звук'}
                  aria-pressed={sound} onClick={()=>{
                    if (sound) audio.mute()
                    setSound(!sound && audio.enable())
                  }}>
                  <span className="waveform" aria-hidden><i/><i/><i/><i/><i/></span>
                  <span className="audio-label">Звук {sound ? 'вкл' : 'выкл'}</span>
                </button>
                <Magnetic className="outline-action" onClick={()=>showMixer()}>
                  Собрать дроп <ArrowUpRight strokeWidth={2} size={19} />
                </Magnetic>
                <button aria-label={menu?'Закрыть меню':'Открыть меню'} className="menu-toggle" aria-expanded={menu} onClick={()=>setMenu(!menu)}>
                  {menu?<X/>:<Menu/>}
                </button>
              </div>
            </header>

            {hero && <div className="spin-zone"
              role="slider" aria-label="Вращение банки" aria-valuemin={0} aria-valuemax={360} aria-valuenow={0} tabIndex={0}
              onKeyDown={event=>{
                if (event.key==='ArrowRight' || event.key==='ArrowLeft') {
                  event.preventDefault()
                  motion.userSpin += (event.key==='ArrowRight'?1:-1)*Math.PI/4
                  event.currentTarget.setAttribute('aria-valuenow',String(Math.round((motion.userSpin*180/Math.PI%360+360)%360)))
                }
              }}
              onPointerDown={event=>{
                cancel()
                motion.dragging = true
                drag.current = { x:event.clientX, spin:motion.userSpin }
                event.currentTarget.setPointerCapture(event.pointerId)
              }}
              onPointerMove={event=>{
                if (!motion.dragging) return
                motion.userSpin = drag.current.spin+(event.clientX-drag.current.x)*.014
                event.currentTarget.setAttribute('aria-valuenow',String(Math.round((motion.userSpin*180/Math.PI%360+360)%360)))
              }}
              onLostPointerCapture={()=>{motion.dragging = false}}
              onPointerCancel={()=>{motion.dragging = false}}
            />}
            <Nutrition visible={phase==='info'} />

            <div className="bottom">
              <div className="caption">
                {hero ? <>
                  <div className="category"><span className="slash">//</span> Крафтовая газировка</div>
                  <p>Электролиты и витамины B6 + B12.<br/>Без сахара и кофеина. 330 мл.</p>
                </> : ready ? <>
                  <button className="again" onClick={()=>go(0)}><RotateCcw size={17}/> Сначала</button>
                  <button className="again accent" onClick={viewFlavors}><ArrowDown size={17}/> Все вкусы</button>
                </> :
                  <div className="scene-name">
                    <span className="slash">//</span>
                    {phase==='info' ? 'Состав' : phase==='lid' ? 'Открытие' : phase==='opened' ? 'Банка открыта' : <>Налив <span id="gauge">{percent}%</span></>}
                  </div>}
              </div>
              <div className="primary">
                {hero && <div className="spin-hint"><RotateCcw size={14} /> Вращай банку</div>}
                {ready ? <Magnetic className="solid" onClick={()=>showMixer()}>Собрать дроп <ArrowUpRight size={20}/></Magnetic> :
                  <button className="solid" onClick={()=>go(pouring || phase==='opened' ? marks.end : marks.open)}>
                    {phase==='opened' ? 'Налить' : pouring ? 'Наполнить' : 'Открыть банку'}<ArrowDown size={19} strokeWidth={2.2} />
                  </button>}
              </div>
              <section className="tastes" aria-label="Выбор вкуса">
                <div className="taste-label" aria-live="polite">
                  <span className="taste-index"><b>{flavor.code}</b> / 03</span>
                  <span className="taste-name">{flavor.name}</span>
                </div>
                <div className="swatches">
                  {flavors.map((f,i)=>
                    <button key={f.name} style={{'--swatch':f.color} as CSSProperties}
                      title={f.title} aria-label={f.name+' — '+f.title} aria-pressed={flavorIndex===i}
                      onClick={()=>selectFlavor(i)}><i/></button>
                  )}
                </div>
              </section>
            </div>
            {hero && <button className="scroll-link" onClick={()=>go(marks.info)} aria-label="Прокрутить к составу">
              <ArrowDown size={16}/> <span>Листай вниз</span>
            </button>}
            {offerMotion && <button className="enable-motion" onClick={enableMotion}>Включить анимацию</button>}
            <div className="story-progress" />
          </div>
          {menu && <div className="shield" onClick={()=>setMenu(false)} />}
        </div>
      </div>
      <Catalog index={flavorIndex} select={selectFlavor} open={showMixer} />
      <Mixer ref={dialog} preset={preset} />
    </main>
  )
}
