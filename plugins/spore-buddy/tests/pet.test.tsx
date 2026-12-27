import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'
import { heartsSvg, HEARTS_MS, mascotSvg, moodOf, PET_HEIGHT, PET_WIDTH, puffSvg, SOURCE_LIMIT, terminalPet, TICK_MS } from '../hooks/pet/art'
import { effortLevel, poseFor, speciesFor } from '../hooks/pet/choose'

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

const START = { cwd: '/tmp', surface: 'desktop', isInteractive: true } as const

// The engine beneath: an empty band, the session's model, and model requests that answer nothing.
function world(on: On, model: string | null) {
  on('ui.render', ($, e) => {
    const { Box } = $.ui.resolve(e)

    return <Box />
  })
  on('session.model', () => {
    if (model === null) {
      throw new Error('no model yet')
    }

    return { value: model }
  })
  on('session.start', (_$, e) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: { command: 'spore-buddy' } }))
  on('turn.step', async function* (_$, e) {
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: uses, stopReason: 'end_turn', usage: null }
  })
}

let stepIndex = 0
// The tool calls the next model step answers with.
let uses: Array<{ name: string; input: unknown }> = []

// One model step that asks for these tools, on the session's own model.
async function callTools($: T, model: string, ...names: string[]) {
  uses = names.map(name => ({ name, input: {} }))
  await step($, { model })
  uses = []
}

async function step($: T, input: { model: string; effort?: 'low' | 'medium' | 'high' | 'xhigh' | 'max'; agentId?: string }) {
  const stream = $.turn.step({ turnId: 't1', index: stepIndex++, messageCount: 1, ...input })
  for await (const _ of stream) {
    // drain
  }
}

// The pet's Svg, and the tool-call puff's Svg laid over it while it plays. (The empty
// Svg that gives the pet's window its size has no alt.)
async function desktopPet($: T, isWorking = true) {
  const ui = await $.ui.mount({ ...BAND(isWorking), surface: 'desktop' })
  const [svg, puff] = (await ui.findAll({ type: 'Svg' })).filter(s => s.props.alt !== '')
  await ui.unmount()

  return {
    alt: String(svg?.props.alt),
    source: String(svg?.props.source),
    width: svg?.props.width,
    height: svg?.props.height,
    isInteractive: svg?.props.isInteractive,
    puff: puff === undefined ? null : String(puff.props.source),
  }
}

async function terminalFace($: T, isWorking = true) {
  const ui = await $.ui.mount({ ...BAND(isWorking), surface: 'terminal' })
  const face = await ui.find({ type: 'Text', text: /[({[]/ })
  await ui.unmount()

  return face?.text ?? ''
}

test('each model family maps to its species, anything else to the button mushroom', () => {
  const cases: Array<[string | null, string]> = [
    ['claude-opus-5-5', 'fly-agaric'],
    ['Opus 5.5', 'fly-agaric'],
    ['claude-opus-4-1[1m]', 'fly-agaric'],
    ['claude-sonnet-5-5', 'chanterelle'],
    ['us.anthropic.claude-sonnet-4-5-v1:0', 'chanterelle'],
    ['haiku', 'puffball'],
    ['claude-haiku-5-5', 'puffball'],
    ['claude-fable-5-2', 'morel'],
    ['gpt-oss-120b', 'button'],
    ['', 'button'],
    [null, 'button'],
  ]
  for (const [model, species] of cases) {
    expect(speciesFor(model)).toBe(species)
  }
})

test('effort picks the pose; no effort seen yet is the normal hop', () => {
  expect(poseFor('low')).toBe('drowsy')
  expect(poseFor('medium')).toBe('hop')
  expect(poseFor('high')).toBe('bounce')
  expect(poseFor('xhigh')).toBe('lantern')
  expect(poseFor('max')).toBe('lantern')
  expect(poseFor(null)).toBe('hop')
  expect(poseFor(undefined)).toBe('hop')
  expect(effortLevel('high')).toBe('high')
  expect(effortLevel(42)).toBe(null)
  expect(effortLevel('turbo')).toBe(null)
})

test('the session model picks the species on desktop and terminal from the start', async ($, on) => {
  world(on, 'claude-sonnet-5-5')
  await $.session.start(START)

  expect((await desktopPet($)).alt).toContain('a chanterelle mushroom-person')
  expect(await terminalFace($)).toContain('{o.o}')
})

test('an unknown model shows the grey button mushroom', async ($, on) => {
  world(on, 'some-other-model')
  await $.session.start(START)

  expect((await desktopPet($)).alt).toContain('a button mushroom mushroom-person')
  expect(await terminalFace($)).toContain('(o_o)')
})

test('a model that cannot be read yet is the button mushroom, and the first request names it', async ($, on) => {
  world(on, null)
  await $.session.start(START)
  expect((await desktopPet($)).alt).toContain('a button mushroom')

  await step($, { model: 'claude-fable-5-2' })
  expect((await desktopPet($)).alt).toContain('a morel')
})

test('until the first request the pet does the normal hop; effort then changes the motion', async ($, on) => {
  world(on, 'claude-opus-5-5')
  await $.session.start(START)
  const hop = mascotSvg('fly-agaric', { pose: 'hop', isAwake: true })
  expect((await desktopPet($)).source).toBe(hop)

  for (const [effort, pose] of [
    ['low', 'drowsy'],
    ['medium', 'hop'],
    ['high', 'bounce'],
    ['xhigh', 'lantern'],
    ['max', 'lantern'],
  ] as const) {
    await step($, { model: 'claude-opus-5-5', effort })
    expect((await desktopPet($)).source).toBe(mascotSvg('fly-agaric', { pose, isAwake: true }))
  }
})

test('the poses really differ: each species has its own sheet for every pose', () => {
  const poses = ['drowsy', 'hop', 'bounce', 'lantern'] as const
  const species = ['fly-agaric', 'chanterelle', 'puffball', 'morel', 'button'] as const
  const all = species.flatMap(s => poses.map(pose => mascotSvg(s, { pose, isAwake: true })))
  expect(new Set(all).size).toBe(all.length)
  for (const svg of all) {
    expect(svg).toContain('calcMode="discrete"')
    expect(svg).toContain('repeatCount="indefinite"')
  }
})

test("a subagent's request changes neither the species nor the effort", async ($, on) => {
  world(on, 'claude-opus-5-5')
  await $.session.start(START)
  await step($, { model: 'claude-opus-5-5', effort: 'high' })
  await step($, { model: 'claude-haiku-5-5', effort: 'low', agentId: 'a1' })

  expect((await desktopPet($)).source).toBe(mascotSvg('fly-agaric', { pose: 'bounce', isAwake: true }))
})

test('idle, every species naps', async ($, on) => {
  world(on, 'claude-haiku-5-5')
  await $.session.start(START)
  await step($, { model: 'claude-haiku-5-5', effort: 'high' })

  expect(await terminalFace($, false)).toContain('(- -)')
  // One nap per species whatever the effort was, except after a lantern turn, when the
  // lantern is set down beside it (the terminal shows it as " [.]").
  const nap = (pose: 'drowsy' | 'hop' | 'bounce' | 'lantern') => mascotSvg('puffball', { pose, isAwake: false })
  expect((await desktopPet($, false)).source).toBe(nap('hop'))
  expect(nap('drowsy')).toBe(nap('hop'))
  expect(nap('bounce')).toBe(nap('hop'))
  expect(nap('lantern')).not.toBe(nap('hop'))
  expect(moodOf({ pose: 'lantern', isAwake: false })).toBe('lantern-nap')
  expect(moodOf({ pose: 'lantern', isAwake: true })).toBe('lantern')
})

test('the terminal pet moves on a clock tick', async ($, on) => {
  const clock = mock.clock(on)
  world(on, 'claude-opus-5-5')
  await $.session.start(START)

  // The first terminal draw starts the clock; hop frames change every two ticks.
  const first = await terminalFace($)
  await clock.advance(TICK_MS * 2)
  const second = await terminalFace($)
  expect(first).toContain('(o.o)')
  expect(second).toContain('(o.o)')
  expect(second).not.toBe(first)
})

test('the puffball puffs on each tool call, on the terminal and on desktop', async ($, on) => {
  mock.clock(on)
  world(on, 'claude-haiku-5-5')
  await $.session.start(START)

  expect(await terminalFace($)).not.toContain('*puff*')
  expect((await desktopPet($)).puff).toBeNull()

  await callTools($, 'claude-haiku-5-5', 'Bash')
  expect(await terminalFace($)).toContain('*puff*')
  const first = await desktopPet($)
  expect(first.puff).toContain('id="puff-1"')
  expect(first.puff).toContain('repeatCount="1" fill="freeze"')

  await callTools($, 'claude-haiku-5-5', 'Bash')
  expect((await desktopPet($)).puff).toContain('id="puff-2"')
})

// The desktop keeps an Svg's frame, and so its loop, only while its source and its
// alt (the frame's title) stay the same.
for (const model of ['claude-opus-5-5', 'claude-haiku-5-5']) {
  test(`a tool call leaves the pet's Svg as it was, so its loop keeps running (${model})`, async ($, on) => {
    mock.clock(on)
    world(on, model)
    await $.session.start(START)
    const before = await desktopPet($)
    await callTools($, model, 'Bash')
    const during = await desktopPet($)
    await callTools($, model, 'Read')
    const after = await desktopPet($)

    expect([during.source, during.alt]).toEqual([before.source, before.alt])
    expect([after.source, after.alt]).toEqual([before.source, before.alt])
  })
}

test('only the puffball lays a puff over the pet', async ($, on) => {
  mock.clock(on)
  world(on, 'claude-opus-5-5')
  await $.session.start(START)
  await callTools($, 'claude-opus-5-5', 'Bash')

  expect((await desktopPet($)).puff).toBeNull()
  expect(puffSvg('fly-agaric', { pose: 'hop', isAwake: true }, 1, 0)).toBeNull()
})

test('the puff starts from the pore where the running loop has the pet', async ($, on) => {
  const clock = mock.clock(on)
  world(on, 'claude-haiku-5-5')
  await $.session.start(START)
  // The pet hops at 12 frames a second; frames 5 and 6 are the top of the hop, the
  // pore 8 pixels above where it is at rest.
  await desktopPet($)
  await clock.advance(450)
  await callTools($, 'claude-haiku-5-5', 'Bash')

  expect((await desktopPet($)).puff).toContain('transform="translate(0 -8)"')
  expect(puffSvg('puffball', { pose: 'hop', isAwake: true }, 1, 0)).toContain('transform="translate(0 0)"')
  // Past the loop's end it wraps around: 26 frames at 12 fps.
  expect(puffSvg('puffball', { pose: 'hop', isAwake: true }, 1, 26_000 / 12 + 450)).toContain(
    'transform="translate(0 -8)"',
  )
})

test('desktop draws the pet 64 px high, one CSS pixel per art pixel, in a window on a picture twice as high', async ($, on) => {
  world(on, 'claude-opus-5-5')
  await $.session.start(START)
  const pet = await desktopPet($)

  expect([PET_WIDTH, PET_HEIGHT]).toEqual([96, 64])
  expect([pet.width, pet.height]).toEqual([PET_WIDTH, PET_HEIGHT * 2])
  expect(pet.source).toContain('viewBox="0 0 96 128" width="96" height="128"')
  expect(pet.source).toContain('image-rendering="pixelated"')
})

test('every species and pose draws, within the Svg source limit', () => {
  for (const species of ['fly-agaric', 'chanterelle', 'puffball', 'morel', 'button'] as const) {
    for (const pose of ['drowsy', 'hop', 'bounce', 'lantern'] as const) {
      for (const isAwake of [true, false]) {
        expect(mascotSvg(species, { pose, isAwake }).length).toBeLessThanOrEqual(SOURCE_LIMIT)
        expect((puffSvg(species, { pose, isAwake }, 999, 0) ?? '').length).toBeLessThanOrEqual(SOURCE_LIMIT)
        expect(terminalPet(species, { pose, isAwake }, 7, true).face.length).toBeGreaterThan(0)
      }
    }
  }
})

// Image mode (no isInteractive) draws a PNG inside the SVG; interactive mode scrubs
// <image> out and its frame allows none (docs/research/desktop-svg-compatibility.md).
test('the desktop pet, its puff and its hearts are PNGs, so none of them is interactive', async ($, on) => {
  mock.clock(on)
  petWorld(on)
  await $.session.start(START)
  await step($, { model: 'claude-haiku-5-5' })
  await callTools($, 'claude-haiku-5-5', 'Bash')
  await pressPet($)
  const ui = await $.ui.mount({ ...BAND(true), surface: 'desktop' })
  const drawn = (await ui.findAll({ type: 'Svg' })).filter(s => s.props.alt !== '')
  await ui.unmount()

  expect(drawn.map(s => s.props.alt)).toEqual([expect.stringContaining('a puffball'), 'a puff of spores', 'hearts'])
  for (const svg of drawn) {
    expect(svg.props.isInteractive).toBeUndefined()
    expect(svg.props.source).toMatch(/<image [^>]*href="data:image\/png;base64,iVBOR[A-Za-z0-9+/]+=*"\/>/)
  }
})

// The picture's upper half is the pet with the hovered face, the lower half the plain
// one, both on one clock. The window shows the lower half; a hover pins the picture's
// top instead, so the source stays and the loop keeps its place (art/ART.md, "Hover").
type Drawn = { type: string; props?: Record<string, unknown>; hover?: unknown; children?: unknown[] }

// `hover` sits beside `props` in the drawn tree; `find` does not return it.
function drawnElements(node: unknown): Drawn[] {
  if (typeof node !== 'object' || node === null) {
    return []
  }
  const element = node as Drawn
  return [element, ...(element.children ?? []).flatMap(drawnElements)]
}

test('a hover moves the picture to its upper half and changes nothing else', async ($, on) => {
  world(on, 'claude-opus-5-5')
  await $.session.start(START)
  const ui = await $.ui.mount({ ...BAND(true), surface: 'desktop' })
  const scope = drawnElements(await ui.drawn()).find(el => el.props?.key === 'spore-buddy-pet')
  await ui.unmount()

  const [frame] = (scope?.children ?? []) as Drawn[]
  expect(frame?.props).toMatchObject({ position: 'relative', overflow: 'hidden' })
  const [half, size] = (frame?.children ?? []) as Drawn[]
  expect(half?.props).toMatchObject({ position: 'absolute', left: 0, bottom: 0 })
  expect(half?.hover).toEqual({ top: 0 })
  // Nothing between the pet's Box and the picture has a key: a keyed Box is a hover scope of its own.
  expect([frame?.props?.key, half?.props?.key]).toEqual([undefined, undefined])
  expect([size?.type, size?.props?.width, size?.props?.height]).toEqual(['Svg', PET_WIDTH, PET_HEIGHT])
})

// The app keeps about 14 px free above and below the band. It drops a margin on the
// outermost Box and on a chain of only children under it, so the one that takes the space
// back needs a sibling. With more rows it draws a line and a gap between them, and only
// while no mod wraps the stack.
const LIST = (plugins: string[], surface: 'desktop' | 'terminal') => {
  const { props } = BAND(true)

  return {
    plugin: 'spore-buddy',
    component: 'AbovePromptList',
    surface,
    props: { ...props, rows: plugins.map(plugin => ({ plugin, tree: { type: 'Text', props: {}, children: [plugin] } })) },
  } as never
}

test('on desktop a band with only the pet takes back half a line on each side; other rows stay as the app stacks them', async ($, on) => {
  world(on, 'claude-opus-5-5')
  await $.session.start(START)
  type Node = { type?: string; props?: Record<string, unknown>; children?: Node[] }
  const drawn = async (plugins: string[], surface: 'desktop' | 'terminal') => {
    const ui = await $.ui.mount(LIST(plugins, surface))
    const root = (await ui.drawn()) as Node
    await ui.unmount()

    return root
  }
  const margins = (n: Node): unknown[] => [
    ...(n.props?.marginY === undefined ? [] : [n.props.marginY]),
    ...(n.children ?? []).flatMap(margins),
  ]

  const alone = await drawn(['spore-buddy'], 'desktop')
  expect(alone.props?.marginY).toBe(undefined)
  expect(alone.children?.map(c => [c.props?.position, c.props?.marginY])).toEqual([
    ['absolute', undefined],
    [undefined, -1],
  ])

  expect(margins(await drawn(['mordeczka', 'spore-buddy'], 'desktop'))).toEqual([])
  expect(margins(await drawn(['mordeczka'], 'desktop'))).toEqual([])
  expect(margins(await drawn(['spore-buddy'], 'terminal'))).toEqual([])

  // Hidden, the pet leaves the band as the app lays it out.
  await $.command.run({
    command: 'spore-buddy',
    args: '',
    origin: { kind: 'composer' },
    presentation: { isFullscreen: false, columns: 80 },
  })
  expect(margins(await drawn(['spore-buddy'], 'desktop'))).toEqual([])
})

test('the puff fades after a moment', async ($, on) => {
  const clock = mock.clock(on)
  world(on, 'claude-haiku-5-5')
  await $.session.start(START)
  await callTools($, 'claude-haiku-5-5', 'Bash')
  expect(await terminalFace($)).toContain('*puff*')

  await clock.advance(1_000)
  expect(await terminalFace($)).not.toContain('*puff*')
})

test('on desktop a redraw after the puff, such as the turn ending, does not play it again', async ($, on) => {
  const clock = mock.clock(on)
  world(on, 'claude-haiku-5-5')
  await $.session.start(START)
  await callTools($, 'claude-haiku-5-5', 'Bash')
  expect((await desktopPet($, true)).puff).toContain('id="puff-1"')

  await clock.advance(1_000)
  expect((await desktopPet($, false)).puff).toBeNull()
  expect((await desktopPet($, true)).puff).toBeNull()
})

test('napping, the lantern pose changes frame as slowly as the other poses', () => {
  const trails = (pose: 'hop' | 'bounce' | 'lantern') =>
    Array.from({ length: 8 }, (_, tick) => terminalPet('button', { pose, isAwake: false }, tick).trail)
  const changes = (list: string[]) => list.filter((trail, i) => i > 0 && trail !== list[i - 1]).length

  expect(changes(trails('lantern'))).toBe(changes(trails('hop')))
  expect(changes(trails('lantern'))).toBe(changes(trails('bounce')))
})

// The Pet button, pressed on a band of `surface`. The toast and the pet counter's store
// answer nothing here: the hearts do not wait on them.
async function pressPet($: T, surface: 'desktop' | 'terminal' = 'desktop') {
  const ui = await $.ui.mount({ ...BAND(false), surface })
  await ui.press({ key: 'pet' })
  await ui.unmount()
}

function petWorld(on: On) {
  world(on, 'claude-opus-5-5')
  on('ui.toast', () => ({ value: undefined }))
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }))
}

async function desktopHearts($: T) {
  const ui = await $.ui.mount({ ...BAND(false), surface: 'desktop' })
  const svgs = (await ui.findAll({ type: 'Svg' })).filter(s => s.props.alt !== '')
  await ui.unmount()

  return {
    pet: svgs[0] === undefined ? null : [String(svgs[0].props.source), String(svgs[0].props.alt)],
    hearts: svgs.filter(svg => svg.props.alt === 'hearts').map(svg => String(svg.props.source)),
  }
}

test("a pet sends up hearts over the pet on desktop, and the pet's loop keeps running", async ($, on) => {
  mock.clock(on)
  petWorld(on)
  await $.session.start(START)
  const before = await desktopHearts($)
  expect(before.hearts).toEqual([])

  await pressPet($)
  const after = await desktopHearts($)
  expect(after.hearts).toHaveLength(1)
  expect(after.hearts[0]).toMatch(/id="hearts-\d+"/)
  expect(after.hearts[0]).toContain('repeatCount="1" fill="freeze"')
  expect(after.pet).toEqual(before.pet)
})

test('the hearts go once they have played, and the next pet plays them again', async ($, on) => {
  const clock = mock.clock(on)
  petWorld(on)
  await $.session.start(START)
  await pressPet($)
  const [first] = (await desktopHearts($)).hearts

  await clock.advance(HEARTS_MS + 50)
  expect((await desktopHearts($)).hearts).toEqual([])

  await pressPet($)
  const [second] = (await desktopHearts($)).hearts
  expect(second).toBeDefined()
  expect(second).not.toBe(first)
})

test('a pet shows a heart beside the terminal face for as long as the hearts play', async ($, on) => {
  const clock = mock.clock(on)
  petWorld(on)
  await $.session.start(START)
  expect(await terminalFace($, false)).not.toContain('♥')

  await pressPet($, 'terminal')
  expect(await terminalFace($, false)).toContain('♥')

  await clock.advance(HEARTS_MS + 50)
  expect(await terminalFace($, false)).not.toContain('♥')
})
