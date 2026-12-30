import type { Feeling } from '../../../types'
import type { Pose } from '../choose'

export type { Feeling } from '../../../types'

// What a drawing is asked to show. `isAwake` is false while Claude is idle: the pet naps.
// A `feeling` after a test run comes before both, for as long as it plays. `outfit` counts the
// gifts petting has earned (../outfit.ts); the desktop pet wears them.
// `isCalling` while Claude waits for the person comes before everything else.
export type Look = { pose: Pose; isAwake: boolean; feeling?: Feeling | null; isCalling?: boolean; outfit?: number }

// The sheet a look plays: the effort's pose while awake, the nap while idle, or the
// nap beside a lantern turned low after an xhigh/max turn; or a feeling, played once; or the call.
export type Mood = Pose | 'asleep' | 'lantern-nap' | Feeling | 'call'

// One pixel-art animation: `frames` frames side by side in one base64 PNG, one image
// pixel per art pixel, played at `fps`. Made by art/generate.py; see art/ART.md for the
// look. A pet's own sheet is two frames high: the hovered pet above the plain one.
export type Sheet = { frames: number; fps: number; png: string }

// The same animation as painted rows, for the pet beside the message box, which can draw no
// picture (art/rows.py has the format). A pet's `pictures` are the hovered frames, then the
// plain ones.
export type RowSheet = Painted & { frames: number; fps: number }
export type Painted = { colours: string; rows: string; pictures: string }

// What a pet wears over one of its sheets, transparent elsewhere: as a PNG laid out like the
// sheet, and as painted rows. Those hold each picture once; `order` has one digit (art/rows.py)
// for each picture of the pet's own RowSheet.
export type Outfit = Painted & { png: string; order: string }

// One species' drawing. Each species is one file in this folder; ./index.ts holds the
// species x pose matrix, so new art replaces a file without touching how the look, the
// model or the effort are read.
export type SpeciesArt = {
  // Read out in the drawing's alt text, with its article: "a fly agaric mushroom-person".
  name: string
  // Desktop: one animation per mood, motion and effects drawn into the frames.
  sheets: Record<Mood, Sheet>
  // The same as painted rows, for the pet beside the message box.
  rows: Record<Mood, RowSheet>
  // Desktop: what it wears with one gift, with two and with all three.
  outfits: ReadonlyArray<Record<Mood, Outfit>>
  // The terminal's one-line pet, such as "(o.o)"; `isDozing` shuts the eyes.
  face: (look: Look, isDozing: boolean) => string
  // The terminal colour of `face` (an Ink colour name or #hex).
  color: string
  // Played once on each tool call (Haiku's puffball puffs). Desktop: a sheet played
  // once in its own Svg over the pet, moved to where the pore is in the frame the
  // pet's loop is on (`pores[mood][frame]`, art pixels from where the sheet draws it).
  // Terminal: text beside the face.
  toolCall?: { sheet: Sheet; rows: RowSheet; pores: Record<Mood, ReadonlyArray<readonly [number, number]>>; text: string }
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
