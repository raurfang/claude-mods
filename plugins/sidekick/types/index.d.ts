export type ToolName = string
export type EffortLevel = 'low' | 'medium' | 'high' | 'xhigh' | 'max'
// How the pet takes a test run: they passed, or some failed.
export type Feeling = 'cheer' | 'sad'
export type Mushroom = 'fly-agaric' | 'chanterelle' | 'puffball' | 'morel' | 'button'
// The pets that go with a look of the looks mod.
export type Character = 'robot' | 'owl' | 'arcade' | 'led' | 'plant' | 'zebra' | 'cup' | 'fox' | 'bear'
export type Species = Mushroom | Character

// The boss fight's state. The contract must be self-contained (no import), so this
// repeats hooks/fight/types.ts (Fight, Monster, FightEvent); change them together.
export type FightState = {
  monsters: {
    id: number
    file: string
    line: number | null
    category: string | null
    summary: string
    shortSummary: string | null
    kind: 'beetle' | 'snail' | 'ghost' | 'slime'
    size: 'boss' | 'medium' | 'small'
    hp: number
    maxHp: number
    state: 'idle' | 'hit' | 'knockedOut' | 'marching'
    since: number
    touchedAt: number
  }[]
  event: { kind: 'spawn' | 'hit' | 'knockout' | 'march' | 'wander' | 'victory'; text: string; at: number } | null
  nextId: number
  downed: number
}

declare module 'claude-code' {
  interface PluginState {
    sidekick: {
      lastTool: ToolName | null
      pets: number
      isHidden: boolean
      // The main loop's model as the engine names it; null until known.
      model: string | null
      // The effort of the main loop's latest request; null until the first one.
      effort: EffortLevel | null
      // The terminal's animation clock, in ticks.
      tick: number
      // Tool calls this session, and when the latest came (ms since the epoch).
      toolCalls: number
      toolCallAt: number
      // When the Pet button was last pressed (ms since the epoch), while its hearts play; null otherwise.
      petAt: number | null
      // How the pet took the latest test run or a gift, and when (ms since the epoch), while it
      // shows; null otherwise. `thanks` is what it says for a gift.
      feeling: { kind: Feeling; at: number; thanks?: string } | null
      // Whether the pet calls the person: Claude waits for an answer or a permission, or
      // `/sidekick call` shows it.
      call: 'waiting' | 'demo' | null
      // What the pet says before the first message (hooks/pet/start-line.ts); null for its usual line.
      startLine: string | null
      // The mushroom picked for this session while the randomSpecies option is on; null until picked.
      randomSpecies: Mushroom | null
      // Whether the gutter beside the desktop's message box has room for the pet.
      hasRoom: boolean
      // Whether the pointer is on the pet beside the box.
      isHovered: boolean
      // Left of the box: the column the pet's cell starts at, and the free columns from the end
      // of what lies left of it to the cell's right edge. Null right of the box and in the band.
      spot: { start: number; room: number } | null
      // The boss fight: findings as monsters beside the pet (hooks/fight/rules.ts).
      fight: FightState
    }
    // Written by the looks mod, which may be missing, so nothing here depends on it: the look on
    // screen, `night-drive` for a bundled one and `<author>/<id>` otherwise.
    looks: { look: { ref: string } | null }
  }
}
