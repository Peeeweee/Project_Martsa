/**
 * Lightweight, zero-dependency Web Audio API Street Parade Drumline Cadence Engine!
 * Synthesizes an authentic marching band / Philippine DLC street beat:
 * - Crisp marching Snare drum (bandpass white-noise buzz + body snap)
 * - Deep Bombo / Bass drum thump on beats 1 & 3 (plus syncopated pickup on 4-and)
 * - Crisp Cymbal crash / hi-hat chick on off-beats
 * Locked to exact Parade BPM (`116 / 120 / 128 BPM`).
 */
const CADENCE_AUDIO_URL = '/audio/parade-cadence-120bpm.m4a';
const CADENCE_BASE_BPM = 120;

class ParadeCadenceEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private timerId: number | null = null;
  private audioEl: HTMLAudioElement | null = null;
  private usingRealAudio = false;
  private step = 0;
  private bpm = 120;
  private playing = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.noiseBuffer && this.ctx) {
      const len = Math.floor(this.ctx.sampleRate * 0.2);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;
    }
    return this.ctx;
  }

  private playBombo(time: number, accent = 1) {
    const ctx = this.ctx;
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, time);
    osc.frequency.exponentialRampToValueAtTime(46, time + 0.14);
    gain.gain.setValueAtTime(0.32 * accent, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(time);
    osc.stop(time + 0.19);
  }

  private playSnare(time: number, accent = 1) {
    const ctx = this.ctx;
    if (!ctx || !this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1850;
    filter.Q.value = 1.1;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.22 * accent, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.095);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(time);
    src.stop(time + 0.1);

    // Snare shell body tone
    const body = ctx.createOscillator();
    const bGain = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(220, time);
    body.frequency.exponentialRampToValueAtTime(140, time + 0.04);
    bGain.gain.setValueAtTime(0.11 * accent, time);
    bGain.gain.exponentialRampToValueAtTime(0.001, time + 0.05);
    body.connect(bGain);
    bGain.connect(ctx.destination);
    body.start(time);
    body.stop(time + 0.055);
  }

  private playCymbal(time: number, accent = 0.7) {
    const ctx = this.ctx;
    if (!ctx || !this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 6500;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.09 * accent, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.065);
    src.connect(hp);
    hp.connect(gain);
    gain.connect(ctx.destination);
    src.start(time);
    src.stop(time + 0.07);
  }

  /** Synthesizes a single crisp Drum Major pealess whistle blast (dual-tone with pea trill) */
  private scheduleWhistleBlast(startTime: number, durationSec: number, pitchShift = 1) {
    const ctx = this.ctx;
    if (!ctx) return;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();

    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(2780 * pitchShift, startTime);
    osc2.frequency.setValueAtTime(3090 * pitchShift, startTime);

    // Classic referee/drum-major pea trill (32 Hz FM flutter)
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(32, startTime);
    lfoGain.gain.setValueAtTime(48, startTime);
    lfo.connect(lfoGain);
    lfoGain.connect(osc1.frequency);
    lfoGain.connect(osc2.frequency);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(0.14, startTime + 0.015);
    gain.gain.setValueAtTime(0.13, startTime + Math.max(0.02, durationSec - 0.025));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);

    osc1.start(startTime);
    osc2.start(startTime);
    lfo.start(startTime);
    osc1.stop(startTime + durationSec + 0.02);
    osc2.stop(startTime + durationSec + 0.02);
    lfo.stop(startTime + durationSec + 0.02);
  }

  /**
   * Plays authentic Drum Major whistle signals:
   * - 'attention': 1 long blast
   * - 'forward-march': 4 crisp short blasts (Tweet-Tweet-Tweet-Tweet!)
   * - 'salute': 1 rising long blast (Eyes Right / Present!)
   * - 'turn': 3 brisk blasts (Column Left / Right!)
   * - 'halt': 2 sharp blasts
   */
  public playWhistle(cue: 'attention' | 'forward-march' | 'salute' | 'turn' | 'halt') {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + 0.02;
    if (cue === 'attention') {
      this.scheduleWhistleBlast(now, 0.55, 1.0);
    } else if (cue === 'forward-march') {
      for (let i = 0; i < 4; i++) {
        this.scheduleWhistleBlast(now + i * 0.16, 0.095, 1.02);
      }
    } else if (cue === 'salute') {
      this.scheduleWhistleBlast(now, 0.22, 0.96);
      this.scheduleWhistleBlast(now + 0.27, 0.42, 1.08);
    } else if (cue === 'turn') {
      for (let i = 0; i < 3; i++) {
        this.scheduleWhistleBlast(now + i * 0.17, 0.11, 1.04);
      }
    } else if (cue === 'halt') {
      this.scheduleWhistleBlast(now, 0.13, 1.0);
      this.scheduleWhistleBlast(now + 0.19, 0.22, 0.95);
    }
  }

  /**
   * Plays a crisp 4-count rehearsal drumstick/woodblock count-off beat (`1 - 2 - 3 - 4!`)
   * with beat 1 accented (plus a brief whistle chirp on beat 1 in Parade Mode).
   */
  public playCountOffBeat(beat: 1 | 2 | 3 | 4, isParade = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + 0.01;

    // Crisp marching drumstick rim-click (high-Q resonant wood click)
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const freq = beat === 1 ? 1320 : 980;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.55, now + 0.045);
    gain.gain.setValueAtTime(beat === 1 ? 0.34 : 0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);

    if (isParade && beat === 1) {
      this.scheduleWhistleBlast(now, 0.08, 1.06);
    }
  }

  /** 16-step (1-bar 4/4) classic marching street cadence pattern */
  private triggerStep() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + 0.01;
    const s = this.step % 16;

    // Bombo on 1, 3, and pickup on 4-& (step 14)
    if (s === 0) this.playBombo(now, 1.15);
    if (s === 8) this.playBombo(now, 1.0);
    if (s === 14) this.playBombo(now, 0.75);

    // Classic marching snare rhythm: 1, 2, 2-e, 3-&, 4, 4-a
    if (s === 0) this.playSnare(now, 0.65);
    if (s === 4) this.playSnare(now, 1.15);
    if (s === 6) this.playSnare(now, 0.55);
    if (s === 10) this.playSnare(now, 0.75);
    if (s === 12) this.playSnare(now, 1.1);
    if (s === 15) this.playSnare(now, 0.6);

    // Cymbal pulse on 1, 2, 3, 4
    if (s % 4 === 0) this.playCymbal(now, s === 0 ? 1.0 : 0.6);

    this.step = (this.step + 1) % 16;
  }

  private ensureAudioEl(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    if (!this.audioEl) {
      const el = new Audio(CADENCE_AUDIO_URL);
      el.loop = true;
      el.preload = 'auto';
      el.volume = 0.85;
      // Preserve real drumline pitch while scaling tempo cleanly to any user BPM!
      const pitchEl = el as HTMLAudioElement & {
        preservesPitch?: boolean;
        webkitPreservesPitch?: boolean;
        mozPreservesPitch?: boolean;
      };
      if ('preservesPitch' in pitchEl) pitchEl.preservesPitch = true;
      if ('webkitPreservesPitch' in pitchEl) pitchEl.webkitPreservesPitch = true;
      if ('mozPreservesPitch' in pitchEl) pitchEl.mozPreservesPitch = true;
      this.audioEl = el;
    }
    return this.audioEl;
  }

  private applyRateToAudio(bpm: number) {
    if (!this.audioEl) return;
    // Clamp playbackRate to safe musical range [0.5x .. 1.65x] (60..198 BPM)
    const rate = Math.max(0.5, Math.min(1.65, bpm / CADENCE_BASE_BPM));
    this.audioEl.playbackRate = rate;
  }

  private startSynthFallback() {
    this.usingRealAudio = false;
    this.ensureContext();
    this.step = 0;
    this.triggerStep();
    const sixteenthMs = (60 / this.bpm / 4) * 1000;
    this.timerId = window.setInterval(() => this.triggerStep(), sixteenthMs);
  }

  public start(bpm: number) {
    this.bpm = Math.max(60, Math.min(200, bpm || 120));
    if (this.playing) {
      this.setBpm(this.bpm);
      return;
    }
    this.playing = true;

    const el = this.ensureAudioEl();
    if (el) {
      this.applyRateToAudio(this.bpm);
      this.usingRealAudio = true;
      el.play().catch(() => {
        // Only fall back to synth if the real audio file could not be played
        if (this.playing && this.timerId === null) {
          this.startSynthFallback();
        }
      });
      return;
    }

    this.startSynthFallback();
  }

  public setBpm(bpm: number) {
    const next = Math.max(60, Math.min(200, bpm || 120));
    if (next === this.bpm) return;
    this.bpm = next;
    if (this.usingRealAudio && this.audioEl) {
      this.applyRateToAudio(next);
    }
    if (this.playing && this.timerId !== null) {
      window.clearInterval(this.timerId);
      const sixteenthMs = (60 / this.bpm / 4) * 1000;
      this.timerId = window.setInterval(() => this.triggerStep(), sixteenthMs);
    }
  }

  public stop() {
    this.playing = false;
    this.usingRealAudio = false;
    if (this.audioEl) {
      try {
        this.audioEl.pause();
        this.audioEl.currentTime = 0;
      } catch {
        // ignore
      }
    }
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  public isPlaying() {
    return this.playing;
  }
}

export const paradeCadence = new ParadeCadenceEngine();
