import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'
import { FEELING_MS, mascotSvg, SPECIES, terminalPet } from '../hooks/pet/art'
import { COLUMNS } from '../hooks/pet/place'

type T = Parameters<TestBody>[0]
type Node = { props?: Record<string, unknown>; children?: Node[] }

const START = { cwd: '/tmp', surface: 'desktop', isInteractive: true } as const
const BAND = (surface: 'desktop' | 'terminal' = 'desktop') =>
  ({
    plugin: 'sidekick',
    component: 'AbovePrompt',
    surface,
    props: {
      hasSurvey: false,
      isCollapsed: false,
      isWorking: true,
      maxRows: 10,
      bodyColumns: 80,
      scroll: { offset: 0, bodyRows: 9 },
      view: {},
    },
  }) as const
const BESIDE = {
  plugin: 'sidekick',
  component: 'BesidePrompt',
  requestId: 'site:beside-prompt',
  surface: 'desktop',
  props: { maxColumns: COLUMNS, floatRows: 10, floatColumns: 90, isWorking: true, view: {} },
} as const

const PASS = { result: { stdout: ' 5 pass\n 0 fail', stderr: '', interrupted: false } }

function world(on: On) {
  on('ui.render', ($, e) => {
    const { Box } = $.ui.resolve(e)

    return <Box />
  })
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('session.start', (_$, e) => ({ cwd: e.cwd }))
  on('session.state', (_$, e) => ({ status: e.status }))
  on('command.register', () => ({ value: { command: 'sidekick' } }))
  on('tool.call', () => PASS as never)
}

const picture = (isCalling: boolean) => mascotSvg('fly-agaric', { pose: 'hop', isAwake: true, isCalling })
const wait = ($: T, waitingFor: string = 'permission prompt') =>
  $.session.state({ status: 'waiting', waitingFor } as never)
const work = ($: T) => $.session.state({ status: 'busy' } as never)

async function band($: T) {
  const ui = await $.ui.mount(BAND())
  const svg = (await ui.findAll({ type: 'Svg' })).find(s => s.props.alt !== '')
  const texts = (await ui.findAll({ type: 'Text' })).map(t => t.text)
  const buttons = (await ui.findAll({ type: 'Button' })).length
  await ui.unmount()

  return { source: svg?.props.source, texts, buttons }
}

test('the call has a sheet of its own for every species, and a terminal face', () => {
  for (const species of Object.keys(SPECIES) as (keyof typeof SPECIES)[]) {
    const awake = { pose: 'hop', isAwake: true } as const
    const calling = { ...awake, isCalling: true }
    expect(mascotSvg(species, calling)).not.toBe(mascotSvg(species, awake))
    expect(terminalPet(species, calling, 0).trail).toContain('!')
  }
})

test('the terminal call raises one hand: a face that ends in an arm gets no second one', () => {
  const calls = (species: keyof typeof SPECIES) =>
    [0, 2].map(tick => {
      const { lead, face, trail } = terminalPet(species, { pose: 'hop', isAwake: true, isCalling: true }, tick)

      return lead + face + trail
    })
  expect(calls('plant')).toEqual([' \\(o o)/ !', '\\(o o)/~ !'])
  expect(calls('zebra')).toEqual([' /(o o)/ !', '/(o o)/~ !'])
  expect(calls('robot')).toEqual([' [o_o]/ !', '[o_o]~ !'])
  expect(calls('fly-agaric')).toEqual([' (o.o)/ !', '(o.o)~ !'])
})

for (const waitingFor of ['permission prompt', 'input needed', 'goal proposal', 'sandbox request', 'worker request']) {
  test(`the pet beside the box calls from the band during: ${waitingFor}`, async ($, on) => {
    world(on)
    await $.session.start(START)
    const beside = await $.ui.mount(BESIDE)
    const drawn = async () => (((await beside.drawn({ in: 'beside' })) as Node).children ?? []).length
    expect(await drawn()).toBeGreaterThan(200)
    expect((await band($)).source).toBe(undefined)

    await wait($, waitingFor)
    const calling = await band($)
    expect(calling.source).toBe(picture(true))
    // Beside the box it has no caption and no buttons; it takes none along.
    expect(calling.texts).toEqual([])
    expect(calling.buttons).toBe(0)
    expect(await drawn()).toBe(0)

    await work($)
    expect((await band($)).source).toBe(undefined)
    expect(await drawn()).toBeGreaterThan(200)
    await beside.unmount()
  })
}

test('a dialog the person opened is no call', async ($, on) => {
  world(on)
  await $.session.start(START)
  await wait($, 'dialog open')
  expect((await band($)).source).toBe(picture(false))
})

test('the pet of the band calls in its place, and says so', async ($, on) => {
  world(on)
  await $.session.start(START)
  expect((await band($)).source).toBe(picture(false))
  await wait($, 'input needed')
  const calling = await band($)
  expect(calling.source).toBe(picture(true))
  expect(calling.texts).toEqual(['Psst! Claude is waiting for you.'])
  expect(calling.buttons).toBe(2)
  await work($)
  expect((await band($)).source).toBe(picture(false))
})

test('the call comes before a cheer that still plays', async ($, on) => {
  const clock = mock.clock(on)
  world(on)
  await $.session.start(START)
  await $.tool.call({ tool: 'Bash', command: 'npm test' } as never)
  await wait($)
  expect((await band($)).source).toBe(picture(true))
  await clock.advance(FEELING_MS.cheer + 50)
  expect((await band($)).source).toBe(picture(true))
})

test('a hidden pet does not call', async ($, on) => {
  world(on)
  await $.session.start(START)
  await $.command.run({
    command: 'sidekick',
    args: '',
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 80 },
  })
  await wait($)
  expect((await band($)).source).toBe(undefined)
})

test('/sidekick call shows it for a moment', async ($, on) => {
  const clock = mock.clock(on)
  world(on)
  await $.session.start(START)
  const { text } = await $.command.run({
    command: 'sidekick',
    args: 'call',
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 80 },
  })
  expect(text).toBe('Sidekick calls you, as when Claude waits for an answer.')
  expect((await band($)).source).toBe(picture(true))
  await clock.advance(8000)
  expect((await band($)).source).toBe(picture(false))
})
