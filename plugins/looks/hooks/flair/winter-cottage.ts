// Both Winter Cottage looks: the person's message is a wooden sign with snow lying on its top
// edge, and the room sounds like an evening by the stove. One flair for both.

import type { Flair } from '../lib/flair'
import { PLAIN_REPLY } from './parts'

const SNOW = '#f4f8ff'
const SNOW_SHADE = '#b9c7e2'
const WOOD = '#8a583b'
const WOOD_DARK = '#5a3a33'

export const winterCottage: Flair = {
  messages: {
    light: {
      'bg-user-message': '#f8ecd9',
      'text-user-message': '#2b2028',
      'bg-assistant-message': '#e8edf5',
      'text-assistant-message': '#1c2133',
    },
    dark: {
      'bg-user-message': '#3a2b35',
      'text-user-message': '#f8ecd9',
      'bg-assistant-message': '#1f2039',
      'text-assistant-message': '#ece9f2',
    },
  },
  style: {
    Heading: { color: 'text-accent' },
    UserMessage: {
      color: 'text-user-message',
      backgroundColor: 'bg-user-message',
      shadow: { y: 2, blur: 5, color: '#1c213340' },
      paddingTop: 19,
      paddingRight: 18,
      paddingBottom: 11,
      paddingLeft: 18,
      fill: {
        vector: {
          viewBox: [64, 44],
          // The snow's ends sit in the corners. Its middle repeats, so it leaves and enters level.
          slice: [16, 16, 10, 16],
          repeat: true,
          paths: [
            { d: 'M5 6H59Q62 6 62 9V39Q62 42 59 42H5Q2 42 2 39V9Q2 6 5 6Z', color: WOOD_DARK },
            { d: 'M5 7H59Q61 7 61 9V39Q61 41 59 41H5Q3 41 3 39V9Q3 7 5 7Z', color: WOOD },
            { d: 'M6 9H58V38Q58 39 57 39H7Q6 39 6 38Z', color: 'bg-user-message' },
            { d: 'M0 8Q0 2 7 2Q11 0 16 2Q24 0 32 2Q40 4 48 2Q53 0 57 2Q64 2 64 8Q64 13 60 13Q57 13 56 10Q52 9 48 10Q44 14 40 13Q36 10 32 10Q28 9 25 11Q20 12 16 10Q13 9 11 12Q9 16 6 15Q0 14 0 8Z', color: SNOW_SHADE },
            { d: 'M1 7.5Q1 2.7 7 2.7Q11 .7 16 2.7Q24 .7 32 2.7Q40 4.7 48 2.7Q53 .7 57 2.7Q63 2.7 63 7.5Q63 11 60 11Q57.5 11 56 8.2Q52 7.2 48 8.2Q44 12 40 11Q36 8.2 32 8.2Q28 7.2 25 9.2Q20 10 16 8.2Q12.5 7.2 10.5 10Q8.5 13.5 6 13Q1 12 1 7.5Z', color: SNOW },
          ],
        },
      },
    },
    AssistantMessage: PLAIN_REPLY,
    ToolUse: { color: 'text-secondary', backgroundColor: 'surface-1', fontFamily: ['mono'], radius: 6, paddingX: 10, paddingY: 4 },
  },
  // Indoors: the stove breathes and crackles, and the wind outside is a wall away.
  sound: {
    ambience: {
      reverb: 0.15,
      layers: [
        { wave: 'brown', drone: true, gain: 0.1, filter: { type: 'lowpass', hz: 240, to: 380 }, tremolo: { hz: 0.09, depth: 0.4 } },
        { wave: 'pink', drone: true, gain: 0.02, pan: -0.4, filter: { type: 'bandpass', hz: 420, to: 760 }, tremolo: { hz: 0.06, depth: 0.9 } },
        // Crackles: small dry ones often, and now and then a log that snaps.
        { wave: 'white', scatter: 0.9, gain: 0.16, attack: 0.002, release: 0.018, pan: 0.2, filter: { type: 'bandpass', hz: 2600, to: 1500 } },
        { wave: 'white', scatter: 0.5, gain: 0.15, attack: 0.002, release: 0.03, pan: 0.35, filter: { type: 'bandpass', hz: 1500, to: 900 } },
        { wave: 'pink', scatter: 0.06, gain: 0.22, attack: 0.002, release: 0.07, pan: 0.25, filter: { type: 'bandpass', hz: 900, to: 420 } },
      ],
    },
    cues: {
      send: { layers: [{ wave: 'bell', notes: ['G5'], gain: 0.07, release: 0.3 }, { wave: 'brown', gain: 0.2, attack: 0.002, release: 0.06, filter: { type: 'lowpass', hz: 600, to: 200 } }] },
      done: { reverb: 0.4, layers: [{ wave: 'bell', notes: ['G5', 'D6', 'B5'], step: 0.13, gain: 0.09, release: 1.1 }] },
      ask: { reverb: 0.4, layers: [{ wave: 'bell', notes: ['D6', 'D6'], step: 0.22, gain: 0.1, release: 0.7 }] },
      error: { reverb: 0.2, layers: [{ wave: 'triangle', notes: ['E4', 'C4'], step: 0.16, gain: 0.2, release: 0.4 }] },
    },
  },
}
