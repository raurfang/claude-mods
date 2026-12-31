import type { ConfigRow, On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'
import { mascotSvg, SPECIES } from '../hooks/pet/art'
import { characterFor } from '../hooks/pet/choose'
import { COLUMNS } from '../hooks/pet/place'
import { rectsOf } from '../hooks/pet/rows'

type T = Parameters<TestBody>[0]
type Node = { children?: Node[] }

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

const BESIDE = {
  plugin: 'sidekick',
  component: 'BesidePrompt',
  requestId: 'site:beside-prompt',
  surface: 'desktop',
  props: { maxColumns: COLUMNS, floatRows: 10, floatColumns: 90, isWorking: true, view: {} },
} as const

const START = { cwd: '/tmp', surface: 'desktop', isInteractive: true } as const

// Each bundled look, its character, and how that one is described and drawn in the terminal.
const TABLE = [
  ['factory-floor', 'robot', 'a robot', '[o_o]', '[-_-]', '#eda812'],
  ['night-transit', 'owl', 'an owl conductor', '{o,o}', '{-,-}', '#5583ee'],
  ['night-drive', 'arcade', 'an arcade cabinet', '|o_o|', '|-_-|', '#a45cf5'],
  ['night-drive-vector', 'arcade', 'an arcade cabinet', '|o_o|', '|-_-|', '#a45cf5'],
  ['breadboard', 'led', 'a green LED', '(=o o=)', '(=- -=)', '#22b455'],
  ['candy-console', 'cup', 'a coffee cup', '(o o)D', '(- -)D', '#b98f66'],
  ['datamatics', 'zebra', 'a zebra', '/(o o)/', '/(- -)/', 'gray'],
  ['pixel-almanac', 'fox', 'a fox', '^o.o^', '^-.-^', '#e36a2e'],
  ['winter-cottage', 'bear', 'a polar bear cub', '@(o.o)@', '@(-.-)@', '#8390c4'],
  ['winter-cottage-painted', 'bear', 'a polar bear cub', '@(o.o)@', '@(-.-)@', '#8390c4'],
] as const

// Drawn for Candy Console, which has the cup since 0.20.2. No look has it now.
const PLANT = ['plant', 'a potted plant', '\\(o o)/', '\\(- -)/', '#7cb518'] as const

const MUSHROOM_NAMES = {
  'fly-agaric': 'a fly agaric mushroom-person',
  chanterelle: 'a chanterelle mushroom-person',
  puffball: 'a puffball mushroom-person',
  morel: 'a morel mushroom-person',
  button: 'a button mushroom mushroom-person',
} as const

// The engine beneath: an empty band, the session's model, model requests that ask for one tool,
// and a config menu with both toggles.
function world(
  on: On,
  model = 'claude-sonnet-5-5',
  toggles: Record<string, boolean> = { randomSpecies: false, followLook: true },
  atStart = () => {},
) {
  const sets: Array<{ key: string; value: unknown }> = []
  on('ui.render', ($, e) => {
    const { Box } = $.ui.resolve(e)

    return <Box />
  })
  on('session.model', () => ({ value: model }))
  on('session.start', (_$, e) => {
    atStart()

    return { cwd: e.cwd }
  })
  on('command.register', () => ({ value: { command: 'sidekick' } }))
  on('turn.step', async function* (_$, e) {
    const toolUses = [{ name: 'Read', input: {} }]

    return { turnId: e.turnId, index: e.index, answer: '', toolUses, stopReason: 'end_turn', usage: null }
  })
  on('config.list', () => ({
    value: Object.entries(toggles).map(
      ([field, value]) =>
        ({
          key: `sidekick.${field}`,
          label: field,
          kind: 'boolean',
          value,
          provider: { plugin: 'sidekick', tier: 'user' },
          isLocked: false,
        }) as unknown as ConfigRow,
    ),
  }))
  on('config.set', (_$, e) => {
    sets.push({ key: e.key, value: e.value })

    return { value: e.value }
  })

  return sets
}

// The value the looks mod keeps, as `$.state.get` answers it. `published.value` may change.
function publish(on: On, value: unknown) {
  const published = { value }
  on('state.get', { plugin: 'looks', key: 'look' }, () => ({ value: { value: published.value, version: 1 } }) as never)

  return published
}

async function petAlt($: T): Promise<string> {
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const svg = await ui.find({ type: 'Svg' })
  await ui.unmount()

  return String(svg?.props.alt)
}

// The terminal's first text is the pet.
async function terminalPetText($: T): Promise<string> {
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  const pet = await ui.find({ type: 'Text' })
  await ui.unmount()

  return pet?.text ?? ''
}

async function runCommand($: T, args: string): Promise<string | undefined> {
  const { text } = await $.command.run({
    command: 'sidekick',
    args,
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 80 },
  })

  return text
}

test('every bundled look but Mushroom Desk has its character, by either ref', () => {
  for (const [look, character] of TABLE) {
    expect(characterFor(look)).toBe(character)
    expect(characterFor(`raurfang/${look}`)).toBe(character)
  }
})

test('another look gets no character, and neither does Mushroom Desk', () => {
  const others = ['mushroom-desk', 'raurfang/mushroom-desk', 'someone/night-drive', 'someone/harbor', 'raurfang/harbor', 'raurfang/raurfang/night-drive', 'night-drive/', '', null, undefined]
  for (const ref of others) {
    expect(characterFor(ref)).toBeNull()
  }
})

test('each character has its name, its faces and its colour; the mushrooms keep their names', () => {
  for (const [character, name, awake, dozing, color] of [...TABLE.map(([, ...rest]) => rest), PLANT]) {
    const art = SPECIES[character]
    const look = { pose: 'hop', isAwake: true } as const
    expect([art.name, art.face(look, false), art.face(look, true), art.color]).toEqual([name, awake, dozing, color])
  }
  for (const [mushroom, name] of Object.entries(MUSHROOM_NAMES)) {
    expect(SPECIES[mushroom as keyof typeof MUSHROOM_NAMES].name).toBe(name)
  }
})

test('the look picks the character on desktop and in the terminal', async ($, on) => {
  world(on)
  publish(on, { ref: 'factory-floor' })
  await $.session.start(START)

  expect(await petAlt($)).toBe('Sidekick, a robot')
  expect(await terminalPetText($)).toContain('[o_o]')
})

test('the look picks the character beside the message box too', async ($, on) => {
  world(on)
  publish(on, { ref: 'factory-floor' })
  await $.session.start(START)
  const ui = await $.ui.mount(BESIDE)
  const drawn = ((await ui.drawn({ in: 'beside' })) as Node).children ?? []
  await ui.unmount()

  const { hop } = SPECIES.robot.rows
  expect(drawn.length).toBe(rectsOf(hop, hop.frames).length)
  expect(drawn.length).not.toBe(rectsOf(SPECIES.chanterelle.rows.hop, SPECIES.chanterelle.rows.hop.frames).length)
})

// Another mod wrote the value, so any shape may come.
const UNREAD: Array<[string, unknown]> = [
  ['no value', undefined],
  ['null', null],
  ['a bare string', 'factory-floor'],
  ['a ref that is no string', { ref: 42 }],
  ['a name every object has', { ref: 'constructor' }],
]
for (const [what, value] of UNREAD) {
  test(`no looks mod, an old one, or a failed read means the model's mushroom: ${what}`, async ($, on) => {
    world(on)
    publish(on, value)
    await $.session.start(START)

    expect(await petAlt($)).toBe('Sidekick, a chanterelle mushroom-person')
    expect(await terminalPetText($)).toContain('{o.o}')
  })
}

// A refusal makes `$.state.get` reject. A hook that throws would not: the engine skips it.
test("no looks mod, an old one, or a failed read means the model's mushroom: a read that is refused", async ($, on) => {
  world(on)
  on('state.get', { plugin: 'looks', key: 'look' }, () => ({ deny: 'no such value' }) as never)
  await $.session.start(START)

  expect(await petAlt($)).toBe('Sidekick, a chanterelle mushroom-person')
  expect(await terminalPetText($)).toContain('{o.o}')
})

test('with following off the look does not matter', { options: { followLook: false } }, async ($, on) => {
  world(on)
  publish(on, { ref: 'factory-floor' })
  await $.session.start(START)

  expect(await petAlt($)).toContain('a chanterelle mushroom-person')
})

test('random picks the mushroom only where the look has no character', { options: { randomSpecies: true } }, async ($, on) => {
  world(on)
  const published = publish(on, { ref: 'factory-floor' })
  await $.session.start(START)
  expect(await petAlt($)).toContain('a robot')

  published.value = { ref: 'someone/harbor' }
  const mushroom = await petAlt($)
  expect(Object.values(MUSHROOM_NAMES).map(name => `Sidekick, ${name}`)).toContain(mushroom)
  expect(await petAlt($)).toBe(mushroom)
})

test("Mushroom Desk shows the model's mushroom", async ($, on) => {
  world(on)
  publish(on, { ref: 'mushroom-desk' })
  await $.session.start(START)

  expect(await petAlt($)).toBe('Sidekick, a chanterelle mushroom-person')
  expect(await terminalPetText($)).toContain('{o.o}')
})

test('Mushroom Desk shows the random mushroom with that option on', { options: { randomSpecies: true } }, async ($, on) => {
  world(on)
  publish(on, { ref: 'mushroom-desk' })
  await $.session.start(START)

  const mushroom = await petAlt($)
  expect(Object.values(MUSHROOM_NAMES).map(name => `Sidekick, ${name}`)).toContain(mushroom)
  expect(await petAlt($)).toBe(mushroom)
})

test('with following off, a random mushroom stands under any look', { options: { randomSpecies: true, followLook: false } }, async ($, on) => {
  world(on)
  publish(on, { ref: 'factory-floor' })
  await $.session.start(START)

  expect(await petAlt($)).toContain('mushroom-person')
})

const RANDOM_ON = 'Sidekick is a random mushroom now, picked once per session.'

test('random switched on under a character says why nothing changed', async ($, on) => {
  const sets = world(on)
  const published = publish(on, { ref: 'factory-floor' })
  await $.session.start(START)
  expect(await runCommand($, 'random')).toBe(
    `${RANDOM_ON} This look has its own character, so the mushroom shows on other looks.`,
  )
  expect(sets).toEqual([{ key: 'sidekick.randomSpecies', value: true }])

  published.value = { ref: 'someone/harbor' }
  expect(await runCommand($, 'random')).toBe(RANDOM_ON)
})

const RANDOM_OFF = 'Sidekick follows the model again.'

test('random switched off under a character says why nothing changed', { options: { randomSpecies: true } }, async ($, on) => {
  const sets = world(on, 'claude-sonnet-5-5', { randomSpecies: true, followLook: true })
  const published = publish(on, { ref: 'factory-floor' })
  await $.session.start(START)
  expect(await runCommand($, 'random')).toBe(
    `${RANDOM_OFF} This look has its own character, so the model's mushroom shows on other looks.`,
  )
  expect(sets).toEqual([{ key: 'sidekick.randomSpecies', value: false }])

  published.value = { ref: 'someone/harbor' }
  expect(await runCommand($, 'random')).toBe(RANDOM_OFF)
})

for (const [isOn, reply] of [
  [false, RANDOM_ON],
  [true, RANDOM_OFF],
] as const) {
  test(`random switched ${isOn ? 'off' : 'on'} with following off says nothing of the look`, { options: { followLook: false } }, async ($, on) => {
    world(on, 'claude-sonnet-5-5', { randomSpecies: isOn, followLook: false })
    publish(on, { ref: 'factory-floor' })
    await $.session.start(START)

    expect(await runCommand($, 'random')).toBe(reply)
  })
}

// Setting the option reloads the mod, and a read after that may fail.
test('the look is read before random is switched', async ($, on) => {
  const sets = world(on)
  on('state.get', { plugin: 'looks', key: 'look' }, () =>
    (sets.length > 0 ? { deny: 'reloading' } : { value: { value: { ref: 'factory-floor' }, version: 1 } }) as never)
  await $.session.start(START)

  expect(await runCommand($, 'random')).toContain('This look has its own character')
  expect(sets).toHaveLength(1)
})

test('the character changes with the look during a session', async ($, on) => {
  world(on)
  const published = publish(on, { ref: 'factory-floor' })
  await $.session.start(START)
  expect(await petAlt($)).toContain('a robot')

  published.value = { ref: 'pixel-almanac' }
  expect(await petAlt($)).toContain('a fox')
})

for (const [isOn, reply] of [
  [true, 'Sidekick stays a mushroom, whatever the look.'],
  [false, 'Sidekick follows the look again. No look is known here (the looks mod sets it), so the mushroom stays.'],
] as const) {
  test(`/sidekick look flips the option through the config menu: ${isOn ? 'off' : 'on'}`, async ($, on) => {
    const sets = world(on, 'claude-sonnet-5-5', { randomSpecies: false, followLook: isOn })
    await $.session.start(START)

    expect(await runCommand($, 'look')).toBe(reply)
    expect(sets).toEqual([{ key: 'sidekick.followLook', value: !isOn }])
  })
}

// The replies when following is switched on, by the look on screen then.
const FOLLOWS = 'Sidekick follows the look again.'
for (const [what, value, reply] of [
  ['a look with a character', { ref: 'factory-floor' }, FOLLOWS],
  ['a look without one', { ref: 'someone/harbor' }, `${FOLLOWS} This look has no character of its own, so the mushroom stays.`],
  ['no look', undefined, `${FOLLOWS} No look is known here (the looks mod sets it), so the mushroom stays.`],
  ['the looks mod turned off', null, `${FOLLOWS} No look is known here (the looks mod sets it), so the mushroom stays.`],
] as const) {
  test(`following switched on says when the mushroom stays: ${what}`, { options: { followLook: false } }, async ($, on) => {
    const sets = world(on, 'claude-sonnet-5-5', { randomSpecies: false, followLook: false })
    // Setting the option reloads the mod, and a read after that may fail.
    on('state.get', { plugin: 'looks', key: 'look' }, () =>
      (sets.length > 0 ? { deny: 'reloading' } : { value: { value, version: 1 } }) as never)
    await $.session.start(START)

    expect(await runCommand($, 'look')).toBe(reply)
    expect(sets).toEqual([{ key: 'sidekick.followLook', value: true }])
  })
}

test('following switched off says nothing of the look', async ($, on) => {
  world(on)
  publish(on, { ref: 'someone/harbor' })
  await $.session.start(START)

  expect(await runCommand($, 'look')).toBe('Sidekick stays a mushroom, whatever the look.')
})

// The band as it draws, whether the pet is in it.
async function drawsPet($: T, surface: 'desktop' | 'terminal'): Promise<boolean> {
  const ui = await $.ui.mount({ ...BAND, surface })
  const button = await ui.find({ type: 'Button', key: 'hide' })
  await ui.unmount()

  return button !== undefined
}

test('before the look is known no mushroom shows, and the character comes with the look', async ($, on) => {
  mock.clock(on)
  world(on)
  const published = publish(on, undefined)
  expect(await drawsPet($, 'desktop')).toBe(false)
  expect(await drawsPet($, 'terminal')).toBe(false)

  published.value = { ref: 'factory-floor' }
  expect(await petAlt($)).toBe('Sidekick, a robot')
  expect(await terminalPetText($)).toContain('[o_o]')
})

test('beside the message box the pet waits too, while the place already says that there is room', async ($, on) => {
  mock.clock(on)
  world(on)
  const published = publish(on, undefined)
  const pixels = async () => {
    const ui = await $.ui.mount(BESIDE)
    const drawn = ((await ui.drawn({ in: 'beside' })) as Node).children ?? []
    await ui.unmount()

    return drawn.length
  }
  const waiting = await pixels()

  published.value = { ref: 'factory-floor' }
  // No pet in the band: the one beside the box has its room.
  expect(await drawsPet($, 'desktop')).toBe(false)
  const { hop } = SPECIES.robot.rows
  expect([waiting, await pixels()]).toEqual([0, rectsOf(hop, hop.frames).length])
})

test('a look that comes in the middle of a draw brings no mushroom beside the message box', async ($, on) => {
  mock.clock(on)
  world(on)
  let reads = 0
  // The look is there from the second read on.
  on('state.get', { plugin: 'looks', key: 'look' }, () => ({ value: { value: ++reads > 1 ? { ref: 'factory-floor' } : undefined, version: reads } }) as never)
  const ui = await $.ui.mount(BESIDE)
  const drawn = ((await ui.drawn({ in: 'beside' })) as Node).children ?? []
  await ui.unmount()

  const { hop } = SPECIES.robot.rows
  expect(reads).toBeGreaterThan(1)
  expect([0, rectsOf(hop, hop.frames).length]).toContain(drawn.length)
})

test('the wait for a look ends with the start, and a band on screen draws the mushroom then', async ($, on) => {
  mock.clock(on)
  world(on)
  publish(on, undefined)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await ui.find({ type: 'Svg' })).toBe(undefined)

  await $.session.start(START)
  expect((await ui.find({ type: 'Svg' }))?.props.alt).toBe('Sidekick, a chanterelle mushroom-person')
  await ui.unmount()
})

test('a start that hangs in another mod holds the pet back for a second at most', async ($, on) => {
  const clock = mock.clock(on)
  world(on)
  publish(on, undefined)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await clock.advance(999)
  expect(await ui.find({ type: 'Svg' })).toBe(undefined)

  await clock.advance(1)
  expect((await ui.find({ type: 'Svg' }))?.props.alt).toContain('Sidekick, a ')
  await ui.unmount()
})

test('a start that fails in another mod ends the wait', async ($, on) => {
  mock.clock(on)
  world(on, 'claude-sonnet-5-5', undefined, () => {
    throw new Error('another mod')
  })
  publish(on, undefined)
  await $.session.start(START).catch(() => {})

  expect(await drawsPet($, 'desktop')).toBe(true)
})

for (const [what, value] of [
  ['a look with no character', { ref: 'someone/harbor' }],
  ['the looks mod turned off', null],
] as const) {
  test(`nothing waits once the value is there: ${what}`, async ($, on) => {
    mock.clock(on)
    world(on)
    publish(on, value)

    expect(await drawsPet($, 'desktop')).toBe(true)
  })
}

test('nothing waits with following off', { options: { followLook: false } }, async ($, on) => {
  mock.clock(on)
  world(on)
  publish(on, undefined)

  expect(await drawsPet($, 'desktop')).toBe(true)
  expect(await drawsPet($, 'terminal')).toBe(true)
})

test('nothing waits without a clock to end the wait', async ($, on) => {
  world(on)
  publish(on, undefined)

  expect(await drawsPet($, 'desktop')).toBe(true)
})

test('on Haiku a character does not puff on a tool call', async ($, on) => {
  mock.clock(on)
  world(on, 'claude-haiku-5-5')
  publish(on, { ref: 'factory-floor' })
  await $.session.start(START)
  for await (const _ of $.turn.step({ turnId: 't1', index: 0, messageCount: 1, model: 'claude-haiku-5-5' })) {
    // drain
  }
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const pictures = (await ui.findAll({ type: 'Svg' })).filter(svg => svg.props.alt !== '')
  await ui.unmount()

  expect(pictures.map(svg => svg.props.alt)).toEqual(['Sidekick, a robot'])
  expect(pictures[0]?.props.source === mascotSvg('robot', { pose: 'hop', isAwake: true })).toBe(true)
  expect(await terminalPetText($)).not.toContain('*puff*')
})
