// <HOME>/.claude/looks/lock.json: the list of installed looks, by ref. The lockfile, not a folder
// scan, says what is installed, because a removed look leaves its folder behind.

import type { EngineInterface } from 'claude-code'

import { guardedWrite, looksRoot } from './paths'

export type LockEntry = {
  version: string
  files: Record<string, string>
  installedAt: string
  source: 'library' | 'local'
  // The version an install was writing when it stopped: set before the first file write and
  // cleared by the last lockfile write, so the folder may hold old and new files mixed.
  pending?: string
}

// Why a look with a `pending` entry is not drawn, and how to finish it.
export function pendingNote(ref: string, pending: string): string {
  return `the install of ${pending} stopped partway; /look install ${ref} finishes it`
}

async function lockPath($: EngineInterface): Promise<string> {
  return `${await looksRoot($)}/lock.json`
}

export async function readLock($: EngineInterface): Promise<Record<string, LockEntry>> {
  const path = await lockPath($)

  if (!(await $.fs.exists(path))) {
    return {}
  }
  let parsed: unknown

  try {
    parsed = JSON.parse(await $.fs.read(path))
  } catch {
    throw new Error('lock.json is not valid JSON')
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('lock.json is not valid JSON')
  }

  return parsed as Record<string, LockEntry>
}

export async function writeLock($: EngineInterface, lock: Record<string, LockEntry>): Promise<void> {
  await guardedWrite($, await lockPath($), `${JSON.stringify(lock, null, 2)}\n`)
}
