// Procedural Web Audio synthesizer — zero external audio files required
export class AudioEngine {
  constructor() {
    this.ctx = null
    this.master = null
    this.windGain = null
    this.muted = false
    this.volume = 0.65
    this.unlocked = false
  }

  unlock() {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {})
      return
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return
    try {
      this.ctx = new AudioCtx()
      this.master = this.ctx.createGain()
      this.master.gain.value = this.muted ? 0 : this.volume
      this.master.connect(this.ctx.destination)
      this._startWindBed()
      this.unlocked = true
    } catch {
      // Ignore audio failures gracefully
    }
  }

  _startWindBed() {
    if (!this.ctx || !this.master) return
    const length = this.ctx.sampleRate * 2
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate)
    const data = buffer.getChannelData(0)
    let last = 0
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1
      data[i] = (last + 0.02 * white) / 1.02
      last = data[i]
      data[i] *= 3.0
    }
    const src = this.ctx.createBufferSource()
    src.buffer = buffer
    src.loop = true

    const filter = this.ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = 340
    filter.Q.value = 0.65

    this.windGain = this.ctx.createGain()
    this.windGain.gain.value = 0.055

    src.connect(filter)
    filter.connect(this.windGain)
    this.windGain.connect(this.master)
    src.start()
  }

  setMuted(muted) {
    this.muted = Boolean(muted)
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.04)
    }
  }

  setVolume(vol) {
    this.volume = Math.max(0, Math.min(1, vol))
    if (this.master && this.ctx && !this.muted) {
      this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.04)
    }
  }

  _tone({ freq, endFreq, type = 'sine', duration = 0.15, gain = 0.14, delay = 0 }) {
    if (!this.ctx || !this.master || this.muted) return
    const now = this.ctx.currentTime + delay
    const osc = this.ctx.createOscillator()
    const g = this.ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, now)
    if (endFreq !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration)
    g.gain.setValueAtTime(0.0001, now)
    g.gain.linearRampToValueAtTime(gain, now + 0.015)
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    osc.connect(g)
    g.connect(this.master)
    osc.start(now)
    osc.stop(now + duration + 0.02)
  }

  playStep(sprint = false) {
    this._tone({
      freq: sprint ? 140 : 105,
      endFreq: 55,
      type: 'triangle',
      duration: 0.06,
      gain: sprint ? 0.055 : 0.035,
    })
  }

  playJump() {
    this._tone({ freq: 180, endFreq: 390, type: 'sine', duration: 0.14, gain: 0.09 })
  }

  playLand() {
    this._tone({ freq: 110, endFreq: 42, type: 'triangle', duration: 0.11, gain: 0.1 })
  }

  playCrystal(combo = 0) {
    const base = 523.25 * Math.pow(1.06, Math.min(combo, 10))
    this._tone({ freq: base, endFreq: base * 1.5, type: 'triangle', duration: 0.24, gain: 0.16 })
    this._tone({ freq: base * 1.5, endFreq: base * 2, type: 'sine', duration: 0.28, gain: 0.12, delay: 0.06 })
  }

  playPulse() {
    this._tone({ freq: 420, endFreq: 95, type: 'sawtooth', duration: 0.22, gain: 0.12 })
    this._tone({ freq: 880, endFreq: 220, type: 'sine', duration: 0.18, gain: 0.08 })
  }

  playEnemyHit() {
    this._tone({ freq: 240, endFreq: 90, type: 'square', duration: 0.14, gain: 0.12 })
  }

  playEnemyDefeat() {
    this._tone({ freq: 300, endFreq: 60, type: 'sawtooth', duration: 0.3, gain: 0.14 })
    this._tone({ freq: 520, endFreq: 1040, type: 'triangle', duration: 0.25, gain: 0.09, delay: 0.08 })
  }

  playPlayerHurt() {
    this._tone({ freq: 170, endFreq: 70, type: 'sawtooth', duration: 0.25, gain: 0.16 })
  }

  playBeaconIgnite() {
    const notes = [261.63, 329.63, 392.0, 523.25, 659.25]
    notes.forEach((n, idx) => {
      this._tone({ freq: n, type: 'triangle', duration: 0.55, gain: 0.14, delay: idx * 0.09 })
    })
  }

  playVictory() {
    const notes = [392.0, 493.88, 587.33, 783.99, 987.77]
    notes.forEach((n, idx) => {
      this._tone({ freq: n, type: 'triangle', duration: 0.85, gain: 0.16, delay: idx * 0.11 })
    })
  }
}
