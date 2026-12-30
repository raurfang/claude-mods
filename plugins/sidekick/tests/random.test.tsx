import type { ConfigRow, On } from 'claude-code'
import { expect, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'
import { isMushroom, MUSHROOMS, randomMushroom } from '../hooks/pet/choose'

type T = Parameters<TestBody>[0]

const BAND = {
  plugin: 'sidekick',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: true,
    maxRows: 10,
    bodyColumns: 80,
    scroll: { offset: 0, bodyRows: 9 },
    view: {},
  },
} as const

const START = { cwd: '/tmp', surface: 'desktop', isInteractive: true } as const

const NAMES = ['fly agaric', 'chanterelle', 'puffball', 'morel', 'button mushroom']

// The engine beneath: an empty band, the session's model, model requests that answer nothing,
// and a config menu holding the random toggle as `row`.
function world(on: On, model: string, row: { key: string; value: boolean } = { key: 'sidekick.randomSpecies', value: false }) {
  const sets: Array<{ key: string; value: unknown }> = []
  on('ui.render', ($, e) => {
    const { Box } = $.ui.resolve(e)

    return <Box />
  })
  on('session.model', () => ({ value: model }))
  on('session.start', (_$, e) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: { command: 'sidekick' } }))
  on('turn.step', async function* (_$, e) {
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'end_turn', usage: null }
  })
  on('config.list', () => ({
    value: [
      {
        key: row.key,
        label: 'Random mushroom',
        kind: 'boolean',
        value: row.value,
        provider: { plugin: 'sidekick', tier: 'user' },
        isLocked: false,
      } as unknown as ConfigRow,
    ],
  }))
  on('config.set', (_$, e) => {
    sets.push({ key: e.key, value: e.value })

    return { value: e.value }
  })

  return sets
}

async function petAlt($: T): Promise<string> {
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const svg = await ui.find({ type: 'Svg' })
  await ui.unmount()

  return String(svg?.props.alt)
}

function runCommand($: T, args: string) {
  return $.command.run({
    command: 'sidekick',
    args,
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 80 },
  })
}

test('a random roll reaches every mushroom, the button mushroom included, and no character', () => {
  const rolls = [0, 0.2, 0.4, 0.6, 0.8, 0.9999]
  const seen = new Set(rolls.map(roll => randomMushroom(roll)))
  expect([...seen].sort()).toEqual([...MUSHROOMS].sort())
  // Out-of-range rolls still land on a mushroom.
  expect(isMushroom(randomMushroom(1))).toBe(true)
  expect(isMushroom(randomMushroom(-1))).toBe(true)
  expect(isMushroom('shiitake')).toBe(false)
  expect(isMushroom('robot')).toBe(false)
})

test('with the option off, the species follows the model', async ($, on) => {
  world(on, 'claude-sonnet-5-5')
  await $.session.start(START)

  expect(await petAlt($)).toContain('a chanterelle mushroom-person')
})

test('with the option on, one random mushroom stays for the session, through a model switch and a reload', { options: { randomSpecies: true } }, async ($, on) => {
  world(on, 'claude-sonnet-5-5')
  await $.session.start(START)

  const first = await petAlt($)
  expect(NAMES.some(name => first.includes(`a ${name} mushroom-person`))).toBe(true)

  for await (const _ of $.turn.step({ turnId: 't1', index: 0, messageCount: 1, model: 'claude-haiku-5-5' })) {
    // drain
  }
  expect(await petAlt($)).toBe(first)

  await $.session.start(START)
  expect(await petAlt($)).toBe(first)
})

test('/sidekick random flips the option through the config menu', async ($, on) => {
  const sets = world(on, 'claude-opus-5-5', { key: 'sidekick@claude-mods.randomSpecies', value: false })
  await $.session.start(START)

  const { text } = await runCommand($, 'random')
  expect(text).toBe('Sidekick is a random mushroom now, picked once per session.')
  expect(sets).toEqual([{ key: 'sidekick@claude-mods.randomSpecies', value: true }])
})

test('/sidekick random turns the option off when it is on', async ($, on) => {
  const sets = world(on, 'claude-opus-5-5', { key: 'sidekick.randomSpecies', value: true })
  await $.session.start(START)

  const { text } = await runCommand($, ' Random ')
  expect(text).toBe('Sidekick follows the model again.')
  expect(sets).toEqual([{ key: 'sidekick.randomSpecies', value: false }])
})

test('/sidekick with an unknown argument explains itself and changes nothing', async ($, on) => {
  const sets = world(on, 'claude-opus-5-5')
  await $.session.start(START)

  const { text } = await runCommand($, 'shiitake')
  expect(text).toContain('Usage:')
  expect(sets).toEqual([])
  expect(await petAlt($)).toContain('a fly agaric mushroom-person')
})
