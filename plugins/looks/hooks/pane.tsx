// The browse pane: bundled, installed and library looks in one list, with Preview (try a look
// for 60 seconds without storing it), Keep, Revert, Use and Install.

import type { EngineInterface, Register } from 'claude-code'
import { atom, read, update } from 'claude-code'

import type { PaneState, Row } from '../types'
import { applyCurrent, isPreviewActive, previewRef, startPreview, storedRef, switchTo } from './lib/apply'
import { loadRef } from './lib/installed'
import { fetchIndex, fetchLook, installRef, type LibraryIndex, unreachable } from './lib/library'
import { loadBundled, loadLook, type LoadResult } from './lib/load'
import { type LockEntry, readLock } from './lib/lockfile'
import { lookFolder, parseRef } from './lib/paths'
import { BUNDLED } from './looks/bundled.generated'

export const PANE_ID = 'looks-browse'

export const PREVIEW_MS = 60_000

const BUNDLED_AUTHOR = 'raurfang'

// Change the shape tag when PaneState changes: it declines what an earlier version stored.
const paneAtom = atom({ plugin: 'looks', key: 'pane' } as const, { rows: [], offline: null, preview: null }, { shape: 'pane-1' })

type On = Parameters<Register>[0]

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

const HEX = /^#[0-9a-fA-F]{6}$/

function hexes(values: unknown): string[] {
  return Array.isArray(values) ? values.filter((value): value is string => typeof value === 'string' && HEX.test(value)).slice(0, 8) : []
}

function words(values: unknown): string[] {
  return Array.isArray(values) ? values.filter((value): value is string => typeof value === 'string').slice(0, 8) : []
}

// A bundled look's strip, when the library has no copy of it: dark page, then the roles.
function paletteSwatches(palette: unknown): string[] {
  const p = palette as {
    roles?: Record<string, unknown>
    dark?: { gray?: { anchors?: Record<string, unknown> } }
    light?: { gray?: { anchors?: Record<string, unknown> } }
  }
  const page = p.dark?.gray?.anchors?.['surface-0'] ?? p.light?.gray?.anchors?.['surface-0']
  const roles = p.roles ?? {}

  return hexes([page, roles.accent, roles.success, roles.warning, roles.danger, roles.pro])
}

async function lookName($: EngineInterface, ref: string): Promise<string | undefined> {
  const parsed = parseRef(ref)

  if (parsed?.kind !== 'installed') {
    return undefined
  }
  try {
    const look = JSON.parse(await $.fs.read(`${await lookFolder($, parsed.author, parsed.id)}/look.json`)) as { name?: unknown }

    return typeof look.name === 'string' ? look.name : undefined
  } catch {
    return undefined
  }
}

// Every row, and the reason the library could not be reached, if it could not.
async function buildRows($: EngineInterface, base: string): Promise<{ rows: Row[]; offline: string | null }> {
  let lock: Record<string, LockEntry> = {}
  let index: LibraryIndex | undefined
  let offline: string | null = null

  try {
    lock = await readLock($)
  } catch {
    // An unreadable lockfile lists no installed looks here; /look says why.
  }
  try {
    index = await fetchIndex($, base)
  } catch (error) {
    offline = `The look library could not be reached: ${error instanceof Error ? error.message : String(error)}`
  }
  const current = await storedRef($)
  const entries = (index?.looks ?? []).filter(entry => parseRef(String(entry.ref))?.kind === 'installed')
  const entryOf = (ref: string) => entries.find(entry => entry.ref === ref)
  const rows: Row[] = []

  for (const [id, { look }] of Object.entries(BUNDLED)) {
    const copy = entryOf(`${BUNDLED_AUTHOR}/${id}`)
    const strip = hexes(copy?.swatches?.dark ?? copy?.swatches?.light)

    rows.push({
      ref: id,
      name: look.name,
      author: look.author,
      tags: words(look.tags),
      swatches: strip.length > 0 ? strip : paletteSwatches(look.palette),
      status: 'bundled',
      isCurrent: id === current,
    })
  }
  for (const ref of Object.keys(lock).sort()) {
    const entry = entryOf(ref)

    rows.push({
      ref,
      name: typeof entry?.name === 'string' ? entry.name : ((await lookName($, ref)) ?? ref),
      author: ref.split('/')[0] ?? '',
      tags: words(entry?.tags),
      swatches: hexes(entry?.swatches?.dark ?? entry?.swatches?.light),
      status: lock[ref]?.source === 'local' ? 'local' : 'installed',
      isCurrent: ref === current,
    })
  }
  for (const entry of entries) {
    const isBundledCopy = entry.author === BUNDLED_AUTHOR && Object.hasOwn(BUNDLED, entry.ref.split('/')[1] ?? '')

    if (isBundledCopy || Object.hasOwn(lock, entry.ref)) {
      continue
    }
    rows.push({
      ref: entry.ref,
      name: typeof entry.name === 'string' ? entry.name : entry.ref,
      author: entry.author,
      tags: words(entry.tags),
      swatches: hexes(entry.swatches?.dark ?? entry.swatches?.light),
      status: 'available',
      isCurrent: entry.ref === current,
    })
  }

  return { rows, offline }
}

async function refresh($: EngineInterface, base: string): Promise<void> {
  const { rows, offline } = await buildRows($, base)

  await update($, paneAtom, state => ({ ...state, rows, offline }))
}

// The lockfile as text, to tell whether a command changed it; '' when it cannot be read.
export async function lockSnapshot($: EngineInterface): Promise<string> {
  try {
    return JSON.stringify(await readLock($))
  } catch {
    return ''
  }
}

// After any /look command: drops a preview that a switch ended and moves the current mark. When
// the command changed the lockfile (install, update, remove, a hand-copied look) and the pane
// has rows, they are built again, which fetches the index once more.
export async function syncPane($: EngineInterface, base: string, isLockChanged: boolean): Promise<void> {
  const current = await storedRef($)
  const previewing = previewRef()
  const state = await update($, paneAtom, state => ({
    ...state,
    preview: state.preview !== null && state.preview.ref === previewing ? state.preview : null,
    rows: state.rows.map(row => ({ ...row, isCurrent: row.ref === current })),
  }))

  if (isLockChanged && state.rows.length > 0) {
    await refresh($, base)
  }
}

export async function openBrowse($: EngineInterface, base: string): Promise<string> {
  await refresh($, base)
  const opened = await $.ui.open({ id: PANE_ID, title: 'Looks' })

  return opened.isPlaced ? 'Looks pane opened.' : 'Looks pane opened; the desktop app shows it.'
}

// A look loaded for a preview: bundled, installed, or fetched from the library into memory.
async function loadForPreview($: EngineInterface, base: string, ref: string, now: Date): Promise<LoadResult> {
  const parsed = parseRef(ref)

  if (parsed?.kind === 'bundled') {
    return loadBundled(parsed.id, now)
  }
  if (parsed === undefined) {
    return { ok: false, ref, error: 'not a look ref' }
  }
  if (Object.hasOwn(await readLock($), ref)) {
    return loadRef($, ref, now)
  }
  try {
    const { files } = await fetchLook($, base, ref, now)

    return loadLook(ref, JSON.parse(files['look.json'] ?? ''), file => (Object.hasOwn(files, file) ? files[file] : undefined), now)
  } catch (error) {
    return { ok: false, ref, error: unreachable(error) ?? messageOf(error) }
  }
}

async function revert($: EngineInterface): Promise<void> {
  await applyCurrent($, new Date())
  await update($, paneAtom, state => ({ ...state, preview: null }))
}

async function previewLook($: EngineInterface, base: string, ref: string): Promise<void> {
  const loaded = await loadForPreview($, base, ref, new Date())

  if (!loaded.ok) {
    $.ui.toast(`${ref} could not be previewed: ${loaded.error}`)

    return
  }
  const token = await startPreview($, loaded.look)
  const deadline = (await $.clock.now()) + PREVIEW_MS

  await update($, paneAtom, state => ({ ...state, preview: { ref, deadline } }))
  $.clock.after(PREVIEW_MS, () => {
    if (isPreviewActive(token)) {
      void revert($)
    }
  })
}

async function choose($: EngineInterface, base: string, ref: string, status: Row['status'] | undefined): Promise<void> {
  const now = new Date()

  if (status === 'available' || status === undefined) {
    const reply = await installRef($, base, ref, now)

    if (!reply.startsWith('Installed ')) {
      $.ui.toast(reply)
    }
  } else {
    const result = await switchTo($, ref, now)

    if (!result.ok) {
      $.ui.toast(`${ref} did not load: ${result.error}`)
    }
  }
  await update($, paneAtom, state => ({ ...state, preview: null }))
  await refresh($, base)
}

export function registerPane(on: On, base: string): void {
  on('ui.render', { component: 'Pane', requestId: PANE_ID }, async ($, e) => {
    const { Box, Button, Text } = $.ui.resolve(e)
    const state = await read($, paneAtom)
    const statusOf = (ref: string) => state.rows.find(row => row.ref === ref)?.status
    const previewName = state.preview === null ? '' : (state.rows.find(row => row.ref === state.preview?.ref)?.name ?? state.preview.ref)

    return (
      <Box flexDirection="column" gap={1}>
        {state.preview !== null && (
          <Box key="preview" flexDirection="row" gap={1}>
            <Text>Trying {previewName}.</Text>
            <Button key="keep" variant="primary" onPress={() => choose($, base, state.preview?.ref ?? '', statusOf(state.preview?.ref ?? ''))}>
              Keep
            </Button>
            <Button key="revert" onPress={() => revert($)}>
              Revert
            </Button>
          </Box>
        )}
        {state.offline !== null && <Text dimColor>{state.offline}</Text>}
        {state.rows.map(row => (
          <Box key={`row:${row.ref}`} flexDirection="column">
            <Box flexDirection="row" gap={1}>
              <Text bold>{row.name}</Text>
              <Text dimColor>
                {row.author}
                {row.status === 'available' ? '' : ` · ${row.status}`}
                {row.isCurrent ? ' · current' : ''}
              </Text>
            </Box>
            {row.swatches.length > 0 && (
              <Box flexDirection="row">
                {row.swatches.map((color, i) => (
                  <Box key={`swatch:${row.ref}:${i}`} width={2} height={1} backgroundColor={color} />
                ))}
              </Box>
            )}
            {row.tags.length > 0 && <Text dimColor>{row.tags.join(' · ')}</Text>}
            {!row.isCurrent && (
              <Box flexDirection="row" gap={1}>
                <Button key={`preview:${row.ref}`} onPress={() => previewLook($, base, row.ref)}>
                  Preview
                </Button>
                {row.status === 'available' ? (
                  <Button key={`install:${row.ref}`} onPress={() => choose($, base, row.ref, row.status)}>
                    Install
                  </Button>
                ) : (
                  <Button key={`use:${row.ref}`} onPress={() => choose($, base, row.ref, row.status)}>
                    Use
                  </Button>
                )}
              </Box>
            )}
          </Box>
        ))}
      </Box>
    )
  })
}
