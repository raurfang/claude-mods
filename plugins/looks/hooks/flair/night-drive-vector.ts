// Night Drive Vector: a plum bubble with a neon edge, and a slow synth drone.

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
    ToolUse: { color: 'text-secondary', backgroundColor: 'surface-1', fontFamily: ['mono'], radius: 6, paddingX: 10, paddingY: 4 },
  },
  // A minor throughout, so a cue never clashes with the drone.
  sound: {
    ambience: {
      reverb: 0.5,
      layers: [
        { wave: 'saw', drone: true, notes: ['A2', 'E3'], gain: 0.06, filter: { type: 'lowpass', hz: 180, to: 480 }, tremolo: { hz: 0.06, depth: 0.3 } },
        { wave: 'triangle', drone: true, notes: ['A3', 'C4'], gain: 0.025, tremolo: { hz: 0.05, depth: 0.6 } },
        { wave: 'bell', scatter: 0.03, notes: ['A4', 'C5', 'E5', 'G5'], gain: 0.03, release: 3, pan: 0.3 },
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
