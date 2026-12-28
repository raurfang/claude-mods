// What a look shows in the row of the chat where Claude works: a strip drawn for its scene
// (art/work-row) and the seconds of the turn. A look from the library has no strip and keeps the
// app's row.

import { atom, type EngineInterface, read, type Timer, update } from 'claude-code'

import { STRIPS } from '../looks/strips.generated'
import { isBusy, timeNow } from './apply'
import { sceneKey } from './scene-key'

export const STRIP_WIDTH = 112

export const STRIP_HEIGHT = 18

const BY_KEY: ReadonlyMap<string, string> = new Map(
  Object.entries(STRIPS).map(([name, source]) => {
    const [look = '', scene = ''] = name.split('/')

    return [sceneKey(look, scene), source]
  }),
)

// register.tsx declares the same atom; change the shape tag in both when TurnState changes.
const turnAtom = atom({ plugin: 'looks', key: 'turn' } as const, null, { shape: 'turn-1' })

let timer: Timer | undefined
// Whether a row has shown a strip in this turn. Until one has, a tick writes nothing: the terminal and a
// look with no strip have no count to draw.
let isShown = false

export function stripFor(key: string): string | undefined {
  return BY_KEY.get(key)
}

export function timeRun(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)

  return `${hours > 0 ? `${hours}h ` : ''}${minutes > 0 ? `${minutes % 60}m ` : ''}${seconds % 60}s`
}

function stop(): void {
  timer?.cancel()
  timer = undefined
}

// The seconds for a row that shows a strip, which starts the ticks. From the time now, not from the
// ticks, so neither a row that comes late nor a computer that slept leaves it behind.
export async function secondsShown($: EngineInterface, since: number): Promise<number> {
  isShown = true

  return Math.max(0, Math.floor((await timeNow($) - since) / 1_000))
}

// Each tick writes the seconds, and the write draws the row again.
async function count($: EngineInterface, since: number): Promise<void> {
  const tick = async () => {
    if (!isShown) {
      return
    }
    const seconds = await secondsShown($, since)

    await update($, turnAtom, turn => (turn === null || turn.since !== since ? turn : { since, seconds }))
  }

  stop()
  isShown = false
  await update($, turnAtom, () => ({ since, seconds: 0 }))
  try {
    timer = $.clock.every(1_000, tick)
  } catch (error) {
    // The row then shows no seconds, rather than a count that stands.
    await update($, turnAtom, () => null)
    $.ui.log(`looks: the work row shows no seconds: ${String(error)}`)
  }
}

export async function startTurn($: EngineInterface): Promise<void> {
  await count($, await timeNow($))
}

export async function endTurn($: EngineInterface): Promise<void> {
  stop()
  await update($, turnAtom, () => null)
}

// A reload of the mod loses the timer and keeps the state: goes on with the turn that still runs, and
// drops the count of one that is over.
export async function resumeTurn($: EngineInterface): Promise<void> {
  const turn = await read($, turnAtom)

  if (turn !== null) {
    await (await isBusy($) ? count($, turn.since) : endTurn($))
  }
}
