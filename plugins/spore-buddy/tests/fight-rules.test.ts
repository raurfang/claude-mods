import { expect, test } from 'claude-code/testing'
import {
  EMPTY_FIGHT,
  EVENT_MS,
  HIT_MS,
  KO_MS,
  MARCH_MS,
  WANDER_MS,
  applyEdit,
  applyReport,
  battleLine,
  changedLines,
  effective,
  isSendOff,
  marchAll,
  prune,
  standing,
  findingsOf,
  inFile,
  kindOf,
  matchFinding,
  sizesOf,
} from '../hooks/fight/rules'
import { demoKnockOut, firstDemo, startDemo } from '../hooks/fight/demo'
import type { Finding, Fight, Hunk, Monster } from '../hooks/fight/types'

const f = (file: string, extra: Partial<Finding> = {}): Finding => ({ file, summary: 's ' + file, ...extra })

test('kindOf maps categories', () => {
  for (const c of ['correctness', 'security-auth', 'bug-risk']) expect(kindOf(c)).toBe('beetle')
  expect(kindOf('efficiency')).toBe('snail')
  for (const c of ['test-coverage', 'tests']) expect(kindOf(c)).toBe('ghost')
  expect(kindOf('simplification')).toBe('slime')
  expect(kindOf(undefined)).toBe('slime')
})

test('sizesOf by verdict order', () => {
  const s = (v?: 'CONFIRMED' | 'PLAUSIBLE') => f('a.ts', { verdict: v })
  expect(sizesOf([s(), s('CONFIRMED'), s('PLAUSIBLE'), s()], false)).toEqual(['boss', 'medium', 'small', 'small'])
  expect(sizesOf([s()], false)).toEqual(['boss'])
  expect(sizesOf([s()], true)).toEqual(['medium'])
})

test('sizesOf by severity', () => {
  const s = (severity: 'important' | 'pre_existing' | 'nit') => f('a.ts', { severity })
  expect(sizesOf([s('nit'), s('important'), s('important'), s('pre_existing')], false)).toEqual([
    'small',
    'boss',
    'medium',
    'small',
  ])
  expect(sizesOf([s('nit'), s('pre_existing')], false)).toEqual(['small', 'small'])
  expect(sizesOf([s('important')], true)).toEqual(['medium'])
})

test('findingsOf keeps valid entries and drops bad lines', () => {
  const out = findingsOf({
    findings: [
      { file: 'a.ts', summary: 'x' },
      { summary: 'no file' },
      { file: 'b.ts' },
      { file: 'c.ts', summary: 'y', line: '4' },
      { file: 'd.ts', summary: 'z', line: 0 },
    ],
  })
  expect(out.map(x => x.file)).toEqual(['a.ts', 'd.ts'])
  expect(out.length).toBe(2)
  expect(out[0]!.line).toBeUndefined()
  expect(out[1]!.line).toBeUndefined()
  expect(findingsOf({ findings: 'nope' })).toEqual([])
  expect(findingsOf(null)).toEqual([])
  expect(findingsOf({ findings: [{ file: 'a.ts', summary: 'x', line: 7 }] })[0]!.line).toBe(7)
})

test('inFile matches whole path segments', () => {
  expect(inFile('/w/.claude/worktrees/ship-pr-7/hooks/register.tsx', 'hooks/register.tsx')).toBe(true)
  expect(inFile('/repo/heart.ts', 'art.ts')).toBe(false)
  expect(inFile('/repo/hooks/x.ts', './hooks/x.ts')).toBe(true)
  expect(inFile('/repo/hooks/x.ts', '/repo/hooks/x.ts')).toBe(true)
})

test('inFile treats backslashes as separators', () => {
  expect(inFile('C:\\w\\hooks\\x.ts', 'hooks/x.ts')).toBe(true)
  expect(inFile('C:\\w\\hooks\\x.ts', 'hooks\\x.ts')).toBe(true)
  expect(inFile('C:\\w\\xhooks\\x.ts', 'hooks/x.ts')).toBe(false)
})

test('applyReport spawns monsters on an empty fight', () => {
  const out = applyReport(EMPTY_FIGHT, [f('a.ts', { category: 'correctness' }), f('b.ts', { category: 'tests' }), f('c.ts')], 100)
  expect(out.monsters.map(m => m.id)).toEqual([1, 2, 3])
  expect(out.nextId).toBe(4)
  for (const m of out.monsters) {
    expect(m.state).toBe('idle')
    expect(m.hp).toBe(m.maxHp)
    expect(m.touchedAt).toBe(100)
    expect(m.since).toBe(100)
  }
  expect(out.monsters.map(m => m.size)).toEqual(['boss', 'small', 'small'])
  expect(out.monsters.map(m => m.maxHp)).toEqual([3, 1, 1])
  expect(out.event).toEqual({ kind: 'spawn', text: '3 bugs block the way.', at: 100 })
})

test('applyReport spawn text for one kind and one finding', () => {
  const out = applyReport(EMPTY_FIGHT, [f('a.ts', { category: 'bug' }), f('b.ts', { category: 'bug' }), f('c.ts', { category: 'bug' })], 1)
  expect(out.event?.text).toBe('3 beetles block the way.')
  expect(applyReport(EMPTY_FIGHT, [f('a.ts', { category: 'bug' })], 1).event?.text).toBe('A beetle blocks the way.')
})

const three = () =>
  applyReport(
    EMPTY_FIGHT,
    [
      f('src/a.ts', { category: 'bug', line: 10 }),
      f('src/choose.ts', { category: 'efficiency', line: 20 }),
      f('src/c.ts', { category: 'tests', line: 30 }),
    ],
    100,
  )

test('re-report with outcome fixed knocks the monster out', () => {
  const out = applyReport(three(), [f('/repo/src/choose.ts', { line: 21, outcome: 'fixed' })], 200)
  const m = out.monsters[1]
  expect(m!.state).toBe('knockedOut')
  expect(m!.since).toBe(200)
  expect(out.downed).toBe(1)
  expect(out.event?.text).toBe('Knocked out the snail in choose.ts!')
  expect(out.monsters[0]!.state).toBe('idle')
  expect(out.monsters[2]!.state).toBe('idle')
})

test('re-report with outcome skipped or no_change_needed marches that monster alone', () => {
  for (const outcome of ['skipped', 'no_change_needed'] as const) {
    const out = applyReport(three(), [f('src/choose.ts', { line: 20, outcome })], 200)
    expect(out.monsters.map(m => m.state)).toEqual(['idle', 'marching', 'idle'])
    expect(out.event?.kind).toBe('march')
    expect(out.event?.text).toBe('Off to the author!')
  }
})

test('a mixed report settles by outcome and runs no review rules', () => {
  const start = applyReport(EMPTY_FIGHT, [f('x.ts', { line: 10 }), f('y.ts', { line: 20 })], 100)
  const down = applyReport(start, [f('x.ts', { line: 10, outcome: 'fixed' })], 150)
  expect(down.downed).toBe(1)
  const out = applyReport(down, [f('x.ts', { line: 10, outcome: 'fixed' }), f('z.ts', { line: 5 })], 200)
  // The second report has x already knocked out: its finding is ignored, z spawns, y stays.
  expect(out.monsters.map(m => [m.file, m.state])).toEqual([
    ['x.ts', 'knockedOut'],
    ['y.ts', 'idle'],
    ['z.ts', 'idle'],
  ])
  expect(out.downed).toBe(1)

  const mixed = applyReport(start, [f('x.ts', { line: 10, outcome: 'fixed' }), f('z.ts', { line: 5 })], 200)
  expect(mixed.monsters.map(m => [m.file, m.state])).toEqual([
    ['x.ts', 'knockedOut'],
    ['y.ts', 'idle'],
    ['z.ts', 'idle'],
  ])
  expect(mixed.downed).toBe(1)
  expect(mixed.event?.kind).toBe('spawn')
})

test('re-review knocks out unreported monsters and spawns new ones', () => {
  const start = three()
  const out = applyReport(start, [f('src/a.ts', { line: 11 }), f('src/new.ts', { category: 'bug' })], 300)
  expect(out.monsters[0]).toEqual(start.monsters[0])
  expect(out.monsters[1]!.state).toBe('knockedOut')
  expect(out.monsters[2]!.state).toBe('knockedOut')
  expect(out.downed).toBe(2)
  expect(out.monsters[3]!.id).toBe(4)
  expect(out.monsters[3]!.size).toBe('medium')
  expect(out.nextId).toBe(5)
})

test('re-review that clears everything ends in victory', () => {
  const start = three()
  const out = applyReport(start, [f('src/a.ts', { line: 10, outcome: 'fixed' }), f('src/choose.ts', { line: 20, outcome: 'fixed' }), f('src/c.ts', { line: 30, outcome: 'fixed' })], 400)
  expect(out.downed).toBe(3)
  expect(out.event).toEqual({ kind: 'victory', text: 'Victory! 3 monsters down.', at: 400 })
  const one = applyReport(applyReport(EMPTY_FIGHT, [f('a.ts')], 1), [f('a.ts', { outcome: 'fixed' })], 2)
  expect(one.event?.text).toBe('Victory! 1 monster down.')
})

test('new review marches standing monsters and resets downed', () => {
  const start: Fight = { ...three(), downed: 2 }
  const out = applyReport(start, [f('other/x.ts', { category: 'bug' })], 500)
  expect(out.monsters.slice(0, 3).every(m => m.state === 'marching' && m.since === 500)).toBe(true)
  expect(out.monsters[3]!.id).toBe(4)
  expect(out.monsters[3]!.state).toBe('idle')
  expect(out.monsters[3]!.size).toBe('boss')
  expect(out.downed).toBe(0)
})

test('empty report', () => {
  const out = applyReport(three(), [], 600)
  expect(out.monsters.every(m => m.state === 'knockedOut')).toBe(true)
  expect(out.event?.text).toBe('The review found nothing. Victory!')
  expect(out.event?.kind).toBe('victory')
  expect(applyReport(EMPTY_FIGHT, [], 1)).toBe(EMPTY_FIGHT)
})

test('matchFinding line window and nearest', () => {
  const mon = (id: number, file: string, line: number | null): Monster => ({
    id, file, line, category: null, summary: '', shortSummary: null, kind: 'slime', size: 'small',
    hp: 1, maxHp: 1, state: 'idle', since: 0, touchedAt: 0,
  })
  expect(matchFinding([mon(1, 'a.ts', 10)], f('a.ts', { line: 15 }))?.id).toBe(1)
  expect(matchFinding([mon(1, 'a.ts', 10)], f('a.ts', { line: 16 }))).toBeUndefined()
  expect(matchFinding([mon(1, 'a.ts', 8), mon(2, 'a.ts', 12)], f('a.ts', { line: 11 }))?.id).toBe(2)
  expect(matchFinding([mon(1, 'b.ts', 10)], f('a.ts', { line: 10 }))).toBeUndefined()
})

test('matchFinding without lines needs both lineless and an equal category', () => {
  const mon = (id: number, line: number | null, category: string | null): Monster => ({
    id, file: 'a.ts', line, category, summary: '', shortSummary: null, kind: 'slime', size: 'small',
    hp: 1, maxHp: 1, state: 'idle', since: 0, touchedAt: 0,
  })
  expect(matchFinding([mon(1, 10, null)], f('a.ts'))).toBeUndefined()
  expect(matchFinding([mon(1, null, null)], f('a.ts', { line: 10 }))).toBeUndefined()
  expect(matchFinding([mon(1, null, 'bug')], f('a.ts', { category: 'bug' }))?.id).toBe(1)
  expect(matchFinding([mon(1, null, 'bug')], f('a.ts', { category: 'tests' }))).toBeUndefined()
  expect(matchFinding([mon(1, null, 'bug')], f('a.ts'))).toBeUndefined()
  expect(matchFinding([mon(1, null, null)], f('a.ts'))?.id).toBe(1)
})

test('a settled finding that matches nothing is ignored', () => {
  const start: Fight = { ...three(), downed: 2 }
  const out = applyReport(start, [f('nowhere/x.ts', { line: 3, outcome: 'fixed' })], 700)
  expect(out).toBe(start)
})


const hunk = (oldStart: number, oldLines: number, newLines: number, lines: string[]): Hunk => ({
  oldStart, oldLines, newStart: oldStart, newLines, lines,
})
const del = (line: number) => hunk(line, 1, 1, ['-x', '+y'])

test('changedLines counts - lines, and the insertion point for a pure insertion', () => {
  expect(changedLines(hunk(10, 4, 4, [' a', ' b', ' c', '-d', '+D', ' e']))).toEqual([13])
  expect(changedLines(hunk(20, 2, 3, [' a', '+x', ' b']))).toEqual([21])
})

test('applyEdit: a hunk over the monster line knocks it out', () => {
  const out = applyEdit(three(), '/repo/src/a.ts', [del(10)], 200)
  expect(out.monsters[0]!.state).toBe('knockedOut')
  expect(out.downed).toBe(1)
  expect(out.monsters[1]!.hp).toBe(out.monsters[1]!.maxHp)
})

test('applyEdit: an edit elsewhere in the file hits the nearest monster', () => {
  const sturdy = applyReport(
    EMPTY_FIGHT,
    [f('src/a.ts', { line: 10 }), f('src/choose.ts', { category: 'efficiency', line: 20, verdict: 'CONFIRMED' })],
    100,
  )
  const out = applyEdit(sturdy, '/repo/src/choose.ts', [del(100)], 200)
  const m = out.monsters[1]
  expect(m!.state).toBe('hit')
  expect(m!.hp).toBe(1)
  expect(m!.since).toBe(200)
  expect(m!.touchedAt).toBe(200)
  expect(out.event).toEqual({ kind: 'hit', text: 'Bonk! The snail in choose.ts has 1 HP left.', at: 200 })
})

test('applyEdit: a boss takes three edits elsewhere', () => {
  let fight = applyReport(EMPTY_FIGHT, [f('a.ts', { line: 10 })], 0)
  expect(fight.monsters[0]!.size).toBe('boss')
  fight = applyEdit(fight, '/r/a.ts', [del(99)], 1)
  fight = applyEdit(fight, '/r/a.ts', [del(99)], 2)
  expect(fight.monsters[0]!.hp).toBe(1)
  expect(fight.monsters[0]!.state).toBe('hit')
  fight = applyEdit(fight, '/r/a.ts', [del(99)], 3)
  expect(fight.monsters[0]!.state).toBe('knockedOut')
  expect(fight.downed).toBe(1)
})

test('applyEdit: a file without monsters changes nothing', () => {
  const start = three()
  expect(applyEdit(start, '/repo/src/other.ts', [del(10)], 5)).toBe(start)
  expect(applyEdit(start, '/repo/src/other.ts', null, 5)).toBe(start)
  expect(applyEdit(EMPTY_FIGHT, '/repo/src/a.ts', [del(10)], 5)).toBe(EMPTY_FIGHT)
})

test('applyEdit shifts lines below a hunk', () => {
  const start = applyReport(EMPTY_FIGHT, [f('a.ts', { line: 40 })], 0)
  const shifted = applyEdit(start, '/r/a.ts', [hunk(10, 3, 8, [' a', '-b', '+b1', '+b2', '+b3', '+b4', '+b5', '+b6', ' c'])], 1)
  expect(shifted.monsters[0]!.line).toBe(45)
  const out = applyEdit(shifted, '/r/a.ts', [del(45)], 2)
  expect(out.monsters[0]!.state).toBe('knockedOut')
})

test('applyEdit shifts a monster by an insertion above it, not by a hunk with context below', () => {
  const start = applyReport(EMPTY_FIGHT, [f('a.ts', { line: 12 })], 0)
  // Lines 7-12 as context, two lines inserted after line 9; the monster at 12 sits in the
  // hunk's trailing context and still moves to 14.
  const h = hunk(7, 6, 8, [' l7', ' l8', ' l9', '+n1', '+n2', ' l10', ' l11', ' l12'])
  const out = applyEdit(start, '/r/a.ts', [h], 1)
  expect(out.monsters[0]?.line).toBe(14)
  // The hunk's context lines past the monster do not decide it: the monster at 8 stays.
  const high = applyReport(EMPTY_FIGHT, [f('a.ts', { line: 8 })], 0)
  expect(applyEdit(high, '/r/a.ts', [h], 1).monsters[0]?.line).toBe(8)
})

test('applyEdit: two hunks over two monsters knock both out and hit no third', () => {
  const start = applyReport(
    EMPTY_FIGHT,
    [f('a.ts', { line: 10 }), f('a.ts', { line: 50 }), f('a.ts', { line: 90 })],
    0,
  )
  const out = applyEdit(start, '/r/a.ts', [del(10), del(50)], 1)
  expect(out.monsters.map(m => m.state)).toEqual(['knockedOut', 'knockedOut', 'idle'])
  expect(out.monsters[2]!.hp).toBe(out.monsters[2]!.maxHp)
  expect(out.downed).toBe(2)
})

test('applyEdit with no patch hits the first monster with a line, else the first', () => {
  const start = applyReport(
    EMPTY_FIGHT,
    [f('a.ts', { category: 'x' }), f('a.ts', { line: 5, verdict: 'CONFIRMED' })],
    0,
  )
  const out = applyEdit(start, '/r/a.ts', null, 1)
  expect(out.monsters.map(m => m.state)).toEqual(['idle', 'hit'])
  const bare = applyReport(EMPTY_FIGHT, [f('a.ts', { category: 'x' }), f('a.ts', { category: 'y', verdict: 'CONFIRMED' })], 0)
  expect(applyEdit(bare, '/r/a.ts', null, 1).monsters.map(m => m.state)).toEqual(['hit', 'idle'])
})

test('isSendOff', () => {
  for (const c of [
    'python3 /x/pr_state.py post 12 review.json',
    'python3 pr_state.py merge 12 --merge',
    'bash /p/scripts/post-stamp.sh --pr 3',
    'gh pr review 4 --approve',
    'gh pr merge 4 --merge',
  ]) expect(isSendOff(c)).toBe(true)
  for (const c of ['gh pr view 4', 'python3 pr_state.py preflight 12']) expect(isSendOff(c)).toBe(false)
})

test('marchAll marches every standing monster', () => {
  const out = marchAll(three(), 300)
  expect(out.monsters.every(m => m.state === 'marching' && m.since === 300)).toBe(true)
  expect(out.event).toEqual({ kind: 'march', text: 'Off to the author!', at: 300 })
  expect(marchAll(three(), 300, 'Gone!').event?.text).toBe('Gone!')
})

test('effective: hit, knockout, march and wander by wall time', () => {
  const base = three().monsters[0] as Monster
  const hit: Monster = { ...base, state: 'hit', since: 1000, touchedAt: 1000 }
  expect(effective(hit, 1000 + HIT_MS - 1).state).toBe('hit')
  expect(effective(hit, 1000 + HIT_MS).state).toBe('idle')
  const ko: Monster = { ...base, state: 'knockedOut', since: 1000 }
  expect(effective(ko, 1000 + KO_MS - 1).state).toBe('knockedOut')
  expect(effective(ko, 1000 + KO_MS).state).toBe('gone')
  const mar: Monster = { ...base, state: 'marching', since: 1000 }
  expect(effective(mar, 1000 + MARCH_MS - 1).state).toBe('marching')
  expect(effective(mar, 1000 + MARCH_MS).state).toBe('gone')
  const idle: Monster = { ...base, state: 'idle', since: 0, touchedAt: 5000 }
  expect(effective(idle, 5000 + WANDER_MS).state).toBe('idle')
  expect(effective(idle, 5000 + WANDER_MS + 1)).toEqual({ state: 'marching', since: 5000 + WANDER_MS })
  expect(effective(idle, 5000 + WANDER_MS + MARCH_MS).state).toBe('gone')
})

test('standing lists monsters not yet gone, in order', () => {
  const start = three()
  const fight: Fight = {
    ...start,
    monsters: [{ ...(start.monsters[0] as Monster), state: 'knockedOut', since: 0 }, start.monsters[1] as Monster, start.monsters[2] as Monster],
  }
  expect(standing(fight, KO_MS).map(m => m.id)).toEqual([2, 3])
  expect(standing(fight, 1).map(m => m.id)).toEqual([1, 2, 3])
})

test('prune drops gone monsters, stores wander and ends hit', () => {
  const start = three()
  const t = 100 + WANDER_MS + 1
  const out = prune(start, t)
  expect(out.monsters.every(m => m.state === 'marching' && m.since === 100 + WANDER_MS)).toBe(true)
  expect(out.event?.text).toBe('The monsters got bored and left.')
  expect(out.event?.kind).toBe('wander')
  expect(prune(out, 100 + WANDER_MS + MARCH_MS).monsters).toEqual([])
  const hit = applyEdit(start, '/r/src/a.ts', [del(99)], 200)
  const ended = prune(hit, 200 + HIT_MS)
  expect(ended.monsters[0]!.state).toBe('idle')
})

test('prune returns the same reference when nothing times out', () => {
  const start = three()
  expect(prune(start, 200)).toBe(start)
  const cleared = prune({ ...start, event: { kind: 'hit', text: 'x', at: 0 } }, 100 + EVENT_MS)
  expect(cleared.event).toBeNull()
})

test('battleLine', () => {
  const start = three()
  expect(battleLine({ ...start, event: { kind: 'hit', text: 'Bonk!', at: 100 } }, 100 + EVENT_MS - 1)).toBe('Bonk!')
  expect(battleLine(start, 100 + EVENT_MS)).toBe('3 monsters block the way.')
  const one: Fight = { ...start, monsters: [start.monsters[0] as Monster] }
  expect(battleLine(one, 100 + EVENT_MS)).toBe('1 monster blocks the way.')
  expect(battleLine(EMPTY_FIGHT, 1)).toBeNull()
})

test('firstDemo skips demo monsters already knocked out or marching', () => {
  const start = startDemo(EMPTY_FIGHT, 0)
  expect(firstDemo(start, 1)?.file).toContain('boss.ts')
  const ko = demoKnockOut(start, 10)
  expect(firstDemo(ko, 11)?.file).toContain('slow.ts')
  expect(firstDemo(marchAll(start, 10), 11)).toBeUndefined()
})
