/**
 * Opt-in procedural Web Audio API aviation soundscape (zero external audio files).
 * Respects user opt-in preference persisted in localStorage (default: muted/off).
 */
const STORAGE_KEY = 'airlinova-sound-enabled';

let audioCtx: AudioContext | null = null;

export function isSoundEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setSoundEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore storage restrictions
  }
}

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) audioCtx = new Ctor();
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freqHz: number, durationSec: number, gainPeak: number, delaySec = 0) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freqHz, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

/** Soft two-note cabin boarding chime (G5 -> C6) played on route launch or test. */
export function playCabinChime(force = false): void {
  if (!force && !isSoundEnabled()) return;
  playTone(784, 0.24, 0.05, 0);
  playTone(1046.5, 0.34, 0.055, 0.14);
}

/** Crisp quiet mechanical tick when advancing a week. */
export function playWeekTick(): void {
  if (!isSoundEnabled()) return;
  playTone(520, 0.06, 0.028, 0);
}

/** Gentle radar ping for advisor alerts / disruptions. */
export function playAlertPing(): void {
  if (!isSoundEnabled()) return;
  playTone(880, 0.18, 0.035, 0);
}
