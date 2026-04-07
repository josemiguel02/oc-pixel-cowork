export type SoundEvent = 'spawn' | 'zone-change' | 'tool-use' | 'idle' | 'shutdown' | 'input-needed';

type SynthFn = (ctx: AudioContext, now: number, volume: number) => void;

function chirp(
  ctx: AudioContext,
  now: number,
  volume: number,
  startFreq: number,
  endFreq: number,
  type: OscillatorType,
  duration: number,
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(startFreq, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + duration * 0.85);
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.05);
}

function arp(
  ctx: AudioContext,
  now: number,
  volume: number,
  freqs: number[],
  type: OscillatorType,
  spacing = 0.09,
  decay = 0.22,
): void {
  freqs.forEach((freq, index) => {
    const t = now + index * spacing;
    chirp(ctx, t, volume, freq, freq * 0.985, type, decay);
  });
}

const SOUND_SYNTHS: Record<SoundEvent, SynthFn> = {
  spawn(ctx, now, volume) {
    arp(ctx, now, volume * 0.22, [523.25, 659.25, 783.99], 'triangle', 0.08, 0.28);
  },
  'zone-change'(ctx, now, volume) {
    chirp(ctx, now, volume * 0.1, 360, 620, 'sine', 0.14);
  },
  'tool-use'(ctx, now, volume) {
    chirp(ctx, now, volume * 0.075, 960, 540, 'square', 0.07);
  },
  idle(ctx, now, volume) {
    chirp(ctx, now, volume * 0.09, 480, 280, 'sine', 0.2);
  },
  shutdown(ctx, now, volume) {
    arp(ctx, now, volume * 0.2, [659.25, 523.25, 392], 'triangle', 0.11, 0.24);
  },
  'input-needed'(ctx, now, volume) {
    arp(ctx, now, volume * 0.24, [988, 740], 'sine', 0.14, 0.25);
  },
};

const EVENT_COOLDOWN_MS: Partial<Record<SoundEvent, number>> = {
  'tool-use': 260,
  'zone-change': 220,
  idle: 900,
  'input-needed': 900,
};

export class SoundManager {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private volume = 0.28;
  private lastPlayedAt: Partial<Record<SoundEvent, number>> = {};

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  setVolume(volume: number): void {
    if (!Number.isFinite(volume)) return;
    this.volume = Math.max(0, Math.min(1, volume));
  }

  unlockFromGesture(): void {
    this.ensureContext(true);
  }

  play(event: SoundEvent): void {
    if (!this.enabled || this.volume <= 0) return;

    const cooldown = EVENT_COOLDOWN_MS[event] ?? 0;
    const nowMs = performance.now();
    const last = this.lastPlayedAt[event] ?? 0;
    if (cooldown > 0 && nowMs - last < cooldown) return;

    const ctx = this.ensureContext(false);
    if (!ctx) return;

    this.lastPlayedAt[event] = nowMs;
    SOUND_SYNTHS[event]?.(ctx, ctx.currentTime, this.volume);
  }

  preview(event: SoundEvent): void {
    const ctx = this.ensureContext(true);
    if (!ctx) return;
    const volume = this.volume > 0 ? this.volume : 0.3;
    SOUND_SYNTHS[event]?.(ctx, ctx.currentTime, volume);
  }

  private ensureContext(fromGesture: boolean): AudioContext | null {
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
      } catch {
        return null;
      }
    }

    if (this.ctx.state === 'suspended') {
      if (!fromGesture) return null;
      void this.ctx.resume();
    }

    return this.ctx;
  }
}

export const agentSoundManager = new SoundManager();

