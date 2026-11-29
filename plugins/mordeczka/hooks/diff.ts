// What a turn changed, read from tool results and squeezed into a diff mordeczka can read.

/** One file's change: only its `+`/`-` lines, and whether the file is new or gone. */
export type FileChange = { path: string; lines: readonly string[]; note?: 'created' | 'deleted' }

type Obj = Record<string, unknown>

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)

// The +/- lines of a list of hunks, or undefined when the hunks are not the expected shape.
function changedLines(hunks: unknown): string[] | undefined {
  if (!Array.isArray(hunks)) return undefined
  const out: string[] = []
  for (const h of hunks) {
    if (!isObj(h) || !Array.isArray(h.lines)) return undefined
    for (const line of h.lines) {
      if (typeof line === 'string' && (line.startsWith('+') || line.startsWith('-'))) out.push(line)
    }
  }

  return out
}

// Edit and Write carry structuredPatch; nothing changed when the call failed or was held for review.
function fromPatch(ran: Obj, result: Obj): FileChange[] {
  if (ran.isError === true || result.staged === true || typeof result.filePath !== 'string') return []
  const lines = changedLines(result.structuredPatch)
  if (lines && lines.length > 0) return [{ path: result.filePath, lines }]
  // A Write that creates a file may come back with no patch: its content is the change.
  if (result.type === 'create' && typeof result.content === 'string' && result.content.length > 0) {
    return [{ path: result.filePath, lines: result.content.split('\n').map(l => `+${l}`), note: 'created' }]
  }

  return []
}

// Bash may carry bashEditDiff, an internal field: anything unexpected in it means skip it whole.
function fromBash(result: Obj): FileChange[] {
  const diff = result.bashEditDiff
  if (!isObj(diff) || !Array.isArray(diff.files)) return []
  const out: FileChange[] = []
  for (const f of diff.files) {
    if (!isObj(f) || typeof f.filePath !== 'string') return []
    const lines = changedLines(f.hunks)
    if (lines === undefined) return []
    const note = f.created === true ? 'created' : f.deleted === true ? 'deleted' : undefined
    if (lines.length === 0 && note === undefined) continue
    out.push(note === undefined ? { path: f.filePath, lines } : { path: f.filePath, lines, note })
  }

  return out
}

/** The file changes in one `tool.call` result; never throws, `[]` for anything unexpected. */
export function changesFrom(tool: string, ran: unknown): FileChange[] {
  try {
    if (!isObj(ran) || ran.deny !== undefined || !isObj(ran.result)) return []
    if (tool === 'Edit' || tool === 'Write') return fromPatch(ran, ran.result)
    if (tool === 'Bash') return fromBash(ran.result)

    return []
  } catch {
    return []
  }
}

function relative(path: string, cwd: string): string {
  const root = cwd.endsWith('/') ? cwd : `${cwd}/`

  return path.startsWith(root) ? path.slice(root.length) : path
}

const NOTE = { created: ' (nowy plik)', deleted: ' (usunięty)' } as const

/**
 * The turn's changes as one text: a `### path` header per file, then its lines.
 * Every file keeps its header; the line budget is shared, and a file cut short ends with `…`.
 */
export function formatDiff(changes: readonly FileChange[], cwd: string, cap = 6000): string {
  const files = new Map<string, { lines: string[]; note?: FileChange['note'] }>()
  for (const c of changes) {
    const file = files.get(c.path) ?? { lines: [] }
    file.lines.push(...c.lines)
    if (c.note !== undefined) file.note = c.note
    files.set(c.path, file)
  }

  const parts: string[] = []
  let left = cap
  let remaining = files.size
  for (const [path, file] of files) {
    const header = `### ${relative(path, cwd)}${file.note ? NOTE[file.note] : ''}`
    // This file's share of what is left, counting the newline that joins it to the previous part.
    const budget = Math.floor(left / remaining) - (parts.length > 0 ? 1 : 0)
    const kept = [header]
    let used = header.length
    for (const line of file.lines) {
      if (used + 1 + line.length > budget - 2) {
        kept.push('…')
        used += 2
        break
      }
      kept.push(line)
      used += 1 + line.length
    }
    const text = kept.join('\n')
    parts.push(text)
    left -= text.length + (parts.length > 1 ? 1 : 0)
    remaining -= 1
  }

  return parts.join('\n')
}

/** The turn's Bash commands, one a line, each cut to `each` characters, stopping before `cap`. */
export function formatCommands(commands: readonly string[], cap = 1500, each = 200): string {
  const out: string[] = []
  let size = 0
  for (const command of commands) {
    const flat = command.replace(/\s+/g, ' ').trim()
    if (flat === '') continue
    const chars = Array.from(flat)
    const line = chars.length > each ? `${chars.slice(0, each).join('')}…` : flat
    const added = (out.length > 0 ? 1 : 0) + Array.from(line).length
    if (size + added > cap) break
    out.push(line)
    size += added
  }

  return out.join('\n')
}
