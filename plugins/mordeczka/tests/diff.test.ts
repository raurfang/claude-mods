import { expect, test } from 'claude-code/testing'
import { changesFrom, formatCommands, formatDiff } from '../hooks/diff'

const edit = (result: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  result: { filePath: '/repo/src/a.ts', ...result },
  ...extra,
})
const hunk = (lines: string[]) => ({ oldStart: 1, oldLines: 1, newStart: 1, newLines: 1, lines })

test('an Edit result gives its +/- lines', () => {
  const ran = edit({ structuredPatch: [hunk([' a', '-b', '+c'])] })
  expect(changesFrom('Edit', ran)).toEqual([{ path: '/repo/src/a.ts', lines: ['-b', '+c'] }])
})

test('a staged, errored or denied Edit gives nothing', () => {
  const patch = { structuredPatch: [hunk(['-b', '+c'])] }
  expect(changesFrom('Edit', edit({ ...patch, staged: true }))).toEqual([])
  expect(changesFrom('Edit', edit(patch, { isError: true }))).toEqual([])
  expect(changesFrom('Write', { deny: 'no' })).toEqual([])
  expect(changesFrom('Write', edit({ structuredPatch: [] }))).toEqual([])
})

test('a Write that created a file with an empty patch gives its content as + lines', () => {
  const ran = { result: { type: 'create', filePath: '/repo/new.ts', content: 'a\nb', structuredPatch: [] } }
  expect(changesFrom('Write', ran)).toEqual([{ path: '/repo/new.ts', lines: ['+a', '+b'], note: 'created' }])
})

test('a Bash result reads bashEditDiff, created and deleted noted', () => {
  const ran = {
    result: {
      stdout: '',
      bashEditDiff: {
        files: [
          { filePath: '/repo/x.ts', hunks: [hunk([' k', '+y'])] },
          { filePath: '/repo/new.ts', hunks: [hunk(['+n'])], created: true },
          { filePath: '/repo/old.ts', hunks: [], deleted: true },
        ],
        moreFiles: 0,
      },
    },
  }
  expect(changesFrom('Bash', ran)).toEqual([
    { path: '/repo/x.ts', lines: ['+y'] },
    { path: '/repo/new.ts', lines: ['+n'], note: 'created' },
    { path: '/repo/old.ts', lines: [], note: 'deleted' },
  ])
})

test('a Bash result without bashEditDiff, or with junk in it, gives nothing', () => {
  expect(changesFrom('Bash', { result: { stdout: 'ok' } })).toEqual([])
  expect(changesFrom('Bash', { result: { bashEditDiff: { files: 3 } } })).toEqual([])
  expect(changesFrom('Bash', { result: { bashEditDiff: { files: [{}] } } })).toEqual([])
  expect(changesFrom('Bash', { result: { bashEditDiff: { files: [{ filePath: '/x', hunks: 'no' }] } } })).toEqual([])
  expect(changesFrom('Bash', undefined)).toEqual([])
})

test('paths are relative to cwd and the same file merges', () => {
  const out = formatDiff(
    [
      { path: '/repo/src/a.ts', lines: ['-b', '+c'] },
      { path: '/repo/new.ts', lines: ['+n'], note: 'created' },
      { path: '/repo/src/a.ts', lines: ['+d'] },
      { path: '/elsewhere/z.ts', lines: ['+z'] },
    ],
    '/repo',
  )
  expect(out).toBe(
    ['### src/a.ts', '-b', '+c', '+d', '### new.ts (nowy plik)', '+n', '### /elsewhere/z.ts', '+z'].join('\n'),
  )
})

test('the cap keeps every file name and cuts the big file with …', () => {
  const big = Array.from({ length: 1000 }, (_, i) => `+line ${i} ${'x'.repeat(10)}`)
  const out = formatDiff(
    [
      { path: '/repo/big.ts', lines: big },
      { path: '/repo/small.ts', lines: ['-old', '+new'] },
    ],
    '/repo',
    6000,
  )
  expect(out.length).toBeLessThanOrEqual(6000)
  expect(out).toContain('### big.ts')
  expect(out).toContain('### small.ts\n-old\n+new')
  const bigPart = out.split('### small.ts')[0] ?? ''
  expect(bigPart.trimEnd().endsWith('…')).toBe(true)
})

test('formatCommands gives one command a line, each cut to its limit', () => {
  expect(formatCommands([])).toBe('')
  expect(formatCommands(['pkill -f vite', 'lsof -i :5173'])).toBe('pkill -f vite\nlsof -i :5173')
  const long = 'x'.repeat(300)
  expect(formatCommands([long])).toBe(`${'x'.repeat(200)}…`)
})

test('formatCommands keeps the first commands under the total cap', () => {
  const out = formatCommands(Array.from({ length: 20 }, (_, i) => `${i}`.padEnd(150, '.')), 1500)
  expect(out.length).toBeLessThanOrEqual(1500)
  expect(out.startsWith('0.')).toBe(true)
  expect(out).not.toContain('19.')
})

test('formatCommands collapses a multi-line command to one line', () => {
  expect(formatCommands(['cat <<EOF\nhej\nEOF'])).toBe('cat <<EOF hej EOF')
})
