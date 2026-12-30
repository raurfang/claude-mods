// The species x pose matrix: which drawing each species uses, how each pose moves,
// and how the two are put together for desktop (a pixel-art sprite sheet stepped by
// SMIL inside one SVG) and the terminal (one line of text per clock tick). The look, model
// and effort logic is in ../choose.ts; the art comes from art/generate.py.

import type { Pose, Species } from '../choose'
import { arcade } from './arcade'
import { bear } from './bear'
import { button } from './button'
import { chanterelle } from './chanterelle'
import { cup } from './cup'
import { flyAgaric } from './fly-agaric'
import { fox } from './fox'
import { led } from './led'
import { morel } from './morel'
import { owl } from './owl'
import { plant } from './plant'
import { puffball } from './puffball'
import { robot } from './robot'
import { FRAME } from './sheets/frame.generated'
import { HEARTS } from './sheets/hearts.generated'
import type { Feeling, Frame, Look, Mood, Outfit, PoseArt, Sheet, SpeciesArt } from './types'
import { zebra } from './zebra'

export type { Feeling, Frame, Look, Mood, Outfit, PoseArt, RowSheet, Sheet, SpeciesArt } from './types'

export const SPECIES: Record<Species, SpeciesArt> = {
  'fly-agaric': flyAgaric,
  chanterelle,
  puffball,
  morel,
  button,
  robot,
  owl,
  arcade,
  led,
  plant,
  zebra,
  cup,
  fox,
  bear,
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

// The terminal's feelings: the eyes put in place of the species' own, and the frames.
const FEELINGS: Record<Feeling, { eye: string; frames: readonly Frame[] }> = {
  cheer: {
    eye: '^',
    frames: [
      { lead: ' ', trail: " *'." },
      { lead: '', trail: ' .*' },
    ],
  },
  sad: {
    eye: ';',
    frames: [
      { lead: '', trail: ' ,' },
      { lead: '', trail: ' .' },
    ],
  },
}

// The terminal's call: it hops with a hand up. A face that ends in a raised arm has that hand already.
const CALL_FRAMES: readonly Frame[] = [
  { lead: ' ', trail: '/ !' },
  { lead: '', trail: '~ !' },
]

// One CSS pixel per art pixel, so an art pixel is a whole number of screen pixels.
export const PET_WIDTH = FRAME.width
export const PET_HEIGHT = FRAME.height

// An empty picture that gives the window on the pet's picture its size: a Box's own
// sizes count in character cells, an Svg's in pixels.
export const PET_WINDOW = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PET_WIDTH} ${PET_HEIGHT}" width="${PET_WIDTH}" height="${PET_HEIGHT}"></svg>`

// Svg.source is capped at this many characters; the tests hold every sheet to it.
export const SOURCE_LIMIT = 131_072

// Which sheet a look plays: the call while Claude waits for the person; a feeling while there is one; the pose while awake; asleep, the nap, with the lantern
// set down beside it after an xhigh/max turn (the terminal's " [.]").
export function moodOf(look: Look): Mood {
  if (look.isCalling) {
    return 'call'
  }
  if (look.feeling) {
    return look.feeling
  }
  if (look.isAwake) {
    return look.pose
  }

  return look.pose === 'lantern' ? 'lantern-nap' : 'asleep'
}

// A sheet stepping left one frame at a time behind a frame-sized viewBox. Discrete
// steps: no in-between positions, so frames never smear. `once` plays it a single time
// and stops on the last frame (the tool-call puff ends on an empty one). `over` is a second
// picture laid out the same, moved by the same clock.
function play(sheet: Sheet, height: number, once = false, over?: string): string {
  const steps = Array.from({ length: sheet.frames }, (_, i) => `${-i * PET_WIDTH} 0`).join(';')
  const seconds = (sheet.frames / sheet.fps).toFixed(3)
  const image = (png: string) =>
    `<image width="${sheet.frames * PET_WIDTH}" height="${height}" image-rendering="pixelated" href="data:image/png;base64,${png}"/>`
  const repeat = once ? 'repeatCount="1" fill="freeze"' : 'repeatCount="indefinite"'

  return (
    `<g><animateTransform attributeName="transform" type="translate" ` +
    `values="${steps}" dur="${seconds}s" calcMode="discrete" ${repeat}/>` +
    `${image(sheet.png)}${over === undefined ? '' : image(over)}</g>`
  )
}

function svgOf(body: string, height: number): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PET_WIDTH} ${height}" width="${PET_WIDTH}" height="${height}" overflow="hidden">` +
    `${body}</svg>`
  )
}

// The desktop pet: one SVG, animated by SMIL inside it, so it costs nothing after the
// draw. The source depends on the species and the look alone: the desktop keeps an
// Svg's picture, and its loop, only while the source stays the same. It is two pets
// high, the hovered one above the plain one on the same clock; the band shows one half
// of it through a window and a hover moves it to the other (art/ART.md, "Hover").
// Never draw it with isInteractive: that mode scrubs the PNG out.
export function mascotSvg(species: Species, look: Look): string {
  const sheet = SPECIES[species].sheets[moodOf(look)]

  return svgOf(play(sheet, PET_HEIGHT * 2, false, outfitOf(species, look)?.png), PET_HEIGHT * 2)
}

// What the pet wears over the sheet this look plays; null before the first gift.
export function outfitOf(species: Species, look: Look): Outfit | null {
  return SPECIES[species].outfits[(look.outfit ?? 0) - 1]?.[moodOf(look)] ?? null
}

// The tool-call puff of a species that has one, as its own SVG to lay over the pet;
// null for the others. The pet's loop keeps running under it, so the puff starts
// from the pore where the loop is: `loopMs` is how long the pet's current SVG had
// been playing when the call came. `call` numbers the call, so the next call's
// source differs and the puff plays again. 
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
    `<g id="puff-${call}" transform="translate(${dx} ${dy})">${play(toolCall.sheet, PET_HEIGHT, true)}</g>`,
    PET_HEIGHT,
  )
}

// How long the hearts on a pet play, in milliseconds: the sheet, once.
export const HEARTS_MS = Math.round((HEARTS.frames / HEARTS.fps) * 1000)

// The hearts on a pet, as their own SVG to lay over the pet, the same for every
// species: they rise beside the cap, clear of the body, so they need no anchor.
// `petAt` (when the pet came) tells two pets apart, so the next pet's source differs
// and the hearts play again. (An id, since the desktop's scrub strips data-*.)
export function heartsSvg(petAt: number): string {
  return svgOf(`<g id="hearts-${Math.floor(petAt)}">${play(HEARTS, PET_HEIGHT, true)}</g>`, PET_HEIGHT)
}

// How long each feeling plays, in milliseconds: its sheet, once. Every species has the
// same number of frames.
const feelingMs = ({ frames, fps }: Sheet): number => Math.round((frames / fps) * 1000)
export const FEELING_MS: Record<Feeling, number> = {
  cheer: feelingMs(flyAgaric.sheets.cheer),
  sad: feelingMs(flyAgaric.sheets.sad),
}

export type TerminalPet = { lead: string; face: string; trail: string; color: string }

// The terminal pet at clock tick `tick`. `isPuffing` adds the species' toolCall text.
export function terminalPet(species: Species, look: Look, tick: number, isPuffing = false): TerminalPet {
  const art = SPECIES[species]
  const pose = POSES[look.pose]
  const feeling = look.feeling && !look.isCalling ? FEELINGS[look.feeling] : null
  const frames = look.isCalling ? CALL_FRAMES : feeling?.frames ?? pose.frames(look.isAwake)
  const ticksPerFrame = look.isCalling ? 2 : feeling ? 1 : pose.ticksPerFrame(look.isAwake)
  const frame: Frame = frames[Math.floor(Math.max(0, tick) / ticksPerFrame) % frames.length] ?? { lead: '', trail: '' }
  const face = feeling
    ? art.face(look, false).replace(/[oO]/g, feeling.eye)
    : art.face(look, frame.isDozing ?? !(look.isAwake || look.isCalling))
  const trail = face.endsWith('/') && frame.trail.startsWith('/') ? frame.trail.slice(1) : frame.trail
  const puff = isPuffing && art.toolCall ? ` ${art.toolCall.text}` : ''

  return {
    lead: frame.lead,
    face,
    trail: trail + puff,
    color: art.color,
  }
}
