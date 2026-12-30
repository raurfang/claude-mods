// What the pet says before the first message: pure text work and the two shell scripts, kept apart
// from the hooks so each case is tested without an engine. Design:
// docs/superpowers/specs/2026-12-27-spore-buddy-start-line-design.md

// Run in the session's folder; local only. Prints the number of uncommitted changes, the branch
// (empty on none), the default branch (empty where the clone does not know it), and `linked` in a
// linked worktree, which has a branch of its own by design. GIT_OPTIONAL_LOCKS=0: a status that
// refreshes the index could make a git command elsewhere fail on the lock.
export const FOLDER_SCRIPT = [
  'export GIT_OPTIONAL_LOCKS=0',
  'changes=$(git status --porcelain 2>/dev/null) || exit 1',
  'printf "%s" "$changes" | grep -c ""',
  'git symbolic-ref --quiet --short HEAD || echo',
  'git symbolic-ref --quiet --short refs/remotes/origin/HEAD || echo',
  'own=$(cd "$(git rev-parse --git-dir)" && pwd -P)',
  'shared=$(cd "$(git rev-parse --git-common-dir)" && pwd -P)',
  'if [ "$own" = "$shared" ]; then echo main; else echo linked; fi',
].join('\n')

// Prints Claude Desk's records (~/projects/claude-desk: one file per session that waits for an
// answer) written in the last day, each followed by a record separator. A session the app has
// archived is left out; its own record of the session says so, in a format private to the app, so a
// session with no such record counts. Prints nothing where there is no Claude Desk.
export const WAITING_SCRIPT = [
  'app="$HOME/Library/Application Support/Claude/claude-code-sessions"',
  'find "$HOME/.claude/desk" -maxdepth 1 -name "local_*.json" -mtime -1 2>/dev/null | while IFS= read -r record; do',
  '  if cat "$app"/*/*/"${record##*/}" 2>/dev/null | grep -Eq "\\"isArchived\\": *true"; then continue; fi',
  '  cat "$record" 2>/dev/null && printf "\\036"',
  'done',
  'exit 0',
].join('\n')

const DAY_MS = 86_400_000
const MAX_BRANCH = 24

const shortened = (branch: string) => (branch.length > MAX_BRANCH ? `${branch.slice(0, MAX_BRANCH - 1)}…` : branch)

export function folderLine(stdout: string): string | null {
  const [count = '', branch = '', remote = '', checkout = ''] = stdout.split('\n')
  const changes = Number.parseInt(count, 10)
  if (changes > 0) {
    const where = branch === '' ? '' : `, on ${shortened(branch)}`

    return `${changes} uncommitted change${changes === 1 ? '' : 's'} here${where}.`
  }
  const main = remote.slice(remote.indexOf('/') + 1)
  if (changes !== 0 || checkout !== 'main' || branch === '' || main === '' || branch === main) {
    return null
  }

  return `This folder is on ${shortened(branch)}, not ${shortened(main)}.`
}

function askedAt(record: string): number {
  try {
    const { v, askedAt } = JSON.parse(record) as { v?: unknown; askedAt?: unknown }

    return v === 1 && typeof askedAt === 'string' ? Date.parse(askedAt) : NaN
  } catch {
    return NaN
  }
}

export function waitingLine(stdout: string, now: number): string | null {
  const count = stdout.split('\u001e').filter(record => now - askedAt(record) < DAY_MS).length

  return count === 0 ? null : `${count} session${count === 1 ? '' : 's'} asked you something in the last day.`
}
