import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { marks, type Motion } from './scene/motion'

gsap.registerPlugin(ScrollTrigger)
ScrollTrigger.config({ ignoreMobileResize: true })

function phaseAt(p: number) {
  if (p < .086) return 'hero'
  if (p < .274) return 'info'
  if (p < .432) return 'lid'
  if (p < .549) return 'opened'
  if (p < .864) return 'pour'
  return 'ready'
}

type Phase = ReturnType<typeof phaseAt>

export function useStory(motion: Motion) {
  const [percent,setPercent] = useState(0)
  const [phase,setPhase] = useState<Phase>('hero')
  const last = useRef<Phase>('hero')
  const flight = useRef<gsap.core.Tween | null>(null)
  const cancel = useCallback(() => {
    flight.current?.kill()
    flight.current = null
  }, [])

  useLayoutEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => {
      const current = phaseAt(motion.progress)
      if (current !== last.current) {
        setPhase(current)
        last.current = current
      }
      document.documentElement.style.setProperty('--progress',String(motion.progress))
      const fill = Math.round(100*gsap.utils.clamp(0,1,(motion.progress-.668)/(marks.filled-.668)))
      if (current === 'pour') setPercent(fill)
    }
    const configure = () => {
      motion.reduced = media.matches
      if (media.matches) {
        motion.pointerX = 0
        motion.pointerY = 0
      }
    }
    configure()
    media.addEventListener('change',configure)
    const tween = gsap.fromTo(motion,{progress:0},{
      progress:1, ease:'none', onUpdate:update,
      scrollTrigger: {
        trigger: '#story', start:'top top', end:'bottom bottom', scrub: motion.reduced ? true : .28,
      },
    })
    const key = (event: KeyboardEvent) => {
      if (['PageDown','PageUp','Home','End','ArrowUp','ArrowDown',' '].includes(event.key)) cancel()
    }
    const pointer = (event: PointerEvent) => {
      if (motion.reduced || event.pointerType !== 'mouse') return
      gsap.to(motion, {
        pointerX: 2*event.clientX/window.innerWidth-1,
        pointerY: 2*event.clientY/window.innerHeight-1,
        duration:.55, ease:'power2.out', overwrite:'auto',
      })
    }
    window.addEventListener('pointermove',pointer)
    window.addEventListener('wheel',cancel,{passive:true})
    window.addEventListener('touchstart',cancel,{passive:true})
    window.addEventListener('keydown',key)
    return () => {
      cancel()
      tween.scrollTrigger?.kill()
      tween.kill()
      gsap.killTweensOf(motion)
      media.removeEventListener('change',configure)
      window.removeEventListener('pointermove',pointer)
      window.removeEventListener('wheel',cancel)
      window.removeEventListener('touchstart',cancel)
      window.removeEventListener('keydown',key)
    }
  },[motion,cancel])

  const go = useCallback((target: number) => {
    cancel()
    const max = ScrollTrigger.maxScroll(window)
    const state = {p: window.scrollY/max || 0}
    const distance = Math.abs(target-state.p)
    const pouring = target>=marks.serve && state.p < marks.filled
    const opening = target===marks.open && state.p < marks.pop
    const seconds = pouring ? 1.1 + distance*6.7 : opening ? .8 + distance*4.3 : .52 + 1.28*distance
    if (motion.reduced) {
      window.scrollTo(0,target*max)
      return
    }
    flight.current = gsap.to(state, {
      p: target, duration:seconds, ease:pouring || opening ? 'sine.inOut' : 'power2.inOut',
      onUpdate: () => { window.scrollTo(0,state.p*max) },
      onComplete: () => { flight.current = null },
    })
  },[motion,cancel])
  return { phase, go, cancel, percent }
}
