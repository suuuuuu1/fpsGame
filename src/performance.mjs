// These targets control resolution only. The browser schedules every frame.
export const presets = {
  fast:     {label:'速度優先', target:144, width:1600, height:900, minScale:.6},
  balanced: {label:'標準', target:60, width:1920, height:1080, minScale:.7},
  high:     {label:'高画質', target:0, width:2560, height:1440, minScale:1}
}

export function pixelRatio(width, height, dpr, preset, scale) {
  const limit = Math.min(preset.width / Math.max(width,height), preset.height / Math.min(width,height))
  return Math.min(dpr, 1.5, limit) * scale
}

export class FrameMeter {
  constructor() {
    this.cadence = 0
    this.reset()
  }
  reset() {
    this.previous = null
    this.frames = this.ms = this.slow = this.smooth = 0
    this.shortest = Infinity
  }
  // Use unscaled animation timestamps. Physics clamps large deltas separately.
  sample(now, paused) {
    if (this.previous === null) {
      this.previous = now
      return 0
    }
    const dt = now - this.previous
    if (dt <= 0) return 0
    this.previous = now
    this.shortest = Math.min(this.shortest, dt)
    this.frames++
    this.ms += dt
    if (this.ms < 600) return 0
    const fps = 1000 * this.frames / this.ms
    // While paused the scene is static. A steady common refresh rate in play
    // is also a good indication of browser pacing on lower refresh displays.
    const steady = this.shortest * fps > 970
    const common = [50,60,75,90,100,120].some(rate => Math.abs(fps-rate)<1)
    if (paused || (steady && common && !this.cadence)) this.cadence = Math.round(fps)
    else if (this.cadence && fps > this.cadence + 2) this.cadence = 0
    this.frames = this.ms = 0
    this.shortest = Infinity
    // Zero means no measurement yet. Keep long frames in the feedback loop.
    return fps < 1 ? Number(fps.toPrecision(1)) : Math.round(fps)
  }
  adjust(fps, preset, scale) {
    if (!preset.target) return 1
    const goal = Math.min(preset.target, this.cadence || Infinity)
    this.slow = fps < goal * .93 ? this.slow + 1 : 0
    this.smooth = fps >= goal * .985 ? this.smooth + 1 : 0
    // Reduce quickly under sustained load, restore detail more gradually.
    if (this.slow >= 2) {
      this.slow = 0
      return Math.max(preset.minScale, Math.round(scale * 100 - 10) / 100)
    }
    if (this.smooth >= 8) {
      this.smooth = 0
      return Math.min(1, Math.round(scale * 100 + 5) / 100)
    }
    return scale
  }
}
