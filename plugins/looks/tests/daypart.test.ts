import { expect, test } from 'claude-code/testing'

import { applyLook } from '../hooks/lib/apply'
import { lookCard } from '../hooks/lib/card'
import { sceneAt } from '../hooks/lib/clock'
import { type Daypart, partAt } from '../hooks/lib/daypart'
import { loadBundled, type LoadedLook } from '../hooks/lib/load'
import { sceneKey } from '../hooks/lib/scene-key'
import { drawnSource } from '../hooks/lib/tap'
import { BUNDLED } from '../hooks/looks/bundled.generated'
import type { SceneState } from '../types'

const SEASONS = [
  { season: 'spring', month: 3, starts: [5, 8, 18, 21] },
  { season: 'summer', month: 6, starts: [4, 7, 19, 22] },
  { season: 'autumn', month: 9, starts: [6, 9, 16, 19] },
  { season: 'winter', month: 0, starts: [7, 9, 15, 17] },
] as const

const PARTS: readonly Daypart[] = ['morning', 'day', 'evening', 'night']

function almanac(month: number): LoadedLook {
  const result = loadBundled('pixel-almanac', new Date(2026, month, 15))

  if (!result.ok) {
    throw new Error(result.error)
  }

  return result.look
}

for (const { season, month, starts } of SEASONS) {
  test(`${season}: each part of the day starts at its hour, and the night runs past midnight`, async () => {
    const key = sceneKey('pixel-almanac', season)

    for (const [i, hour] of starts.entries()) {
      expect(partAt(key, new Date(2026, month, 15, hour, 0))).toBe(PARTS[i])
      expect(partAt(key, new Date(2026, month, 15, hour - 1, 59))).toBe(PARTS[(i + 3) % 4])
    }
    expect(partAt(key, new Date(2026, month, 15, 0, 0))).toBe('night')
    expect(partAt(key, new Date(2026, month, 15, 23, 59))).toBe('night')
  })

  test(`${season}: the scene says its part on its root and in the alt text, and has rules for it in both modes`, async () => {
    const look = almanac(month)
    const raw = look.scene?.source ?? ''

    // With no class the scene is as before: day in light mode, night in dark mode.
    expect(/^<svg [^>]*class=/.test(raw)).toBe(false)
    for (const [i, hour] of starts.entries()) {
      const scene = sceneAt(look, new Date(2026, month, 15, hour, 0))
      const said = [', in the morning', ', by day', ', in the evening', ', at night'][i] ?? ''

      expect(scene?.source).toBe(raw.replace('<svg ', `<svg class="${PARTS[i]}" `))
      expect(scene?.alt).toBe(`${look.scene?.alt}${said}`)
      // The browse pane's card holds the whole scene, and a card too long for one Svg is left out.
      expect(lookCard({ ...look, scene })?.includes(`class="${PARTS[i]}"`)).toBe(true)
    }
    const [, light = '', dark = ''] = /@media \(prefers-color-scheme: light\)\{(.*?\})\}@media \(prefers-color-scheme: dark\)\{(.*?\})\}<\/style>/.exec(raw) ?? []

    for (const [css, own] of [
      [light, ['morning', 'evening', 'night']],
      [dark, ['morning', 'day', 'evening']],
    ] as const) {
      expect([...new Set([...css.matchAll(/\.(morning|day|evening|night) /g)].map(([, part]) => part))].sort()).toEqual([...own].sort())
    }
  })
}

test('a scene with no parts of the day, or of an installed copy, is left as it is', async () => {
  const result = loadBundled('night-drive', new Date(2026, 0, 15))

  expect(result.ok && sceneAt(result.look, new Date(2026, 0, 15, 16)) === result.look.scene).toBe(true)
  expect(partAt(sceneKey('raurfang/pixel-almanac', 'winter'), new Date(2026, 0, 15, 16))).toBe(undefined)
})

// The engine as applyLook needs it, with a clock the test moves.
function engineAt(start: number, isClockRefused = false) {
  // The scene as the engine keeps it, under the atom's shape tag; no other value is kept.
  let state: { shape: string; value: SceneState | null } | undefined
  let version = 0
  let now = start
  let due: { at: number; run: () => void } | undefined
  const refuse = () => {
    throw new Error('no clock')
  }
  const $ = {
    state: {
      get: async ({ key }: { key: string }) => (key === 'scene' ? { value: state, version } : { value: undefined, version: 0 }),
      set: async ({ key }: { key: string }, next: { shape: string; value: SceneState | null }) => {
        if (key !== 'scene') {
          return { isSet: true, version: 1 }
        }
        state = next
        version++

        return { isSet: true, version }
      },
    },
    clock: {
      now: async () => (isClockRefused ? refuse() : now),
      after: (ms: number, run: () => void) => {
        const own = { at: now + ms, run }

        if (isClockRefused) {
          refuse()
        }
        due = own

        return {
          cancel: () => {
            due = due === own ? undefined : due
          },
        }
      },
    },
    theme: { set: async () => ({ isDrawn: true }) },
    session: { info: async () => ({ state: { status: 'idle' } }) },
    ui: { log: () => {} },
  }

  return {
    $: $ as any,
    shown: () => state?.value ?? null,
    version: () => version,
    hold: (change: Partial<SceneState>) => {
      state = state?.value ? { ...state, value: { ...state.value, ...change } } : state
    },
    // Runs every timer due up to `to`, each at its own time.
    until: async (to: number) => {
      while (due !== undefined && due.at <= to) {
        const { at, run } = due

        due = undefined
        now = at
        run()
        for (let i = 0; i < 40; i++) {
          await Promise.resolve()
        }
      }
      now = to
    },
  }
}

const part = (scene: SceneState | null) => /^<svg class="(\w+)"/.exec(scene?.source ?? '')?.[1]

test('at the hour the scene moves on to the evening: the hat stays on and the snow falls on', async () => {
  const start = new Date(2026, 0, 15, 14, 58, 0).getTime()
  const engine = engineAt(start)

  await applyLook(engine.$, almanac(0))
  expect(part(engine.shown())).toBe('day')
  engine.hold({ taps: 1 })
  const before = engine.version()

  // A minute in which nothing changes writes nothing, so nothing is drawn again.
  await engine.until(start + 70_000)
  expect(engine.shown()?.ran).toBe(0)
  await engine.until(start + 130_000)
  expect(part(engine.shown())).toBe('evening')
  expect(engine.version()).toBe(before + 1)
  expect(engine.shown()?.alt.endsWith(', in the evening')).toBe(true)
  const scene = engine.shown()

  expect(scene === null ? '' : drawnSource(scene)).toBe(
    (BUNDLED['pixel-almanac']?.scenes['scenes/winter.svg'] ?? '')
      .replace('<svg ', '<svg class="evening" ')
      .replace('/*tap*/', 'svg{--t:120.1s}.tap{display:inline}.rest{display:none}'),
  )
})

test('a computer that slept through the evening wakes up to the night', async () => {
  const start = new Date(2026, 0, 15, 14, 58, 0).getTime()
  const engine = engineAt(start)

  await applyLook(engine.$, almanac(0))
  const { clock } = engine.$
  const woke = new Date(2026, 0, 15, 22, 10, 0).getTime()

  clock.now = async () => woke
  await engine.until(start + 70_000)
  expect(part(engine.shown())).toBe('night')
})

test('a build that refuses the clock still shows the look, in the part of the day it is', async () => {
  const engine = engineAt(0, true)

  await applyLook(engine.$, almanac(0))
  const shown = part(engine.shown())

  expect(shown).toBe(partAt(sceneKey('pixel-almanac', 'winter'), new Date()))
})

for (const { season, month } of SEASONS) {
  test(`${season}: every animation carries its time over a new drawing`, async () => {
    const source = almanac(month).scene?.source ?? ''

    expect(source.split('/*tap*/').length).toBe(2)
    expect(/animation-delay:(?!calc\()/.test(source)).toBe(false)
  })
}
