import { expect, test } from 'claude-code/testing'

import { BUNDLED } from '../hooks/looks/bundled.generated'
import { fakeFs } from './fake-fs'
import { fakeLibrary } from './fake-library'
import { engine, fakeStore, START } from './harness'

const FOOTER = { plugin: 'looks', component: 'SessionMode', requestId: 'session-mode', props: { modes: [] as string[] } } as const

const OPEN = { key: 'looks-open' }

// The engine beneath draws the labels joined, as in the app.
async function footer($: any, on: any, surface: string, modes: string[] = []) {
  const opened: unknown[] = []
  const steps: string[] = []

  fakeStore(on)
  fakeFs(on, { dirs: new Set(['/Users/x/.claude']) })
  const library = await fakeLibrary(on)

  engine(on)
  on('ui.open', (_: unknown, e: any) => {
    opened.push(e.id)
    steps.push(`open after ${library.indexFetches()} fetches`)

    return { value: { isPlaced: true } }
  })
  on('ui.render', { component: 'SessionMode' }, (_$: any, e: any) => {
    const { Text } = _$.ui.resolve(e)

    return <Text>{e.props.modes.join(' & ')}</Text>
  })
  await $.session.start(START)

  return { opened, steps, ui: await $.ui.mount({ ...FOOTER, surface, props: { modes } }) }
}

test('the footer has a button that opens the pane, before it asks the library', async ($, on) => {
  const { ui, opened, steps } = await footer($, on, 'desktop')
  const button = await ui.find(OPEN)

  // The app draws a footer button only with a label and a key.
  expect(button?.props.label).toBe('Looks')
  await ui.press(OPEN)
  expect(opened).toEqual(['looks-browse'])
  expect(steps).toEqual(['open after 0 fetches'])
  const pane = await $.ui.mount({
    plugin: 'looks',
    component: 'Pane',
    requestId: 'looks-browse',
    surface: 'desktop',
    props: { title: 'Looks', isFocused: false, bodyColumns: 60, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} },
  } as any)

  expect((await pane.findAll({ type: 'Svg' })).length).toBe(Object.keys(BUNDLED).length)
  await pane.unmount()
  await ui.unmount()
})

test('the labels of the app and of other mods stay beside the button', async ($, on) => {
  const { ui } = await footer($, on, 'desktop', ['focus', 'Rocket'])

  expect((await ui.find({ type: 'Text' }))?.text).toBe('focus & Rocket')
  expect((await ui.find(OPEN)) !== undefined).toBe(true)
  await ui.unmount()
})

test('the terminal, which draws no look, gets no button', async ($, on) => {
  const { ui } = await footer($, on, 'terminal', ['focus'])

  expect((await ui.find(OPEN)) === undefined).toBe(true)
  await ui.unmount()
})
