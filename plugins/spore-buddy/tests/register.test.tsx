import type { On } from 'claude-code'
import { expect, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

type T = Parameters<TestBody>[0]

const BAND = (isWorking: boolean) =>
  ({
    plugin: 'spore-buddy',
    component: 'AbovePrompt',
    props: {
      hasSurvey: false,
      isCollapsed: false,
      isWorking,
      maxRows: 10,
      bodyColumns: 80,
      scroll: { offset: 0, bodyRows: 9 },
      view: {},
    },
  }) as const

// Stands for the engine's own (empty) band beneath the plugin.
function engineBand(on: On) {
  on('ui.render', ($, e) => {
    const { Box } = $.ui.resolve(e)

    return <Box />
  })
}

// One main-loop model step (a subagent's with `agentId`) that asks for these tools.
async function callTools($: T, names: string[], agentId?: string) {
  uses = names.map(name => ({ name, input: {} }))
  const input = { turnId: 't1', index: stepIndex++, messageCount: 1, model: 'claude-opus-5-5' }
  for await (const _ of $.turn.step(agentId === undefined ? input : { ...input, agentId })) {
    // drain
  }
}

let uses: Array<{ name: string; input: unknown }> = []
let stepIndex = 0

function engineSteps(on: On) {
  on('turn.step', async function* (_$, e) {
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: uses, stopReason: 'tool_use', usage: null }
  })
}

async function workingLine($: T) {
  const busy = await $.ui.mount({ ...BAND(true), surface: 'terminal' })
  const text = (await busy.find({ type: 'Text', text: /^(Rummaging|Thinking)/ }))?.text
  await busy.unmount()

  return text
}

// A hook that may match every tool turns off web fetch's move to the background, among
// others (Claude Code 2.1.358), so the mod names tools from the model's step instead.
test('a tool call by itself is not heard: only the model step names tools', async ($, on) => {
  engineBand(on)
  on('tool.call', () => ({ result: {} }))
  await $.tool.call({ tool: 'WebFetch', url: 'https://example.com', prompt: 'x' } as never)
  expect(await workingLine($)).toBe('Thinking very hard...')
})

test('of several tools in one step the last is named, and a subagent names none', async ($, on) => {
  engineBand(on)
  engineSteps(on)
  await callTools($, ['Read', 'Grep'])
  expect(await workingLine($)).toBe('Rummaging through Grep...')
  await callTools($, ['Bash'], 'a1')
  expect(await workingLine($)).toBe('Rummaging through Grep...')
})

test('the mascot naps while idle and names the tool while working', async ($, on) => {
  engineBand(on)
  engineSteps(on)
  await callTools($, ['Bash'])

  for (const surface of ['terminal', 'desktop'] as const) {
    const idle = await $.ui.mount({ ...BAND(false), surface })
    expect((await idle.find({ type: 'Text', text: /Zzz/ }))?.text).toBe('Zzz...')
    await idle.unmount()

    const busy = await $.ui.mount({ ...BAND(true), surface })
    expect((await busy.find({ type: 'Text', text: /Bash/ }))?.text).toBe('Rummaging through Bash...')
    await busy.unmount()
  }

  const desktop = await $.ui.mount({ ...BAND(false), surface: 'desktop' })
  expect(await desktop.find({ type: 'Svg' })).toBeTruthy()
  await desktop.unmount()
})

test('an MCP tool is named by its own name, without the mcp__server__ prefix', async ($, on) => {
  engineBand(on)
  engineSteps(on)
  await callTools($, ['mcp__1a59c906-04da-521d-bda7-7f71b9f9e01c__batch'])

  const busy = await $.ui.mount({ ...BAND(true), surface: 'terminal' })
  expect((await busy.find({ type: 'Text', text: /Rummaging/ }))?.text).toBe('Rummaging through batch...')
  await busy.unmount()

  await callTools($, ['mcp__plugin-authoring__scan_secrets'])
  const again = await $.ui.mount({ ...BAND(true), surface: 'terminal' })
  expect((await again.find({ type: 'Text', text: /Rummaging/ }))?.text).toBe('Rummaging through scan secrets...')
  await again.unmount()

  await callTools($, ['mcp__lonely'])
  const bare = await $.ui.mount({ ...BAND(true), surface: 'terminal' })
  expect((await bare.find({ type: 'Text', text: /Rummaging/ }))?.text).toBe('Rummaging through lonely...')
  await bare.unmount()
})

// The world beneath the plugin for pet tests: a store a past session left with `pets`,
// kept in a Map the test can read and change (as another session would).
function petWorld(on: On, pets: number, options: { registerFails?: boolean } = {}) {
  engineBand(on)
  const store = new Map<string, unknown>([['pets', pets]])
  on('store.get', (_$, e) => ({ value: store.get(e.key) }))
  on('store.set', (_$, e) => {
    store.set(e.key, e.value)

    return { value: undefined }
  })
  on('ui.toast', () => ({ value: undefined }))
  on('command.register', () => {
    if (options.registerFails) {
      throw new Error('another plugin already has /spore-buddy')
    }

    return { value: { command: 'spore-buddy' } }
  })
  on('session.start', (_$, e) => ({ cwd: e.cwd }))

  return store
}

const START = { cwd: '/tmp', surface: 'desktop', isInteractive: true } as const

async function petLine($: Parameters<TestBody>[0]) {
  const ui = await $.ui.mount({ ...BAND(false), surface: 'desktop' })
  const text = (await ui.find({ type: 'Text', text: /Zzz/ }))?.text
  await ui.unmount()

  return text
}

test('pets are kept across sessions', async ($, on) => {
  const store = petWorld(on, 4)
  await $.session.start(START)
  expect(await petLine($)).toBe('Zzz... (petted 4 times)')

  const ui = await $.ui.mount({ ...BAND(false), surface: 'desktop' })
  await ui.press({ key: 'pet' })
  await ui.unmount()

  expect(store.get('pets')).toBe(5)
})

test('a reload runs session.start again without adding the stored pets twice', async ($, on) => {
  petWorld(on, 4)
  await $.session.start(START)
  await $.session.start(START)

  expect(await petLine($)).toBe('Zzz... (petted 4 times)')
})

test('a pet adds to what another session stored, never writes a smaller count', async ($, on) => {
  const store = petWorld(on, 4)
  await $.session.start(START)
  store.set('pets', 14) // another session was petted 10 times meanwhile

  const ui = await $.ui.mount({ ...BAND(false), surface: 'desktop' })
  await ui.press({ key: 'pet' })
  await ui.unmount()

  expect(store.get('pets')).toBe(15)
  expect(await petLine($)).toBe('Zzz... (petted 15 times)')
})

test('two presses at once both count', async ($, on) => {
  const store = petWorld(on, 4)
  await $.session.start(START)

  const ui = await $.ui.mount({ ...BAND(false), surface: 'desktop' })
  await Promise.all([ui.press({ key: 'pet' }), ui.press({ key: 'pet' })])
  await ui.unmount()

  expect(store.get('pets')).toBe(6)
})

test('pets are restored even when /spore-buddy cannot be registered', async ($, on) => {
  petWorld(on, 4, { registerFails: true })
  await $.session.start(START)

  expect(await petLine($)).toBe('Zzz... (petted 4 times)')
})

test('Hide removes the band and /spore-buddy brings it back', async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)

    return <Text>engine</Text>
  })

  const ui = await $.ui.mount({ ...BAND(false), surface: 'desktop' })
  await ui.press({ key: 'hide' })
  await ui.unmount()

  const hidden = await $.ui.mount({ ...BAND(false), surface: 'desktop' })
  expect((await hidden.find({ type: 'Text' }))?.text).toBe('engine')
  await hidden.unmount()

  const { text } = await $.command.run({
    command: 'spore-buddy',
    args: '',
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 80 },
  })
  expect(text).toBe('Spore Buddy is back.')

  const shown = await $.ui.mount({ ...BAND(false), surface: 'desktop' })
  expect((await shown.find({ type: 'Text', text: /Zzz/ }))?.text).toBe('Zzz...')
  await shown.unmount()
})

// A drawn element as plain data: `hover` sits beside `props`, which `find` does not return.
type Drawn = { type: string; props?: Record<string, unknown>; hover?: unknown; children?: unknown[] }

function drawnElements(node: unknown): Drawn[] {
  if (typeof node !== 'object' || node === null) {
    return []
  }
  const element = node as Drawn
  return [element, ...(element.children ?? []).flatMap(drawnElements)]
}

test('desktop controls stay hidden until the band is hovered', async ($, on) => {
  engineBand(on)
  const ui = await $.ui.mount({ ...BAND(false), surface: 'desktop' })
  const band = drawnElements(await ui.drawn()).find(el => el.props?.key === 'spore-buddy-band')
  await ui.unmount()

  expect(band?.type).toBe('Box')
  const reveal = drawnElements(band).filter(el => el.props?.display === 'none')
  expect(reveal).toHaveLength(1)
  const [controls] = reveal
  expect(controls?.props?.key).toBeUndefined()
  expect(controls?.props?.position).toBe('absolute')
  expect(controls?.hover).toEqual({ display: 'flex' })
  const buttons = (controls?.children ?? []) as Drawn[]
  expect(buttons.map(b => b.props?.key)).toEqual(['pet', 'hide'])
  expect(buttons[0]?.props).toMatchObject({ label: 'Pet', plain: true, dimColor: true })
  expect(buttons[0]?.children).toEqual(['♥'])
  expect(buttons[1]?.props).toMatchObject({ label: 'Hide', plain: true, dimColor: true })
  expect(buttons[1]?.props?.role).toBeUndefined()
  expect(buttons[1]?.children).toEqual(['×'])
})

test('the terminal band keeps its text buttons', async ($, on) => {
  engineBand(on)
  const ui = await $.ui.mount({ ...BAND(false), surface: 'terminal' })

  expect((await ui.findAll({ type: 'Button' })).map(b => b.props.label)).toEqual(['Pet', 'Hide'])
  expect((await ui.findAll({ type: 'Box' })).some(b => b.props.display === 'none')).toBe(false)
  await ui.unmount()
})
