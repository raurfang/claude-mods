// The species x pose matrix: which drawing each species uses, how each pose moves,
// and how the two are put together for desktop (a pixel-art sprite sheet stepped by
// SMIL inside one SVG) and the terminal (one line of text per clock tick). The model
// and effort logic is in ../choose.ts; the art comes from art/generate.py.

import type { Pose, Species } from '../choose'
import { button } from './button'
import { chanterelle } from './chanterelle'
import { flyAgaric } from './fly-agaric'
import { morel } from './morel'
import { puffball } from './puffball'
import { FRAME } from './sheets/frame.generated'
import { HEARTS } from './sheets/hearts.generated'
import type { Frame, Look, Mood, PoseArt, Sheet, SpeciesArt } from './types'

export type { Frame, Look, Mood, PoseArt, Sheet, SpeciesArt } from './types'

export const SPECIES: Record<Species, SpeciesArt> = {
  'fly-agaric': flyAgaric,
  chanterelle,
  puffball,
  morel,
  button,
}

// The terminal redraws the pet on a clock tick this long (about 3 frames a second).
export const TICK_MS = 300

const NAP_FRAMES: readonly Frame[] = [
  { lead: '', trail: ' z', isDozing: true },
  { lead: '', trail: ' zZ', isDozing: true },
]

export const POSES: Record<Pose, PoseArt> = {
  // Effort low: half asleep, a slow sway and one "z".
  drowsy: {
    frames: isAwake =>
      isAwake
        ? [
            { lead: '', trail: ' z' },
            { lead: ' ', trail: ' z' },
            { lead: ' ', trail: ' z', isDozing: true },
            { lead: '', trail: ' z' },
          ]
        : NAP_FRAMES,
    ticksPerFrame: () => 4,
  },
  // Effort medium, or none seen yet: the normal hop.
  hop: {
    frames: isAwake =>
      isAwake
        ? [
            { lead: ' ', trail: '' },
            { lead: '', trail: ' ' },
          ]
        : NAP_FRAMES,
    ticksPerFrame: isAwake => (isAwake ? 2 : 4),
  },
  // Effort high: a faster hop, spores drifting off the cap.
  bounce: {
    frames: isAwake =>
      isAwake
        ? [
            { lead: ' ', trail: ' .' },
            { lead: '', trail: '  ·' },
            { lead: ' ', trail: ' ˙ .' },
          ]
        : NAP_FRAMES,
    ticksPerFrame: isAwake => (isAwake ? 1 : 4),
  },
  // Effort xhigh or max: glowing gills, a steady spore stream, a lantern.
  lantern: {
    frames: isAwake =>
      isAwake
        ? [
            { lead: ' ', trail: ' ·˙·˙ [*]' },
            { lead: '', trail: '  ˙·˙· [+]' },
          ]
        : NAP_FRAMES.map(frame => ({ ...frame, trail: ` [.]${frame.trail}` })),
    ticksPerFrame: isAwake => (isAwake ? 1 : 4),
  },
}

// CSS pixels per art pixel: 48x32 art drawn at 96x64.
export const PET_ZOOM = 2
export const PET_WIDTH = FRAME.width * PET_ZOOM
export const PET_HEIGHT = FRAME.height * PET_ZOOM

// Svg.source is capped at this many characters; the tests hold every sheet to it.
export const SOURCE_LIMIT = 131_072

// One frame, in art pixels: the sheets are SVG paths in those units.
const FRAME_W = FRAME.width
const FRAME_H = FRAME.height

// Which sheet a look plays: the pose while awake; asleep, the nap, with the lantern
// set down beside it after an xhigh/max turn (the terminal's " [.]").
export function moodOf(look: Look): Mood {
  if (look.isAwake) {
    return look.pose
  }

  return look.pose === 'lantern' ? 'lantern-nap' : 'asleep'
}

// A sheet in a frame-sized viewport, stepping left one frame at a time. Discrete
// steps: no in-between positions, so frames never smear. `once` plays it a single
// time and stops on the last frame (the tool-call puff ends on an empty one).
function play(sheet: Sheet, once = false): string {
  const steps = Array.from({ length: sheet.frames }, (_, i) => `${-i * FRAME_W} 0`).join(';')
  const seconds = (sheet.frames / sheet.fps).toFixed(3)
  const repeat = once ? 'repeatCount="1" fill="freeze"' : 'repeatCount="indefinite"'

  // The strip slides left one frame at a time and the outer viewBox crops it to one
  // frame. crispEdges keeps each art pixel a hard square at any zoom. The hover
  // layer rides in the same strip, so it is always on the frame the loop is on.
  const hover = sheet.hover ? `<g class="hover">${sheet.hover}</g>` : ''
  return (
    `<g shape-rendering="crispEdges"><animateTransform attributeName="transform" type="translate" ` +
    `values="${steps}" dur="${seconds}s" calcMode="discrete" ${repeat}/>${sheet.svg}${hover}</g>`
  )
}

// The hover layer shows only while the pointer is over the pet. The rule lives in the
// SVG, so a hover changes neither the source nor the alt: the desktop does not reload
// the frame and the loop keeps its place. It needs the interactive Svg mode (image
// mode gets no pointer; docs/research/desktop-svg-compatibility.md).
const HOVER_STYLE = '<style>.hover{display:none}svg:hover .hover{display:inline}</style>'

function svgOf(body: string): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${FRAME_W} ${FRAME_H}" width="${PET_WIDTH}" height="${PET_HEIGHT}" overflow="hidden">` +
    `${body}</svg>`
  )
}

// The desktop pet: one SVG, animated by SMIL inside it, so it costs nothing after the
// draw. The source depends on the species and the look alone: the desktop keeps an
// Svg's frame, and its loop, only while the source stays the same. Hovered, the face
// reacts (art/ART.md, "Hover") without a redraw.
export function mascotSvg(species: Species, look: Look): string {
  return svgOf(HOVER_STYLE + play(SPECIES[species].sheets[moodOf(look)]))
}

// The tool-call puff of a species that has one, as its own SVG to lay over the pet;
// null for the others. The pet's loop keeps running under it, so the puff starts
// from the pore where the loop is: `loopMs` is how long the pet's current SVG had
// been playing when the call came. `call` numbers the call, so the next call's
// source differs and the puff plays again. (An id, since the desktop's scrub strips
// data-* attributes, which would leave two calls' sources the same.)
export function puffSvg(species: Species, look: Look, call: number, loopMs: number): string | null {
  const toolCall = SPECIES[species].toolCall
  if (!toolCall) {
    return null
  }
  const mood = moodOf(look)
  const sheet = SPECIES[species].sheets[mood]
  const frame = Math.floor((Math.max(0, loopMs) / 1000) * sheet.fps) % sheet.frames
  const [dx, dy] = toolCall.pores[mood][frame] ?? [0, 0]

  return svgOf(
    `<g id="puff-${call}" transform="translate(${dx} ${dy})">${play(toolCall.sheet, true)}</g>`,
  )
}

// How long the hearts on a pet play, in milliseconds: the sheet, once.
export const HEARTS_MS = Math.round((HEARTS.frames / HEARTS.fps) * 1000)

// The hearts on a pet, as their own SVG to lay over the pet, the same for every
// species: they rise beside the cap, clear of the body, so they need no anchor.
// `petAt` (when the pet came) tells two pets apart, so the next pet's source differs
// and the hearts play again. (An id, since the desktop's scrub strips data-*.)
export function heartsSvg(petAt: number): string {
  return svgOf(`<g id="hearts-${Math.floor(petAt)}">${play(HEARTS, true)}</g>`)
}

export type TerminalPet = { lead: string; face: string; trail: string; color: string }

// The terminal pet at clock tick `tick`. `isPuffing` adds the species' toolCall text.
export function terminalPet(species: Species, look: Look, tick: number, isPuffing = false): TerminalPet {
  const art = SPECIES[species]
  const pose = POSES[look.pose]
  const frames = pose.frames(look.isAwake)
  const frame: Frame = frames[Math.floor(Math.max(0, tick) / pose.ticksPerFrame(look.isAwake)) % frames.length] ?? {
    lead: '',
    trail: '',
  }
  const puff = isPuffing && art.toolCall ? ` ${art.toolCall.text}` : ''

  return {
    lead: frame.lead,
    face: art.face(look, frame.isDozing ?? !look.isAwake),
    trail: frame.trail + puff,
    color: art.color,
  }
}
