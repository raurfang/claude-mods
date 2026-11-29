import { expect, test } from 'claude-code/testing'

import { loadBundled, loadLook } from '../hooks/lib/load'
import { sceneKey } from '../hooks/lib/scene-key'
import { BUNDLED } from '../hooks/looks/bundled.generated'

function sceneOf(backdrop: unknown): string | undefined {
  return typeof backdrop === 'object' && backdrop !== null && 'scene' in backdrop ? String(backdrop.scene) : undefined
}

test('a scene key is lk- and 8 hex characters, stable, and differs per scene', async () => {
  const long = sceneKey('someone/a-very-long-look-id-near-the-limit', 'a-very-long-scene-name-near-limit')

  expect(/^lk-[0-9a-f]{8}$/.test(long)).toBe(true)
  expect(sceneKey('someone/a-very-long-look-id-near-the-limit', 'a-very-long-scene-name-near-limit')).toBe(long)
  expect(sceneKey('a', 'b') === sceneKey('a', 'c')).toBe(false)
})

test('Pixel Almanac in November loads the autumn scene', async () => {
  const result = loadBundled('pixel-almanac', new Date(2026, 10, 19))

  expect(result.ok).toBe(true)
  if (!result.ok) {
    return
  }
  expect(sceneOf(result.look.theme.backdrop)).toBe(sceneKey('pixel-almanac', 'autumn'))
  expect(result.look.scene?.key).toBe(sceneKey('pixel-almanac', 'autumn'))
  expect(result.look.scene?.source).toBe(BUNDLED['pixel-almanac']?.scenes['scenes/autumn.svg'])
  expect(result.look.theme.colors !== undefined).toBe(true)
  expect(result.look.label).toBe('Pixel Almanac')
  expect(result.look.ref).toBe('pixel-almanac')
})

test('Pixel Almanac at the end of February loads the winter scene', async () => {
  const result = loadBundled('pixel-almanac', new Date(2026, 1, 28))

  expect(result.ok && sceneOf(result.look.theme.backdrop)).toBe(sceneKey('pixel-almanac', 'winter'))
  expect(result.ok && result.look.scene?.source).toBe(BUNDLED['pixel-almanac']?.scenes['scenes/winter.svg'])
})

test('Candy Console names its shader', async () => {
  const result = loadBundled('candy-console', new Date(2026, 10, 19))

  expect(result.ok && result.look.shader).toBe('candy-paint')
})

test('a look in an unknown format does not load, and says which format', async () => {
  const result = loadLook('someone/x', { format: 2 }, () => undefined, new Date(2026, 10, 19))

  expect(result.ok).toBe(false)
  expect(!result.ok && result.error.includes('format 2')).toBe(true)
  expect(!result.ok && result.ref).toBe('someone/x')
})

test('an unknown bundled id does not load', async () => {
  const result = loadBundled('nope', new Date(2026, 10, 19))

  expect(result.ok).toBe(false)
  expect(!result.ok && result.error).toBe('no bundled look nope')
})

test('a look whose look.json names another ref does not load under this one', async () => {
  const nightDrive = BUNDLED['night-drive']
  const result = loadLook('someone/x', nightDrive?.look, file => nightDrive?.scenes[file], new Date(2026, 10, 19))

  expect(!result.ok && result.error).toBe('look.json names raurfang/night-drive, not someone/x')
})
