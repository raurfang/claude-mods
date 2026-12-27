// Factory Floor: the person's message is a riveted steel nameplate with a strip of hazard tape
// down its left side. Replies stay plain, since they are read all day.

import type { Flair } from '../lib/flair'

const HAZARD = '#f2b705'
const INK = '#1b1c1e'

// A rivet centred at x, y: its body, and the light it catches from the top left.
const rivet = (x: number, y: number) =>
  [
    { d: `M${x - 2.5} ${y}a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0Z`, color: '#7b7f85' },
    { d: `M${x - 1.7} ${y - 0.6}a1.1 1.1 0 1 0 2.2 0a1.1 1.1 0 1 0 -2.2 0Z`, color: '#d3d5d8' },
  ] as const


export const factoryFloor: Flair = {
  messages: {
    light: {
      'bg-user-message': '#d9d6cf',
      'text-user-message': '#1b1c1e',
      'bg-assistant-message': '#efeeea',
      'text-assistant-message': '#1b1c1e',
    },
    dark: {
      'bg-user-message': '#34383c',
      'text-user-message': '#f1ece2',
      'bg-assistant-message': '#202225',
      'text-assistant-message': '#f1ece2',
    },
  },
  style: {
    Heading: { color: 'text-accent', letterSpacing: 0.5 },
    UserMessage: {
      color: 'text-user-message',
      // Under the words alone: no text is readable on both colours of the tape, so the app asks
      // for it. The plate's own colour, so it does not show.
      backgroundColor: 'bg-user-message',
      shadow: { y: 1, blur: 3, color: '#0006' },
      paddingTop: 10,
      paddingRight: 20,
      paddingBottom: 10,
      paddingLeft: 24,
      fill: {
        vector: {
          viewBox: [60, 36],
          // The rivets sit in the corners, one period of the tape in the left edge.
          slice: [12, 14, 12, 18],
          repeat: true,
          paths: [
            { d: 'M3 0H57L60 3V33L57 36H3L0 33V3Z', color: '#73777d' },
            { d: 'M3.4 1H56.6L59 3.4V32.6L56.6 35H3.4L1 32.6V3.4Z', color: 'bg-user-message' },
            { d: 'M3.4 1H56.6L57.6 2H2.4Z', color: '#ffffff38' },
            { d: 'M4 12H10V24H4Z', color: HAZARD },
            { d: 'M4 18L10 12V18L4 24Z', color: INK },
            ...rivet(7, 6.5),
            ...rivet(53, 6.5),
            ...rivet(7, 29.5),
            ...rivet(53, 29.5),
          ],
        },
      },
    },
    // The ground keeps the scene from showing through the words. It is the page's own colour, so it
    // does not show, and side padding would read as a stray indent beside the app's other rows.
    AssistantMessage: { color: 'text-assistant-message', backgroundColor: 'bg-assistant-message', radius: 3, paddingX: 0, paddingY: 4 },
    ToolUse: { color: 'text-secondary', backgroundColor: 'surface-1', fontFamily: ['mono'], radius: 2, paddingX: 10, paddingY: 4 },
  },
  // The next hall at work: a motor's hum, a press that lands far off and a breath of steam.
  sound: {
    ambience: {
      reverb: 0.5,
      layers: [
        { wave: 'brown', drone: true, gain: 0.08, filter: { type: 'lowpass', hz: 170 } },
        { wave: 'triangle', drone: true, notes: [98, 147], gain: 0.018, tremolo: { hz: 0.07, depth: 0.5 } },
        { wave: 'brown', scatter: 0.06, gain: 0.3, attack: 0.02, release: 0.5, pan: 0.4, filter: { type: 'lowpass', hz: 320, to: 90 } },
        { wave: 'pink', scatter: 0.025, gain: 0.055, attack: 0.15, release: 1.1, pan: 0.5, filter: { type: 'bandpass', hz: 2600, to: 1400 } },
      ],
    },
    cues: {
      send: { layers: [{ wave: 'bell', notes: ['D4'], gain: 0.2, attack: 0.002, release: 0.12 }, { wave: 'brown', gain: 0.25, attack: 0.002, release: 0.07, filter: { type: 'lowpass', hz: 700, to: 200 } }] },
      done: { reverb: 0.3, layers: [{ wave: 'bell', notes: ['D4', 'A4'], step: 0.14, gain: 0.14, release: 0.6 }] },
      ask: { reverb: 0.3, layers: [{ wave: 'bell', notes: ['A4', 'A4'], step: 0.2, gain: 0.16, release: 0.4 }] },
      error: { reverb: 0.2, layers: [{ wave: 'saw', notes: ['D3', 'D3'], step: 0.24, gain: 0.4, release: 0.22, filter: { type: 'lowpass', hz: 700 } }] },
    },
  },
}
