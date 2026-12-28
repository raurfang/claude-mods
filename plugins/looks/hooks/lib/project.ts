// The look of one project: under `project:<folder>` in $.store, over the common look under `current`.
// One key a project, so two sessions that write at once never undo each other.
//
// A project is the main checkout of its repository. A worktree belongs to it wherever it lies, so a
// look set in one worktree shows in the next. A folder with no repository is a project by itself.

import type { EngineInterface } from 'claude-code'

const PREFIX = 'project:'

export type Project = { root: string; name: string; ref: string | undefined }

function parentOf(path: string): string {
  return path.slice(0, Math.max(1, path.lastIndexOf('/')))
}

// A worktree has a file for its .git, which names the repository it belongs to.
async function mainCheckout($: EngineInterface, folder: string): Promise<string> {
  try {
    const text = await $.fs.read(`${folder}/.git`)

    return text.match(/^gitdir: (\/.+)\/\.git\/worktrees\/[^/\n]+\s*$/)?.[1] ?? folder
  } catch {
    // A folder, as in a main checkout.
    return folder
  }
}

export async function projectRoot($: EngineInterface, from: string): Promise<string> {
  let folder = from

  while (folder !== '/') {
    if (await $.fs.exists(`${folder}/.git`)) {
      return mainCheckout($, folder)
    }
    folder = parentOf(folder)
  }

  return from
}

// The session's folder, or undefined where the engine cannot say. A shell `cd` does not move it.
export async function sessionFolder($: EngineInterface): Promise<string | undefined> {
  try {
    return await $.session.root()
  } catch {
    return undefined
  }
}

export async function projectNow($: EngineInterface): Promise<Project | undefined> {
  const folder = await sessionFolder($)

  if (folder === undefined) {
    return undefined
  }
  const root = await projectRoot($, folder)
  const ref = await $.store.get(`${PREFIX}${root}`)

  return { root, name: root.slice(root.lastIndexOf('/') + 1) || root, ref: typeof ref === 'string' ? ref : undefined }
}

export async function setProjectLook($: EngineInterface, root: string, ref: string | undefined): Promise<void> {
  await (ref === undefined ? $.store.delete(`${PREFIX}${root}`) : $.store.set(`${PREFIX}${root}`, ref))
}

// Takes a look that is gone from every project that had it.
export async function forgetInProjects($: EngineInterface, ref: string): Promise<void> {
  for (const key of await $.store.keys()) {
    if (key.startsWith(PREFIX) && (await $.store.get(key)) === ref) {
      await $.store.delete(key)
    }
  }
}
