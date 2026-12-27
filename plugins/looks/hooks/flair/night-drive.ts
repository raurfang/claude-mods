// Night Drive: the person's message is a pixel-art window with a neon edge, pink at the top like the
// sun and violet at the bottom like the road.

import type { Flair } from '../lib/flair'
import { pixelWindow, PLAIN_REPLY } from './parts'

const PINK = '#ff4fa3'
const VIOLET = '#9b6bff'


export const nightDrive: Flair = {
  messages: {
    light: {
      'bg-user-message': '#fbd9ea',
      'text-user-message': '#3a0b2c',
      'bg-assistant-message': '#f6edf5',
      'text-assistant-message': '#1d1233',
    },
    dark: {
      'bg-user-message': '#2e1452',
      'text-user-message': '#ffe6f3',
      'bg-assistant-message': '#1a1236',
      'text-assistant-message': '#f6e9ff',
    },
  },
  style: {
    Heading: { color: 'text-accent' },
    UserMessage: {
      color: 'text-user-message',
      backgroundColor: 'bg-user-message',
      shadow: { blur: 12, color: `${PINK}40` },
      paddingX: 18,
      paddingY: 11,
      fill: {
        vector: {
          viewBox: [48, 48],
          slice: 12,
          paths: [
            { d: pixelWindow(0), color: PINK },
            // The lower corners, and the edge between them.
            { d: 'M0 36H48V42H46V44H44V46H42V48H6V46H4V44H2V42H0Z', color: VIOLET },
            { d: pixelWindow(2), color: 'bg-user-message' },
          ],
        },
      },
    },
    AssistantMessage: PLAIN_REPLY,
  },
  // The same road, radio and A minor as Night Drive Vector, on an old sound chip.
  sound: {
    ambience: {
      reverb: 0.35,
      layers: [
        { wave: 'brown', drone: true, gain: 0.085, filter: { type: 'lowpass', hz: 140, to: 220 }, tremolo: { hz: 0.0625, depth: 0.2 } },
        { wave: 'white', drone: true, gain: 0.011, filter: { type: 'bandpass', hz: 400, to: 650 }, tremolo: { hz: 0.125, depth: 0.4 } },
        { wave: 'triangle', drone: true, notes: ['A2', 'E3', 'G3'], gain: 0.02, filter: { type: 'lowpass', hz: 300, to: 560 }, tremolo: { hz: 0.0625, depth: 0.6 } },
        { wave: 'square', drone: true, notes: ['C4', 'E4'], gain: 0.0035, filter: { type: 'lowpass', hz: 700 }, tremolo: { hz: 0.125, depth: 0.9 } },
        // The fast tremolo makes the passing car grainy, like noise from a sound chip.
        { wave: 'white', scatter: 0.022, gain: 0.085, attack: 1.5, release: 2.4, pan: -0.4, filter: { type: 'bandpass', hz: 950, to: 350 }, tremolo: { hz: 12, depth: 0.35 } },
        { wave: 'square', scatter: 0.02, notes: ['E5', 'C5', 'A4'], step: 0.4, gain: 0.02, attack: 0.02, release: 1.2, pan: 0.3, filter: { type: 'lowpass', hz: 1400, to: 600 } },
      ],
    },
    cues: {
      send: { layers: [{ wave: 'square', notes: ['A4', 'E5'], step: 0.06, gain: 0.11, release: 0.1, filter: { type: 'lowpass', hz: 2200 } }] },
      done: { reverb: 0.3, layers: [{ wave: 'square', notes: ['A4', 'C5', 'E5'], step: 0.08, gain: 0.14, release: 0.35, filter: { type: 'lowpass', hz: 2200, to: 900 } }] },
      ask: { reverb: 0.2, layers: [{ wave: 'square', notes: ['E5', 'G5'], step: 0.15, gain: 0.16, release: 0.3, filter: { type: 'lowpass', hz: 2200, to: 1000 } }] },
      error: { reverb: 0.1, layers: [{ wave: 'square', notes: ['E4', 'C4'], step: 0.14, gain: 0.18, release: 0.35, filter: { type: 'lowpass', hz: 1500, to: 600 } }] },
    },
  },
}
