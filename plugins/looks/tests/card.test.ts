import { expect, test } from 'claude-code/testing'

import { lookCard, SVG_LIMIT } from '../hooks/lib/card'
import { type LoadedLook, loadBundled, loadLook } from '../hooks/lib/load'
import { BUNDLED } from '../hooks/looks/bundled.generated'
import { asLibraryLook } from './fake-library'

const WINTER = new Date(2026, 11, 27)

function bundled(id: string, now = WINTER): LoadedLook {
  const result = loadBundled(id, now)

  if (!result.ok) {
    throw new Error(result.error)
  }

  return result.look
}

for (const id of Object.keys(BUNDLED)) {
  test(`${id} has a card that fits in one Svg, with its scene and both page colours`, async () => {
    const card = lookCard(bundled(id)) ?? ''
    const { palette } = BUNDLED[id]?.look as { palette: any }

    expect(card.length > 0 && card.length <= SVG_LIMIT).toBe(true)
    // What the scene draws, past its root tag, is in the card as it is.
    const source = bundled(id).scene?.source ?? ''

    expect(card.includes(source.slice(source.indexOf('>') + 1))).toBe(true)
    expect(card.includes(`--lkc-surface-0:${palette.light.gray.anchors['surface-0']}`)).toBe(true)
    expect(card.includes(`--lkc-surface-0:${palette.dark.gray.anchors['surface-0']}`)).toBe(true)
    expect(card.match(/<svg\b/g)?.length).toBe(card.match(/<\/svg>/g)?.length)
    expect(/undefined|NaN/.test(card.replace(source.slice(source.indexOf('>') + 1), ''))).toBe(false)
  })
}

test('a look with a message drawing of its own shows it, one without gets a plain bubble', async () => {
  expect(lookCard(bundled('night-drive'))?.includes('id="lkc-message"')).toBe(true)
  const { look, scenes } = asLibraryLook('night-drive', 'someone', { id: 'harbor', name: 'Harbor' })
  const loaded = loadLook('someone/harbor', look, file => scenes[file], WINTER)

  expect(loaded.ok && lookCard(loaded.look)?.includes('id="lkc-message"')).toBe(false)
  expect(loaded.ok && lookCard(loaded.look) !== undefined).toBe(true)
})

test('a look without a scene still has a card', async () => {
  expect(lookCard({ ...bundled('datamatics'), scene: undefined })?.startsWith('<svg')).toBe(true)
})

test('a card longer than one Svg may be is left out', async () => {
  const look = bundled('datamatics')
  const source = `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%"><path d="${'M0 0'.repeat(SVG_LIMIT / 4 - 30)}"/></svg>`

  expect(source.length <= SVG_LIMIT).toBe(true)
  expect(lookCard({ ...look, scene: { key: 'lk-00000000', source, alt: 'Full' } })).toBe(undefined)
})

test('a palette value that is not a colour stays out of the markup', async () => {
  const look = bundled('datamatics')
  const palette = { light: { gray: { anchors: { 'surface-0': 'red;}</style><script>' } } }, roles: { accent: '"/><a>' } }
  const card = lookCard({ ...look, scene: undefined, palette }) ?? ''

  expect(card.includes('script') || card.includes('<a>')).toBe(false)
})

test('a scene whose root is written with single quotes gets its size once', async () => {
  const source = "<svg xmlns='http://www.w3.org/2000/svg' width='100%' height='100%'><path d='M0 0H9'/></svg>"
  const card = lookCard({ ...bundled('datamatics'), scene: { key: 'lk-00000000', source, alt: 'Line' } })

  expect(card?.includes(`<svg xmlns='http://www.w3.org/2000/svg' width="640" height="400"><path d='M0 0H9'/></svg>`)).toBe(true)
})
