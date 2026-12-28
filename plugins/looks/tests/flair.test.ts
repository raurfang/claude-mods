import type { Register, ThemeSetArgs, ThemeSound } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

import { FLAIR } from '../hooks/lib/flair'
import { loadBundled, loadLook } from '../hooks/lib/load'
import { sceneKey } from '../hooks/lib/scene-key'
import { BUNDLED } from '../hooks/looks/bundled.generated'
import { fakeFs } from './fake-fs'
import { installedFiles } from './fake-library'
import { engine, fakeStore, START, TYPED } from './harness'

const REF = 'night-drive-vector'
const NOW = new Date(2026, 11, 27)
const MESSAGE_COLORS = ['bg-user-message', 'text-user-message', 'bg-assistant-message', 'text-assistant-message']

function themeOf(ref: string): ThemeSetArgs {
  const result = loadBundled(ref, NOW)

  if (!result.ok) {
    throw new Error(result.error)
  }

  return result.look.theme
}

type Palette = { palette: Record<'light' | 'dark', { gray: { anchors: Record<string, string> } }> }

function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5]
    .map(at => parseInt(hex.slice(at, at + 2), 16) / 255)
    .map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))

  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [low = 0, high = 0] = [luminance(a), luminance(b)].sort((x, y) => x - y)

  return (high + 0.05) / (low + 0.05)
}

test('each look in the registry is bundled, and its theme carries what the registry gives it', async () => {
  for (const [ref, flair] of Object.entries(FLAIR)) {
    const theme = themeOf(ref)

    expect(theme.style).toEqual(flair.style)
    expect('sound' in theme).toBe(flair.sound !== undefined || flair.soundByScene !== undefined)
    // A style names the message colours, so it comes with them.
    expect(flair.messages !== undefined).toBe(flair.style !== undefined)
    for (const mode of ['light', 'dark'] as const) {
      for (const name of MESSAGE_COLORS) {
        expect(/^#[0-9a-f]{6}$/.test(theme.colors?.inputs[mode]?.[name] ?? '')).toBe(flair.messages !== undefined)
      }
    }
  }
})

test('every bundled look has a message style', async () => {
  expect(Object.keys(BUNDLED).filter(id => FLAIR[id]?.style === undefined)).toEqual([])
})

test('every scene of every bundled look has a sound', async () => {
  const silent = Object.entries(BUNDLED).flatMap(([id, { look }]) =>
    Object.keys((look as unknown as { scenes: object }).scenes)
      .filter(scene => (FLAIR[id]?.soundByScene?.[scene] ?? FLAIR[id]?.sound) === undefined)
      .map(scene => `${id}/${scene}`),
  )

  expect(silent).toEqual([])
})

test('a library look with the same id gets neither', async () => {
  const bundled = BUNDLED[REF]
  const look = { ...(bundled?.look as object), author: 'someone' }
  const result = loadLook(`someone/${REF}`, look, file => bundled?.scenes[file], NOW)

  expect(result.ok && !('style' in result.look.theme) && !('sound' in result.look.theme)).toBe(true)
})

// What the design system draws for a colour name a style uses, read from its style sheet in
// Claude.app 20.3155.1: `text-accent` is role-accent-600 by day and role-accent-250 by night.
const ACCENT = { light: 'role-accent-600', dark: 'role-accent-250' } as const

test('words are at least 4.5:1 on their ground in both modes', async () => {
  for (const [ref, flair] of Object.entries(FLAIR)) {
    const inputs = themeOf(ref).colors?.inputs
    const palette = (BUNDLED[ref]?.look as unknown as Palette).palette

    for (const mode of ['light', 'dark'] as const) {
      const colors = flair.messages?.[mode]
      const { anchors } = palette[mode].gray

      if (colors === undefined) {
        continue
      }
      expect(contrast(colors['bg-user-message'], colors['text-user-message']) >= 4.5).toBe(true)
      expect(contrast(colors['bg-assistant-message'], colors['text-assistant-message']) >= 4.5).toBe(true)
      // Headings, and words the app draws muted inside a message.
      expect(contrast(colors['bg-assistant-message'], inputs?.[mode]?.[ACCENT[mode]] ?? '') >= 4.5).toBe(true)
      expect(contrast(colors['bg-assistant-message'], anchors['text-muted'] ?? '') >= 4.5).toBe(true)
      expect(contrast(colors['bg-user-message'], anchors['text-muted'] ?? '') >= 4.5).toBe(true)
      expect(contrast(anchors['surface-1'] ?? '', anchors['text-secondary'] ?? '') >= 4.5).toBe(true)
    }
  }
})

// Over a scene any colour can lie behind a row, so the app drops a text colour with no ground.
test('every message rule that colours its words gives them a ground', async () => {
  for (const { style } of Object.values(FLAIR)) {
    for (const rule of [style?.UserMessage, style?.AssistantMessage, style?.ToolUse].flat()) {
      expect(rule === undefined || 'color' in rule === 'backgroundColor' in rule).toBe(true)
    }
  }
})

// 'mono' is a font of the app's own; 'code' is the one the person picks under Code font in Settings.
test('tool rows set in a code font take the one from Settings', async () => {
  const fonts = Object.values(FLAIR).flatMap(({ style }) => [style?.ToolUse].flat().flatMap(rule => rule?.fontFamily ?? []))

  expect(fonts.length >= 5).toBe(true)
  expect(fonts.filter(font => font !== 'code')).toEqual([])
})

test('the engine takes every look in the registry', async ($, on) => {
  const [first = '', ...rest] = Object.keys(FLAIR)
  // Breadboard shows the time.
  mock.clock(on, { now: NOW.getTime() })
  fakeStore(on, { current: first })
  fakeFs(on)
  const session = engine(on)

  await $.session.start(START)
  expect(session.themes.at(-1)?.style).toEqual(FLAIR[first]?.style)
  for (const ref of rest) {
    const reply = await $.command.run({ command: 'look', args: ref, ...TYPED })

    expect(reply.text?.includes('(was ')).toBe(true)
    expect(session.themes.at(-1)?.style).toEqual(FLAIR[ref]?.style)
  }
  // A refused style is set again without it, which would make more sets than looks.
  expect(session.themes.length).toBe(rest.length + 1)
})

test('Pixel Almanac sounds like the season it shows', async () => {
  const sounds = FLAIR['pixel-almanac']?.soundByScene
  const on = (month: number) => {
    const result = loadBundled('pixel-almanac', new Date(2026, month - 1, 15))

    return result.ok ? result.look.theme.sound : undefined
  }

  expect(on(1)).toEqual(sounds?.winter)
  expect(on(4)).toEqual(sounds?.spring)
  expect(on(7)).toEqual(sounds?.summer)
  expect(on(10)).toEqual(sounds?.autumn)
  expect(on(1)?.ambience === on(7)?.ambience).toBe(false)
  for (const scene of Object.keys(sounds ?? {})) {
    expect(Object.hasOwn((BUNDLED['pixel-almanac']?.look as unknown as { scenes: object }).scenes, scene)).toBe(true)
  }
})

// The two Night Drives share a road and a key: a car passes in both, and no cue clashes with the chord.
test('both Night Drives drive the same road in A minor', async () => {
  for (const ref of ['night-drive', 'night-drive-vector']) {
    const { ambience, cues } = FLAIR[ref]?.sound ?? {}
    const layers = ambience?.layers ?? []
    const notes = [...layers, ...Object.values(cues ?? {}).flatMap(cue => cue.layers)].flatMap(layer => ('notes' in layer ? layer.notes : []))

    expect(layers.some(layer => 'drone' in layer && layer.wave === 'brown')).toBe(true)
    expect(layers.some(layer => 'scatter' in layer && layer.filter?.type === 'bandpass')).toBe(true)
    expect(layers.some(layer => 'scatter' in layer && 'notes' in layer && layer.notes.join() === 'E5,C5,A4')).toBe(true)
    expect(notes.filter(note => !/^[A-G]\d$/.test(String(note)))).toEqual([])
  }
})

// A session sets only today's season, so a second plugin sets the sound it is handed. It is loaded
// from its own source, so it reads nothing of this file.
const player: Register = on => {
  on('command.run', { command: 'play' }, async ($, e) => {
    try {
      await $.theme.set({ sound: JSON.parse(e.args) as ThemeSound })

      return { text: 'taken' }
    } catch {
      return { text: 'refused' }
    }
  })
}

test('the engine takes every sound', { plugins: [{ name: 'player', register: player }] }, async ($, on) => {
  engine(on)
  const sounds = Object.values(FLAIR).flatMap(flair => [...Object.values(flair.soundByScene ?? {}), ...(flair.sound === undefined ? [] : [flair.sound])])
  const play = async (sound: ThemeSound) => (await $.command.run({ command: 'play', args: JSON.stringify(sound), ...TYPED })).text

  expect(sounds.length > 0).toBe(true)
  for (const sound of sounds) {
    expect(await play(sound)).toBe('taken')
  }
  // The engine does check: 9 is past the loudest gain.
  expect(await play({ ambience: { layers: [{ wave: 'pink', drone: true, gain: 9 }] } })).toBe('refused')
})

// The engine checks every range of a style and a sound before the mock below it answers.
test('the engine takes the style and the sound, and switching away replaces them', async ($, on) => {
  fakeStore(on, { current: REF })
  fakeFs(on)
  const session = engine(on)

  await $.session.start(START)
  expect(session.themes.length).toBe(1)
  expect(session.themes[0]?.style !== undefined && session.themes[0]?.sound !== undefined).toBe(true)

  await $.command.run({ command: 'look', args: 'night-drive', ...TYPED })
  expect(session.themes.length).toBe(2)
  expect(session.themes[1]?.style).toEqual(FLAIR['night-drive']?.style)
  expect(session.themes[1]?.sound).toEqual(FLAIR['night-drive']?.sound)
})

test('a build that refuses style and sound still gets the colours and the scene', async ($, on) => {
  fakeStore(on, { current: REF })
  fakeFs(on)
  const logs: string[] = []
  on('ui.log', (_$, e) => {
    logs.push(e.text)

    return { value: undefined }
  })
  const session = engine(on, theme => 'style' in theme || 'sound' in theme)

  await $.session.start(START)
  const [full, plain] = session.themes

  expect(session.themes.length).toBe(2)
  expect(plain).toEqual({ colors: full?.colors, backdrop: full?.backdrop } as ThemeSetArgs)
  expect(session.lastScene()).toBe(sceneKey(REF, 'drive'))
  expect(logs.length).toBe(1)
})

test('a refused look without a style is not set twice', async ($, on) => {
  // A library look has no style. The one on screen before it is taken; the look itself is refused.
  fakeStore(on)
  fakeFs(on, { files: new Map(installedFiles('/Users/x/.claude/looks', 'night-drive', '1.0.0', 'someone')) })
  let isRefusing = false
  const session = engine(on, () => isRefusing)

  await $.session.start(START)
  const before = session.themes.length

  isRefusing = true
  await $.command.run({ command: 'look', args: 'someone/night-drive', ...TYPED })
  expect(session.themes.length).toBe(before + 1)
  expect('style' in (session.themes.at(-1) ?? {})).toBe(false)
})
