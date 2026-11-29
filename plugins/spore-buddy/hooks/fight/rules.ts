// The boss fight rules: pure functions from a Fight and a report to the next Fight.
import type { Finding, Fight, FightEvent, Hunk, Kind, Monster, MonsterState, Size } from './types'

export const HIT_MS = 600
export const KO_MS = 900
export const MARCH_MS = 1500
export const EVENT_MS = 5000
export const WANDER_MS = 1_800_000
export const MAX_DRAWN = 5
export const MATCH_LINES = 5

export const MAX_HP: Record<Size, number> = { boss: 3, medium: 2, small: 1 }

export const EMPTY_FIGHT: Fight = { monsters: [], event: null, nextId: 1, downed: 0 }

const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0
const oneOf = <T extends string>(v: unknown, set: readonly T[]): T | undefined =>
  set.includes(v as T) ? (v as T) : undefined

// The findings of a ReportFindings tool input; entries without a file or summary drop out.
export function findingsOf(input: unknown): Finding[] {
  const list = (input as { findings?: unknown } | null)?.findings
  if (!Array.isArray(list)) return []
  const out: Finding[] = []
  for (const e of list) {
    if (!e || typeof e !== 'object') continue
    const r = e as Record<string, unknown>
    if (!isStr(r.file) || !isStr(r.summary)) continue
    // A `line` of the wrong type (a string) voids the entry; a number that is not a
    // positive integer only loses the line.
    if (r.line !== undefined && typeof r.line !== 'number') continue
    const finding: Finding = { file: r.file, summary: r.summary }
    if (typeof r.line === 'number' && Number.isInteger(r.line) && r.line > 0) finding.line = r.line
    if (isStr(r.short_summary)) finding.short_summary = r.short_summary
    if (isStr(r.category)) finding.category = r.category
    const verdict = oneOf(r.verdict, ['CONFIRMED', 'PLAUSIBLE'] as const)
    if (verdict) finding.verdict = verdict
    const severity = oneOf(r.severity, ['important', 'pre_existing', 'nit'] as const)
    if (severity) finding.severity = severity
    const outcome = oneOf(r.outcome, ['fixed', 'skipped', 'no_change_needed'] as const)
    if (outcome) finding.outcome = outcome
    out.push(finding)
  }
  return out
}

export function kindOf(category: string | undefined): Kind {
  const c = (category ?? '').toLowerCase()
  if (/correct|security|bug/.test(c)) return 'beetle'
  if (/effic|perf/.test(c)) return 'snail'
  if (/test/.test(c)) return 'ghost'
  return 'slime'
}

// One size per finding. With any severity: the first `important` is the boss, the other
// `important` are medium, the rest small. Without: the first finding is the boss, then
// CONFIRMED medium, the rest small. A boss already standing makes the new one medium.
export function sizesOf(findings: Finding[], bossStanding: boolean): Size[] {
  const bySeverity = findings.some(f => f.severity)
  let bossGiven = false
  return findings.map((f, i) => {
    const isBoss = bySeverity ? f.severity === 'important' && !bossGiven : i === 0
    if (isBoss) {
      bossGiven = true
      return bossStanding ? 'medium' : 'boss'
    }
    if (bySeverity) return f.severity === 'important' ? 'medium' : 'small'
    return f.verdict === 'CONFIRMED' ? 'medium' : 'small'
  })
}

// Does an absolute `path` (from a tool call) name the repo-relative `file` of a finding?
export function inFile(path: string, file: string): boolean {
  const p = path.replace(/\\/g, '/')
  const f = file.replace(/\\/g, '/').replace(/^\.\//, '')
  return p === f || p.endsWith('/' + f)
}

const sameFile = (a: string, b: string) => inFile(a, b) || inFile(b, a)

// The monster a finding is about: same file, lines within MATCH_LINES, the nearest wins.
// Without a line on either side, both must lack one and have an equal category.
export function matchFinding(monsters: Monster[], finding: Finding): Monster | undefined {
  let best: Monster | undefined
  let bestDist = Infinity
  for (const m of monsters) {
    if (!sameFile(m.file, finding.file)) continue
    let dist: number
    if (finding.line === undefined || m.line === null) {
      // Without a line, both must lack one and share a category (two missing are equal).
      if (finding.line !== undefined || m.line !== null) continue
      if ((finding.category ?? null) !== m.category) continue
      dist = 0
    } else {
      dist = Math.abs(finding.line - m.line)
      if (dist > MATCH_LINES) continue
    }
    if (dist < bestDist) {
      best = m
      bestDist = dist
    }
  }
  return best
}

const isStanding = (m: Monster) => m.state === 'idle' || m.state === 'hit'
const baseName = (path: string) => path.split('/').pop() || path
const KIND_PLURAL: Record<Kind, string> = { beetle: 'beetles', snail: 'snails', ghost: 'ghosts', slime: 'slimes' }

// Knock the monsters with these ids out. Counts them in `downed`; when none is left
// idle or hit, the event is the victory line. Task 3's applyEdit reuses this.
export function knockOut(fight: Fight, ids: number[], now: number): Fight {
  const hit = fight.monsters.filter(m => ids.includes(m.id) && m.state !== 'knockedOut')
  if (!hit.length) return fight
  const monsters = fight.monsters.map(m =>
    hit.includes(m) ? { ...m, state: 'knockedOut' as const, since: now, touchedAt: now, hp: 0 } : m,
  )
  const downed = fight.downed + hit.length
  const last = hit[hit.length - 1] as Monster
  const event: FightEvent = monsters.some(isStanding)
    ? { kind: 'knockout', text: `Knocked out the ${last.kind} in ${baseName(last.file)}!`, at: now }
    : { kind: 'victory', text: victoryText(downed), at: now }
  return { ...fight, monsters, downed, event }
}

const victoryText = (n: number) => `Victory! ${n} monster${n === 1 ? '' : 's'} down.`

function march(fight: Fight, ids: number[], now: number, text = 'Off to the author!'): Fight {
  const monsters = fight.monsters.map(m =>
    ids.includes(m.id) && isStanding(m) ? { ...m, state: 'marching' as const, since: now } : m,
  )
  return { ...fight, monsters, event: { kind: 'march', text, at: now } }
}

function spawnText(kinds: Kind[]): string {
  const first = kinds[0]
  if (first === undefined) return ''
  if (kinds.length === 1) return `${/^[aeiou]/.test(first) ? 'An' : 'A'} ${first} blocks the way.`
  const one = kinds.every(k => k === first)
  return `${kinds.length} ${one ? KIND_PLURAL[first] : 'bugs'} block the way.`
}

function spawn(fight: Fight, findings: Finding[], now: number): Fight {
  if (!findings.length) return fight
  const sizes = sizesOf(findings, fight.monsters.some(m => isStanding(m) && m.size === 'boss'))
  let id = fight.nextId
  const added: Monster[] = findings.map((f, i) => {
    const size = sizes[i] ?? 'small'

    return {
      id: id++,
      file: f.file,
      line: f.line ?? null,
      category: f.category ?? null,
      summary: f.summary,
      shortSummary: f.short_summary ?? null,
      kind: kindOf(f.category),
      size,
      hp: MAX_HP[size],
      maxHp: MAX_HP[size],
      state: 'idle' as const,
      since: now,
      touchedAt: now,
    }
  })
  return {
    ...fight,
    monsters: [...fight.monsters, ...added],
    nextId: id,
    event: { kind: 'spawn', text: spawnText(added.map(m => m.kind)), at: now },
  }
}

// A ReportFindings call. If any finding carries an outcome it is a re-report: a finding
// that matches a standing monster settles that monster alone (fixed: knocked out; skipped or
// no change needed: it marches off), a finding without outcome that matches nothing spawns,
// and no review rule runs. Otherwise it is a review: if a finding shares a file with standing
// monsters it is a re-review (unmatched monsters are knocked out, unmatched findings spawn);
// else a new review (standing monsters march off, `downed` restarts, the findings spawn).
export function applyReport(fight: Fight, findings: Finding[], now: number): Fight {
  const alive = () => fight.monsters.filter(isStanding)
  if (!findings.length) {
    if (!alive().length) return fight
    const out = knockOut(fight, alive().map(m => m.id), now)
    return { ...out, event: { kind: 'victory', text: 'The review found nothing. Victory!', at: now } }
  }

  if (findings.some(f => f.outcome)) {
    let cur = fight
    const fresh: Finding[] = []
    for (const f of findings) {
      if (f.outcome) {
        // A settled finding that matches nothing is ignored: it neither spawns nor counts.
        const m = matchFinding(cur.monsters.filter(isStanding), f)
        if (!m) continue
        cur = f.outcome === 'fixed' ? knockOut(cur, [m.id], now) : march(cur, [m.id], now)
      } else if (!matchFinding(alive(), f)) {
        fresh.push(f)
      }
    }
    return spawn(cur, fresh, now)
  }

  const stand = alive()
  if (stand.some(m => findings.some(f => sameFile(m.file, f.file)))) {
    const matched = new Set<number>()
    const fresh: Finding[] = []
    for (const f of findings) {
      const m = matchFinding(stand.filter(s => !matched.has(s.id)), f)
      if (m) matched.add(m.id)
      else fresh.push(f)
    }
    const gone = stand.filter(m => !matched.has(m.id)).map(m => m.id)
    return spawn(gone.length ? knockOut(fight, gone, now) : fight, fresh, now)
  }

  const marched = fight.monsters.map(m => (isStanding(m) ? { ...m, state: 'marching' as const, since: now } : m))
  return spawn({ ...fight, monsters: marched, downed: 0 }, findings, now)
}

// The old line numbers a hunk changes: its `-` lines, or for a pure insertion the old line
// the `+` lines go before. Context lines do not count.
export function changedLines(hunk: Hunk): number[] {
  const hasDel = hunk.lines.some(l => l.startsWith('-'))
  const out: number[] = []
  let old = hunk.oldStart
  for (const l of hunk.lines) {
    const c = l[0]
    if (c === '-') {
      out.push(old++)
    } else if (c === '+') {
      if (!hasDel && out[out.length - 1] !== old) out.push(old)
    } else if (c === ' ' || l === '') {
      old++
    }
  }
  return out
}

// An Edit or Write to `path`. Hunks over a monster's line knock it out; when none does,
// the nearest monster in the file takes one hit (0 HP knocks it out). `hunks` null or
// empty is an edit without a usable patch: one hit on the first monster with a line, else
// the first. Lines of the monsters left in the file then shift by what the hunks above
// them added or removed.
export function applyEdit(fight: Fight, path: string, hunks: Hunk[] | null, now: number): Fight {
  const inF = fight.monsters.filter(m => inFile(path, m.file) && effectiveStanding(m, now))
  if (!inF.length) return fight
  const usable = hunks && hunks.length ? hunks : null
  const changed = usable ? usable.flatMap(changedLines) : []

  const ko = inF.filter(m => m.line !== null && changed.includes(m.line)).map(m => m.id)
  let cur = ko.length ? knockOut(fight, ko, now) : fight

  if (!ko.length) {
    const withLine = inF.filter(m => m.line !== null)
    const dist = (m: Monster) => Math.min(...changed.map(c => Math.abs(c - (m.line as number))))
    const target = !withLine.length
      ? inF[0]
      : !changed.length
        ? withLine[0]
        : withLine.reduce((a, b) => (dist(b) < dist(a) ? b : a))
    if (!target) return fight
    const hp = target.hp - 1
    if (hp <= 0) cur = knockOut(fight, [target.id], now)
    else {
      cur = {
        ...fight,
        monsters: fight.monsters.map(m =>
          m.id === target.id ? { ...m, hp, state: 'hit' as const, since: now, touchedAt: now } : m,
        ),
        event: {
          kind: 'hit',
          text: `Bonk! The ${target.kind} in ${baseName(target.file)} has ${hp} HP left.`,
          at: now,
        },
      }
    }
  }

  if (!usable) return cur
  const ids = new Set(inF.map(m => m.id))
  let moved = false
  const monsters = cur.monsters.map(m => {
    if (!ids.has(m.id) || m.line === null) return m
    const line = m.line
    const shift = usable.reduce((n, h) => n + shiftBy(h, line), 0)
    if (!shift) return m
    moved = true
    return { ...m, line: line + shift }
  })
  return moved ? { ...cur, monsters } : cur
}

// How far a hunk moves a monster at old line `line`: walk the hunk's old lines, count a `-`
// before the monster as one less and a `+` placed before it as one more. Context lines, and
// anything at or past the monster, do not count.
function shiftBy(hunk: Hunk, line: number): number {
  let old = hunk.oldStart
  let n = 0
  for (const l of hunk.lines) {
    const c = l[0]
    if (c === '-') {
      if (old < line) n--
      old++
    } else if (c === '+') {
      if (old <= line) n++
    } else if (c === ' ' || l === '') {
      old++
    }
  }
  return n
}

export const effectiveStanding = (m: Monster, now: number) => {
  const s = effective(m, now).state
  return s === 'idle' || s === 'hit'
}

// Every standing monster marches off.
export function marchAll(fight: Fight, now: number, text?: string): Fight {
  const ids = fight.monsters.filter(m => effectiveStanding(m, now)).map(m => m.id)
  return ids.length ? march(fight, ids, now, text) : fight
}

const SEND_OFF = /pr_state\.py\s+(post|merge)\b|post-stamp\.sh|gh\s+pr\s+review\b|gh\s+pr\s+merge\b/
export const isSendOff = (command: string): boolean => SEND_OFF.test(command)

// A monster's state at `now` by wall time, so a drawing never waits for a write. `since`
// is when that state began.
export function effective(m: Monster, now: number): { state: MonsterState | 'gone'; since: number } {
  let state: MonsterState = m.state
  let since = m.since
  if (state === 'hit') {
    if (now - since < HIT_MS) return { state, since }
    since += HIT_MS
    state = 'idle'
  }
  if (state === 'idle' && now - m.touchedAt > WANDER_MS) {
    since = m.touchedAt + WANDER_MS
    state = 'marching'
  }
  if (state === 'knockedOut' && now - since >= KO_MS) return { state: 'gone', since }
  if (state === 'marching' && now - since >= MARCH_MS) return { state: 'gone', since }
  return { state, since }
}

// The monsters still drawn (not gone), in report order.
export function standing(fight: Fight, now: number): Monster[] {
  return fight.monsters.filter(m => effective(m, now).state !== 'gone')
}

// Write the wall-time changes into the state: drop gone monsters, store a wander-off as
// `marching`, end `hit` as `idle`, clear an old event. Same reference when nothing changes.
export function prune(fight: Fight, now: number): Fight {
  let changed = false
  let wandered = false
  const monsters: Monster[] = []
  for (const m of fight.monsters) {
    const e = effective(m, now)
    if (e.state === 'gone') {
      changed = true
    } else if (e.state !== m.state) {
      changed = true
      if (m.state !== 'hit' && e.state === 'marching') wandered = true
      monsters.push({ ...m, state: e.state, since: e.since })
    } else {
      monsters.push(m)
    }
  }
  let event = fight.event
  if (wandered) event = { kind: 'wander', text: 'The monsters got bored and left.', at: now }
  else if (event && now - event.at >= EVENT_MS) event = null
  if (event !== fight.event) changed = true
  return changed ? { ...fight, monsters, event } : fight
}

// What the pet says about the fight: a young event, else how many monsters block the way.
export function battleLine(fight: Fight, now: number): string | null {
  if (fight.event && now - fight.event.at < EVENT_MS) return fight.event.text
  const n = fight.monsters.filter(m => effectiveStanding(m, now)).length
  if (!n) return null
  return n === 1 ? '1 monster blocks the way.' : `${n} monsters block the way.`
}
