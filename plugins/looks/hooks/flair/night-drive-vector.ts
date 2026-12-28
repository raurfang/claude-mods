// Night Drive Vector: a plum bubble with a neon edge, and a night road with
// the radio on.

import type { Flair } from '../lib/flair'

const NEON = '#ff4fa3'

export const nightDriveVector: Flair = {
  messages: {
    light: {
      'bg-user-message': '#fbd9ea',
      'text-user-message': '#3a0b2c',
      'bg-assistant-message': '#fbf6fa',
      'text-assistant-message': '#1d1233',
    },
    dark: {
      'bg-user-message': '#2e1452',
      'text-user-message': '#ffe6f3',
      'bg-assistant-message': '#140d2b',
      'text-assistant-message': '#f6e9ff',
    },
  },
  style: {
    Heading: { color: 'text-accent', letterSpacing: 1 },
    UserMessage: {
      color: 'text-user-message',
      backgroundColor: 'bg-user-message',
      borderColor: `${NEON}99`,
      borderWidth: 1,
      radius: [16, 16, 4, 16],
      shadow: { blur: 14, color: `${NEON}40` },
      paddingX: 16,
      paddingY: 10,
    },
    // A solid ground: the scene's stars would otherwise show through the words.
    AssistantMessage: {
      color: 'text-assistant-message',
      backgroundColor: 'bg-assistant-message',
      radius: 12,
      paddingX: 14,
      paddingY: 10,
    },
    ToolUse: { color: 'text-secondary', backgroundColor: 'surface-1', fontFamily: ['code'], radius: 6, paddingX: 10, paddingY: 4 },
  },
  // A minor throughout, so a cue never clashes with the chord.
  sound: {
    // The engine plays the drones as one 16-second loop and rounds a tremolo to whole turns of it:
    // 0.0625 Hz is one, 0.125 Hz two. Only the scattered layers keep it from repeating.
    ambience: {
      reverb: 0.45,
      layers: [
        // The cabin, and the tyres.
        { wave: 'brown', drone: true, gain: 0.1, filter: { type: 'lowpass', hz: 130, to: 210 }, tremolo: { hz: 0.0625, depth: 0.2 } },
        { wave: 'pink', drone: true, gain: 0.022, filter: { type: 'bandpass', hz: 380, to: 620 }, tremolo: { hz: 0.125, depth: 0.3 } },
        // The radio: a dark chord that breathes.
        { wave: 'saw', drone: true, notes: ['A2', 'E3', 'G3'], gain: 0.026, filter: { type: 'lowpass', hz: 200, to: 440 }, tremolo: { hz: 0.0625, depth: 0.6 } },
        { wave: 'triangle', drone: true, notes: ['C4', 'E4'], gain: 0.009, tremolo: { hz: 0.125, depth: 0.9 } },
        // A car goes by, and now and then three falling notes.
        { wave: 'pink', scatter: 0.022, gain: 0.115, attack: 1.5, release: 2.4, pan: -0.4, filter: { type: 'bandpass', hz: 950, to: 350 } },
        { wave: 'bell', scatter: 0.02, notes: ['E5', 'C5', 'A4'], step: 0.5, gain: 0.021, attack: 0.01, release: 2.6, pan: 0.3 },
      ],
    },
    cues: {
      send: { reverb: 0.2, layers: [{ wave: 'triangle', notes: ['A4', 'E5'], step: 0.07, gain: 0.14, release: 0.25 }] },
      tool: { layers: [{ wave: 'sine', notes: ['E6'], gain: 0.035, release: 0.04 }] },
      done: { reverb: 0.4, layers: [{ wave: 'bell', notes: ['A4', 'C5', 'E5'], step: 0.09, gain: 0.14, release: 1.2 }] },
      ask: { reverb: 0.3, layers: [{ wave: 'triangle', notes: ['E5', 'G5', 'E5'], step: 0.14, gain: 0.175, release: 0.5 }] },
      error: { reverb: 0.2, layers: [{ wave: 'triangle', notes: ['E4', 'C4', 'A3'], step: 0.13, gain: 0.175, release: 0.5 }] },
      compact: { reverb: 0.4, layers: [{ wave: 'saw', notes: ['A4'], glide: -12, gain: 0.07, release: 0.9, filter: { type: 'lowpass', hz: 1600, to: 300 } }] },
      click: { reverb: 0.4, layers: [{ wave: 'bell', notes: ['A4', 'C5', 'D5', 'E5', 'G5', 'A5'], gain: 0.105, release: 0.9 }] },
    },
  },
}
