import { expect, mock, test } from 'claude-code/testing'

import { sceneKey } from '../hooks/lib/scene-key'
import { BUNDLED } from '../hooks/looks/bundled.generated'
import { fakeFs } from './fake-fs'
import { asLibraryLook, fakeLibrary } from './fake-library'
import { aMoment, ended, engine, fakeState, fakeStore, holdTheme, publishedLooks, seasonOn, START, TYPED } from './harness'

const ROOT = '/Users/x/.claude/looks'

const PANE = {
  plugin: 'looks',
  component: 'Pane',
  requestId: 'looks-browse',
  surface: 'desktop',
  props: {
    title: 'Looks',
    isFocused: false,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

const HARBOR = asLibraryLook('night-drive', 'someone', { id: 'harbor', name: 'Harbor' })

// `spoil` changes the files the library serves for a ref, so they no longer match their hashes.
// `project` is the session's folder, a repository; without it the session has none the mod can read.
type Setup = { reject?: string; refuses?: Parameters<typeof engine>[1]; spoil?: string; store?: Record<string, unknown>; project?: string }

async function browse($: any, on: any, setup: Setup = {}) {
  const clock = mock.clock(on, { now: 0 })
  const store = fakeStore(on, setup.store)
  const at = { root: setup.project }
  const fake = fakeFs(on, { dirs: new Set(['/Users/x/.claude', '/work/ship/.git', '/work/shop/.git']) })
  const library = await fakeLibrary(on, { extra: [HARBOR], ...(setup.reject === undefined ? {} : { reject: setup.reject }) })

  for (const [url, text] of library.files) {
    if (setup.spoil !== undefined && url.includes(`/looks/${setup.spoil}/`)) {
      library.files.set(url, `${text} `)
    }
  }
  const session = engine(on, setup.refuses)
  let opened = 0

  if (setup.project !== undefined) {
    on('session.root', () => ({ value: at.root }))
  }
  on('session.info', () => ({ value: { state: { status: 'idle' } } }))
  on('turn.start', (_: unknown, e: any) => ({ turnId: e.turnId }))

  on('ui.open', () => {
    opened++

    return { value: { isPlaced: true } }
  })
  await $.session.start(START)
  await $.command.run({ command: 'look', args: 'browse', ...TYPED })
  const ui = await $.ui.mount(PANE)

  const moveTo = (root: string) => {
    at.root = root
  }

  return { clock, store, fake, library, session, ui, moveTo, opened: () => opened }
}

// Resolves once a look that is not bundled has its picture. Its files are hashed off the event loop, which
// moving the clock does not wait for, so only the write that counts the card says it is there.
function cardDrawn(on: any): Promise<void> {
  return new Promise(resolve => {
    on('state.set', { plugin: 'looks', key: 'pane' }, async (_: unknown, e: any, next: any) => {
      const written = await next(e)

      if (e.value?.value?.drawn > 0) {
        resolve()
      }

      return written
    })
  })
}

async function rowKeys(ui: any): Promise<string[]> {
  return (await ui.findAll({ type: 'Box' })).map((box: any) => box.key).filter((key: unknown) => typeof key === 'string' && key.startsWith('row:'))
}

const almanacNow = () => sceneKey('pixel-almanac', seasonOn(new Date()))

test('/look browse opens the pane with one row per look, the bundled ones merged with their library copies', async ($, on) => {
  const { ui, opened } = await browse($, on)

  expect(opened()).toBe(1)
  expect((await rowKeys(ui)).sort()).toEqual([...Object.keys(BUNDLED).map(id => `row:${id}`), 'row:someone/harbor'].sort())
  expect((await ui.find({ key: 'row:pixel-almanac' }))?.text.includes('current')).toBe(true)
  expect((await ui.find({ key: 'row:night-drive' }))?.text.includes('current')).toBe(false)
  expect((await ui.find({ key: 'install:someone/harbor' })) !== undefined).toBe(true)
  await ui.unmount()
})

test('every look in the pane has a picture, a library look once its files have come', async ($, on) => {
  const drawn = cardDrawn(on)
  const { ui, library, clock } = await browse($, on)

  await drawn
  // The pane is drawn again with it.
  await clock.advance(1)
  const pictures = await ui.findAll({ type: 'Svg' })

  expect(pictures.length).toBe(Object.keys(BUNDLED).length + 1)
  expect(pictures.some((svg: any) => svg.props.alt.startsWith('Harbor: '))).toBe(true)
  // Only the look the mod does not have yet is fetched, and nothing is installed.
  expect(library.fileFetches().every(url => url.includes('/looks/someone/harbor/'))).toBe(true)
  expect(library.indexFetches()).toBe(1)
  await ui.unmount()
})

test('a library look whose files do not match the index keeps its colours and the pane stands', async ($, on) => {
  const { ui, clock } = await browse($, on, { spoil: 'someone/harbor' })

  await clock.advance(1)
  expect((await ui.findAll({ type: 'Svg' })).length).toBe(Object.keys(BUNDLED).length)
  expect((await ui.find({ key: 'swatch:someone/harbor:0' })) !== undefined).toBe(true)
  await ui.unmount()
})

test('a library look already drawn is not downloaded again when the rows are built anew', async ($, on) => {
  const drawn = cardDrawn(on)
  const { ui, library, clock } = await browse($, on)

  await drawn
  const before = library.fileFetches().length

  await ui.press({ key: 'use:night-drive' })
  await clock.advance(1)
  expect(before > 0).toBe(true)
  expect(library.fileFetches().length).toBe(before)
  expect((await ui.findAll({ type: 'Svg' })).length).toBe(Object.keys(BUNDLED).length + 1)
  await ui.unmount()
})

for (const surface of ['terminal', 'mobile', 'vscode'] as const) {
  test(`on ${surface} the pane keeps its rows and colours, without pictures`, async ($, on) => {
    const { ui: desktop } = await browse($, on)

    await desktop.unmount()
    const ui = await $.ui.mount({ ...PANE, surface })

    expect((await rowKeys(ui)).length).toBe(Object.keys(BUNDLED).length + 1)
    expect((await ui.find({ key: 'swatch:night-drive:0' })) !== undefined).toBe(true)
    expect((await ui.findAll({ type: 'Svg' })).length).toBe(0)
    await ui.unmount()
  })
}

test('cards stand side by side only in a pane wide enough for two', async ($, on) => {
  const { ui } = await browse($, on)
  const widthOf = async () => (await ui.find({ key: 'row:night-drive' }))?.props.width

  expect(await widthOf()).toBe(60)
  await ui.redraw({ ...PANE.props, bodyColumns: 100 })
  expect(await widthOf()).toBe(49)
  await ui.unmount()
})

test('with the library out of reach the pane lists the looks it has and says why', async ($, on) => {
  const { ui } = await browse($, on, { reject: 'blocked by policy' })

  expect((await rowKeys(ui)).length).toBe(Object.keys(BUNDLED).length)
  expect((await ui.find({ type: 'Text', text: /could not be reached/ }))?.text).toBe(
    'The look library could not be reached: blocked by policy',
  )
  await ui.unmount()
})

test('preview applies the look without storing it and offers keep and revert', async ($, on) => {
  const { ui, session, store } = await browse($, on)

  await ui.press({ key: 'preview:someone/harbor' })
  expect(session.lastScene()).toBe(sceneKey('someone/harbor', 'drive'))
  expect(store.get('current')).toBe(undefined)
  expect((await ui.find({ key: 'keep' })) !== undefined).toBe(true)
  expect((await ui.find({ key: 'revert' })) !== undefined).toBe(true)
  await ui.unmount()
})

test('keep installs the previewed look and makes it current', async ($, on) => {
  const { ui, store, fake } = await browse($, on)

  await ui.press({ key: 'preview:someone/harbor' })
  await ui.press({ key: 'keep' })
  expect(JSON.parse(fake.files.get(`${ROOT}/lock.json`) ?? '{}')['someone/harbor']?.source).toBe('library')
  expect(store.get('current')).toBe('someone/harbor')
  expect((await ui.find({ key: 'keep' })) === undefined).toBe(true)
  await ui.unmount()
})

test('revert applies the stored look again and drops the preview buttons', async ($, on) => {
  const { ui, session } = await browse($, on)

  await ui.press({ key: 'preview:someone/harbor' })
  await ui.press({ key: 'revert' })
  expect(session.lastScene()).toBe(almanacNow())
  expect((await ui.find({ key: 'keep' })) === undefined).toBe(true)
  await ui.unmount()
})

test('a look on try is published, and so is the way back', async ($, on) => {
  const refs = publishedLooks(on)
  const { ui } = await browse($, on)

  await ui.press({ key: 'preview:someone/harbor' })
  expect(refs).toEqual(['pixel-almanac', 'someone/harbor'])
  await ui.press({ key: 'revert' })
  expect(refs).toEqual(['pixel-almanac', 'someone/harbor', 'pixel-almanac'])
  await ui.unmount()
})

test('a preview left alone for 60 seconds reverts', async ($, on) => {
  const { ui, session, clock } = await browse($, on)

  await ui.press({ key: 'preview:someone/harbor' })
  await clock.advance(59_000)
  expect(session.lastScene()).toBe(sceneKey('someone/harbor', 'drive'))
  await clock.advance(1_000)
  expect(session.lastScene()).toBe(almanacNow())
  await ui.unmount()
})

test('a look chosen during a preview is not reverted when the 60 seconds end', async ($, on) => {
  const { ui, session, clock, store } = await browse($, on)

  await ui.press({ key: 'preview:someone/harbor' })
  await $.command.run({ command: 'look', args: 'candy-console', ...TYPED })
  await clock.advance(60_000)
  expect(session.lastScene()).toBe(sceneKey('candy-console', 'desk'))
  expect(store.get('current')).toBe('candy-console')
  expect((await ui.find({ key: 'keep' })) === undefined).toBe(true)
  await ui.unmount()
})

test('/look on the previewed look stores it instead of calling it already the look', async ($, on) => {
  const { ui, store } = await browse($, on)

  await ui.press({ key: 'preview:night-drive' })
  const reply = await $.command.run({ command: 'look', args: 'night-drive', ...TYPED })

  expect(reply.text?.startsWith('Switched to Night Drive')).toBe(true)
  expect(store.get('current')).toBe('night-drive')
  await ui.unmount()
})

test('/look install and /look remove typed at the prompt update the pane rows', async ($, on) => {
  const { ui } = await browse($, on)

  await $.command.run({ command: 'look', args: 'install someone/harbor', ...TYPED })
  expect((await ui.find({ key: 'row:someone/harbor' }))?.text.includes('installed')).toBe(true)
  expect((await ui.find({ key: 'install:someone/harbor' })) === undefined).toBe(true)
  await $.command.run({ command: 'look', args: 'remove someone/harbor', ...TYPED })
  expect((await ui.find({ key: 'row:someone/harbor' }))?.text.includes('installed')).toBe(false)
  expect((await ui.find({ key: 'install:someone/harbor' })) !== undefined).toBe(true)
  await ui.unmount()
})

test('a reload during a preview applies the stored look and drops keep and revert', async ($, on) => {
  const { ui, session } = await browse($, on)

  await ui.press({ key: 'preview:someone/harbor' })
  // A hot reload fires session.start again; the pane state survives it, the preview does not.
  await $.session.start(START)
  expect(session.lastScene()).toBe(almanacNow())
  expect((await ui.find({ key: 'keep' })) === undefined).toBe(true)
  expect((await ui.find({ key: 'revert' })) === undefined).toBe(true)
  await ui.unmount()
})

test('/clear during a preview leaves the look on try for the rest of its minute, with Keep and Revert', async ($, on) => {
  const state = fakeState(on)
  const { ui, session, clock, store } = await browse($, on)

  await ui.press({ key: 'preview:someone/harbor' })
  await ui.unmount()
  await clock.advance(20_000)
  await $.session.end(ended('clear'))
  state.wipe()
  await $.session.state({ status: 'idle' })

  const after = await $.ui.mount(PANE)
  expect(state.valueOf('look')).toEqual({ ref: 'someone/harbor' })
  expect(session.lastScene()).toBe(sceneKey('someone/harbor', 'drive'))
  expect((await after.find({ key: 'keep' })) !== undefined).toBe(true)
  expect((await after.find({ key: 'revert' })) !== undefined).toBe(true)
  expect((await rowKeys(after)).length).toBeGreaterThan(0)
  expect(store.get('current')).toBe(undefined)
  await after.unmount()

  await clock.advance(40_000)
  expect(session.lastScene()).toBe(almanacNow())
  expect(state.valueOf('look')).toEqual({ ref: 'pixel-almanac' })
})

test('a try that ends while a /clear is under way does not come back with Keep and Revert', async ($, on) => {
  const state = fakeState(on)
  const { ui, session, clock } = await browse($, on)

  await ui.press({ key: 'preview:someone/harbor' })
  await ui.unmount()
  await clock.advance(59_000)
  await $.session.end(ended('clear'))
  await clock.advance(1_000)
  state.wipe()
  await $.session.state({ status: 'idle' })

  const after = await $.ui.mount(PANE)
  expect(session.lastScene()).toBe(almanacNow())
  expect((await rowKeys(after)).length).toBeGreaterThan(0)
  expect((await after.find({ key: 'keep' })) === undefined).toBe(true)
  expect((await after.find({ key: 'revert' })) === undefined).toBe(true)
  await after.unmount()
})

test('the pane comes back after a /clear even where the look does not, and only once', async ($, on) => {
  let isRefused = false
  const state = fakeState(on)
  const { ui } = await browse($, on, { refuses: () => isRefused })

  await ui.unmount()
  await $.session.end(ended('clear'))
  state.wipe()
  isRefused = true
  await $.session.state({ status: 'idle' })
  const rows = async () => {
    const pane = await $.ui.mount(PANE)
    const keys = await rowKeys(pane)
    await pane.unmount()

    return keys
  }
  expect((await rows()).length).toBeGreaterThan(1)

  // The pane changes before the look is tried again.
  isRefused = false
  const pane = state.valueOf('pane')
  state.put('pane', { ...pane, value: { ...pane.value, rows: pane.value.rows.slice(0, 1) } })
  await $.session.state({ status: 'busy' })
  expect(state.valueOf('look')).toEqual({ ref: 'pixel-almanac' })
  expect((await rows()).length).toBe(1)
})

test('the look and the pane come back after a /clear while the store cannot be read', async ($, on) => {
  const state = fakeState(on)
  const { ui, store } = await browse($, on)

  await ui.unmount()
  await $.session.end(ended('clear'))
  state.wipe()
  // Defined on the map itself: the kit's Map does not take a plain assignment.
  Object.defineProperty(store, 'get', {
    value: () => {
      throw new Error('no store')
    },
  })
  await $.session.state({ status: 'idle' })

  expect(state.valueOf('look')).toEqual({ ref: 'pixel-almanac' })
  const after = await $.ui.mount(PANE)
  expect((await rowKeys(after)).length).toBeGreaterThan(1)
  await after.unmount()
})

// The pane alone is refused, so the look comes back at once and is no reason for another try.
async function paneRefusedAfterClear($: any, on: any) {
  let isRefused = false
  on('state.set', { plugin: 'looks', key: 'pane' }, (_: unknown, e: any, next: any) => (isRefused ? { deny: 'no state' } : next(e)))
  const state = fakeState(on)
  const { ui } = await browse($, on)
  const before = state.valueOf('pane')

  await ui.unmount()
  await $.session.end(ended('clear'))
  state.wipe()
  isRefused = true
  await $.session.state({ status: 'idle' })
  expect(state.valueOf('look')).toEqual({ ref: 'pixel-almanac' })
  expect(state.valueOf('pane')).toBe(undefined)
  isRefused = false
  const putOneRow = () => state.put('pane', { ...before, value: { ...before.value, rows: before.value.rows.slice(0, 1) } })
  const rows = async () => {
    const pane = await $.ui.mount(PANE)
    const keys = await rowKeys(pane)
    await pane.unmount()

    return keys.length
  }

  return { putOneRow, rows, wipe: state.wipe }
}

test('a pane that alone could not be written after a /clear is written at the next change, once', async ($, on) => {
  const { putOneRow, rows } = await paneRefusedAfterClear($, on)

  await $.session.state({ status: 'busy' })
  expect(await rows()).toBeGreaterThan(1)
  putOneRow()
  await $.session.state({ status: 'idle' })
  expect(await rows()).toBe(1)
})

test('a pane that waits to be written does not replace the rows that came meanwhile', async ($, on) => {
  const { putOneRow, rows } = await paneRefusedAfterClear($, on)

  putOneRow()
  await $.session.state({ status: 'busy' })
  expect(await rows()).toBe(1)
})

test('a pane that still waits to be written does not use up the rows kept at the next /clear', async ($, on) => {
  const { putOneRow, rows, wipe } = await paneRefusedAfterClear($, on)

  putOneRow()
  await $.session.end(ended('clear'))
  // A change of the session can come before the state is emptied.
  await $.session.state({ status: 'busy' })
  wipe()
  await $.session.state({ status: 'idle' })
  expect(await rows()).toBe(1)
})

test('Keep and Revert of a try that is over go once the store can be read again', async ($, on) => {
  const state = fakeState(on)
  const { ui, store, clock } = await browse($, on)

  await ui.press({ key: 'preview:someone/harbor' })
  await ui.unmount()
  await clock.advance(59_000)
  await $.session.end(ended('clear'))
  await clock.advance(1_000)
  state.wipe()
  Object.defineProperty(store, 'get', {
    configurable: true,
    value: () => {
      throw new Error('no store')
    },
  })
  await $.session.state({ status: 'idle' })
  Reflect.deleteProperty(store, 'get')
  await $.session.state({ status: 'busy' })

  const after = await $.ui.mount(PANE)
  expect((await rowKeys(after)).length).toBeGreaterThan(1)
  expect((await after.find({ key: 'keep' })) === undefined).toBe(true)
  await after.unmount()
})

test('a try started while the one before it runs out stays, with Keep and Revert', async ($, on) => {
  const hold = holdTheme(sceneKey('candy-console', 'desk'))
  const state = fakeState(on)
  const { ui, session, clock } = await browse($, on, { refuses: hold.waits })

  await ui.press({ key: 'preview:night-drive' })
  await clock.advance(59_000)
  const second = ui.press({ key: 'preview:candy-console' })
  await hold.isHeld
  await aMoment(clock.advance(1_000))
  hold.release()
  await second
  await aMoment(new Promise(() => {}))

  const key = sceneKey('candy-console', 'desk')
  expect([session.lastScene(), state.valueOf('scene').value.key, state.valueOf('look').ref]).toEqual([key, key, 'candy-console'])
  await ui.unmount()
  // Mounted anew: a write to the fake state draws nothing again.
  const after = await $.ui.mount(PANE)
  expect((await after.find({ key: 'keep' })) !== undefined).toBe(true)
  await after.unmount()
})

test('a try started right after Revert is the one on screen', async ($, on) => {
  const refs = publishedLooks(on)
  const { ui, session } = await browse($, on)

  await ui.press({ key: 'preview:night-drive' })
  await Promise.all([ui.press({ key: 'revert' }), ui.press({ key: 'preview:candy-console' })])

  expect(session.lastScene()).toBe(sceneKey('candy-console', 'desk'))
  expect(refs.at(-1)).toBe('candy-console')
  expect((await ui.find({ key: 'keep' })) !== undefined).toBe(true)
  await ui.unmount()
})

const ONLY = { key: 'only-project' }

test('without a project the pane has no option for it', async ($, on) => {
  const { ui } = await browse($, on)

  expect((await ui.find(ONLY)) === undefined).toBe(true)
  await ui.unmount()
})

test('a tick gives the project the look it has now, and a look used next goes to it alone', async ($, on) => {
  const { ui, store, session } = await browse($, on, { project: '/work/ship', store: { current: 'night-drive' } })

  expect((await ui.find(ONLY))?.text).toBe('\u2610 Only for this project')
  await ui.press(ONLY)
  expect((await ui.find(ONLY))?.text).toBe('\u2611 Only for this project')
  expect(store.get('project:/work/ship')).toBe('night-drive')
  await ui.press({ key: 'use:candy-console' })
  expect(store.get('project:/work/ship')).toBe('candy-console')
  expect(store.get('current')).toBe('night-drive')
  expect(session.lastScene()).toBe(sceneKey('candy-console', 'desk'))
  await ui.unmount()
})

test('a library look installed with the tick on goes to the project alone', async ($, on) => {
  const { ui, store } = await browse($, on, { project: '/work/ship', store: { current: 'night-drive' } })

  await ui.press(ONLY)
  await ui.press({ key: 'install:someone/harbor' })
  expect(store.get('project:/work/ship')).toBe('someone/harbor')
  expect(store.get('current')).toBe('night-drive')
  await ui.unmount()
})

test('taking the tick off brings back the look the other projects have', async ($, on) => {
  const { ui, store, session } = await browse($, on, {
    project: '/work/ship',
    store: { current: 'night-drive', 'project:/work/ship': 'candy-console' },
  })

  expect((await ui.find(ONLY))?.text).toBe('\u2611 Only for this project')
  await ui.press(ONLY)
  expect(store.has('project:/work/ship')).toBe(false)
  expect(session.lastScene()).toBe(sceneKey('night-drive', 'drive'))
  expect((await ui.find({ key: 'row:night-drive' }))?.text.includes('current')).toBe(true)
  expect((await ui.find({ key: 'row:candy-console' }))?.text.includes('current')).toBe(false)
  await ui.unmount()
})

test('a tick during a preview gives the project its look, not the one on try, and Keep then goes to the project', async ($, on) => {
  const { ui, store } = await browse($, on, { project: '/work/ship', store: { current: 'night-drive' } })

  await ui.press({ key: 'preview:candy-console' })
  await ui.press(ONLY)
  expect(store.get('project:/work/ship')).toBe('night-drive')
  await ui.press({ key: 'keep' })
  expect(store.get('project:/work/ship')).toBe('candy-console')
  expect(store.get('current')).toBe('night-drive')
  await ui.unmount()
})

test('taking the tick off during a preview ends it', async ($, on) => {
  const { ui, session } = await browse($, on, {
    project: '/work/ship',
    store: { current: 'night-drive', 'project:/work/ship': 'candy-console' },
  })

  await ui.press({ key: 'preview:pixel-almanac' })
  await ui.press(ONLY)
  expect(session.lastScene()).toBe(sceneKey('night-drive', 'drive'))
  expect((await ui.find({ key: 'keep' })) === undefined).toBe(true)
  await ui.unmount()
})

test('/look here typed at the prompt moves the tick', async ($, on) => {
  const { ui } = await browse($, on, { project: '/work/ship' })

  await $.command.run({ command: 'look', args: 'here night-drive', ...TYPED })
  expect((await ui.find(ONLY))?.text).toBe('\u2611 Only for this project')
  await $.command.run({ command: 'look', args: 'here off', ...TYPED })
  expect((await ui.find(ONLY))?.text).toBe('\u2610 Only for this project')
  await ui.unmount()
})

test('a session moved to another project shows that one, and the tick is for it', async ($, on) => {
  const { ui, store, moveTo } = await browse($, on, {
    project: '/work/ship',
    store: { current: 'night-drive', 'project:/work/ship': 'candy-console' },
  })

  moveTo('/work/shop')
  await $.turn.start({ turnId: 't', text: 'go' })
  expect((await ui.find(ONLY))?.text).toBe('\u2610 Only for this project')
  expect((await ui.find({ key: 'only-project-note' }))?.text.includes('shop')).toBe(true)
  expect((await ui.find({ key: 'row:night-drive' }))?.text.includes('current')).toBe(true)
  await ui.press(ONLY)
  expect(store.get('project:/work/shop')).toBe('night-drive')
  expect(store.get('project:/work/ship')).toBe('candy-console')
  await ui.unmount()
})
