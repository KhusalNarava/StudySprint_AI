// Soft chimes with the Web Audio API. No audio files. Source: owner redesign brief, section 6.
// Call playChime from a click or submit handler: browsers only start audio after a user gesture, so the
// AudioContext is created (or resumed) inside the call. It never throws, and it does nothing on the
// server, in a browser without Web Audio, or when the speaker is off.

import { getBrowserStorage } from "./storage";
import type { StorageLike } from "./storage";

export type ChimeKind = "session" | "daily" | "weekly";

/** Same key as SOUND_PREF_KEY in components/system/sound-pref.ts (the speaker toggle). Value "off" means muted. */
export const SOUND_STORAGE_KEY = "studysprint_sound_v1";
export const CHIME_VOLUME = 0.15;

// Note frequencies in Hz.
const C5 = 523.25;
const E5 = 659.25;
const G5 = 783.99;
const A5 = 880;
const C6 = 1046.5;

const NOTES: Record<ChimeKind, readonly number[]> = {
  session: [E5, A5], // soft two notes
  daily: [C5, E5, G5], // brighter, three notes going up
  weekly: [E5, G5, C6], // three notes, one step higher
};

const NOTE_GAP_SECONDS = 0.12;
const NOTE_LENGTH_SECONDS = 0.4;
const ATTACK_SECONDS = 0.02;

interface AudioParamLike {
  setValueAtTime(value: number, time: number): unknown;
  linearRampToValueAtTime(value: number, time: number): unknown;
  exponentialRampToValueAtTime(value: number, time: number): unknown;
}
interface AudioNodeLike {
  connect(destination: unknown): unknown;
}
interface AudioContextLike {
  readonly state: string;
  readonly currentTime: number;
  readonly destination: unknown;
  resume(): Promise<void> | void;
  createOscillator(): AudioNodeLike & {
    type: string;
    frequency: { value: number };
    start(when?: number): void;
    stop(when?: number): void;
  };
  createGain(): AudioNodeLike & { gain: AudioParamLike };
}
type AudioContextConstructor = new () => AudioContextLike;

/** True unless the student turned sound off. Safe on the server and when storage is blocked. */
export function getSoundEnabledFromStorage(storage?: StorageLike): boolean {
  const store = storage ?? getBrowserStorage();
  if (!store) return true;
  try {
    return store.getItem(SOUND_STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
}

function findConstructor(): AudioContextConstructor | null {
  if (typeof window === "undefined") return null;
  const scope = globalThis as { AudioContext?: AudioContextConstructor; webkitAudioContext?: AudioContextConstructor };
  return scope.AudioContext ?? scope.webkitAudioContext ?? null;
}

// One context for the page, reused between chimes. A closed one, or a different constructor, makes a new one.
let cached: { constructor: AudioContextConstructor; context: AudioContextLike } | null = null;

function getContext(): AudioContextLike | null {
  const Constructor = findConstructor();
  if (!Constructor) return null;
  if (!cached || cached.constructor !== Constructor || cached.context.state === "closed") {
    cached = { constructor: Constructor, context: new Constructor() };
  }
  return cached.context;
}

/**
 * Plays a short chime and returns true when it was started. False means nothing played: sound is off,
 * there is no Web Audio, or the browser refused. "session" is two soft notes; "daily" and "weekly" are
 * three brighter notes. Peak volume is 0.15.
 */
export function playChime(kind: ChimeKind, options: { enabled: boolean }): boolean {
  if (!options.enabled) return false;
  try {
    const context = getContext();
    if (!context) return false;

    if (context.state === "suspended") {
      // Needs the user gesture this call runs in. A refusal is not an error for the student.
      Promise.resolve(context.resume()).catch(() => undefined);
    }

    const start = context.currentTime;
    NOTES[kind].forEach((frequency, index) => {
      const at = start + index * NOTE_GAP_SECONDS;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.linearRampToValueAtTime(CHIME_VOLUME, at + ATTACK_SECONDS);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + NOTE_LENGTH_SECONDS);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(at);
      oscillator.stop(at + NOTE_LENGTH_SECONDS + 0.05);
    });
    return true;
  } catch {
    return false;
  }
}
