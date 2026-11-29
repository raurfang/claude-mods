// The boss fight: code-review findings stand beside the pet as pixel monsters.

// One monster per finding; the kind follows the finding's category.
export type Kind = 'beetle' | 'snail' | 'ghost' | 'slime'

// The animations of a monster (art/ART.md, "Monsters"). `knockedOut` plays once and
// ends on an empty frame.
export type MonsterSheet = 'idle' | 'hit' | 'knockedOut' | 'march'

// One monster animation: `frames` 16x16 frames side by side, played at `fps`. `svg` is
// the strip as SVG paths in art pixels; `hover`, on `idle` only, the pixels the
// hovered face repaints. `png[zoom]` is the strip as a base64 PNG scaled to zoom x 2
// image pixels per art pixel. Made by art/generate.py.
export type MonsterSheetData = {
  frames: number
  fps: number
  svg: string
  hover?: string
  png: { 2: string; 3: string; 4: string }
}

// How big a monster is, and so how many hits it takes. Set when it spawns.
export type Size = 'boss' | 'medium' | 'small'

export type MonsterState = 'idle' | 'hit' | 'knockedOut' | 'marching'

export type Monster = {
  id: number
  file: string
  line: number | null
  category: string | null
  summary: string
  shortSummary: string | null
  kind: Kind
  size: Size
  hp: number
  maxHp: number
  state: MonsterState
  // When `state` last changed, and when an edit or report last touched the monster.
  since: number
  touchedAt: number
}

// The speech line the pet says about the fight, shown for EVENT_MS.
export type FightEvent = {
  kind: 'spawn' | 'hit' | 'knockout' | 'march' | 'wander' | 'victory'
  text: string
  at: number
}

// The whole fight in one value, so one `update` keeps the parts consistent. `downed`
// counts knockouts since the last new review.
export type Fight = { monsters: Monster[]; event: FightEvent | null; nextId: number; downed: number }

// One entry of a ReportFindings call.
export type Finding = {
  file: string
  line?: number
  summary: string
  short_summary?: string
  category?: string
  verdict?: 'CONFIRMED' | 'PLAUSIBLE'
  severity?: 'important' | 'pre_existing' | 'nit'
  outcome?: 'fixed' | 'skipped' | 'no_change_needed'
}

// One hunk of an Edit or Write result's structuredPatch.
export type Hunk = { oldStart: number; oldLines: number; newStart: number; newLines: number; lines: string[] }
