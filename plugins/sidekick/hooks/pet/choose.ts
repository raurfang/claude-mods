// Which pet to draw: the look's character where it has one, else a mushroom, which the model
// picks (or a random pick, with the randomSpecies option on). The effort picks how it moves.
// Pure functions, no drawing: the art lives in ./art and reads only Species and Pose.

import type { Character, Mushroom } from '../../types'

export type { Character, Mushroom, Species } from '../../types'
export type Pose = 'drowsy' | 'hop' | 'bounce' | 'lantern'
export type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max'

// The bundled looks of the looks mod that have a character, by id. Mushroom Desk has none on purpose:
// a mushroom suits it best. The plant drawn for Candy Console (`plant`) waits for another look.
const BY_LOOK: ReadonlyMap<string, Character> = new Map([
  ['factory-floor', 'robot'],
  ['night-transit', 'owl'],
  ['night-drive', 'arcade'],
  ['night-drive-vector', 'arcade'],
  ['breadboard', 'led'],
  ['candy-console', 'cup'],
  ['datamatics', 'zebra'],
  ['pixel-almanac', 'fox'],
  ['winter-cottage', 'bear'],
  ['winter-cottage-painted', 'bear'],
])

// The author in the ref of a bundled look's library copy.
const LOOKS_AUTHOR = 'raurfang/'

// A look of the same name by another author is another look: it has no character. The looks mod
// wrote the ref, so its type is checked here.
export function characterFor(ref: string | null | undefined): Character | null {
  if (typeof ref !== 'string') {
    return null
  }

  return BY_LOOK.get(ref.startsWith(LOOKS_AUTHOR) ? ref.slice(LOOKS_AUTHOR.length) : ref) ?? null
}

const BY_FAMILY: ReadonlyArray<readonly [string, Mushroom]> = [
  ['opus', 'fly-agaric'],
  ['sonnet', 'chanterelle'],
  ['haiku', 'puffball'],
  ['fable', 'morel'],
]

// Model names come in many spellings ("claude-opus-5-5", "opus", "Opus 5.5",
// "us.anthropic.claude-sonnet-...", "claude-opus-4-1[1m]"): match the family name.
export function speciesFor(model: string | null | undefined): Mushroom {
  const name = (model ?? '').toLowerCase()
  for (const [family, species] of BY_FAMILY) {
    if (name.includes(family)) {
      return species
    }
  }

  return 'button'
}

export const MUSHROOMS: readonly Mushroom[] = ['fly-agaric', 'chanterelle', 'puffball', 'morel', 'button']

// Any of the five, the button mushroom included. `roll` is in [0, 1), as Math.random gives.
export function randomMushroom(roll: number = Math.random()): Mushroom {
  const index = Math.min(MUSHROOMS.length - 1, Math.max(0, Math.floor(roll * MUSHROOMS.length)))

  return MUSHROOMS[index] ?? 'button'
}

// A stored pick from an older version may be gone from the list: treat it as no pick.
export function isMushroom(value: unknown): value is Mushroom {
  return typeof value === 'string' && (MUSHROOMS as readonly string[]).includes(value)
}

const LEVELS: readonly Effort[] = ['low', 'medium', 'high', 'xhigh', 'max']

// turn.step's effort is a level or, on internal builds, a number: keep levels only.
export function effortLevel(value: unknown): Effort | null {
  return typeof value === 'string' && (LEVELS as readonly string[]).includes(value) ? (value as Effort) : null
}

// No effort seen yet (before the first request, or a model without effort): the normal hop.
export function poseFor(effort: Effort | null | undefined): Pose {
  switch (effort) {
    case 'low':
      return 'drowsy'
    case 'high':
      return 'bounce'
    case 'xhigh':
    case 'max':
      return 'lantern'
    default:
      return 'hop'
  }
}
