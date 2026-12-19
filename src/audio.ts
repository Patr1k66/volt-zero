// Render the short foley buffers once, at the device's sample rate. The same
// resonator models a ringing tab (fixed pitch) or a bubble (rising pitch).
function resonance(
  clip: AudioBuffer, start: number, hz: number, level: number, decay: number, rise = 0,
) {
  const data = clip.getChannelData(0)
  const rate = clip.sampleRate
  const begin = Math.floor(start * rate)
  const end = Math.min(data.length, begin + 6 * decay * rate)
  const damping = Math.exp(-1 / (decay * rate))
  const step = 2 * Math.PI * hz / rate
  let phase = 0
  for (let i = begin; i < end; i++) {
    data[i] += level * Math.sin(phase)
    phase += step * (1 + rise * (i - begin) / rate)
    level *= damping
  }
}

function opening(context: AudioContext) {
  const rate = context.sampleRate
  const clip = context.createBuffer(1, Math.ceil(rate * 1.55), rate)
  const data = clip.getChannelData(0)
  let low = 0
  let high = 0
  for (let i = 0; i < data.length; i++) {
    const t = i / rate
    const w = Math.random() * 2 - 1
    low += 0.23 * (w - low)
    high += 0.68 * (w - high)
    const age = Math.max(0, t - 0.036)
    const hiss = Math.min(1, 150 * age) * (0.53 * Math.exp(-9 * age) + 0.18 * Math.exp(-2.8 * age))
    data[i] = (high - low) * hiss + w * 0.24 * Math.exp(-290 * t)
  }
  // Lift, seal fracture, then a short metallic rebound.
  resonance(clip, 0, 3180, 0.27, 0.011)
  resonance(clip, 0, 5590, 0.18, 0.007)
  resonance(clip, 0.032, 640, 0.32, 0.024)
  resonance(clip, 0.035, 2030, 0.27, 0.016)
  resonance(clip, 0.036, 4650, 0.14, 0.032)
  resonance(clip, 0.171, 2700, 0.13, 0.024)
  resonance(clip, 0.172, 3870, 0.1, 0.017)
  for (let i = 0; i < 76; i++) {
    const t = 0.05 + Math.random() ** 2 * 1.34
    resonance(clip, t, 1550 + Math.random() * 5800, 0.04 * (1 - 0.67 * t), 0.003, 45)
  }
  return clip
}

function pouring(context: AudioContext) {
  const rate = context.sampleRate
  const clip = context.createBuffer(1, 3 * rate, rate)
  const data = clip.getChannelData(0)
  let low = 0
  let mid = 0
  for (let i = 0; i < data.length; i++) {
    const w = Math.random() * 2 - 1
    low += 0.046 * (w - low)
    mid += 0.26 * (w - mid)
    const fade = Math.min(1, i / 128, (data.length - i) / 128)
    data[i] = (0.21 * (mid - low) + w * 0.025) * fade
  }
  for (let i = 0; i < 440; i++) {
    const size = Math.random()
    resonance(clip, Math.random() * 2.98, 290 + 2600 * size ** 2,
      0.068 - 0.043 * size, 0.014 - 0.01 * size, 13 + 19 * size)
  }
  return clip
}

type Voice = { source: AudioBufferSourceNode; gain: GainNode }

function play(ctx: AudioContext, buffer: AudioBuffer, loop: boolean): Voice {
  const source = ctx.createBufferSource()
  const gain = ctx.createGain()
  source.buffer = buffer
  source.loop = loop
  gain.gain.value = loop ? 0 : 0.77
  source.connect(gain).connect(ctx.destination)
  source.start()
  return { source, gain }
}

function release(voice: Voice | undefined) {
  if (!voice) return
  const now = voice.source.context.currentTime
  voice.gain.gain.setTargetAtTime(0, now, 0.009)
  voice.source.stop(now + 0.06)
}

export class SodaAudio {
  private ctx?: AudioContext
  private click?: AudioBuffer
  private liquid?: AudioBuffer
  private tab?: Voice
  private stream?: Voice
  private enabled = false
  private intensity = 0

  // requestAnimationFrame pauses in a background tab, but Web Audio doesn't.
  private onVisibilityChange = () => {
    if (document.hidden) this.silence()
  }

  enable() {
    if (typeof AudioContext === 'undefined') return false
    try {
      const ctx = this.ctx ??= new AudioContext()
      if (ctx.state !== 'running') void ctx.resume().catch(() => this.mute())
      this.click ??= opening(ctx)
      this.liquid ??= pouring(ctx)
      document.addEventListener('visibilitychange', this.onVisibilityChange)
      this.enabled = true
      return true
    } catch {
      return false
    }
  }

  open() {
    if (!this.enabled || !this.ctx || !this.click || document.hidden) return
    release(this.tab)
    this.tab = play(this.ctx, this.click, false)
  }

  pour(intensity: number) {
    if (!this.enabled || !this.ctx || !this.liquid) return
    if (intensity <= 0.001 || document.hidden) {
      release(this.stream)
      this.stream = undefined
      this.intensity = 0
      return
    }
    if (this.stream && Math.abs(intensity - this.intensity) < 0.005) return
    this.stream ??= play(this.ctx, this.liquid, true)
    this.intensity = intensity
    const now = this.ctx.currentTime
    this.stream.gain.gain.setTargetAtTime(0.82 * intensity, now, 0.038)
    this.stream.source.playbackRate.setTargetAtTime(0.84 + 0.22 * intensity, now, 0.09)
  }

  private silence() {
    this.pour(0)
    release(this.tab)
    this.tab = undefined
  }

  mute() {
    if (!this.enabled) return
    document.removeEventListener('visibilitychange', this.onVisibilityChange)
    this.silence()
    this.enabled = false
  }

  dispose() {
    this.mute()
    void this.ctx?.close().catch(() => {})
    this.ctx = undefined
    this.click = undefined
    this.liquid = undefined
  }
}
