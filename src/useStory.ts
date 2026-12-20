import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { fillAt, marks, type Motion } from './scene/motion'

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

// 5.5% per 60 Hz frame. The shorter input filter rounds the onset of each notch.
const followRate = -60 * Math.log1p(-.055)

function desktopScroll(motion: Motion, update: () => void) {
  let target = motion.progress
  let input = target
  let moving = false
  function tick(_: number, ms: number) {
    // A stalled render should not consume several wheel frames at once.
    const dt = Math.min(ms, 22) / 1000
    input += (target - input) * -Math.expm1(-dt / .055)
    motion.progress += (input - motion.progress) * -Math.expm1(-dt * followRate)
    if (Math.max(Math.abs(input-target), Math.abs(motion.progress-target)) < .00002) {
      motion.progress = input = target
      gsap.ticker.remove(tick)
      moving = false
    }
    update()
  }
  const trigger = ScrollTrigger.create({
    trigger: '#story', start: 'top top', end: 'bottom bottom',
    onUpdate(self) {
      const jump = Math.abs(self.progress - target)
      target = self.progress
      // Smooth incremental wheel steps, but keep large navigation jumps instant.
      if (motion.reduced && jump > .07) {
        input = motion.progress = target
        update()
        return
      }
      if (!moving) {
        moving = true
        gsap.ticker.add(tick)
      }
    },
  })
  motion.progress = target = input = trigger.progress
  update()
  return () => {
    gsap.ticker.remove(tick)
  }
}

export function useStory(motion: Motion) {
  const [override,setOverride] = useState(false)
  const [offerMotion,setOfferMotion] = useState(false)
  const [percent,setPercent] = useState(0)
  const [phase,setPhase] = useState<Phase>('hero')
  const last = useRef<Phase>('hero')
  const flight = useRef<gsap.core.Timeline | null>(null)
  const cancel = useCallback(() => {
    flight.current?.kill()
    flight.current = null
  }, [])

  useLayoutEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    // Scope frame-by-frame style changes to the progress line, not the entire page.
    const bar = document.querySelector<HTMLElement>('.story-progress')!
    const update = () => {
      const current = phaseAt(motion.progress)
      if (current !== last.current) {
        setPhase(current)
        last.current = current
      }
      bar.style.setProperty('--progress',String(motion.progress))
      const fill = Math.round(100*fillAt(motion.progress))
      if (current === 'pour') setPercent(fill)
    }
    const configure = () => {
      motion.reduced = media.matches && !override
      if (motion.reduced) {
        motion.aimX = motion.pointerX = 0
        motion.aimY = motion.pointerY = 0
      }
    }
    const context = gsap.matchMedia()
    context.add({
      reduce: media.media, full: '(prefers-reduced-motion: no-preference)',
      mouse: '(hover: hover) and (pointer: fine)',
    }, ({ conditions }) => {
      configure()
      setOfferMotion(Boolean(conditions?.mouse && motion.reduced))
      if (conditions?.mouse) return desktopScroll(motion, update)
      gsap.fromTo(motion, { progress: 0 }, {
        progress: 1, ease: 'none', onUpdate: update,
        scrollTrigger: {
          trigger: '#story', start: 'top top', end: 'bottom bottom',
          scrub: motion.reduced ? true : 1.5,
        },
      })
    })
    const key = (event: KeyboardEvent) => {
      if (['PageDown','PageUp','Home','End','ArrowUp','ArrowDown',' '].includes(event.key)) cancel()
    }
    const pointer = (event: PointerEvent) => {
      if (motion.reduced || event.pointerType !== 'mouse') return
      motion.aimX = 2*event.clientX/window.innerWidth - 1
      motion.aimY = 2*event.clientY/window.innerHeight - 1
    }
    window.addEventListener('pointermove',pointer)
    window.addEventListener('wheel',cancel,{passive:true})
    window.addEventListener('touchstart',cancel,{passive:true})
    window.addEventListener('keydown',key)
    return () => {
      cancel()
      context.revert()
      window.removeEventListener('pointermove',pointer)
      window.removeEventListener('wheel',cancel)
      window.removeEventListener('touchstart',cancel)
      window.removeEventListener('keydown',key)
    }
  },[motion,cancel,override])

  const go = useCallback((target: number) => {
    cancel()
    const max = document.getElementById('story')!.offsetHeight - window.innerHeight
    const state = {p: window.scrollY/max || 0}
    const distance = Math.abs(target-state.p)
    const pouring = target>=marks.serve && state.p < marks.filled
    const opening = target===marks.open && state.p < marks.pop
    if (motion.reduced) {
      window.scrollTo(0,target*max)
      return
    }
    // Drive the same native scroll and ScrollTrigger for buttons and gestures.
    // Allocate time to the liquid's flight, including the final hanging beads.
    const path = gsap.timeline({
      onUpdate: () => { window.scrollTo(0, state.p*max) },
      onComplete: () => { flight.current = null },
    })
    flight.current = path
    if (pouring) {
      if (state.p < marks.pour) {
        path.to(state, { p: marks.pour, duration: (marks.pour-state.p)*10, ease: 'sine.inOut' })
      }
      const remaining = marks.drained - Math.max(state.p, marks.pour)
      path.to(state, { p: marks.drained, duration: remaining*15, ease: 'none' })
      path.to(state, { p: target, duration: 1.65, ease: 'sine.inOut' })
    } else {
      path.to(state, {
        p: target, duration: opening ? .8 + distance*4.3 : .52 + 1.28*distance,
        ease: opening ? 'sine.inOut' : 'power2.inOut',
      })
    }
  },[motion,cancel])
  return { phase, go, cancel, percent, offerMotion, enableMotion: () => setOverride(true) }
}
