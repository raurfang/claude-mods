// Which pet to draw: the model picks the species (or a random pick, with the randomSpecies
// option on), the effort picks how it moves.
// Pure functions, no drawing: the art lives in ./art and reads only Species and Pose.

import type { Species } from '../../types'

export type { Species } from '../../types'
export type Pose = 'drowsy' | 'hop' | 'bounce' | 'lantern'
export type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max'

const BY_FAMILY: ReadonlyArray<readonly [string, Species]> = [
  ['opus', 'fly-agaric'],
  ['sonnet', 'chanterelle'],
  ['haiku', 'puffball'],
  ['fable', 'morel'],
]

// Model names come in many spellings ("claude-opus-5-5", "opus", "Opus 5.5",
// "us.anthropic.claude-sonnet-...", "claude-opus-4-1[1m]"): match the family name.
export function speciesFor(model: string | null | undefined): Species {
  const name = (model ?? '').toLowerCase()
  for (const [family, species] of BY_FAMILY) {
    if (name.includes(family)) {
      return species
    }
  }

  return 'button'
}

export const ALL_SPECIES: readonly Species[] = ['fly-agaric', 'chanterelle', 'puffball', 'morel', 'button']

// Any of the five, the button mushroom included. `roll` is in [0, 1), as Math.random gives.
export function randomSpecies(roll: number = Math.random()): Species {
  const index = Math.min(ALL_SPECIES.length - 1, Math.max(0, Math.floor(roll * ALL_SPECIES.length)))

  return ALL_SPECIES[index] ?? 'button'
}

// A stored pick from an older version may be gone from the list: treat it as no pick.
export function isSpecies(value: unknown): value is Species {
  return typeof value === 'string' && (ALL_SPECIES as readonly string[]).includes(value)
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
