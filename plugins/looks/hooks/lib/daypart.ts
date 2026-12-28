// The part of the day a scene shows. Pixel Almanac's scenes hold rules for four parts, each under
// the part's name as a class (art/almanac/generate.py); the mod puts that class on the root by the
// hour. With none a scene reads as day in light mode and as night in dark mode. The part never
// changes the mode.

import { sceneKey } from './scene-key'

export type Daypart = 'morning' | 'day' | 'evening' | 'night'

const SAID: Readonly<Record<Daypart, string>> = {
  morning: 'in the morning',
  day: 'by day',
  evening: 'in the evening',
  night: 'at night',
}

// The local hours each part starts at. They follow the season alone, not where the computer is.
const STARTS: Readonly<Record<string, Readonly<Record<Daypart, number>>>> = {
  [sceneKey('pixel-almanac', 'spring')]: { morning: 5, day: 8, evening: 18, night: 21 },
  [sceneKey('pixel-almanac', 'summer')]: { morning: 4, day: 7, evening: 19, night: 22 },
  [sceneKey('pixel-almanac', 'autumn')]: { morning: 6, day: 9, evening: 16, night: 19 },
  [sceneKey('pixel-almanac', 'winter')]: { morning: 7, day: 9, evening: 15, night: 17 },
}

// Undefined for a scene that has no parts of the day.
export function partAt(key: string, now: Date): Daypart | undefined {
  const starts = Object.hasOwn(STARTS, key) ? STARTS[key] : undefined
  const hour = now.getHours()

  if (starts === undefined) {
    return undefined
  }
  if (hour < starts.morning || hour >= starts.night) {
    return 'night'
  }

  return hour < starts.day ? 'morning' : hour < starts.evening ? 'day' : 'evening'
}

export function inPart<S extends { source: string; alt: string }>(scene: S, part: Daypart): S {
  return { ...scene, source: scene.source.replace('<svg ', `<svg class="${part}" `), alt: `${scene.alt}, ${SAID[part]}` }
}
