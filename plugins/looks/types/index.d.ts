// The looks mod's $.state contract.

// The scene of the look on screen: what the Backdrop hook draws when the backdrop's scene key
// equals `key`. `taps` counts the clicks the scene answered since the look came on screen.
// `since` is when that was, in epoch milliseconds, and `ran` the seconds its animations had run when
// the drawing last changed. `isStopped` holds the animations there: those of a scene that moves
// only while Claude works, while Claude does not. `isWaiting` says that Claude waits for the person's
// answer or permission: every bundled look shows it.
export type SceneState = {
  key: string
  source: string
  alt: string
  shader: string | null
  taps: number
  since: number
  ran: number
  isStopped: boolean
  isWaiting: boolean
}

// The turn Claude works on, for the count in the work row: when it began, in epoch milliseconds, and
// the whole seconds since. Null between turns.
export type TurnState = { since: number; seconds: number } | null

// The look on screen, for other mods: `night-drive` for a bundled look, `<author>/<id>` otherwise.
// A look on try is on screen too. Unset before the first look, null once the mod is turned off.
export type LookState = { ref: string } | null

// One look in the browse pane. `ref` is the bare id for a bundled look (its library copy merges
// into its row) and `<author>/<id>` otherwise.
export type Row = {
  ref: string
  name: string
  author: string
  tags: string[]
  swatches: string[]
  status: 'bundled' | 'installed' | 'local' | 'available'
  isCurrent: boolean
}

// The browse pane: its rows, the reason the library could not be reached, and the look on try.
// `drawn` counts the cards that arrived from the disk or the library after the rows did; a new
// count draws the pane again. The cards themselves stay in the module (hooks/pane.tsx).
export type PaneState = {
  rows: Row[]
  offline: string | null
  preview: { ref: string; deadline: number } | null
  drawn: number
  project: { name: string; isOwn: boolean } | null
}

declare module 'claude-code' {
  interface PluginState {
    looks: { scene: Shaped<SceneState | null>; pane: Shaped<PaneState>; turn: Shaped<TurnState>; look: LookState }
  }
}
