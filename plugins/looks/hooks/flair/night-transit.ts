// Night Transit: the person's message is an enamel station sign, midnight blue by night and white by
// day, with the line it is on: two stops down the left side, further apart the longer the message.

import type { Flair } from '../lib/flair'
import { PLAIN_REPLY } from './parts'

const LINE = '#3f7bf0'

const stop = (x: number, y: number) =>
  [
    { d: `M${x - 4.5} ${y}a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0 -9 0Z`, color: LINE },
    { d: `M${x - 2.3} ${y}a2.3 2.3 0 1 0 4.6 0a2.3 2.3 0 1 0 -4.6 0Z`, color: '#ffffff' },
  ] as const


export const nightTransit: Flair = {
  messages: {
    light: {
      'bg-user-message': '#ffffff',
      'text-user-message': '#0b1733',
      'bg-assistant-message': '#f5f7fa',
      'text-assistant-message': '#0b1733',
    },
    dark: {
      'bg-user-message': '#122c66',
      'text-user-message': '#ffffff',
      'bg-assistant-message': '#0d1a38',
      'text-assistant-message': '#eef2fb',
    },
  },
  style: {
    Heading: { color: 'text-accent' },
    UserMessage: {
      color: 'text-user-message',
      backgroundColor: 'bg-user-message',
      shadow: { y: 1, blur: 3, color: '#0004' },
      paddingTop: 10,
      paddingRight: 20,
      paddingBottom: 10,
      paddingLeft: 30,
      fill: {
        vector: {
          viewBox: [60, 44],
          // A stop in each left corner and the plain line between them, which stretches.
          slice: [18, 12, 18, 24],
          paths: [
            { d: 'M6 0H54A6 6 0 0 1 60 6V38A6 6 0 0 1 54 44H6A6 6 0 0 1 0 38V6A6 6 0 0 1 6 0Z', color: 'bg-user-message' },
            { d: 'M6 2.5H54A3.5 3.5 0 0 1 57.5 6V38A3.5 3.5 0 0 1 54 41.5H6A3.5 3.5 0 0 1 2.5 38V6A3.5 3.5 0 0 1 6 2.5Z', strokeWidth: 1, color: '#8fa9dc' },
            { d: 'M14 13V31', strokeWidth: 3, color: LINE },
            ...stop(14, 13),
            ...stop(14, 31),
          ],
        },
      },
    },
    AssistantMessage: PLAIN_REPLY,
  },
  // A platform between trains: the tunnel's air, and one that passes far off once in a while.
  sound: {
    ambience: {
      reverb: 0.6,
      layers: [
        { wave: 'brown', drone: true, gain: 0.16, filter: { type: 'lowpass', hz: 130, to: 200 }, tremolo: { hz: 0.05, depth: 0.4 } },
        { wave: 'brown', scatter: 0.025, gain: 0.2, attack: 1.8, release: 2.2, pan: -0.3, filter: { type: 'lowpass', hz: 260, to: 420 }, tremolo: { hz: 5, depth: 0.4 } },
      ],
    },
    cues: {
      send: { reverb: 0.2, layers: [{ wave: 'bell', notes: ['F4'], gain: 0.13, release: 0.35 }] },
      done: { reverb: 0.4, layers: [{ wave: 'bell', notes: ['C5', 'A4', 'F4'], step: 0.17, gain: 0.13, release: 0.8 }] },
      ask: { reverb: 0.4, layers: [{ wave: 'bell', notes: ['F4', 'C5'], step: 0.2, gain: 0.16, release: 0.8 }] },
      error: { reverb: 0.3, layers: [{ wave: 'bell', notes: ['D4', 'D4'], step: 0.22, gain: 0.18, release: 0.5 }] },
    },
  },
}
