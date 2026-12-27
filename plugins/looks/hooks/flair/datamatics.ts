// Datamatics: the person's message is a printed label with a barcode down its left side. Black and
// white only, as in the rest of the look. Tool rows are set in mono.

import type { Flair } from '../lib/flair'
import { PLAIN_REPLY } from './parts'

// Bars as [left, width], in points.
const BARS = [[6, 2], [9, 1], [11, 3], [15.5, 1], [18, 1.5]] as const


export const datamatics: Flair = {
  messages: {
    light: {
      'bg-user-message': '#ffffff',
      'text-user-message': '#000000',
      'bg-assistant-message': '#fbfbfb',
      'text-assistant-message': '#000000',
    },
    dark: {
      'bg-user-message': '#141414',
      'text-user-message': '#ffffff',
      'bg-assistant-message': '#0a0a0a',
      'text-assistant-message': '#ffffff',
    },
  },
  style: {
    Heading: { letterSpacing: 0.5 },
    UserMessage: {
      color: 'text-user-message',
      backgroundColor: 'bg-user-message',
      paddingTop: 10,
      paddingRight: 16,
      paddingBottom: 10,
      paddingLeft: 32,
      fill: {
        vector: {
          viewBox: [48, 32],
          slice: [6, 6, 6, 24],
          paths: [
            { d: 'M0 0H48V32H0Z', color: 'text-muted' },
            { d: 'M1 1H47V31H1Z', color: 'bg-user-message' },
            ...BARS.map(([x, width]) => ({ d: `M${x} 5H${x + width}V27H${x}Z`, color: 'text-user-message' as const })),
          ],
        },
      },
    },
    AssistantMessage: PLAIN_REPLY,
    ToolUse: { fontFamily: ['mono'] },
  },
  // Sine waves and single ticks, as dry as the page: no reverb anywhere.
  sound: {
    ambience: {
      layers: [
        { wave: 'sine', drone: true, notes: [110, 165], gain: 0.017, tremolo: { hz: 0.05, depth: 0.6 } },
        { wave: 'sine', scatter: 0.14, notes: [880, 1320, 1760], gain: 0.03, attack: 0.002, release: 0.03, pan: -0.5 },
        { wave: 'sine', scatter: 0.09, notes: [1100, 2200], gain: 0.024, attack: 0.002, release: 0.02, pan: 0.5 },
      ],
    },
    cues: {
      send: { layers: [{ wave: 'sine', notes: [880, 1320], step: 0.05, gain: 0.12, attack: 0.002, release: 0.04 }] },
      done: { layers: [{ wave: 'sine', notes: [880, 880, 1320, 1760], step: 0.07, gain: 0.12, attack: 0.002, release: 0.06 }] },
      ask: { layers: [{ wave: 'sine', notes: [1320, 0, 1320], step: 0.09, gain: 0.15, attack: 0.002, release: 0.09 }] },
      error: { layers: [{ wave: 'sine', notes: [220, 208], step: 0.16, gain: 0.26, attack: 0.005, release: 0.18 }] },
    },
  },
}
