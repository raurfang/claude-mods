// Breadboard: the person's message is a chip, pins along both long sides and a dot at pin 1. Black
// plastic by night, pale ceramic by day. Tool rows are set in mono, like a part's marking.

import type { Flair } from '../lib/flair'
import { PLAIN_REPLY } from './parts'

const PIN = '#a9adb3' as const

// Pins 12 points apart: one in each corner's slice and one in the edge that repeats.
const pins = (y: number) => [12, 24, 36].map(x => ({ d: `M${x - 2.5} ${y}H${x + 2.5}V${y + 5}H${x - 2.5}Z`, color: PIN }))


export const breadboard: Flair = {
  messages: {
    light: {
      'bg-user-message': '#e1e3e7',
      'text-user-message': '#14161a',
      'bg-assistant-message': '#f4f5f7',
      'text-assistant-message': '#14161a',
    },
    dark: {
      'bg-user-message': '#2a2c32',
      'text-user-message': '#eceef2',
      'bg-assistant-message': '#191a1e',
      'text-assistant-message': '#eceef2',
    },
  },
  style: {
    Heading: { color: 'text-accent' },
    UserMessage: {
      color: 'text-user-message',
      backgroundColor: 'bg-user-message',
      paddingTop: 14,
      paddingRight: 20,
      paddingBottom: 14,
      paddingLeft: 22,
      fill: {
        vector: {
          viewBox: [48, 40],
          slice: [14, 18, 14, 18],
          repeat: true,
          paths: [
            ...pins(0),
            ...pins(35),
            { d: 'M4 4H44A2 2 0 0 1 46 6V34A2 2 0 0 1 44 36H4A2 2 0 0 1 2 34V6A2 2 0 0 1 4 4Z', color: '#84888f' },
            { d: 'M4 5H44A1 1 0 0 1 45 6V34A1 1 0 0 1 44 35H4A1 1 0 0 1 3 34V6A1 1 0 0 1 4 5Z', color: 'bg-user-message' },
            { d: 'M7 29.5a2 2 0 1 0 4 0a2 2 0 1 0 -4 0Z', color: '#84888f' },
          ],
        },
      },
    },
    AssistantMessage: PLAIN_REPLY,
    ToolUse: { fontFamily: ['mono'] },
  },
  // A bench with the power on: a transformer's hum, and the 555 that ticks when it likes.
  sound: {
    ambience: {
      reverb: 0.1,
      layers: [
        { wave: 'triangle', drone: true, notes: [100, 200], gain: 0.013, tremolo: { hz: 0.05, depth: 0.4 } },
        { wave: 'brown', drone: true, gain: 0.08, filter: { type: 'lowpass', hz: 300 } },
        { wave: 'triangle', scatter: 0.07, notes: ['E5', 'B5'], gain: 0.04, attack: 0.002, release: 0.05, pan: 0.6 },
      ],
    },
    cues: {
      send: { layers: [{ wave: 'triangle', notes: ['E5'], gain: 0.14, attack: 0.002, release: 0.06 }] },
      done: { layers: [{ wave: 'triangle', notes: ['E5', 'B5'], step: 0.09, gain: 0.15, attack: 0.002, release: 0.12 }] },
      ask: { layers: [{ wave: 'triangle', notes: ['B5', 'B5'], step: 0.13, gain: 0.16, attack: 0.002, release: 0.08 }] },
      error: { layers: [{ wave: 'triangle', notes: ['E4', 'D#4'], step: 0.14, gain: 0.22, attack: 0.002, release: 0.2 }] },
    },
  },
}
