export class AudioManager {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.masterGain = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.ambientGain = null;
    this.footstepTimer = 0;
    this.initialized = false;
  }

  init() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = (this.settings.volume ?? 70) / 100 * 0.45;
    this.masterGain.connect(this.ctx.destination);

    // Subtle city ambient noise loop (filtered brown-ish noise)
    const bufferSize = this.ctx.sampleRate * 2;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.03 * white) / 1.03;
      lastOut = data[i];
      data[i] *= 2.5;
    }
    const noiseSrc = this.ctx.createBufferSource();
    noiseSrc.buffer = noiseBuffer;
    noiseSrc.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;

    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.value = 0.08;

    noiseSrc.connect(filter);
    filter.connect(this.ambientGain);
    this.ambientGain.connect(this.masterGain);
    noiseSrc.start();

    // Vehicle engine oscillator (idle silent until driving)
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 55;

    const engineFilter = this.ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 240;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;

    this.engineOsc.connect(engineFilter);
    engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);
    this.engineOsc.start();

    this.initialized = true;
  }

  applyVolume() {
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        ((this.settings.volume ?? 70) / 100) * 0.45,
        this.ctx.currentTime,
        0.05
      );
    }
  }

  updateVehicleEngine(isDriving, speedKmh) {
    if (!this.initialized || !this.engineGain || !this.engineOsc) return;
    const t = this.ctx.currentTime;
    if (!isDriving) {
      this.engineGain.gain.setTargetAtTime(0, t, 0.08);
      return;
    }
    const absSpeed = Math.abs(speedKmh);
    const targetFreq = 48 + Math.min(absSpeed, 110) * 1.15;
    const targetGain = 0.07 + Math.min(absSpeed / 100, 1) * 0.08;
    this.engineOsc.frequency.setTargetAtTime(targetFreq, t, 0.06);
    this.engineGain.gain.setTargetAtTime(targetGain, t, 0.06);
  }

  updateFootsteps(dt, isMovingOnFoot, isRunning) {
    if (!this.initialized || !isMovingOnFoot) {
      this.footstepTimer = 0.1;
      return;
    }
    this.footstepTimer -= dt;
    if (this.footstepTimer <= 0) {
      this.footstepTimer = isRunning ? 0.27 : 0.42;
      this.playTone(110 + Math.random() * 25, 0.045, 'triangle', 0.05);
    }
  }

  playTone(freq, duration = 0.12, type = 'sine', vol = 0.14) {
    if (!this.initialized) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + duration);
  }

  playClick() {
    this.init();
    this.playTone(620, 0.06, 'sine', 0.12);
  }

  playHorn() {
    this.init();
    if (!this.initialized) return;
    this.playTone(390, 0.22, 'sawtooth', 0.14);
    this.playTone(495, 0.22, 'sawtooth', 0.11);
  }

  playJump() {
    this.init();
    if (!this.initialized) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, t);
    osc.frequency.exponentialRampToValueAtTime(380, t + 0.14);
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.16);
  }

  playCollision(intensity = 1) {
    if (!this.initialized) return;
    this.playTone(95, 0.18, 'square', Math.min(0.2, 0.06 * intensity));
  }

  playMissionSuccess() {
    this.init();
    if (!this.initialized) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, 0.22, 'triangle', 0.16), idx * 95);
    });
  }

  playCheer() {
    this.init();
    if (!this.initialized) return;
    [440, 554, 659].forEach((f, i) => {
      setTimeout(() => this.playTone(f, 0.25, 'sine', 0.1), i * 60);
    });
  }
}
