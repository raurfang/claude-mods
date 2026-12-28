// Every /look form, as the reply text.

import type { EngineInterface } from 'claude-code'

import { applyCurrent, DEFAULT_LOOK, forgetLook, lastLoadFailure, lookOnScreen, previewRef, storedRef, switchTo } from './lib/apply'
import { hashFiles } from './lib/hash'
import { installRef, updateRefs } from './lib/library'
import { readFolder } from './lib/installed'
import { loadLook } from './lib/load'
import { pendingNote, readLock, writeLock } from './lib/lockfile'
import { lookFolder, parseRef } from './lib/paths'
import { type Project, projectNow, setProjectLook } from './lib/project'
import { BUNDLED } from './looks/bundled.generated'
import { openBrowse } from './pane'

const SUBCOMMANDS = ['here', 'install', 'update', 'remove', 'browse']

const USAGE =
  'Usage: /look [<look>|here [<look>|off]|install <author>/<id>|update [<look>]|remove <look>|browse]. ' +
  'The desktop and mobile apps draw the look; the terminal draws none.'

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function switched(result: { label: string; previous: string; previousLabel: string }): string {
  return `Switched to ${result.label} (was ${result.previousLabel}). /look ${result.previous} goes back.`
}

function ownLook(project: Project, ref: string): string {
  return `The project ${project.name} has its own look: ${ref}. /look here off undoes it.`
}

// The bundled looks and every lockfile ref, the look on screen marked, then any load failure.
export async function listLooks($: EngineInterface): Promise<string> {
  const current = lookOnScreen()?.ref ?? DEFAULT_LOOK
  const mark = (ref: string) => (ref === current ? '*' : ' ')
  const lines = [USAGE]

  for (const [id, { look }] of Object.entries(BUNDLED)) {
    lines.push(`${mark(id)} ${id}: ${look.name}`)
  }
  try {
    const lock = await readLock($)

    for (const ref of Object.keys(lock).sort()) {
      const pending = lock[ref]?.pending

      lines.push(
        `${mark(ref)} ${ref}${lock[ref]?.source === 'local' ? ' (local)' : ''}${pending === undefined ? '' : ` (${pendingNote(ref, pending)})`}`,
      )
    }
  } catch (error) {
    lines.push(`(the installed looks could not be listed: ${messageOf(error)})`)
  }
  const project = await projectNow($)

  if (project?.ref !== undefined) {
    lines.push(ownLook(project, project.ref))
  }
  const failure = lastLoadFailure()

  if (failure !== undefined) {
    lines.push(failure)
  }

  return lines.join('\n')
}

// A folder under the looks root with no lockfile entry (copied by hand from a gallery zip, or
// left by /look remove): checked, then recorded as a local look. Returns an error reply or
// undefined once recorded.
async function registerLocal($: EngineInterface, ref: string, author: string, id: string, now: Date): Promise<string | undefined> {
  const read = await readFolder($, await lookFolder($, author, id))

  if (!read.ok) {
    return `${ref} did not pass the check: ${read.error}`
  }
  const loaded = loadLook(ref, read.look, file => (Object.hasOwn(read.files, file) ? read.files[file] : undefined), now)

  if (!loaded.ok) {
    return `${ref} did not pass the check: ${loaded.error}`
  }
  const lock = await readLock($)
  const version = (read.look as { version: string }).version

  lock[ref] = { version, files: await hashFiles(read.files), installedAt: now.toISOString(), source: 'local' }
  await writeLock($, lock)

  return undefined
}

// Soft remove: the lockfile entry goes, the files stay ($.fs cannot delete). The look on screen,
// or the stored one, gives way to the default.
async function removeRef($: EngineInterface, text: string, now: Date): Promise<string> {
  const ref = parseRef(text)

  if (ref === undefined) {
    return USAGE
  }
  if (ref.kind === 'bundled') {
    return `${text} is bundled with the mod and cannot be removed.`
  }
  const lock = await readLock($)

  if (!Object.hasOwn(lock, text)) {
    return `${text} is not installed.`
  }
  const folder = await lookFolder($, ref.author, ref.id)
  const read = await readFolder($, folder)
  const name = read.ok && typeof (read.look as { name?: unknown }).name === 'string' ? (read.look as { name: string }).name : text

  delete lock[text]
  await writeLock($, lock)
  let reply = `Removed ${name} from the list. Its files are still in ${folder}; delete that folder to free the space.`

  if (lookOnScreen()?.ref === text || (await storedRef($)) === text) {
    await forgetLook($, text)
    await applyCurrent($, now)
    reply += ` Switched to ${lookOnScreen()?.label}.`
  } else {
    await forgetLook($, text)
  }

  return reply
}

async function switchToRef($: EngineInterface, text: string, now: Date, here?: Project): Promise<string> {
  const ref = parseRef(text)

  if (ref === undefined) {
    return USAGE
  }
  const onScreen = lookOnScreen()

  // Not while a preview or a load fallback is on screen: then /look <ref> stores the choice.
  if (here === undefined && onScreen?.ref === text && previewRef() === undefined && lastLoadFailure() === undefined) {
    return `${onScreen.label} is already the look.`
  }
  let note = ''

  if (ref.kind === 'installed') {
    const lock = await readLock($)

    if (!Object.hasOwn(lock, text)) {
      const folder = await lookFolder($, ref.author, ref.id)

      if (!(await $.fs.exists(`${folder}/look.json`))) {
        return `${text} is not installed. /look install ${text} fetches it.`
      }
      const failed = await registerLocal($, text, ref.author, ref.id, now)

      if (failed !== undefined) {
        return failed
      }
      note = ` Added as a local look; /look install ${text} gets updates from the library.`
    }
  }
  const result = await switchTo($, text, now, here !== undefined)

  if (!result.ok) {
    return `${text} did not load: ${result.error}`
  }
  if (here !== undefined) {
    return (
      `${result.label} is now the look of the project ${here.name}, its worktrees included (was ${result.previousLabel}). ` +
      `Other projects keep theirs. /look here off undoes it.${note}`
    )
  }
  const project = await projectNow($)

  return `${switched(result)}${project?.ref === undefined ? '' : ` Only the project ${project.name} changed: it has its own look.`}${note}`
}

// /look here: the look of this project alone.
async function lookHere($: EngineInterface, text: string | undefined, now: Date): Promise<string> {
  const project = await projectNow($)

  if (project === undefined) {
    return 'This session has no folder that the mod can read, so its project cannot have a look of its own.'
  }
  if (text !== undefined && text !== 'off') {
    return switchToRef($, text, now, project)
  }
  if (project.ref === undefined) {
    return `The project ${project.name} has no look of its own.${text === undefined ? ' /look here <look> gives it one.' : ''}`
  }
  if (text === undefined) {
    return ownLook(project, project.ref)
  }
  await setProjectLook($, project.root, undefined)
  const failure = await applyCurrent($, now)

  return (
    `The project ${project.name} has no look of its own any more. ` +
    (failure ?? `It shows ${lookOnScreen()?.label}, as your other projects do.`)
  )
}

export async function runLook($: EngineInterface, args: string, now: Date, base: string): Promise<string> {
  const words = args.trim().split(/\s+/).filter(word => word !== '')
  const [first] = words

  try {
    if (first === undefined) {
      return await listLooks($)
    }
    if (first === 'here' && words.length <= 2) {
      return await lookHere($, words[1], now)
    }
    if (first === 'install' && words.length === 2) {
      return await installRef($, base, words[1] ?? '', now)
    }
    if (first === 'update' && words.length <= 2) {
      return await updateRefs($, base, words[1], now)
    }
    if (first === 'remove' && words.length === 2) {
      return await removeRef($, words[1] ?? '', now)
    }
    if (first === 'browse' && words.length === 1) {
      return await openBrowse($, base)
    }
    if (SUBCOMMANDS.includes(first)) {
      return USAGE
    }
    if (words.length > 1) {
      return USAGE
    }

    return await switchToRef($, first, now)
  } catch (error) {
    return `/look failed: ${messageOf(error)}`
  }
}
