// Candy Console: the person's message is a keycap with a lip under it. No candy colour on it, since
// those only ever mean state.

import type { Flair } from '../lib/flair'
import { PLAIN_REPLY } from './parts'


export const candyConsole: Flair = {
  messages: {
    light: {
      'bg-user-message': '#fdfbf6',
      'text-user-message': '#1d1b17',
      'bg-assistant-message': '#f3f0e9',
      'text-assistant-message': '#1d1b17',
    },
    dark: {
      'bg-user-message': '#35332d',
      'text-user-message': '#f3efe4',
      'bg-assistant-message': '#23221e',
      'text-assistant-message': '#f3efe4',
    },
  },
  style: {
    UserMessage: {
      color: 'text-user-message',
      backgroundColor: 'bg-user-message',
      paddingTop: 10,
      paddingRight: 18,
      paddingBottom: 13,
      paddingLeft: 18,
      fill: {
        vector: {
          viewBox: [40, 40],
          slice: [12, 12, 14, 12],
          paths: [
            // The key's side, seen under its top: darker than the page in both modes.
            { d: 'M10 0H30A10 10 0 0 1 40 10V30A10 10 0 0 1 30 40H10A10 10 0 0 1 0 30V10A10 10 0 0 1 10 0Z', color: '#00000077' },
            { d: 'M10 1H30A9 9 0 0 1 39 10V27A9 9 0 0 1 30 36H10A9 9 0 0 1 1 27V10A9 9 0 0 1 10 1Z', color: 'bg-user-message' },
          ],
        },
      },
    },
    AssistantMessage: PLAIN_REPLY,
  },
  // A quiet room with a music box in it, and small round pops. Sending is a key pressed down.
  sound: {
    ambience: {
      reverb: 0.4,
      layers: [
        { wave: 'brown', drone: true, gain: 0.12, filter: { type: 'lowpass', hz: 240 } },
        { wave: 'bell', scatter: 0.035, notes: ['G4', 'A4', 'C5', 'D5', 'E5'], gain: 0.025, release: 2.4, pan: 0.35 },
      ],
    },
    cues: {
      send: {
        layers: [
          { wave: 'brown', gain: 0.6, attack: 0.002, release: 0.05, filter: { type: 'lowpass', hz: 1200, to: 300 } },
          { wave: 'sine', notes: ['G3'], glide: -5, gain: 0.4, attack: 0.002, release: 0.08 },
        ],
      },
      done: { reverb: 0.2, layers: [{ wave: 'sine', notes: ['C5', 'E5', 'A5'], step: 0.09, glide: 3, gain: 0.15, release: 0.14 }] },
      ask: { reverb: 0.2, layers: [{ wave: 'sine', notes: ['E5', 'A5'], step: 0.16, glide: 3, gain: 0.18, release: 0.2 }] },
      error: { reverb: 0.1, layers: [{ wave: 'sine', notes: ['E4', 'C4'], step: 0.15, glide: -3, gain: 0.24, release: 0.28 }] },
    },
  },
}
