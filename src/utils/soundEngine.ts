// Procedural Web Audio API engine for ominous dark-fantasy ambience & tactile UI/effect SFX.

const STORAGE_AUDIO_MUTED_KEY = 'spiritual-levels-audio-muted-v1';

export type SharedAuraSoundType = 'seeing-the-aura' | 'sealed-shell';

interface AudioNodes {
  ctx: AudioContext;
  masterGain: GainNode;
  ambienceGain: GainNode;
  ambienceBus: BiquadFilterNode;
  sfxGain: GainNode;
  reverbSend: GainNode;
  stopAmbience: () => void;
}

interface AmbienceBar {
  bass: number;
  pad: number[];
  motif: Array<[number, number]>;
}

// 16-second seamless D Aeolian dark-fantasy sanctuary progression (4 bars x 4s)
const AMBIENCE_BAR_DURATION = 4.0;
const AMBIENCE_PROGRESSION: AmbienceBar[] = [
  {
    // Dm9
    bass: 73.42, // D2
    pad: [146.83, 220.0, 261.63, 329.63], // D3, A3, C4, E4
    motif: [
      [0.45, 440.0], // A4
      [1.75, 329.63], // E4
      [3.0, 293.66], // D4
    ],
  },
  {
    // Bbmaj7
    bass: 58.27, // Bb1
    pad: [116.54, 174.61, 220.0, 293.66], // Bb2, F3, A3, D4
    motif: [
      [0.5, 349.23], // F4
      [1.85, 293.66], // D4
      [3.05, 220.0], // A3
    ],
  },
  {
    // Gm9
    bass: 98.0, // G2
    pad: [146.83, 174.61, 220.0, 293.66], // D3, F3, A3, D4
    motif: [
      [0.45, 392.0], // G4
      [1.8, 349.23], // F4
      [3.0, 293.66], // D4
    ],
  },
  {
    // Am7
    bass: 55.0, // A1
    pad: [110.0, 164.81, 220.0, 261.63], // A2, E3, A3, C4
    motif: [
      [0.5, 329.63], // E4
      [1.85, 261.63], // C4
      [3.05, 220.0], // A3
    ],
  },
];

class OminousSoundEngine {
  private nodes: AudioNodes | null = null;
  private muted: boolean;
  private unlocked = false;
  private lastHoverAt = 0;
  private loopTimer: number | null = null;
  private nextBarTime = 0;
  private barIndex = 0;
  private listeners = new Set<() => void>();

  constructor() {
    this.muted = this.readStoredMuted();
  }

  private readStoredMuted(): boolean {
    try {
      return localStorage.getItem(STORAGE_AUDIO_MUTED_KEY) === 'true';
    } catch {
      return false;
    }
  }

  private writeStoredMuted(muted: boolean) {
    try {
      localStorage.setItem(STORAGE_AUDIO_MUTED_KEY, String(muted));
    } catch {
      // Ignore storage errors
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public isRunning(): boolean {
    return Boolean(this.nodes && this.nodes.ctx.state === 'running' && !this.muted);
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitChange() {
    for (const listener of this.listeners) {
      listener();
    }
  }

  private ensureContext(): AudioNodes | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (this.nodes) {
      return this.nodes;
    }

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    // Gentle soft-knee compressor to keep peaks velvety
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-14, now);
    compressor.knee.setValueAtTime(24, now);
    compressor.ratio.setValueAtTime(2.5, now);
    compressor.attack.setValueAtTime(0.02, now);
    compressor.release.setValueAtTime(0.3, now);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.85, now);

    // Comfortable, non-intrusive ambience bed level (controlled independently by music mute toggle)
    const ambienceGain = ctx.createGain();
    ambienceGain.gain.setValueAtTime(this.muted ? 0 : 0.16, now);

    const sfxGain = ctx.createGain();
    sfxGain.gain.setValueAtTime(0.58, now);

    // Warm dark-hall delay-reverb network
    const reverbSend = ctx.createGain();
    reverbSend.gain.setValueAtTime(0.38, now);

    const delayL = ctx.createDelay(1.5);
    delayL.delayTime.setValueAtTime(0.41, now);
    const delayR = ctx.createDelay(1.5);
    delayR.delayTime.setValueAtTime(0.61, now);

    const fbL = ctx.createGain();
    fbL.gain.setValueAtTime(0.34, now);
    const fbR = ctx.createGain();
    fbR.gain.setValueAtTime(0.3, now);

    const wetFilter = ctx.createBiquadFilter();
    wetFilter.type = 'lowpass';
    wetFilter.frequency.setValueAtTime(980, now);

    const wetGain = ctx.createGain();
    wetGain.gain.setValueAtTime(0.32, now);

    reverbSend.connect(delayL);
    reverbSend.connect(delayR);
    delayL.connect(fbL);
    fbL.connect(delayR);
    delayR.connect(fbR);
    fbR.connect(delayL);
    delayL.connect(wetFilter);
    delayR.connect(wetFilter);
    wetFilter.connect(wetGain);
    wetGain.connect(compressor);

    ambienceGain.connect(compressor);
    sfxGain.connect(compressor);
    compressor.connect(masterGain);
    masterGain.connect(ctx.destination);

    // Warm low-pass bus for the ambient musical song (no harsh highs)
    const ambienceBus = ctx.createBiquadFilter();
    ambienceBus.type = 'lowpass';
    ambienceBus.frequency.setValueAtTime(860, now);
    ambienceBus.Q.setValueAtTime(0.65, now);

    const ambienceReverbSend = ctx.createGain();
    ambienceReverbSend.gain.setValueAtTime(2.0, now);

    ambienceBus.connect(ambienceGain);
    ambienceGain.connect(ambienceReverbSend);
    ambienceReverbSend.connect(delayL);
    ambienceReverbSend.connect(delayR);

    // Soft, clean D1 sub-anchor (pure sine, zero buzz)
    const subOsc = ctx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(36.71, now);
    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.055, now);
    subOsc.connect(subGain);
    subGain.connect(ambienceBus);
    subOsc.start(now);

    const stopAmbience = () => {
      try {
        subOsc.stop();
      } catch {
        // Ignore already-stopped nodes
      }
    };

    this.nodes = {
      ctx,
      masterGain,
      ambienceGain,
      ambienceBus,
      sfxGain,
      reverbSend,
      stopAmbience,
    };

    this.nextBarTime = now + 0.08;
    this.startAmbienceLoop();
    return this.nodes;
  }

  private startAmbienceLoop() {
    if (typeof window === 'undefined') return;
    if (this.loopTimer !== null) {
      window.clearInterval(this.loopTimer);
    }

    const tick = () => {
      if (!this.nodes || this.muted || this.nodes.ctx.state !== 'running') return;
      const { ctx } = this.nodes;

      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        this.nextBarTime = ctx.currentTime + 0.15;
        return;
      }

      // Prevent catch-up bursts if browser throttled timers
      if (this.nextBarTime < ctx.currentTime - 0.5) {
        this.nextBarTime = ctx.currentTime + 0.06;
      }

      // Schedule up to 1.2s ahead so chords overlap seamlessly without gaps
      while (this.nextBarTime < ctx.currentTime + 1.2) {
        const bar = AMBIENCE_PROGRESSION[this.barIndex % AMBIENCE_PROGRESSION.length];
        this.scheduleAmbienceBar(this.nextBarTime, bar);
        this.nextBarTime += AMBIENCE_BAR_DURATION;
        this.barIndex = (this.barIndex + 1) % AMBIENCE_PROGRESSION.length;
      }
    };

    tick();
    this.loopTimer = window.setInterval(tick, 250);
  }

  private scheduleAmbienceBar(startTime: number, bar: AmbienceBar) {
    if (!this.nodes) return;
    const { ctx, ambienceBus } = this.nodes;

    // 1) Warm bass foundation (pure sine)
    const bassOsc = ctx.createOscillator();
    bassOsc.type = 'sine';
    bassOsc.frequency.setValueAtTime(bar.bass, startTime);

    const bassEnv = ctx.createGain();
    bassEnv.gain.setValueAtTime(0.0001, startTime);
    bassEnv.gain.linearRampToValueAtTime(0.11, startTime + 1.1);
    bassEnv.gain.linearRampToValueAtTime(0.08, startTime + AMBIENCE_BAR_DURATION - 0.4);
    bassEnv.gain.exponentialRampToValueAtTime(0.0001, startTime + AMBIENCE_BAR_DURATION + 1.0);

    bassOsc.connect(bassEnv);
    bassEnv.connect(ambienceBus);
    bassOsc.start(startTime);
    bassOsc.stop(startTime + AMBIENCE_BAR_DURATION + 1.1);

    // 2) Lush overlapping sine-chorus pad voices
    for (const freq of bar.pad) {
      [-2.5, 2.5].forEach((detuneCents) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, startTime);
        osc.detune.setValueAtTime(detuneCents, startTime);

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, startTime);
        env.gain.linearRampToValueAtTime(0.032, startTime + 1.35);
        env.gain.linearRampToValueAtTime(0.024, startTime + AMBIENCE_BAR_DURATION - 0.35);
        env.gain.exponentialRampToValueAtTime(0.0001, startTime + AMBIENCE_BAR_DURATION + 1.15);

        osc.connect(env);
        env.connect(ambienceBus);
        osc.start(startTime);
        osc.stop(startTime + AMBIENCE_BAR_DURATION + 1.25);
      });
    }

    // 3) Gentle soft-plucked sanctuary harp/bell motif
    for (const [offsetSec, noteFreq] of bar.motif) {
      const noteTime = startTime + offsetSec;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(noteFreq, noteTime);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, noteTime);
      env.gain.linearRampToValueAtTime(0.048, noteTime + 0.09);
      env.gain.exponentialRampToValueAtTime(0.0001, noteTime + 2.5);

      osc.connect(env);
      env.connect(ambienceBus);
      osc.start(noteTime);
      osc.stop(noteTime + 2.6);
    }
  }

  public async unlock(): Promise<void> {
    const nodes = this.ensureContext();
    if (!nodes) return;

    if (nodes.ctx.state === 'suspended') {
      try {
        await nodes.ctx.resume();
      } catch {
        return;
      }
    }

    if (!this.unlocked) {
      this.unlocked = true;
      this.nextBarTime = nodes.ctx.currentTime + 0.06;
      const now = nodes.ctx.currentTime;
      nodes.ambienceGain.gain.cancelScheduledValues(now);
      if (!this.muted) {
        nodes.ambienceGain.gain.setValueAtTime(0.001, now);
        nodes.ambienceGain.gain.linearRampToValueAtTime(0.16, now + 1.2);
      } else {
        nodes.ambienceGain.gain.setValueAtTime(0, now);
      }
    }
    this.emitChange();
  }

  public async toggleMute(): Promise<boolean> {
    const nextMuted = !this.muted;
    this.muted = nextMuted;
    this.writeStoredMuted(nextMuted);

    const nodes = this.ensureContext();
    if (nodes) {
      if (nodes.ctx.state === 'suspended') {
        try {
          await nodes.ctx.resume();
        } catch {
          // Ignore resume errors
        }
      }
      this.unlocked = true;
      if (!nextMuted) {
        this.nextBarTime = nodes.ctx.currentTime + 0.06;
      }
      const now = nodes.ctx.currentTime;
      nodes.ambienceGain.gain.cancelScheduledValues(now);
      nodes.ambienceGain.gain.setValueAtTime(nodes.ambienceGain.gain.value, now);
      nodes.ambienceGain.gain.linearRampToValueAtTime(nextMuted ? 0 : 0.16, now + 0.25);
    }

    this.emitChange();
    this.playUiClick();
    return nextMuted;
  }

  private withSfx(fn: (nodes: AudioNodes, now: number) => void) {
    const nodes = this.ensureContext();
    if (!nodes) return;
    if (nodes.ctx.state === 'suspended') {
      void nodes.ctx.resume().then(() => {
        fn(nodes, nodes.ctx.currentTime);
      });
      return;
    }
    fn(nodes, nodes.ctx.currentTime);
  }

  // Crisp dark-stone click for standard UI buttons
  public playUiClick() {
    this.withSfx(({ ctx, sfxGain }, now) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.055);

      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

      osc.connect(gain);
      gain.connect(sfxGain);
      osc.start(now);
      osc.stop(now + 0.07);
    });
  }

  // Soft ghostly tick on hovering an unlocked/available node
  public playHoverTick() {
    const t = performance.now();
    if (t - this.lastHoverAt < 75) return;
    this.lastHoverAt = t;

    this.withSfx(({ ctx, sfxGain, reverbSend }, now) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(640, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.045);

      gain.gain.setValueAtTime(0.045, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

      osc.connect(gain);
      gain.connect(sfxGain);
      gain.connect(reverbSend);
      osc.start(now);
      osc.stop(now + 0.06);
    });
  }

  // Switching between classes or The Watcher tab
  public playTabSwitch(isWatcher: boolean) {
    this.withSfx(({ ctx, sfxGain, reverbSend }, now) => {
      const base = isWatcher ? 146.83 : 220; // D3 for Watcher, A3 for class sigil
      const fifth = base * 1.5;

      [base, fifth].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.03);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.02, now + 0.25);

        gain.gain.setValueAtTime(0.001, now + idx * 0.03);
        gain.gain.linearRampToValueAtTime(idx === 0 ? 0.14 : 0.08, now + idx * 0.03 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

        osc.connect(gain);
        gain.connect(sfxGain);
        gain.connect(reverbSend);
        osc.start(now + idx * 0.03);
        osc.stop(now + 0.35);
      });
    });
  }

  // Unlocking a skill tree perk node
  public playNodeUnlock(level: number, isKeystone = false) {
    this.withSfx(({ ctx, sfxGain, reverbSend }, now) => {
      const roots = [220, 261.63, 293.66, 349.23];
      const root = roots[Math.max(0, Math.min(3, level - 1))];
      const notes = isKeystone ? [root * 0.5, root, root * 1.5, root * 2] : [root, root * 1.5];

      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const delay = idx * 0.045;
        osc.type = idx === 0 && isKeystone ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now + delay);

        gain.gain.setValueAtTime(0.001, now + delay);
        gain.gain.linearRampToValueAtTime(isKeystone ? 0.16 : 0.14, now + delay + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + delay + (isKeystone ? 0.85 : 0.45));

        osc.connect(gain);
        gain.connect(sfxGain);
        gain.connect(reverbSend);
        osc.start(now + delay);
        osc.stop(now + delay + 0.9);
      });
    });
  }

  // Unselecting / sealing back a skill node
  public playNodeLock() {
    this.withSfx(({ ctx, sfxGain, reverbSend }, now) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.18);

      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

      osc.connect(gain);
      gain.connect(sfxGain);
      gain.connect(reverbSend);
      osc.start(now);
      osc.stop(now + 0.22);
    });
  }

  // Cascading chord when clicking Unlock Path
  public playUnlockPath() {
    this.withSfx(({ ctx, sfxGain, reverbSend }, now) => {
      const freqs = [220, 261.63, 329.63, 440];
      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t = now + idx * 0.065;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);

        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.13, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);

        osc.connect(gain);
        gain.connect(sfxGain);
        gain.connect(reverbSend);
        osc.start(t);
        osc.stop(t + 0.6);
      });
    });
  }

  // Descending sigh when clicking Reset Tree
  public playResetTree() {
    this.withSfx(({ ctx, sfxGain, reverbSend }, now) => {
      const freqs = [349.23, 293.66, 220, 146.83];
      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t = now + idx * 0.05;
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);

        gain.gain.setValueAtTime(0.1, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

        osc.connect(gain);
        gain.connect(sfxGain);
        gain.connect(reverbSend);
        osc.start(t);
        osc.stop(t + 0.3);
      });
    });
  }

  // Seeing the Aura (ethereal white shimmer) vs Sealed Shell (heavy arcane lock clang)
  public playAuraEffect(aura: SharedAuraSoundType, active: boolean) {
    this.withSfx(({ ctx, sfxGain, reverbSend }, now) => {
      if (aura === 'seeing-the-aura') {
        const notes = active ? [293.66, 440, 587.33, 880] : [587.33, 293.66];
        notes.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const t = now + idx * (active ? 0.04 : 0.06);
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, t);
          osc.frequency.exponentialRampToValueAtTime(active ? freq * 1.015 : freq * 0.94, t + 0.7);

          gain.gain.setValueAtTime(0.001, t);
          gain.gain.linearRampToValueAtTime(active ? 0.11 : 0.09, t + 0.05);
          gain.gain.exponentialRampToValueAtTime(0.001, t + (active ? 0.95 : 0.45));

          osc.connect(gain);
          gain.connect(sfxGain);
          gain.connect(reverbSend);
          osc.start(t);
          osc.stop(t + 1.0);
        });
      } else {
        // Sealed Shell: resonant iron/arcane lock & deep shielding hum
        if (active) {
          const impact = ctx.createOscillator();
          const impactGain = ctx.createGain();
          impact.type = 'triangle';
          impact.frequency.setValueAtTime(160, now);
          impact.frequency.exponentialRampToValueAtTime(62, now + 0.24);
          impactGain.gain.setValueAtTime(0.24, now);
          impactGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
          impact.connect(impactGain);
          impactGain.connect(sfxGain);
          impactGain.connect(reverbSend);
          impact.start(now);
          impact.stop(now + 0.3);

          // Metallic seal ring
          [523.25, 783.99].forEach((freq, idx) => {
            const bell = ctx.createOscillator();
            const bellGain = ctx.createGain();
            bell.type = 'sine';
            bell.frequency.setValueAtTime(freq, now + 0.03);
            bellGain.gain.setValueAtTime(0.001, now + 0.03);
            bellGain.gain.linearRampToValueAtTime(idx === 0 ? 0.11 : 0.06, now + 0.045);
            bellGain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
            bell.connect(bellGain);
            bellGain.connect(sfxGain);
            bellGain.connect(reverbSend);
            bell.start(now + 0.03);
            bell.stop(now + 0.8);
          });
        } else {
          // Unseal click
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(310, now);
          osc.frequency.exponentialRampToValueAtTime(140, now + 0.18);
          gain.gain.setValueAtTime(0.14, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
          osc.connect(gain);
          gain.connect(sfxGain);
          gain.connect(reverbSend);
          osc.start(now);
          osc.stop(now + 0.24);
        }
      }
    });
  }

  // Admin Fog of War eye toggle
  public playFogToggle(revealed: boolean) {
    this.withSfx(({ ctx, sfxGain, reverbSend }, now) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(revealed ? 240 : 480, now);
      osc.frequency.exponentialRampToValueAtTime(revealed ? 520 : 190, now + 0.22);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

      osc.connect(gain);
      gain.connect(sfxGain);
      gain.connect(reverbSend);
      osc.start(now);
      osc.stop(now + 0.3);
    });
  }

  // Passcode unlocked vs rejected
  public playPasscodeSuccess() {
    this.withSfx(({ ctx, sfxGain, reverbSend }, now) => {
      [146.83, 220, 293.66, 440].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t = now + idx * 0.055;
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, t);

        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.14, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.65);

        osc.connect(gain);
        gain.connect(sfxGain);
        gain.connect(reverbSend);
        osc.start(t);
        osc.stop(t + 0.7);
      });
    });
  }

  public playPasscodeError() {
    this.withSfx(({ ctx, sfxGain, reverbSend }, now) => {
      [110, 116.54].forEach((freq) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.85, now + 0.22);

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(420, now);

        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(sfxGain);
        gain.connect(reverbSend);
        osc.start(now);
        osc.stop(now + 0.26);
      });
    });
  }

  // Watcher Admin point grant/remove
  public playAdminPointChange(delta: 1 | -1) {
    this.withSfx(({ ctx, sfxGain, reverbSend }, now) => {
      const notes = delta > 0 ? [293.66, 440] : [293.66, 196];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t = now + idx * 0.06;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);

        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.13, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);

        osc.connect(gain);
        gain.connect(sfxGain);
        gain.connect(reverbSend);
        osc.start(t);
        osc.stop(t + 0.5);
      });
    });
  }

  public destroy() {
    if (this.loopTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
    if (this.nodes) {
      this.nodes.stopAmbience();
      void this.nodes.ctx.close();
      this.nodes = null;
    }
  }
}

export const soundEngine = new OminousSoundEngine();
