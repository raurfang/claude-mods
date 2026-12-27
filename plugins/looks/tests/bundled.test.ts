import { expect, test } from 'claude-code/testing'

import { checkLook } from '../hooks/look-check.js'
import { loadBundled } from '../hooks/lib/load'
import { sceneKey } from '../hooks/lib/scene-key'
import { BUNDLED } from '../hooks/looks/bundled.generated'

test('the mod bundles its looks by id', async () => {
  expect(Object.keys(BUNDLED).sort()).toEqual([
    'breadboard',
    'candy-console',
    'datamatics',
    'factory-floor',
    'night-drive',
    'night-drive-vector',
    'night-transit',
    'pixel-almanac',
    'winter-cottage',
    'winter-cottage-painted',
  ])
})

// Ported from main's hooks/looks/<id>.ts: the scene and alt text they drew.
const PORTED = {
  'night-transit': ['map', 'A transit diagram in the corner: red, blue, yellow and green lines through Merge Central, two trains moving'],
  'factory-floor': ['floor', 'A press stamping copper and iron crates onto a conveyor belt, and a lamp hanging from a ceiling pipe'],
  datamatics: ['field', 'A black and white barcode field along the bottom with a sine line through it, and a column of numbers'],
} as const

for (const [id, [scene, alt]] of Object.entries(PORTED)) {
  test(`${id} loads its ${scene} scene with the alt text it had`, async () => {
    const result = loadBundled(id, new Date(2026, 10, 22))

    expect(result.ok && result.look.scene?.key).toBe(sceneKey(id, scene))
    expect(result.ok && result.look.scene?.source).toBe(BUNDLED[id]?.scenes[`scenes/${scene}.svg`])
    expect(result.ok && result.look.scene?.alt).toBe(alt)
  })
}

for (const [id, { look, scenes }] of Object.entries(BUNDLED)) {
  test(`bundled ${id} passes the checker under its own id, by raurfang`, async () => {
    const result = checkLook(look, file => scenes[file], { ref: id })

    expect(result.errors).toEqual([])
    expect(look.id).toBe(id)
    expect(look.author).toBe('raurfang')
  })
}

// The desktop writes a still scene out again and drops one that is then past the limit. This spells
// the tags out as it does; the colours in <style> grow too, which tools/svg-probe measures.
for (const [id, { scenes }] of Object.entries(BUNDLED)) {
  test(`bundled ${id} answers dark mode, and its scenes fit once the desktop writes them out`, async () => {
    for (const source of Object.values(scenes)) {
      expect(source.includes('prefers-color-scheme: dark')).toBe(true)
      // `<rect/>` comes back as `<rect></rect>`.
      const spelled = source.replace(/<([a-zA-Z]+)([^<>]*)\/>/g, '<$1$2></$1>')

      expect(spelled.length <= 131_072).toBe(true)
    }
  })
}
