// The demo fight behind `/spore-buddy fight`: sample monsters on fake files, played
// through the same rules a real review and real edits use.
import { applyEdit, applyReport, effectiveStanding, marchAll, standing } from './rules'
import type { Fight, Finding, Hunk, Monster } from './types'

// No real edit path ends with a file under this directory, so demo monsters fall only
// to the demo commands, a send-off, a new review or the wander-off.
export const DEMO_DIR = '__spore-buddy-demo__/'

// One finding per kind. The beetle comes first, so it is the boss by position; the
// others are CONFIRMED, so they are medium.
export function demoFindings(): Finding[] {
  const sample = (file: string, line: number, category: string, summary: string): Finding => ({
    file: DEMO_DIR + file,
    line,
    summary,
    category,
    verdict: 'CONFIRMED',
  })

  return [
    sample('boss.ts', 40, 'correctness', 'Sample bug: a beetle boss'),
    sample('slow.ts', 30, 'efficiency', 'Sample slowdown: a snail'),
    sample('spooky.test.ts', 20, 'test coverage', 'Sample test gap: a ghost'),
    sample('mess.ts', 10, 'maintainability', 'Sample mess: a slime'),
  ]
}

export const isDemo = (m: Monster): boolean => m.file.startsWith(DEMO_DIR)

// The first demo monster still standing (idle or hit, not on its way out), or undefined
// when no demo fight is on.
export function firstDemo(fight: Fight, now: number): Monster | undefined {
  return standing(fight, now).find(m => isDemo(m) && effectiveStanding(m, now))
}

const pathOf = (m: Monster): string => '/' + m.file
const hunk = (line: number, lines: string[]): Hunk => ({ oldStart: line, oldLines: 1, newStart: line, newLines: 1, lines })

// Start the sample fight. Monsters already standing march off first, so a second
// `/spore-buddy fight` is a fresh fight and not a re-review that changes nothing.
export function startDemo(fight: Fight, now: number): Fight {
  return applyReport(marchAll(fight, now), demoFindings(), now)
}

// An edit elsewhere in the first demo monster's file: it takes 1 HP.
export function demoHit(fight: Fight, now: number): Fight {
  const m = firstDemo(fight, now)
  if (!m) return fight
  const far = (m.line ?? 1) + 100

  return applyEdit(fight, pathOf(m), [hunk(far, ['-old', '+new'])], now)
}

// An edit over the first demo monster's line: it is knocked out.
export function demoKnockOut(fight: Fight, now: number): Fight {
  const m = firstDemo(fight, now)
  if (!m) return fight

  return applyEdit(fight, pathOf(m), [hunk(m.line ?? 1, ['-old', '+new'])], now)
}
