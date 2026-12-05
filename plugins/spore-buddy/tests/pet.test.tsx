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
  on('tool.call', () => ({ result: {} }))
  on('turn.step', async function* (_$, e) {
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'end_turn', usage: null }
  })
}

let stepIndex = 0

async function step($: T, input: { model: string; effort?: 'low' | 'medium' | 'high' | 'xhigh' | 'max'; agentId?: string }) {
  const stream = $.turn.step({ turnId: 't1', index: stepIndex++, messageCount: 1, ...input })
  for await (const _ of stream) {
    // drain
  }
}

// The pet's Svg, and the tool-call puff's Svg laid over it while it plays.
async function desktopPet($: T, isWorking = true) {
  const ui = await $.ui.mount({ ...BAND(isWorking), surface: 'desktop' })
  const [svg, puff] = await ui.findAll({ type: 'Svg' })
  await ui.unmount()

  return {
    alt: String(svg?.props.alt),
    source: String(svg?.props.source),
    width: svg?.props.width,
    height: svg?.props.height,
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

  await $.tool.call({ tool: 'Bash', command: 'ls' })
  expect(await terminalFace($)).toContain('*puff*')
  const first = await desktopPet($)
  expect(first.puff).toContain('id="puff-1"')
  expect(first.puff).toContain('repeatCount="1" fill="freeze"')

  await $.tool.call({ tool: 'Bash', command: 'ls' })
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
    await $.tool.call({ tool: 'Bash', command: 'ls' })
    const during = await desktopPet($)
    await $.tool.call({ tool: 'Read', file_path: '/tmp/x' })
    const after = await desktopPet($)

    expect([during.source, during.alt]).toEqual([before.source, before.alt])
    expect([after.source, after.alt]).toEqual([before.source, before.alt])
  })
}

test('only the puffball lays a puff over the pet', async ($, on) => {
  mock.clock(on)
  world(on, 'claude-opus-5-5')
  await $.session.start(START)
  await $.tool.call({ tool: 'Bash', command: 'ls' })

  expect((await desktopPet($)).puff).toBeNull()
  expect(puffSvg('fly-agaric', { pose: 'hop', isAwake: true }, 1, 0)).toBeNull()
})

test('the puff starts from the pore where the running loop has the pet', async ($, on) => {
  const clock = mock.clock(on)
  world(on, 'claude-haiku-5-5')
  await $.session.start(START)
  // The pet hops at 12 frames a second; frames 5 and 6 are the top of the hop, the
  // pore 4 art pixels above where it is at rest.
  await desktopPet($)
  await clock.advance(450)
  await $.tool.call({ tool: 'Bash', command: 'ls' })

  expect((await desktopPet($)).puff).toContain('transform="translate(0 -4)"')
  expect(puffSvg('puffball', { pose: 'hop', isAwake: true }, 1, 0)).toContain('transform="translate(0 0)"')
  // Past the loop's end it wraps around: 26 frames at 12 fps.
  expect(puffSvg('puffball', { pose: 'hop', isAwake: true }, 1, 26_000 / 12 + 450)).toContain(
    'transform="translate(0 -4)"',
  )
})

test('desktop draws the pixel pet at 2x, so each art pixel stays a whole number of screen pixels', async ($, on) => {
  world(on, 'claude-opus-5-5')
  await $.session.start(START)
  const pet = await desktopPet($)

  expect(pet.width).toBe(PET_WIDTH)
  expect(pet.height).toBe(PET_HEIGHT)
  expect([PET_WIDTH, PET_HEIGHT]).toEqual([96, 64])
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

// What the desktop's Svg scrub removes (DOMPurify with <image>, <foreignObject>,
// <script>, <a> and <iframe> forbidden, only "#" links kept, data-* attributes
// dropped) and what its frame's
// policy blocks (img-src 'none'). A PNG sheet in an <image> passed every other test
// here and drew nothing on the desktop.
test('desktop pets use only markup the desktop Svg scrub keeps', () => {
  const forbidden = /<(image|foreignObject|script|a|iframe)[\s>/]|data:|url\(|\son[a-z]+=|\sdata-|href="(?!#)/i
  for (const species of ['fly-agaric', 'chanterelle', 'puffball', 'morel', 'button'] as const) {
    for (const pose of ['drowsy', 'hop', 'bounce', 'lantern'] as const) {
      for (const isAwake of [true, false]) {
        const pet = mascotSvg(species, { pose, isAwake })
        expect(pet).not.toMatch(forbidden)
        expect(pet).toContain('<path ')
        expect(puffSvg(species, { pose, isAwake }, 1, 0) ?? '').not.toMatch(forbidden)
      }
    }
  }
  expect(heartsSvg(1_764_000_000_000)).not.toMatch(forbidden)
  expect(heartsSvg(1_764_000_000_000)).toContain('<path ')
  expect(heartsSvg(1_764_000_000_000).length).toBeLessThanOrEqual(SOURCE_LIMIT)
})

// The face reacts to the pointer from inside the SVG (art/ART.md, "Hover"): a CSS
// :hover rule shows a layer that rides in the sliding strip, so a hover never changes
// the source and the desktop never reloads the frame.
test('every desktop pet carries its hover layer inside the animated strip', () => {
  for (const species of ['fly-agaric', 'chanterelle', 'puffball', 'morel', 'button'] as const) {
    for (const pose of ['drowsy', 'hop', 'bounce', 'lantern'] as const) {
      for (const isAwake of [true, false]) {
        const pet = mascotSvg(species, { pose, isAwake })
        expect(pet).toContain('svg:hover .hover{display:inline}')
        expect(pet).toMatch(/<animateTransform [^>]*\/><path [^]*<g class="hover"><path [^]*<\/g><\/g><\/svg>$/)
      }
    }
  }
})

test('the puff fades after a moment', async ($, on) => {
  const clock = mock.clock(on)
  world(on, 'claude-haiku-5-5')
  await $.session.start(START)
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  expect(await terminalFace($)).toContain('*puff*')

  await clock.advance(1_000)
  expect(await terminalFace($)).not.toContain('*puff*')
})

test('on desktop a redraw after the puff, such as the turn ending, does not play it again', async ($, on) => {
  const clock = mock.clock(on)
  world(on, 'claude-haiku-5-5')
  await $.session.start(START)
  await $.tool.call({ tool: 'Bash', command: 'ls' })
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
  const svgs = await ui.findAll({ type: 'Svg' })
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
