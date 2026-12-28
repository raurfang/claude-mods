// Mushroom Desk: the person's message is a page of the notebook on the desk, in a leather cover
// with brass corners. The room is quiet, with birds outside the window.

import type { Flair } from '../lib/flair'
import { PLAIN_REPLY } from './parts'

const LEATHER = '#8a4a22'
const LEATHER_DARK = '#54290f'
const BRASS = '#dca63a'
const BRASS_DARK = '#8f6212'

export const mushroomDesk: Flair = {
  messages: {
    light: {
      'bg-user-message': '#fffaf0',
      'text-user-message': '#2e1d10',
      'bg-assistant-message': '#f7f1e3',
      'text-assistant-message': '#2e1d10',
    },
    dark: {
      'bg-user-message': '#35291d',
      'text-user-message': '#f6e9cb',
      'bg-assistant-message': '#17241f',
      'text-assistant-message': '#f0e9d6',
    },
  },
  style: {
    Heading: { color: 'text-accent' },
    UserMessage: {
      color: 'text-user-message',
      backgroundColor: 'bg-user-message',
      shadow: { y: 2, blur: 6, color: '#1e120840' },
      paddingTop: 13,
      paddingRight: 20,
      paddingBottom: 13,
      paddingLeft: 20,
      fill: {
        vector: {
          viewBox: [60, 48],
          // A brass corner in each corner; the cover's edges stretch.
          slice: [15, 15, 15, 15],
          paths: [
            { d: 'M5 0H55A5 5 0 0 1 60 5V43A5 5 0 0 1 55 48H5A5 5 0 0 1 0 43V5A5 5 0 0 1 5 0Z', color: LEATHER_DARK },
            { d: 'M5 1H55A4 4 0 0 1 59 5V43A4 4 0 0 1 55 47H5A4 4 0 0 1 1 43V5A4 4 0 0 1 5 1Z', color: LEATHER },
            { d: 'M6 4H54A2 2 0 0 1 56 6V42A2 2 0 0 1 54 44H6A2 2 0 0 1 4 42V6A2 2 0 0 1 6 4Z', color: 'bg-user-message' },
            { d: 'M5 0H13L0 13V5A5 5 0 0 1 5 0ZM55 0H47L60 13V5A5 5 0 0 0 55 0ZM5 48H13L0 35V43A5 5 0 0 0 5 48ZM55 48H47L60 35V43A5 5 0 0 1 55 48Z', color: BRASS_DARK },
            { d: 'M5 1H11L1 11V5A4 4 0 0 1 5 1ZM55 1H49L59 11V5A4 4 0 0 0 55 1ZM5 47H11L1 37V43A4 4 0 0 0 5 47ZM55 47H49L59 37V43A4 4 0 0 1 55 47Z', color: BRASS },
          ],
        },
      },
    },
    AssistantMessage: PLAIN_REPLY,
    ToolUse: { color: 'text-secondary', backgroundColor: 'surface-2', fontFamily: ['code'], radius: 6, paddingX: 10, paddingY: 4 },
  },
  // Indoors with the window ajar: the room's hush, leaves outside and a bird now and then. The cues
  // are the desk's: a page turned, a spoon against the cup.
  sound: {
    ambience: {
      reverb: 0.3,
      layers: [
        { wave: 'brown', drone: true, gain: 0.09, filter: { type: 'lowpass', hz: 220 } },
        { wave: 'pink', drone: true, gain: 0.012, pan: 0.45, filter: { type: 'bandpass', hz: 1400, to: 2200 }, tremolo: { hz: 0.08, depth: 0.8 } },
        { wave: 'sine', scatter: 0.05, notes: ['E7', 'G7', 'E7'], step: 0.11, glide: 2, gain: 0.012, attack: 0.01, release: 0.09, pan: 0.6 },
        { wave: 'sine', scatter: 0.03, notes: ['B6', 'D7'], step: 0.2, glide: -2, gain: 0.011, attack: 0.02, release: 0.16, pan: 0.3 },
      ],
    },
    cues: {
      send: { layers: [{ wave: 'pink', gain: 0.12, attack: 0.03, release: 0.12, filter: { type: 'bandpass', hz: 1800, to: 3200 } }] },
      done: { reverb: 0.3, layers: [{ wave: 'bell', notes: ['E6', 'B6'], step: 0.12, gain: 0.08, release: 0.7 }] },
      ask: { reverb: 0.3, layers: [{ wave: 'bell', notes: ['B5', 'E6'], step: 0.2, gain: 0.1, release: 0.6 }] },
      error: { reverb: 0.2, layers: [{ wave: 'triangle', notes: ['E4', 'C4'], step: 0.17, gain: 0.2, release: 0.35 }] },
    },
  },
}
