// The seven-segment clock a look can name (`"clock": "seven-segment"`, allowlisted in the
// checker's CLOCKS). Its scene draws every segment unlit and each lit segment hidden, classed
// `s<position><segment>` (position 0-3 for H H M M, segment a-g), with the mark /*clock*/ once in
// its <style>; the mod writes the rule that shows the current time's segments at the mark.

import { inPart, partAt } from './daypart'
import type { LoadedLook } from './load'

export const SEVEN_SEGMENT = 'seven-segment'

export const CLOCK_MARK = '/*clock*/'

// The segments each digit lights.
export const DIGIT_SEGMENTS = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg']

// The rule that lights HH:MM, 24-hour, in local time.
export function clockRule(now: Date): string {
  const digits = `${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`
  const classes = [...digits].flatMap((digit, position) =>
    [...(DIGIT_SEGMENTS[Number(digit)] ?? '')].map(segment => `.s${position}${segment}`),
  )

  return `${classes.join(',')}{display:inline}`
}

// Milliseconds to the next minute's start, plus a little so the redraw lands inside it.
export function msToNextMinute(now: number): number {
  return 60_000 - (now % 60_000) + 50
}

// A clocked scene as it reads at `now`: the rule at the mark, and the time in the alt text.
export function clockedScene<S extends { source: string; alt: string }>(scene: S, now: Date): S {
  const time = `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`

  return { ...scene, source: scene.source.replace(CLOCK_MARK, clockRule(now)), alt: `${scene.alt} The clock reads ${time}.` }
}

type Timed = Pick<LoadedLook, 'scene' | 'clock'>

// Whether the look's scene changes with the time: it shows a clock or the part of the day.
export function isTimed({ scene, clock }: Timed): boolean {
  return scene !== undefined && (clock === SEVEN_SEGMENT || partAt(scene.key, new Date(0)) !== undefined)
}

// The look's scene as it reads at `now`.
export function sceneAt({ scene, clock }: Timed, now: Date): LoadedLook['scene'] {
  if (scene === undefined) {
    return undefined
  }
  const part = partAt(scene.key, now)
  const lit = part === undefined ? scene : inPart(scene, part)

  return clock === SEVEN_SEGMENT ? clockedScene(lit, now) : lit
}
