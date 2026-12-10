import { computeAudioGains } from '../game/customInstructions';
import type { BiomeId } from '../game/types';

export interface AmbientAudioParams {
  biome: BiomeId;
  isNight: boolean;
  nearFire: boolean;
  radLevel: number; // 0..100
  radExposure: number; // instantaneous rad/s
  isPlaying: boolean;
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private windSource: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;

  private fireSource: AudioBufferSourceNode | null = null;
  private fireFilter: BiquadFilterNode | null = null;
  private fireGain: GainNode | null = null;

  private muted = false;
  private volumes = { masterVolume: 0.85, sfxVolume: 0.9, ambientVolume: 0.65 };
  private geigerTimer = 0;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctx) {
        this.ctx = new Ctx();
        this.initAudioGraph(this.ctx);
      }
    }
    if (!this.ctx) return null;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private initAudioGraph(ctx: AudioContext) {
    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -14;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 6;
    this.compressor.attack.value = 0.003;
    this.compressor.release.value = 0.2;

    this.masterGain = ctx.createGain();
    this.sfxGain = ctx.createGain();
    this.ambientGain = ctx.createGain();

    this.sfxGain.connect(this.compressor);
    this.ambientGain.connect(this.compressor);
    this.compressor.connect(this.masterGain);
    this.masterGain.connect(ctx.destination);

    // 2-second cached pink-ish noise buffer for gunshots, impacts, footsteps, and wind
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.4));
    }
    this.noiseBuffer = buf;

    // Continuous Ambient Wind Bed
    this.windSource = ctx.createBufferSource();
    this.windSource.buffer = this.noiseBuffer;
    this.windSource.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 340;
    this.windFilter.Q.value = 0.9;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    this.windSource.connect(this.windFilter).connect(this.windGain).connect(this.ambientGain);
    this.windSource.start();

    // Continuous Campfire / Hearth Bed
    this.fireSource = ctx.createBufferSource();
    this.fireSource.buffer = this.noiseBuffer;
    this.fireSource.loop = true;
    this.fireFilter = ctx.createBiquadFilter();
    this.fireFilter.type = 'highpass';
    this.fireFilter.frequency.value = 950;
    this.fireGain = ctx.createGain();
    this.fireGain.gain.value = 0;
    this.fireSource.connect(this.fireFilter).connect(this.fireGain).connect(this.ambientGain);
    this.fireSource.start();

    this.applyGains();
  }

  public unlock() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  public setMuted(m: boolean) {
    this.muted = m;
    this.applyGains();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setVolumes(v: { masterVolume?: number; sfxVolume?: number; ambientVolume?: number }) {
    this.volumes = {
      masterVolume: v.masterVolume ?? this.volumes.masterVolume,
      sfxVolume: v.sfxVolume ?? this.volumes.sfxVolume,
      ambientVolume: v.ambientVolume ?? this.volumes.ambientVolume,
    };
    this.applyGains();
  }

  private applyGains() {
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.ambientGain) return;
    const gains = computeAudioGains(this.volumes, this.muted);
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(gains.masterGain, now, 0.04);
    this.sfxGain.gain.setTargetAtTime(gains.sfxGain, now, 0.04);
    this.ambientGain.gain.setTargetAtTime(gains.ambientGain, now, 0.06);
  }

  private pitchJitter(base: number, spread = 0.08): number {
    return base * (1 + (Math.random() * 2 - 1) * spread);
  }

  public updateAmbient(dt: number, params: AmbientAudioParams) {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    if (!this.windGain || !this.windFilter || !this.fireGain) return;

    const now = this.ctx.currentTime;
    if (!params.isPlaying) {
      this.windGain.gain.setTargetAtTime(0.025, now, 0.25);
      this.windFilter.frequency.setTargetAtTime(260, now, 0.25);
      this.fireGain.gain.setTargetAtTime(0, now, 0.2);
      return;
    }

    let targetWindGain = 0.055;
    let targetWindFreq = 320;
    if (params.biome === 'snow') {
      targetWindGain = 0.14;
      targetWindFreq = 580;
    } else if (params.biome === 'desert') {
      targetWindGain = 0.095;
      targetWindFreq = 460;
    } else if (params.biome === 'forest') {
      targetWindGain = 0.065;
      targetWindFreq = 280;
    } else {
      targetWindGain = 0.048;
      targetWindFreq = 240;
    }
    if (params.isNight) {
      targetWindGain *= 1.15;
    }

    this.windGain.gain.setTargetAtTime(targetWindGain, now, 0.35);
    this.windFilter.frequency.setTargetAtTime(targetWindFreq, now, 0.35);
    this.fireGain.gain.setTargetAtTime(params.nearFire ? 0.085 : 0, now, 0.2);

    const activeRad = Math.max(params.radExposure, params.radLevel * 0.3);
    if (activeRad > 1.5) {
      this.geigerTimer -= dt;
      if (this.geigerTimer <= 0) {
        this.playGeigerTick(Math.min(1, activeRad / 26));
        const rate = Math.max(0.045, 0.38 - Math.min(0.32, activeRad * 0.012));
        this.geigerTimer = rate * (0.4 + Math.random() * 1.2);
      }
    }
  }

  public playGeigerTick(intensity = 0.6) {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(this.pitchJitter(2400, 0.25), now);
    gain.gain.setValueAtTime(0.05 + intensity * 0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.014);
    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.016);
  }

  public playChop() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(this.pitchJitter(165), now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.11);
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.13);

    if (this.noiseBuffer) {
      const chip = ctx.createBufferSource();
      chip.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1100;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.14, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      chip.connect(filter).connect(nGain).connect(this.sfxGain);
      chip.start(now, Math.random(), 0.07);
    }
  }

  public playMine() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(this.pitchJitter(920), now);
    osc.frequency.exponentialRampToValueAtTime(380, now + 0.16);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.19);

    const overtone = ctx.createOscillator();
    const oGain = ctx.createGain();
    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(this.pitchJitter(1840), now);
    oGain.gain.setValueAtTime(0.09, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    overtone.connect(oGain).connect(this.sfxGain);
    overtone.start(now);
    overtone.stop(now + 0.11);
  }

  public playShootBow() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(this.pitchJitter(240), now);
    osc.frequency.exponentialRampToValueAtTime(92, now + 0.13);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playShootRifle(distant = false) {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    // 1. Sub-bass punch
    const punch = ctx.createOscillator();
    const pGain = ctx.createGain();
    punch.type = 'triangle';
    punch.frequency.setValueAtTime(this.pitchJitter(distant ? 115 : 155, 0.06), now);
    punch.frequency.exponentialRampToValueAtTime(38, now + 0.09);
    pGain.gain.setValueAtTime(distant ? 0.18 : 0.42, now);
    pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    punch.connect(pGain).connect(this.sfxGain);
    punch.start(now);
    punch.stop(now + 0.11);

    // 2. Supersonic crack + tail
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(distant ? 1100 : 2800, now);
      filter.frequency.exponentialRampToValueAtTime(380, now + 0.18);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(distant ? 0.16 : 0.36, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      noise.connect(filter).connect(nGain).connect(this.sfxGain);
      noise.start(now, Math.random() * 0.5, 0.2);
    }

    // 3. Mechanical AK-47 bolt clack
    if (!distant) {
      const bolt = ctx.createOscillator();
      const bGain = ctx.createGain();
      bolt.type = 'square';
      bolt.frequency.setValueAtTime(this.pitchJitter(1750, 0.08), now + 0.045);
      bGain.gain.setValueAtTime(0.06, now + 0.045);
      bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      bolt.connect(bGain).connect(this.sfxGain);
      bolt.start(now + 0.045);
      bolt.stop(now + 0.08);
    }
  }

  public playCrateOpen() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    [320, 480, 640].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.045);
      gain.gain.setValueAtTime(0.16, now + i * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.14);
      osc.connect(gain).connect(this.sfxGain!);
      osc.start(now + i * 0.045);
      osc.stop(now + i * 0.045 + 0.15);
    });
  }

  public playSyringeHeal() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    if (this.noiseBuffer) {
      const hiss = ctx.createBufferSource();
      hiss.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 2200;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      hiss.connect(filter).connect(gain).connect(this.sfxGain);
      hiss.start(now, 0, 0.17);
    }
    const chime = ctx.createOscillator();
    const cGain = ctx.createGain();
    chime.type = 'sine';
    chime.frequency.setValueAtTime(520, now + 0.06);
    chime.frequency.exponentialRampToValueAtTime(780, now + 0.22);
    cGain.gain.setValueAtTime(0.14, now + 0.06);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    chime.connect(cGain).connect(this.sfxGain);
    chime.start(now + 0.06);
    chime.stop(now + 0.25);
  }

  public playJump() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.08);
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playLand() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(95, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.1);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playUiClick() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(760, now);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  public playHitmarker() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(this.pitchJitter(1220, 0.04), now);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  public playHurt() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.19);
    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  public playBuildPlace() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.exponentialRampToValueAtTime(82, now + 0.14);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playBuildUpgrade() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    [420, 630].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.05);
      gain.gain.setValueAtTime(0.18, now + i * 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.05 + 0.14);
      osc.connect(gain).connect(this.sfxGain!);
      osc.start(now + i * 0.05);
      osc.stop(now + i * 0.05 + 0.15);
    });
  }

  public playCraftComplete() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    [392, 523.25, 659.25].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.06);
      gain.gain.setValueAtTime(0.15, now + i * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.18);
      osc.connect(gain).connect(this.sfxGain!);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 0.19);
    });
  }

  public playFootstep(biome: BiomeId = 'city') {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const baseFreq = biome === 'city' ? 105 : biome === 'desert' ? 75 : biome === 'snow' ? 120 : 85;
    osc.frequency.setValueAtTime(this.pitchJitter(baseFreq, 0.12), now);
    osc.frequency.exponentialRampToValueAtTime(40, now + 0.06);
    gain.gain.setValueAtTime(biome === 'city' ? 0.1 : 0.075, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.07);

    // Biome texture crunch (snow / desert sand / forest brush)
    if (this.noiseBuffer && biome !== 'city') {
      const grit = ctx.createBufferSource();
      grit.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = biome === 'snow' ? 2400 : biome === 'desert' ? 1500 : 900;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(biome === 'snow' ? 0.07 : 0.045, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      grit.connect(filter).connect(nGain).connect(this.sfxGain);
      grit.start(now, Math.random(), 0.06);
    }
  }

  public playEnemyTelegraph() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.linearRampToValueAtTime(340, now + 0.25);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public playVoiceSquelch() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1350, now);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  public dispose() {
    try {
      this.windSource?.stop();
      this.fireSource?.stop();
    } catch {
      // ignore if not started
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
