import { expect, test } from 'claude-code/testing'
import { SOURCE_LIMIT, TICK_MS } from '../hooks/pet/art'
import { MONSTER_SHEETS, MONSTER_SIDE, monsterAlt, monsterSvg, terminalMonster } from '../hooks/fight/art'
import { HIT_MS, KO_MS, MARCH_MS } from '../hooks/fight/rules'
import type { Kind, Monster, MonsterState, Size } from '../hooks/fight/types'

const KINDS: Kind[] = ['beetle', 'snail', 'ghost', 'slime']
const SIZES: Size[] = ['small', 'medium', 'boss']
const STATES: MonsterState[] = ['idle', 'hit', 'knockedOut', 'marching']

const mon = (extra: Partial<Monster> = {}): Monster => ({
  id: 7,
  file: 'hooks/register.tsx',
  line: 10,
  category: null,
  summary: 'a long summary',
  shortSummary: 'short one',
  kind: 'beetle',
  size: 'medium',
  hp: 2,
  maxHp: 2,
  state: 'idle',
  since: 1000,
  touchedAt: 1000,
  ...extra,
})

test('each size is a drawing of its own, one art pixel per CSS pixel as on the pet', () => {
  expect(MONSTER_SIDE).toEqual({ small: 32, medium: 48, boss: 64 })
  for (const kind of KINDS)
    for (const size of SIZES)
      for (const art of ['vector', 'png'] as const) {
        const side = MONSTER_SIDE[size]
        const s = monsterSvg(mon({ kind, size }), 1000, art) as string
        expect(s).toContain(`viewBox="0 0 ${side} ${side}" width="${side}" height="${side}"`)
        const { svg, png } = MONSTER_SHEETS[kind][size].idle
        expect(s).toContain(art === 'vector' ? svg : png)
      }
})

test('vector source has the hover rule and title', () => {
  const s = monsterSvg(mon(), 1000, 'vector') as string
  expect(s).toContain('shape-rendering="crispEdges"')
  expect(s).toContain('calcMode="discrete"')
  expect(s).toContain('svg:hover .hover{display:inline}')
  expect(s).toContain('<title>short one</title>')
  expect(s).not.toContain('<image')
})

test('title falls back to the summary and is XML-escaped', () => {
  const s = monsterSvg(mon({ shortSummary: null, summary: 'a < b & c > d' }), 1000, 'vector') as string
  expect(s).toContain('<title>a &lt; b &amp; c &gt; d</title>')
})

test('png source embeds the sheet of its size', () => {
  for (const size of SIZES) {
    const s = monsterSvg(mon({ size, kind: 'ghost' }), 1000, 'png') as string
    expect(s).toContain('<image href="data:image/png;base64,' + MONSTER_SHEETS.ghost[size].idle.png)
    expect(s).toContain('image-rendering="pixelated"')
    expect(s).not.toContain('class="hover"')
  }
})

test('idle source is stable; hit carries since and plays once', () => {
  expect(monsterSvg(mon(), 1000, 'vector')).toBe(monsterSvg(mon(), 11_000, 'vector'))
  const h1 = monsterSvg(mon({ state: 'hit', since: 5000 }), 5100, 'vector') as string
  const h2 = monsterSvg(mon({ state: 'hit', since: 9000 }), 9100, 'vector') as string
  expect(h1).toContain('id="hit-7-5000"')
  expect(h1).not.toBe(h2)
  expect(h1).toContain('repeatCount="1" fill="freeze"')
  const ko = monsterSvg(mon({ state: 'knockedOut', since: 5000 }), 5100, 'vector') as string
  expect(ko).toContain('id="ko-7-5000"')
  expect(ko).toContain('repeatCount="1" fill="freeze"')
})

test('marching translates by whole pixels over MARCH_MS and freezes', () => {
  const s = monsterSvg(mon({ state: 'marching', since: 5000 }), 5100, 'vector') as string
  expect(s).toContain('id="march-7-5000"')
  expect(s).toContain(`dur="${(MARCH_MS / 1000).toFixed(3)}s"`)
  expect(s).toContain('values="0 0;1 0;2 0;')
  // Its own width, so it is wholly out of its frame at the end.
  expect(s).toContain(';48 0"')
  expect(s).toContain('repeatCount="1" fill="freeze"')
  expect(s).toContain('repeatCount="indefinite"')
})

test('gone monsters draw nothing', () => {
  expect(monsterSvg(mon({ state: 'knockedOut', since: 0 }), KO_MS + 1, 'vector')).toBeNull()
  expect(monsterSvg(mon({ state: 'marching', since: 0 }), MARCH_MS + 1, 'png')).toBeNull()
  expect(terminalMonster(mon({ state: 'marching', since: 0 }), MARCH_MS + 1, 5)).toBeNull()
})

test('every source stays under SOURCE_LIMIT', () => {
  for (const kind of KINDS)
    for (const size of SIZES)
      for (const state of STATES)
        for (const art of ['vector', 'png'] as const) {
          const s = monsterSvg(mon({ kind, size, state, since: 5000, touchedAt: 5000 }), 5000 + 10, art) as string
          expect(s.length).toBeLessThan(SOURCE_LIMIT)
        }
})

test('terminal glyphs', () => {
  const t = (extra: Partial<Monster>, tick = 0) => terminalMonster(mon(extra), 1000, tick)?.text
  expect(t({ kind: 'beetle' })).toBe('}o{')
  expect(t({ kind: 'snail' })).toBe('@_')
  expect(t({ kind: 'ghost' })).toBe('~o~')
  expect(t({ kind: 'slime' })).toBe('(..)')
  expect(t({ size: 'boss' })).toBe('[}o{]')
  expect(terminalMonster(mon({ state: 'hit', since: 1000 }), 1000 + HIT_MS - 1, 3)?.text).toBe('}o{*')
  expect(terminalMonster(mon({ state: 'knockedOut', since: 1000 }), 1100, 3)?.text).toBe('x_x')
  const start = Math.floor(1000 / TICK_MS)
  const march = (tick: number) => terminalMonster(mon({ state: 'marching', since: 1000 }), 1100, tick)?.text
  expect(march(start)).toBe('}o{')
  expect(march(start + 2)).toBe('  }o{')
  expect(terminalMonster(mon({ kind: 'slime' }), 1000, 0)?.color).toBeTruthy()
})

test('alt text', () => {
  expect(monsterAlt(mon({ size: 'boss', file: 'a/b/register.tsx' }))).toBe('a beetle, boss of the findings in register.tsx')
  expect(monsterAlt(mon({ kind: 'snail', file: 'choose.ts' }))).toBe('a snail, a finding in choose.ts')
})
