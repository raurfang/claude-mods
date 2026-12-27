// Pixel Almanac: the person's message is a window from a 16-bit game, and each season sounds like
// its scene, with short notes for the app's moments.

import type { ThemeAmbience, ThemeSound } from 'claude-code'

import type { Flair } from '../lib/flair'
import { pixelWindow, PLAIN_REPLY } from './parts'

const FRAME = '#a4663a'
const STUD = '#f0b46a'

// Two winds that swell at rates which seldom meet, so a gust comes now and then, and a low bed.
const WIND: ThemeAmbience = {
  reverb: 0.3,
  layers: [
    { wave: 'brown', drone: true, gain: 0.16, filter: { type: 'lowpass', hz: 220, to: 420 }, tremolo: { hz: 0.05, depth: 0.5 } },
    { wave: 'pink', drone: true, gain: 0.06, pan: -0.3, filter: { type: 'bandpass', hz: 420, to: 900 }, tremolo: { hz: 0.07, depth: 0.9 } },
    { wave: 'pink', drone: true, gain: 0.03, pan: 0.4, filter: { type: 'bandpass', hz: 900, to: 1500 }, tremolo: { hz: 0.11, depth: 1 } },
  ],
}

// Crickets: a near one and a far one, each hit a short trill (a tone cut 22 to 26 times a second),
// over warm, still air.
const CRICKETS: ThemeAmbience = {
  reverb: 0.25,
  layers: [
    { wave: 'brown', drone: true, gain: 0.07, filter: { type: 'lowpass', hz: 260 } },
    { wave: 'sine', scatter: 0.22, notes: [4300, 4380], gain: 0.05, pan: -0.5, attack: 0.05, release: 0.55, tremolo: { hz: 22, depth: 1 } },
    { wave: 'sine', scatter: 0.12, notes: [3900, 3960], gain: 0.03, pan: 0.6, attack: 0.08, release: 0.8, tremolo: { hz: 26, depth: 1 } },
  ],
}

// Six birds of a spring garden, each on its own perch and with its own song, over a light breeze.
// Every song is seldom heard, so two rarely meet. Pitches in hertz; 0 is a rest.
const BIRDS: ThemeAmbience = {
  reverb: 0.4,
  layers: [
    { wave: 'pink', drone: true, gain: 0.05, filter: { type: 'bandpass', hz: 500, to: 800 }, tremolo: { hz: 0.06, depth: 0.8 } },
    // A blackbird: slow, fluted phrases, one that falls at the end and one that rises.
    { wave: 'sine', scatter: 0.02, notes: [1900, 2250, 2050, 0, 2420, 1800, 1650], step: 0.19, glide: -1.5, gain: 0.03, pan: -0.5, attack: 0.05, release: 0.16 },
    { wave: 'sine', scatter: 0.02, notes: [2150, 1750, 1750, 0, 2350, 2000, 2550], step: 0.17, glide: 2, gain: 0.026, pan: -0.45, attack: 0.05, release: 0.14 },
    // A great tit: two notes, over and over.
    { wave: 'sine', scatter: 0.02, notes: [4600, 3700, 4600, 3700, 4600, 3700, 4600, 3700], step: 0.17, glide: -1, gain: 0.02, pan: 0.6, attack: 0.02, release: 0.12 },
    // A chaffinch: a rattle that runs down and ends in a flourish.
    { wave: 'sine', scatter: 0.02, notes: [5200, 5000, 4800, 4400, 4200, 4000, 3600, 3400, 3200, 2900, 2700, 0, 4300, 2800], step: 0.115, glide: -5, gain: 0.02, pan: 0.3, attack: 0.01, release: 0.09 },
    // A chiffchaff: its own name, in no steady order.
    { wave: 'sine', scatter: 0.02, notes: [4300, 3600, 4300, 4300, 3500, 4200, 3600, 3600], step: 0.27, glide: -5, gain: 0.019, pan: -0.8, attack: 0.01, release: 0.1 },
    // A blue tit: two thin notes and a trill.
    { wave: 'sine', scatter: 0.02, notes: [6900, 0, 6900, 0, 0, 5000, 5000, 5000, 5000, 5000, 5000], step: 0.075, glide: -2, gain: 0.018, pan: 0.85, attack: 0.008, release: 0.055 },
    // A cuckoo, far off.
    { wave: 'sine', scatter: 0.02, notes: [650, 500, 0, 0, 650, 500, 0, 0, 650, 500], step: 0.33, gain: 0.02, pan: 0.1, attack: 0.05, release: 0.22 },
  ],
}

// Dry leaves that stir now and then, on a wind lower than winter's.
const LEAVES: ThemeAmbience = {
  reverb: 0.2,
  layers: [
    { wave: 'brown', drone: true, gain: 0.15, filter: { type: 'lowpass', hz: 200, to: 340 }, tremolo: { hz: 0.05, depth: 0.7 } },
    { wave: 'pink', scatter: 0.09, gain: 0.1, pan: -0.4, attack: 0.7, release: 1.6, filter: { type: 'bandpass', hz: 1700, to: 1100 }, tremolo: { hz: 9, depth: 0.5 } },
    { wave: 'pink', scatter: 0.06, gain: 0.085, pan: 0.5, attack: 0.9, release: 2, filter: { type: 'bandpass', hz: 2300, to: 1500 }, tremolo: { hz: 7, depth: 0.6 } },
  ],
}

const CUES: ThemeSound['cues'] = {
  send: { layers: [{ wave: 'triangle', notes: ['G4', 'D5'], step: 0.06, gain: 0.16, release: 0.12 }] },
  done: { reverb: 0.2, layers: [{ wave: 'triangle', notes: ['G4', 'B4', 'D5', 'G5'], step: 0.08, gain: 0.18, release: 0.3 }] },
  ask: { reverb: 0.2, layers: [{ wave: 'triangle', notes: ['D5', 'G5'], step: 0.16, gain: 0.22, release: 0.35 }] },
  error: { reverb: 0.1, layers: [{ wave: 'triangle', notes: ['D4', 'B3'], step: 0.14, gain: 0.22, release: 0.35 }] },
}

export const pixelAlmanac: Flair = {
  messages: {
    light: {
      'bg-user-message': '#fbf4e2',
      'text-user-message': '#141a28',
      'bg-assistant-message': '#e2f0f6',
      'text-assistant-message': '#141a28',
    },
    dark: {
      'bg-user-message': '#222b4d',
      'text-user-message': '#f1ecdf',
      'bg-assistant-message': '#172036',
      'text-assistant-message': '#f1ecdf',
    },
  },
  style: {
    Heading: { color: 'text-accent' },
    UserMessage: {
      color: 'text-user-message',
      backgroundColor: 'bg-user-message',
      paddingX: 18,
      paddingY: 12,
      fill: {
        vector: {
          viewBox: [48, 48],
          slice: 12,
          paths: [
            { d: pixelWindow(0), color: '#3b2a24' },
            { d: pixelWindow(2), color: FRAME },
            { d: pixelWindow(4), color: 'bg-user-message' },
            // A brass stud in each corner of the wooden frame.
            { d: 'M4 4H8V8H4ZM40 4H44V8H40ZM4 40H8V44H4ZM40 40H44V44H40Z', color: STUD },
          ],
        },
      },
    },
    AssistantMessage: PLAIN_REPLY,
  },
  soundByScene: {
    spring: { ambience: BIRDS, cues: CUES },
    autumn: { ambience: LEAVES, cues: CUES },
    winter: { ambience: WIND, cues: CUES },
    summer: { ambience: CRICKETS, cues: CUES },
  },
}
