import type { ModelCompleteResult, On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'
import { CANNED, CANNED_EN, SYSTEM, SYSTEM_EN } from '../hooks/lines'

type Engine = Parameters<TestBody>[0]

const USAGE = { input_tokens: 10, output_tokens: 5, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }
const answered = (text: string): ModelCompleteResult => ({ isAnswered: true, text, usage: USAGE }) as ModelCompleteResult
const failed = (reason: string, extra: Record<string, unknown> = {}) =>
  ({ isAnswered: false, reason, usage: USAGE, ...extra }) as unknown as ModelCompleteResult

const hunk = (lines: string[]) => ({ oldStart: 1, oldLines: 1, newStart: 1, newLines: 1, lines })
const EDIT_RESULT = { result: { filePath: '/repo/src/a.ts', structuredPatch: [hunk(['-stary', '+nowy'])] } }
const BASH_EDIT = {
  result: { stdout: '', bashEditDiff: { files: [{ filePath: '/repo/b.ts', hunks: [hunk(['+sed'])] }], moreFiles: 0 } },
}
const BASH_PLAIN = { result: { stdout: 'ok', stderr: '' } }

type World = {
  toasts: string[]
  shown: string[]
  requests: { model: string; prompt: string; system?: unknown; thinking?: boolean; maxTokens?: number }[]
  configSets: { key: string; value: unknown }[]
  store: Map<string, unknown>
  clock: ReturnType<typeof mock.clock>
}

// The engine beneath the plugin. `reply` answers each model call in turn (the last one repeats).
function world(
  on: On,
  replies: ModelCompleteResult[],
  storeAt: Record<string, unknown> = {},
  enabled = true,
  storeFails = false,
): World {
  const w: World = { toasts: [], shown: [], requests: [], configSets: [], store: new Map(Object.entries(storeAt)), clock: mock.clock(on) }
  const any = on as unknown as (event: string, hook: (...args: any[]) => unknown) => void

  any('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  on('ui.render', ($, e) => {
    const { Box } = $.ui.resolve(e)

    return <Box />
  })
  any('turn.start', (_: unknown, e: { turnId: string }) => ({ turnId: e.turnId }))
  any('prompt.submit', (_: unknown, e: { text: string; origin?: unknown }) => ({ text: e.text, origin: e.origin }))
  any('turn.complete', (_: unknown, e: { answer: string }) => ({ text: e.answer }))
  any('tool.call', (_: unknown, e: { tool: string; command?: string; file_path?: string }) => {
    if (e.tool === 'Edit') return e.file_path === 'denied' ? { deny: 'no' } : EDIT_RESULT
    if (e.tool === 'Bash') return e.command === 'sed' ? BASH_EDIT : BASH_PLAIN

    return { result: {} }
  })
  any('model.complete', (_: unknown, e: { model: string; prompt: string; system?: unknown }) => {
    w.requests.push(e)

    return { value: replies[Math.min(w.requests.length - 1, replies.length - 1)] }
  })
  any('ui.toast', (_: unknown, e: { text: string }) => {
    w.toasts.push(e.text)

    return { value: undefined }
  })
  any('session.cwd', () => ({ value: '/repo' }))
  any('command.register', () => ({ value: { command: 'mordeczka' } }))
  any('config.list', () => ({
    value: [
      { key: 'mordeczka@claude-mods.enabled', label: 'Mordeczka', kind: 'boolean', value: enabled, provider: 'plugin', isLocked: false },
    ],
  }))
  any('config.set', (_: unknown, e: { key: string; value: unknown }) => {
    w.configSets.push(e)

    return { value: e.value }
  })
  any('store.get', (_: unknown, e: { key: string }) => ({ value: w.store.get(e.key) }))
  any('store.set', (_: unknown, e: { key: string; value: unknown }) => {
    if (storeFails) return { deny: 'disk full' }
    w.store.set(e.key, e.value)

    return { value: undefined }
  })

  return w
}

const START = { cwd: '/repo', surface: 'desktop', isInteractive: true } as const

const BAND = {
  plugin: 'mordeczka',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 10,
    bodyColumns: 80,
    scroll: { offset: 0, bodyRows: 9 },
    view: {},
  },
} as const

type Surface = 'terminal' | 'desktop' | 'vscode' | 'mobile'

// What the band above the prompt shows now: mordeczka's line, or undefined for no row.
async function readBand($: Engine, surface: Surface = 'terminal'): Promise<string | undefined> {
  const ui = await $.ui.mount({ ...BAND, surface } as never)
  const text = (await (ui as { find: (q: object) => Promise<{ text?: string } | undefined> }).find({ type: 'Text' }))?.text
  await (ui as { unmount: () => Promise<void> }).unmount()

  return text
}

// Lets the roast's timer fire and its awaited calls settle.
async function settle(w: World) {
  await w.clock.advance(0)
  for (let i = 0; i < 50; i++) await Promise.resolve()
}

type Step = { tool: 'Edit'; file_path?: string } | { tool: 'Bash'; command: string }

async function turn($: Engine, w: World, steps: Step[], opts: { reason?: string; turnId?: string; prompt?: string } = {}) {
  const turnId = opts.turnId ?? 't1'
  const call = $ as unknown as {
    turn: { start: (e: unknown) => Promise<unknown>; complete: (e: unknown) => Promise<unknown> }
    prompt: { submit: (e: unknown) => Promise<unknown> }
    tool: { call: (e: unknown) => Promise<unknown> }
  }
  const prompt = opts.prompt ?? 'Zmień kolor przycisku na zielony'
  await call.prompt.submit({ text: prompt })
  await call.turn.start({ text: prompt, turnId })
  for (const s of steps) {
    await call.tool.call(
      s.tool === 'Edit'
        ? { tool: 'Edit', file_path: s.file_path ?? '/repo/src/a.ts', old_string: 'stary', new_string: 'nowy' }
        : { tool: 'Bash', command: s.command },
    )
  }
  const reason = opts.reason ?? 'answer'
  await call.turn.complete({ answer: 'Gotowe.', durationMs: 1000, isAborted: reason === 'aborted', turnId, reason })
  await settle(w)
  const line = await readBand($)
  if (line !== undefined && line !== w.shown.at(-1)) w.shown.push(line)
}

test('a turn with an edit shows the model line once', async ($, on) => {
  const w = world(on, [answered('No i po co to komu, ziomek z drugiej klatki by to zrobił na telefonie.')])
  await $.session.start(START)
  await turn($, w, [{ tool: 'Edit' }])
  expect(w.shown).toEqual(['No i po co to komu, ziomek z drugiej klatki by to zrobił na telefonie.'])
})

test('the request carries the excerpt, the diff and the recent lines', async ($, on) => {
  const w = world(on, [answered('Pierwszy tekst mordeczki.'), answered('Drugi tekst mordeczki.')])
  await $.session.start(START)
  await turn($, w, [{ tool: 'Edit' }], { prompt: 'Zmień kolor przycisku' })
  await turn($, w, [{ tool: 'Edit' }], { turnId: 't2' })
  const first = w.requests[0]
  expect(first?.model).toBe('sonnet')
  expect(first?.prompt).toContain('Zmień kolor przycisku')
  expect(first?.prompt).toContain('### src/a.ts')
  expect(first?.prompt).toContain('+nowy')
  expect(first?.prompt).not.toContain('<ostatnie>')
  expect(w.requests[1]?.prompt).toContain('Pierwszy tekst mordeczki.')
})

test('an aborted turn makes no call; a denied edit counts as no change', async ($, on) => {
  const w = world(on, [answered('PAS')])
  await $.session.start(START)
  await turn($, w, [{ tool: 'Edit' }], { reason: 'aborted' })
  expect(w.requests.length).toBe(0)
  await turn($, w, [{ tool: 'Edit', file_path: 'denied' }], { turnId: 't2' })
  expect(w.requests.length).toBe(1)
  expect(w.requests[0]?.prompt).not.toContain('<zmiany>')
  expect(w.shown).toEqual([])
})

test('a turn that only ran pkill shows the model line, sent with the commands and no diff', async ($, on) => {
  const w = world(on, [answered('Sieroty zabijasz? Mordeczka już dzwoni do opieki społecznej.')])
  await $.session.start(START)
  await turn($, w, [{ tool: 'Bash', command: 'pkill -f vite' }], { prompt: 'kill the orphans' })
  expect(w.shown).toEqual(['Sieroty zabijasz? Mordeczka już dzwoni do opieki społecznej.'])
  const prompt = w.requests[0]?.prompt ?? ''
  expect(prompt).toContain('kill the orphans')
  expect(prompt).toContain('<komendy>\npkill -f vite\n</komendy>')
  expect(prompt).not.toContain('<zmiany>')
  expect(prompt).toContain('PAS')
})

test('PAS on a turn with no changes shows nothing and leaves the earlier line', async ($, on) => {
  const w = world(on, [answered('Pierwszy tekst.'), answered('PAS')])
  await $.session.start(START)
  await turn($, w, [{ tool: 'Edit' }])
  await turn($, w, [], { turnId: 't2', prompt: 'ok' })
  expect(w.requests.length).toBe(2)
  expect(await readBand($)).toBe('Pierwszy tekst.')
  expect(w.store.get('lines')).toEqual(['Pierwszy tekst.'])
})

test('a failed call on a turn with no changes shows nothing, not a canned line', async ($, on) => {
  const w = world(on, [failed('api-error', { status: 529, error: 'overloaded_error' })])
  await $.session.start(START)
  await turn($, w, [], { prompt: 'co tam?' })
  expect(w.requests.length).toBe(1)
  expect(w.shown).toEqual([])
})

test('PAS on an edit turn gets a canned line, and the edit turn is not offered PAS', async ($, on) => {
  const w = world(on, [answered('PAS')])
  await $.session.start(START)
  await turn($, w, [{ tool: 'Edit' }])
  expect(w.shown.length).toBe(1)
  expect(CANNED).toContain(w.shown[0])
  expect(w.requests[0]?.prompt).not.toContain('PAS')
})

test('a continuation turn with no changes makes no call', async ($, on) => {
  const w = world(on, [answered('Raz wystarczy.')])
  await $.session.start(START)
  const call = $ as unknown as { turn: { start: (e: unknown) => Promise<unknown>; complete: (e: unknown) => Promise<unknown> } }
  await call.turn.start({ text: 'Napraw logowanie', turnId: 'm1' })
  await call.turn.complete({ answer: 'x', durationMs: 5, isAborted: false, turnId: 'm1', reason: 'answer' })
  await settle(w)
  await call.turn.start({ text: '', turnId: 'm2' })
  await call.turn.complete({ answer: 'x', durationMs: 5, isAborted: false, turnId: 'm2', reason: 'answer' })
  await settle(w)
  expect(w.requests.length).toBe(1)
})

test('a Bash call with no string command is skipped and its result unchanged', async ($, on) => {
  const w = world(on, [answered('PAS')])
  await $.session.start(START)
  const call = $ as unknown as { turn: { start: (e: unknown) => Promise<unknown>; complete: (e: unknown) => Promise<unknown> }; tool: { call: (e: unknown) => Promise<unknown> } }
  await call.turn.start({ text: 'zrób coś', turnId: 'm1' })
  expect(await call.tool.call({ tool: 'Bash', command: 42 })).toEqual(BASH_PLAIN)
  await call.turn.complete({ answer: 'x', durationMs: 5, isAborted: false, turnId: 'm1', reason: 'answer' })
  await settle(w)
  expect(w.requests.length).toBe(1)
  expect(w.requests[0]?.prompt).not.toContain('<komendy>')
})

test('a subagent turn.complete mid-turn neither roasts nor clears the edits', async ($, on) => {
  const w = world(on, [answered('Jeden tekst na całą turę.')])
  await $.session.start(START)
  const call = $ as unknown as {
    turn: { start: (e: unknown) => Promise<unknown>; complete: (e: unknown) => Promise<unknown> }
    tool: { call: (e: unknown) => Promise<unknown> }
  }
  await call.turn.start({ text: 'x', turnId: 'm1' })
  await call.tool.call({ tool: 'Edit', file_path: '/repo/src/a.ts', old_string: 'a', new_string: 'b' })
  await call.turn.complete({ answer: 'raport', durationMs: 5, isAborted: false, turnId: 's1', agentId: 'a1', reason: 'answer' })
  await settle(w)
  expect(await readBand($)).toBeUndefined()
  await call.turn.complete({ answer: 'Gotowe.', durationMs: 5, isAborted: false, turnId: 'm1', reason: 'answer' })
  await settle(w)
  expect(await readBand($)).toBe('Jeden tekst na całą turę.')
  expect(w.requests[0]?.prompt).toContain('+nowy')
})

test('a Bash call with bashEditDiff counts; one without it is skipped and its result unchanged', async ($, on) => {
  const w = world(on, [answered('PAS'), answered('Sedem to każdy umie, mordo.')])
  await $.session.start(START)
  const plain = await (
    $ as unknown as { tool: { call: (e: unknown) => Promise<unknown> } }
  ).tool.call({ tool: 'Bash', command: 'ls' })
  expect(plain).toEqual(BASH_PLAIN)
  await turn($, w, [{ tool: 'Bash', command: 'ls' }])
  expect(w.shown).toEqual([])
  expect(w.requests[0]?.prompt).not.toContain('<zmiany>')
  await turn($, w, [{ tool: 'Bash', command: 'sed' }], { turnId: 't2' })
  expect(w.shown).toEqual(['Sedem to każdy umie, mordo.'])
  expect(w.requests[1]?.prompt).toContain('### b.ts')
})

test('api-error, empty-reply, aborted and an English reply each toast a canned line', async ($, on) => {
  const w = world(on, [
    failed('api-error', { status: 529, error: 'overloaded_error' }),
    failed('empty-reply'),
    failed('aborted'),
    answered('This is the code and you wrote it to fail.'),
  ])
  await $.session.start(START)
  for (const id of ['t1', 't2', 't3', 't4']) await turn($, w, [{ tool: 'Edit' }], { turnId: id })
  expect(w.shown.length).toBe(4)
  for (const t of w.shown) expect(CANNED).toContain(t)
  for (let i = 1; i < w.shown.length; i++) expect(w.shown[i]).not.toBe(w.shown[i - 1])
})

test('a model line is stored, the list stays at 5, canned lines are not stored', async ($, on) => {
  const old = Array.from({ length: 5 }, (_, i) => `stary tekst ${i}`)
  const w = world(on, [answered('Świeży tekst mordeczki.'), failed('empty-reply')], { lines: old })
  await $.session.start(START)
  await turn($, w, [{ tool: 'Edit' }])
  const stored = w.store.get('lines') as string[]
  expect(stored.length).toBe(5)
  expect(stored.at(-1)).toBe('Świeży tekst mordeczki.')
  expect(stored[0]).toBe('stary tekst 1')
  await turn($, w, [{ tool: 'Edit' }], { turnId: 't2' })
  expect(w.store.get('lines')).toEqual(stored)
})

test('the lines stored under recent before 0.5.0 are not shown to the model', async ($, on) => {
  const w = world(on, [answered('Nowy tekst.')], { recent: ['Byku, AI grzebie, jakby szukało kluczy do domofonu.'] })
  await $.session.start(START)
  await turn($, w, [{ tool: 'Edit' }])
  expect(w.requests[0]?.prompt).not.toContain('<ostatnie>')
  expect(w.store.get('lines')).toEqual(['Nowy tekst.'])
})

test('junk under lines in the store counts as empty', async ($, on) => {
  const w = world(on, [answered('Tekst po śmieciach.')], { lines: { not: 'a list' } })
  await $.session.start(START)
  await turn($, w, [{ tool: 'Edit' }])
  expect(w.shown).toEqual(['Tekst po śmieciach.'])
  expect(w.requests[0]?.prompt).not.toContain('<ostatnie>')
  expect(w.store.get('lines')).toEqual(['Tekst po śmieciach.'])
})

test('enabled: false makes no model call and no toast', { options: { enabled: false } }, async ($, on) => {
  const w = world(on, [answered('Nie powinno się pokazać.')], {}, false)
  await $.session.start(START)
  await turn($, w, [{ tool: 'Edit' }])
  expect(w.requests.length).toBe(0)
  expect(w.shown).toEqual([])
})

test('/mordeczka flips the config row and answers in Polish', async ($, on) => {
  const w = world(on, [answered('x')])
  await $.session.start(START)
  const typed = { origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 } } as const
  const off = await $.command.run({ command: 'mordeczka', args: '', ...typed })
  expect(off.text).toBe('Mordeczka spada, elo.')
  expect(w.configSets).toEqual([{ key: 'mordeczka@claude-mods.enabled', value: false }])
  const usage = await $.command.run({ command: 'mordeczka', args: 'cokolwiek', ...typed })
  expect(usage.text).toContain('Użycie: /mordeczka włącza albo wyłącza mordeczkę')
  expect(usage.text).toContain('babcia')
  expect(usage.text).toContain('losowy')
})

test('/mordeczka <styl> sets the style option, in any case', async ($, on) => {
  const w = world(on, [answered('x')])
  await $.session.start(START)
  const typed = { origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 } } as const
  const babcia = await $.command.run({ command: 'mordeczka', args: ' Babcia ', ...typed })
  expect(babcia.text).toBe('Styl: babcia.')
  const random = await $.command.run({ command: 'mordeczka', args: 'losowy', ...typed })
  expect(random.text).toBe('Styl: losowy, co turę ktoś inny.')
  expect(w.configSets).toEqual([
    { key: 'mordeczka.style', value: 'babcia' },
    { key: 'mordeczka.style', value: 'losowy' },
  ])
})

test('style: proboszcz sends his own system prompt and cue', { options: { style: 'proboszcz' } }, async ($, on) => {
  const w = world(on, [answered('Bracie, pięć zdrowasiek.')])
  await $.session.start(START)
  await turn($, w, [{ tool: 'Edit' }], { prompt: 'zrób to' })
  expect(String(w.requests[0]?.system)).toContain('proboszczem')
  expect(w.requests[0]?.prompt).toContain('Rola: proboszcz')
  expect(w.shown).toEqual(['Bracie, pięć zdrowasiek.'])
})

test('with no style option he is mordeczka', async ($, on) => {
  const w = world(on, [answered('Tekst.')])
  await $.session.start(START)
  await turn($, w, [{ tool: 'Edit' }])
  expect(String(w.requests[0]?.system).startsWith('Jesteś mordeczką.')).toBe(true)
  expect(w.requests[0]?.prompt).not.toContain('Rola:')
})

test('/mordeczka turns him back on when off', { options: { enabled: false } }, async ($, on) => {
  const w = world(on, [answered('x')], {}, false)
  await $.session.start(START)
  const typed = { origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 } } as const
  const back = await $.command.run({ command: 'mordeczka', args: '', ...typed })
  expect(back.text).toBe('Mordeczka wraca, siema.')
  expect(w.configSets).toEqual([{ key: 'mordeczka@claude-mods.enabled', value: true }])
})

test('the default, sonnet, answers without thinking', async ($, on) => {
  const w = world(on, [answered('Tekst.')])
  await $.session.start(START)
  await turn($, w, [{ tool: 'Edit' }])
  expect(w.requests[0]?.thinking).toBe(false)
  expect(w.requests[0]?.maxTokens).toBe(400)
})

test('model: haiku thinks first, with room for it', { options: { model: 'haiku' } }, async ($, on) => {
  const w = world(on, [answered('Tekst.')])
  await $.session.start(START)
  await turn($, w, [{ tool: 'Edit' }])
  expect(w.requests[0]?.model).toBe('haiku')
  expect(w.requests[0]?.thinking).toBe(true)
  expect(w.requests[0]?.maxTokens).toBe(4096)
})

test('model: sonnet is passed to the call', { options: { model: 'sonnet' } }, async ($, on) => {
  const w = world(on, [answered('Sonnet też umie przeklinać, kurde.')])
  await $.session.start(START)
  await turn($, w, [{ tool: 'Edit' }])
  expect(w.requests[0]?.model).toBe('sonnet')
})

test('a prompt over 300 characters is cut with an ellipsis, a short one is sent whole', async ($, on) => {
  const w = world(on, [answered('Raz.'), answered('Dwa.')])
  await $.session.start(START)
  await turn($, w, [{ tool: 'Edit' }], { prompt: 'ą'.repeat(400) })
  await turn($, w, [{ tool: 'Edit' }], { turnId: 't2', prompt: 'krótko' })
  expect(w.requests[0]?.prompt).toContain(`<prośba>\n${'ą'.repeat(300)}…\n</prośba>`)
  expect(w.requests[1]?.prompt).toContain('<prośba>\nkrótko\n</prośba>')
})

test('a prompt typed mid-turn does not replace the running turn\'s excerpt', async ($, on) => {
  const w = world(on, [answered('Prosiłeś o kolor, dostałeś refaktor.')])
  await $.session.start(START)
  const call = $ as unknown as {
    turn: { start: (e: unknown) => Promise<unknown>; complete: (e: unknown) => Promise<unknown> }
    prompt: { submit: (e: unknown) => Promise<unknown> }
    tool: { call: (e: unknown) => Promise<unknown> }
  }
  await call.prompt.submit({ text: 'Zmień kolor przycisku' })
  await call.turn.start({ text: 'Zmień kolor przycisku', turnId: 'm1' })
  await call.tool.call({ tool: 'Edit', file_path: '/repo/src/a.ts', old_string: 'a', new_string: 'b' })
  await call.prompt.submit({ text: 'A teraz dodaj testy' })
  await call.turn.complete({ answer: 'Gotowe.', durationMs: 5, isAborted: false, turnId: 'm1', reason: 'answer' })
  await settle(w)
  expect(w.requests[0]?.prompt).toContain('Zmień kolor przycisku')
  expect(w.requests[0]?.prompt).not.toContain('A teraz dodaj testy')
})

test('a continuation turn with no text keeps the last excerpt', async ($, on) => {
  const w = world(on, [answered('Dalej to samo, mordo.')])
  await $.session.start(START)
  const call = $ as unknown as {
    turn: { start: (e: unknown) => Promise<unknown>; complete: (e: unknown) => Promise<unknown> }
    tool: { call: (e: unknown) => Promise<unknown> }
  }
  await call.turn.start({ text: 'Napraw logowanie', turnId: 'm1' })
  await call.turn.complete({ answer: 'x', durationMs: 5, isAborted: false, turnId: 'm1', reason: 'answer' })
  await call.turn.start({ text: '', turnId: 'm2' })
  await call.tool.call({ tool: 'Edit', file_path: '/repo/src/a.ts', old_string: 'a', new_string: 'b' })
  await call.turn.complete({ answer: 'x', durationMs: 5, isAborted: false, turnId: 'm2', reason: 'answer' })
  await settle(w)
  expect(w.requests[0]?.prompt).toContain('Napraw logowanie')
})

test('a failed store write still gives one toast, the model line', async ($, on) => {
  const w = world(on, [answered('Linijka mimo pełnego dysku.')], {}, true, true)
  await $.session.start(START)
  await turn($, w, [{ tool: 'Edit' }])
  expect(w.shown).toEqual(['Linijka mimo pełnego dysku.'])
})

test('the line shows in the band on every surface, with no name and no toast', async ($, on) => {
  const w = world(on, [answered('No i po co to komu?')])
  await $.session.start(START)
  await turn($, w, [{ tool: 'Edit' }])
  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    expect(await readBand($, surface)).toBe('No i po co to komu?')
  }
  expect(w.toasts).toEqual([])
})

test('the line is drawn in full text colour, not dim, so it reads over a backdrop', async ($, on) => {
  const w = world(on, [answered('Widać mnie, mordo?')])
  await $.session.start(START)
  await turn($, w, [{ tool: 'Edit' }])
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' } as never)
  const text = await (ui as { find: (q: object) => Promise<{ props?: Record<string, unknown> } | undefined> }).find({ type: 'Text' })
  await (ui as { unmount: () => Promise<void> }).unmount()
  expect(text?.props?.dimColor).toBeFalsy()
})

test('the line clears after 60 seconds', async ($, on) => {
  const w = world(on, [answered('Zaraz zniknę, mordo.')])
  await $.session.start(START)
  await turn($, w, [{ tool: 'Edit' }])
  await w.clock.advance(59_000)
  expect(await readBand($)).toBe('Zaraz zniknę, mordo.')
  await w.clock.advance(1_000)
  expect(await readBand($)).toBeUndefined()
})

test('a new line replaces the old one, and the old timer does not clear it early', async ($, on) => {
  const w = world(on, [answered('Pierwszy.'), answered('Drugi.')])
  await $.session.start(START)
  await turn($, w, [{ tool: 'Edit' }])
  await w.clock.advance(30_000)
  await turn($, w, [{ tool: 'Edit' }], { turnId: 't2' })
  expect(await readBand($)).toBe('Drugi.')
  await w.clock.advance(30_000)
  expect(await readBand($)).toBe('Drugi.')
  await w.clock.advance(30_000)
  expect(await readBand($)).toBeUndefined()
})

test('the band stays out of the way of a survey', async ($, on) => {
  const w = world(on, [answered('Nie teraz.')])
  await $.session.start(START)
  await turn($, w, [{ tool: 'Edit' }])
  const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, hasSurvey: true }, surface: 'terminal' } as never)
  expect(await (ui as { find: (q: object) => Promise<unknown> }).find({ type: 'Text' })).toBeUndefined()
})

test('a background task notification or a loop wakeup with no changes makes no call and keeps the excerpt', async ($, on) => {
  const w = world(on, [answered('Pierwszy.'), answered('Drugi.')])
  await $.session.start(START)
  const call = $ as unknown as {
    turn: { start: (e: unknown) => Promise<unknown>; complete: (e: unknown) => Promise<unknown> }
    prompt: { submit: (e: unknown) => Promise<unknown> }
    tool: { call: (e: unknown) => Promise<unknown> }
  }
  const run = async (text: string, kind: string | undefined, id: string, edit = false) => {
    await call.prompt.submit(kind === undefined ? { text } : { text, origin: { kind } })
    await call.turn.start({ text, turnId: id })
    if (edit) await call.tool.call({ tool: 'Edit', file_path: '/repo/src/a.ts', old_string: 'a', new_string: 'b' })
    await call.turn.complete({ answer: 'x', durationMs: 5, isAborted: false, turnId: id, reason: 'answer' })
    await settle(w)
  }
  await run('kill the orphans', 'composer', 'm1')
  await run('<task-notification>done</task-notification>', 'task-notification', 'm2')
  await run('/loop check the deploy', 'scheduled-trigger', 'm3')
  expect(w.requests.length).toBe(1)
  await run('<task-notification>edited</task-notification>', 'task-notification', 'm4', true)
  expect(w.requests.length).toBe(2)
  expect(w.requests[1]?.prompt).toContain('kill the orphans')
  expect(w.requests[1]?.prompt).not.toContain('task-notification')
})

test('a prompt from an origin he does not know still counts as the user\'s', async ($, on) => {
  const w = world(on, [answered('Z telefonu też widzę.')])
  await $.session.start(START)
  const call = $ as unknown as {
    turn: { start: (e: unknown) => Promise<unknown>; complete: (e: unknown) => Promise<unknown> }
    prompt: { submit: (e: unknown) => Promise<unknown> }
  }
  await call.prompt.submit({ text: 'co tam?', origin: { kind: 'unclassified' } })
  await call.turn.start({ text: 'co tam?', turnId: 'm1' })
  await call.turn.complete({ answer: 'x', durationMs: 5, isAborted: false, turnId: 'm1', reason: 'answer' })
  await settle(w)
  expect(w.requests.length).toBe(1)
})

const EN = { options: { language: 'en' } }
const TYPED = { origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 } } as const

test('the default language is Polish: Polish system prompt and tags', async ($, on) => {
  const w = world(on, [answered('Tekst.')])
  await $.session.start(START)
  await turn($, w, [{ tool: 'Edit' }])
  expect(w.requests[0]?.system).toBe(SYSTEM)
  expect(w.requests[0]?.prompt).toContain('<prośba>')
})

test('language: en sends the English prompt and shows an English line', EN, async ($, on) => {
  const w = world(on, [answered('Mate, forty lines to move a button. HMRC would be proud.')])
  await $.session.start(START)
  await turn($, w, [{ tool: 'Edit' }], { prompt: 'zerknij' })
  expect(w.requests[0]?.system).toBe(SYSTEM_EN)
  expect(w.requests[0]?.prompt).toContain('<prompt>\nzerknij\n</prompt>')
  expect(w.requests[0]?.prompt).toContain('<changes>')
  expect(w.requests[0]?.prompt).not.toContain('<prośba>')
  expect(w.shown).toEqual(['Forty lines to move a button. HMRC would be proud.'])
})

test('language: en turns a Polish reply or a failure into an English canned line', EN, async ($, on) => {
  const w = world(on, [answered('Napisałeś zerknij i poszedłeś.'), failed('empty-reply')])
  await $.session.start(START)
  await turn($, w, [{ tool: 'Edit' }])
  await turn($, w, [{ tool: 'Edit' }], { turnId: 't2' })
  expect(w.shown.length).toBe(2)
  for (const t of w.shown) expect(CANNED_EN).toContain(t)
})

test('language: en takes PASS on a turn with no changes and offers it', EN, async ($, on) => {
  const w = world(on, [answered('Earlier line, bruv.'), answered('PASS')])
  await $.session.start(START)
  await turn($, w, [{ tool: 'Edit' }])
  await turn($, w, [{ tool: 'Bash', command: 'ls' }], { turnId: 't2', prompt: 'thanks' })
  expect(w.requests[1]?.prompt).toContain('answer only: PASS')
  expect(w.shown).toEqual(['Earlier line, bruv.'])
})

test('language: en keeps its recent lines under lines_en, apart from the Polish ones', EN, async ($, on) => {
  const w = world(on, [answered('Fresh English line.')], { lines: ['Stary polski tekst.'], 'lines_en': ['Old English line.'] })
  await $.session.start(START)
  await turn($, w, [{ tool: 'Edit' }])
  expect(w.requests[0]?.prompt).toContain('Old English line.')
  expect(w.requests[0]?.prompt).not.toContain('Stary polski tekst.')
  expect(w.store.get('lines_en')).toEqual(['Old English line.', 'Fresh English line.'])
  expect(w.store.get('lines')).toEqual(['Stary polski tekst.'])
})

test('an unknown language falls back to Polish', { options: { language: 'de' } }, async ($, on) => {
  const w = world(on, [answered('Tekst.')])
  await $.session.start(START)
  await turn($, w, [{ tool: 'Edit' }])
  expect(w.requests[0]?.system).toBe(SYSTEM)
})

test('/mordeczka answers in English with language: en', EN, async ($, on) => {
  const w = world(on, [answered('x')])
  await $.session.start(START)
  const off = await $.command.run({ command: 'mordeczka', args: '', ...TYPED })
  expect(off.text).toBe('Mordeczka is off, laters.')
  expect(w.configSets).toEqual([{ key: 'mordeczka@claude-mods.enabled', value: false }])
  const usage = await $.command.run({ command: 'mordeczka', args: 'whatever', ...TYPED })
  expect(usage.text).toBe(
    'Usage: /mordeczka switches mordeczka off or on; /mordeczka <style> changes the style: mordeczka, wujek, babcia, urzedniczka, komentator, coach, proboszcz, narrator, fatalista, losowy.',
  )
})

test('/mordeczka <style> answers in English, with the English name and the same option ids', EN, async ($, on) => {
  const w = world(on, [answered('x')])
  await $.session.start(START)
  expect((await $.command.run({ command: 'mordeczka', args: 'wujek', ...TYPED })).text).toBe('Style: Uncle Terry.')
  expect((await $.command.run({ command: 'mordeczka', args: 'losowy', ...TYPED })).text).toBe('Style: losowy, someone different every turn.')
  expect(w.configSets).toEqual([
    { key: 'mordeczka.style', value: 'wujek' },
    { key: 'mordeczka.style', value: 'losowy' },
  ])
})

test('style: proboszcz with language: en sends the vicar, in English', { options: { style: 'proboszcz', language: 'en' } }, async ($, on) => {
  const w = world(on, [answered('Dearly beloved, a force push on a Sunday.')])
  await $.session.start(START)
  await turn($, w, [{ tool: 'Edit' }], { prompt: 'zrób to' })
  expect(String(w.requests[0]?.system)).toContain('parish vicar')
  expect(w.requests[0]?.prompt).toContain('<task>\nTarget: ')
  expect(w.requests[0]?.prompt).toContain('\nRole: the vicar from the pulpit')
  expect(w.requests[0]?.prompt).not.toMatch(/prośba|zadanie|Rola:/)
  expect(w.shown).toEqual(['Dearly beloved, a force push on a Sunday.'])
})

test('/mordeczka turns him back on in English', { options: { enabled: false, language: 'en' } }, async ($, on) => {
  world(on, [answered('x')], {}, false)
  await $.session.start(START)
  const back = await $.command.run({ command: 'mordeczka', args: '', ...TYPED })
  expect(back.text).toBe('Mordeczka is back, alright.')
})
