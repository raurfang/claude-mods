// The browse pane: bundled, installed and library looks as cards, each a picture of the look
// (lib/card.ts), with Preview (try a look for 60 seconds without storing it), Keep, Revert, Use
// and Install, and a tick that gives the session's project a look of its own. A button in the app's
// footer opens it, as /look browse does.

import type { EngineInterface, Register } from 'claude-code'
import { atom, read, update } from 'claude-code'

import type { PaneState, Row } from '../types'
import { applyCurrent, endPreview, followProject, previewRef, setOwnLook, startPreview, storedRef, switchTo } from './lib/apply'
import { lookCard } from './lib/card'
import { sceneAt } from './lib/clock'
import { loadRef } from './lib/installed'
import { downloadLook, fetchIndex, fetchLook, type IndexEntry, installRef, type LibraryIndex, unreachable } from './lib/library'
import { loadBundled, type LoadedLook, loadLook, type LoadResult } from './lib/load'
import { type LockEntry, readLock } from './lib/lockfile'
import { lookFolder, parseRef } from './lib/paths'
import { projectNow } from './lib/project'
import { BUNDLED } from './looks/bundled.generated'

export const PANE_ID = 'looks-browse'

export const PREVIEW_MS = 60_000

const BUNDLED_AUTHOR = 'raurfang'

// Change the shape tag when PaneState changes: it declines what an earlier version stored.
const paneAtom = atom(
  { plugin: 'looks', key: 'pane' } as const,
  { rows: [], offline: null, preview: null, drawn: 0, project: null },
  { shape: 'pane-3' },
)

// The pane as it stood when a conversation ended, for putPaneBack.
let kept: PaneState | undefined

// Two cards stand side by side once each has this many columns.
const CARD_COLUMNS = 44

const GAP = 2

// The cards, by ref: the picture and its words, or null for a look that has none (it did not load,
// or is too large for one Svg). Kept here and not in $.state, since each can run to 128 KB. A reload
// of the mod empties it; the bundled looks draw again at once, the others at the next browse.
type Card = { source: string; alt: string; version?: string } | null

const cards = new Map<string, Card>()

// Moves on with every build of the rows, so cards still loading for earlier rows stop.
let cardRun = 0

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

function cardOf(look: LoadedLook, now: Date): Card {
  const scene = sceneAt(look, now)
  const source = lookCard({ ...look, scene })

  return source === undefined ? null : { source, alt: scene === undefined ? `${look.label}, without a scene` : `${look.label}: ${scene.alt}` }
}

// A bundled look's card is made when it is first drawn; any other look's comes from loadCards.
function cardFor(ref: string): Card {
  if (!cards.has(ref) && Object.hasOwn(BUNDLED, ref)) {
    const now = new Date()
    const loaded = loadBundled(ref, now)

    cards.set(ref, loaded.ok ? cardOf(loaded.look, now) : null)
  }

  return cards.get(ref) ?? null
}

function loadFiles(ref: string, files: Record<string, string>, now: Date): LoadResult {
  return loadLook(ref, JSON.parse(files['look.json'] ?? ''), file => (Object.hasOwn(files, file) ? files[file] : undefined), now)
}

// Loads the cards of installed and library looks one after another and draws each as it comes.
// Library looks pass the same hash and look checks as before an install; nothing is written.
async function loadCards($: EngineInterface, base: string, rows: Row[], entries: IndexEntry[]): Promise<void> {
  const run = ++cardRun

  for (const { ref, status } of rows.filter(row => row.status !== 'bundled')) {
    const entry = entries.find(one => one.ref === ref)
    const now = new Date()
    let card: Card = null

    // Use, Keep and Install build the rows again; a version already drawn is not downloaded twice.
    if (status === 'available' && entry !== undefined && cards.get(ref)?.version === entry.version) {
      continue
    }
    try {
      const loaded =
        status === 'available' && entry !== undefined ? loadFiles(ref, await downloadLook($, entry, base), now) : await loadRef($, ref, now)

      card = loaded.ok ? cardOf(loaded.look, now) : null
      if (card !== null && status === 'available') {
        card.version = entry?.version
      }
    } catch {
      // The row keeps its colours; Preview and Install say what is wrong with the look.
    }
    if (run !== cardRun) {
      return
    }
    cards.set(ref, card)
    if (card !== null) {
      await update($, paneAtom, state => ({ ...state, drawn: state.drawn + 1 }))
    }
  }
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
async function buildRows($: EngineInterface, base: string): Promise<{ rows: Row[]; offline: string | null; entries: IndexEntry[] }> {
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

  return { rows, offline, entries }
}

async function projectState($: EngineInterface): Promise<PaneState['project']> {
  const project = await projectNow($)

  return project === undefined ? null : { name: project.name, isOwn: project.ref !== undefined }
}

async function refresh($: EngineInterface, base: string): Promise<void> {
  const { rows, offline, entries } = await buildRows($, base)

  // Drawn anew each time: the season, the time or an installed version may have changed.
  for (const row of rows.filter(row => row.status === 'bundled')) {
    cards.delete(row.ref)
  }
  const project = await projectState($)

  await update($, paneAtom, state => ({ ...state, rows, offline, project }))
  // Not awaited: the pane opens with what it has, and a slow library fills in behind it.
  loadCards($, base, rows, entries).catch(error => $.ui.log(`looks: cards stopped loading: ${messageOf(error)}`))
}

// The lockfile as text, to tell whether a command changed it; '' when it cannot be read.
export async function lockSnapshot($: EngineInterface): Promise<string> {
  try {
    return JSON.stringify(await readLock($))
  } catch {
    return ''
  }
}

// After any /look command, and once the session has moved to another project: drops a preview that a
// switch ended, moves the current mark and says whether the project has a look of its own. When
// the command changed the lockfile (install, update, remove, a hand-copied look) and the pane
// has rows, they are built again, which fetches the index once more.
export async function syncPane($: EngineInterface, base: string, isLockChanged: boolean): Promise<void> {
  const current = await storedRef($)
  const previewing = previewRef()
  const project = await projectState($)
  const state = await update($, paneAtom, state => ({
    ...state,
    preview: state.preview !== null && state.preview.ref === previewing ? state.preview : null,
    rows: state.rows.map(row => ({ ...row, isCurrent: row.ref === current })),
    project,
  }))

  if (isLockChanged && state.rows.length > 0) {
    await refresh($, base)
  }
}

// /clear empties $.state while the pane stays open: its rows come back as they were, and so do Keep and
// Revert of a look on try.
export async function keepPane($: EngineInterface): Promise<void> {
  kept = await read($, paneAtom)
}

export async function putPaneBack($: EngineInterface): Promise<void> {
  const pane = kept

  if (pane !== undefined) {
    // Rows or a try that came since the wipe stay: this can be a later attempt.
    await update($, paneAtom, state => (state.rows.length > 0 ? state : { ...pane, preview: state.preview ?? pane.preview }))
    // After the write, so a failed one is made again by the next attempt.
    kept = undefined
  }
}

export async function openBrowse($: EngineInterface, base: string): Promise<string> {
  // Opened first: the library may take seconds to answer, and a press should show something at once.
  const opened = await $.ui.open({ id: PANE_ID, title: 'Looks' })

  await refresh($, base)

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

    return loadFiles(ref, files, now)
  } catch (error) {
    return { ok: false, ref, error: unreachable(error) ?? messageOf(error) }
  }
}

async function revert($: EngineInterface): Promise<void> {
  await applyCurrent($, new Date())
  await update($, paneAtom, state => ({ ...state, preview: null }))
}

async function runOut($: EngineInterface, token: number): Promise<void> {
  if (await endPreview($, token, new Date())) {
    await update($, paneAtom, state => ({ ...state, preview: null }))
  }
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
    void runOut($, token)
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

async function setOnlyProject($: EngineInterface, base: string, isOwn: boolean): Promise<void> {
  await setOwnLook($, isOwn, new Date())
  await syncPane($, base, false)
}

export function registerPane(on: On, base: string): void {
  // The app gives mods no place in its sidebar. The footer under the message box is the one spot that
  // always shows and takes a button; the app draws it there only with a label and a key.
  on('ui.render', { component: 'SessionMode' }, async ($, e, next) => {
    if (e.surface !== 'desktop') {
      return next(e)
    }
    const { Box, Button } = $.ui.resolve(e)
    const open = async () => {
      await followProject($, new Date())
      await openBrowse($, base)
    }

    return (
      <Box flexDirection="row" gap={1}>
        {await next(e)}
        <Button key="looks-open" label="Looks" onPress={open} />
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE_ID }, async ($, e) => {
    const { Box, Button, Text } = $.ui.resolve(e)
    // The desktop app alone shows looks beside a pane, so it alone gets their pictures.
    const Svg = e.surface === 'desktop' ? $.ui.resolve(e).Svg : undefined
    const state = await read($, paneAtom)
    const statusOf = (ref: string) => state.rows.find(row => row.ref === ref)?.status
    const previewName = state.preview === null ? '' : (state.rows.find(row => row.ref === state.preview?.ref)?.name ?? state.preview.ref)
    const across = Math.max(1, Math.floor((e.props.bodyColumns + GAP) / (CARD_COLUMNS + GAP)))
    const width = Math.floor((e.props.bodyColumns - GAP * (across - 1)) / across)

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
        {state.project !== null && (
          <Box key="only-project-row" flexDirection="column" alignItems="flex-start" gap={0.5}>
            <Button key="only-project" onPress={() => setOnlyProject($, base, state.project?.isOwn !== true)}>
              {`${state.project.isOwn ? '\u2611' : '\u2610'} Only for this project`}
            </Button>
            <Box key="only-project-note">
              <Text dimColor>
                {state.project.isOwn
                  ? `${state.project.name} has its own look. Use changes it here alone.`
                  : `Use changes ${state.project.name} and every project without its own look.`}
              </Text>
            </Box>
          </Box>
        )}
        {state.rows.length === 0 && <Text dimColor>Loading the looks.</Text>}
        {state.offline !== null && <Text dimColor>{state.offline}</Text>}
        <Box flexDirection="row" flexWrap="wrap" columnGap={GAP} rowGap={2}>
          {state.rows.map(row => {
            const card = Svg === undefined ? null : cardFor(row.ref)

            return (
              <Box key={`row:${row.ref}`} flexDirection="column" width={width} gap={0.5}>
                {Svg !== undefined && card !== null && <Svg source={card.source} alt={card.alt} />}
                <Box flexDirection="row" gap={1}>
                  <Text bold>{row.name}</Text>
                  <Text dimColor>
                    {row.author}
                    {row.status === 'available' ? '' : ` · ${row.status}`}
                    {row.isCurrent ? ' · current' : ''}
                  </Text>
                </Box>
                {card === null && row.swatches.length > 0 && (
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
            )
          })}
        </Box>
      </Box>
    )
  })
}
