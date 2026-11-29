import type { Pose } from '../choose'

// What a drawing is asked to show. `isAwake` is false while Claude is idle: the pet naps.
export type Look = { pose: Pose; isAwake: boolean }

// The sheet a look plays: the effort's pose while awake, the nap while idle, or the
// nap beside a lantern turned low after an xhigh/max turn.
export type Mood = Pose | 'asleep' | 'lantern-nap'

// One pixel-art animation: `frames` frames side by side, as SVG paths in art pixels
// (no embedded image: the desktop's interactive Svg mode scrubs <image> out), played at `fps`.
// Made by art/generate.py; see art/ART.md for the look. `hover`, on the pet's own
// sheets, is the pixels the face repaints while the pointer is over the pet: paths in
// the same frame layout, laid over `svg` and shown by a CSS :hover rule.
export type Sheet = { frames: number; fps: number; svg: string; hover?: string }

// One species' drawing. Each species is one file in this folder; ./index.ts holds the
// species x pose matrix, so new art replaces a file without touching how the model
// or the effort are read.
export type SpeciesArt = {
  // Read out in the drawing's alt text: "a fly agaric".
  name: string
  // Desktop: one animation per mood, motion and effects drawn into the frames.
  sheets: Record<Mood, Sheet>
  // The terminal's one-line pet, such as "(o.o)"; `isDozing` shuts the eyes.
  face: (look: Look, isDozing: boolean) => string
  // The terminal colour of `face` (an Ink colour name or #hex).
  color: string
  // Played once on each tool call (Haiku's puffball puffs). Desktop: a sheet played
  // once in its own Svg over the pet, moved to where the pore is in the frame the
  // pet's loop is on (`pores[mood][frame]`, art pixels from where the sheet draws it).
  // Terminal: text beside the face.
  toolCall?: { sheet: Sheet; pores: Record<Mood, ReadonlyArray<readonly [number, number]>>; text: string }
}

// One terminal frame of a pose: text before and after the face.
export type Frame = { lead: string; trail: string; isDozing?: boolean }

// How a pose moves on the terminal, the same for every species. (Desktop motion is
// drawn into each species' sheets.)
export type PoseArt = {
  // The frames played in a loop, and how many clock ticks each one stays.
  frames: (isAwake: boolean) => readonly Frame[]
  ticksPerFrame: (isAwake: boolean) => number
}
