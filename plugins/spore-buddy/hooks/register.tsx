import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, Timer } from 'claude-code'
import { heartsSvg, HEARTS_MS, mascotSvg, PET_HEIGHT, PET_WIDTH, puffSvg, SPECIES, terminalPet, TICK_MS } from './pet/art'
import { effortLevel, isSpecies, poseFor, randomSpecies, speciesFor } from './pet/choose'
import type { Species } from './pet/choose'
import type { Look } from './pet/art'
import type { EffortLevel } from '../types'
import { demoHit, demoKnockOut, firstDemo, startDemo } from './fight/demo'
import { monsterAlt, monsterSvg, terminalMonster, MONSTER_FRAME, ZOOM } from './fight/art'
import {
  applyEdit,
  applyReport,
  battleLine,
  EMPTY_FIGHT,
  EVENT_MS,
  findingsOf,
  HIT_MS,
  isSendOff,
  KO_MS,
  marchAll,
  MARCH_MS,
  MAX_DRAWN,
  prune,
  standing,
  WANDER_MS,
} from './fight/rules'
import type { Fight, Hunk } from './fight/types'

// The boss fight: one value, so one update keeps its parts consistent.
const fight = atom({ plugin: 'spore-buddy', key: 'fight' } as const, EMPTY_FIGHT)
const lastTool = atom({ plugin: 'spore-buddy', key: 'lastTool' } as const, null)
const pets = atom({ plugin: 'spore-buddy', key: 'pets' } as const, 0)
const isHidden = atom({ plugin: 'spore-buddy', key: 'isHidden' } as const, false)
// The main loop's model and the effort of its latest request; null until seen.
const model = atom({ plugin: 'spore-buddy', key: 'model' } as const, null)
const effort = atom({ plugin: 'spore-buddy', key: 'effort' } as const, null)
// The terminal's animation clock, and when the latest tool call came (Haiku puffs on it).
const tick = atom({ plugin: 'spore-buddy', key: 'tick' } as const, 0)
const toolCalls = atom({ plugin: 'spore-buddy', key: 'toolCalls' } as const, 0)
const toolCallAt = atom({ plugin: 'spore-buddy', key: 'toolCallAt' } as const, 0)
// When the Pet button was last pressed: hearts rise for HEARTS_MS after it.
const petAt = atom({ plugin: 'spore-buddy', key: 'petAt' } as const, null)
// This session's random species, kept in $.state so a reload (such as the option's own
// change) keeps the same mushroom.
const randomPick = atom({ plugin: 'spore-buddy', key: 'randomSpecies' } as const, null)
// The userConfig field behind the random toggle.
const RANDOM_FIELD = 'randomSpecies'
const PETS_KEY = 'pets'
// How long the terminal shows a tool call's puff, in milliseconds.
const PUFF_MS = 900
// The terminal's heart beside a petted face: the hearts' pink (art/ART.md, "Hearts").
const HEART_COLOR = '#ff5f8a'

// "mcp__<server>__scan_secrets" reads as "scan secrets": the server part is often a UUID.
function toolLabel(tool: string): string {
  if (!tool.startsWith('mcp__')) {
    return tool
  }
  const rest = tool.slice('mcp__'.length)
  const split = rest.indexOf('__')
  const name = split >= 0 ? rest.slice(split + 2) : rest

  return name.replace(/_+/g, ' ').trim() || tool
}

function speech(isWorking: boolean, tool: string | null, petCount: number): string {
  if (isWorking) {
    return tool ? `Rummaging through ${toolLabel(tool)}...` : 'Thinking very hard...'
  }
  if (petCount > 0) {
    return `Zzz... (petted ${petCount} time${petCount === 1 ? '' : 's'})`
  }

  return 'Zzz...'
}

function storedPets(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0
}

// $.store is the pet counter, shared by every session; $.state only mirrors it for drawing.
// A pet adds one to the larger of the two, so a session never writes a count lower than
// another session stored. Presses queue, so two quick ones each read the other's write.
let petQueue: Promise<void> = Promise.resolve()

function addPet($: EngineInterface): Promise<void> {
  petQueue = petQueue.then(async () => {
    const current = await read($, pets)
    let total = current + 1
    try {
      total = Math.max(storedPets(await $.store.get(PETS_KEY)), current) + 1
      await $.store.set(PETS_KEY, total)
    } catch {
      // Without a store the pet still counts for this session.
    }
    await update($, pets, n => Math.max(n, total))
  }).catch(() => {})

  return petQueue
}

// Write model and effort only when they change: every write redraws the band, and a
// redrawn desktop SVG would restart its animation mid-hop. (The state scan needs each
// atom named literally, hence two functions rather than one generic one.)
async function setModel($: EngineInterface, value: string): Promise<void> {
  if ((await read($, model)) !== value) {
    await update($, model, () => value)
  }
}

async function setEffort($: EngineInterface, value: EffortLevel | null): Promise<void> {
  if ((await read($, effort)) !== value) {
    await update($, effort, () => value)
  }
}

// The terminal animates by redrawing on a clock tick. The timer starts with the first
// terminal draw, so a desktop-only session never runs it; a reload cancels it and the
// next draw starts a new one.
let ticker: Timer | null = null

function startTicker($: EngineInterface): void {
  if (ticker) {
    return
  }
  try {
    ticker = $.clock.every(TICK_MS, () => {
      read($, isHidden)
        .then(hidden => (hidden ? undefined : update($, tick, n => n + 1)))
        .catch(() => {})
    })
  } catch {
    // Without a clock the terminal pet stands still.
  }
}

// A puff shows for PUFF_MS after a tool call, by wall time, so a surface without the
// tick timer still drops it on its next redraw, and a desktop redraw for any other
// reason (the turn ending, an effort change) does not play it again.
async function isPuffingNow($: EngineInterface): Promise<boolean> {
  try {
    if ((await read($, toolCalls)) === 0) {
      return false
    }
    return (await $.clock.now()) - (await read($, toolCallAt)) < PUFF_MS
  } catch {
    return false
  }
}

// When the desktop first drew the pet's current SVG source. The desktop keeps an Svg's
// frame across redraws while its source and alt stay the same, so the loop has been
// playing since then, and a tool-call puff can start from where the pore is now.
// Kept in the module, not $.state: a write there would redraw the band. A reload
// starts it over, and the desktop can rebuild the frame unseen (such as on a switch
// to another session and back); either way only the puff's start point is off,
// until the source next changes.
let petShown: { source: string; at: number } | null = null

// The hearts show for HEARTS_MS after a pet, by wall time, like the puff: a redraw
// after that (the turn ending, the next tick) drops them and does not play them again.
async function petHeartsAt($: EngineInterface): Promise<number | null> {
  try {
    const at = await read($, petAt)
    if (at === null) {
      return null
    }
    return (await $.clock.now()) - at < HEARTS_MS ? at : null
  } catch {
    return null
  }
}

// Start the hearts, and clear them once they have played: the clear redraws the band,
// so the hearts' Svg does not stay laid over the pet (and over its hover face) while
// nothing else redraws, as between turns. A later pet keeps its own hearts.
async function startHearts($: EngineInterface, now: number): Promise<void> {
  await update($, petAt, () => now)
  try {
    $.clock.after(HEARTS_MS + 1, () => {
      update($, petAt, at => (at === now ? null : at)).catch(() => {})
    })
  } catch {
    // Without a clock the wall-time check drops them on the next redraw.
  }
}

// Write the wall-time changes of the fight (gone monsters, an old event) when there are any.
async function settle($: EngineInterface): Promise<void> {
  const now = await nowMs($)
  const current = await read($, fight)
  const next = prune(current, now)
  if (next !== current) {
    await update($, fight, f => prune(f, now))
  }
  // A wander-off stored as marching still has its march to play.
  if (next.monsters.some(m => m.state === 'marching')) {
    afterMs($, MARCH_MS + 1)
  }
}

function afterMs($: EngineInterface, ms: number): void {
  try {
    $.clock.after(ms, () => {
      settle($).catch(() => {})
    })
  } catch {
    // Without a clock the band prunes on its own next draw.
  }
}

// Apply an event to the fight, then settle once its animation and its line are over, and
// again when the monsters would wander off. `prune` runs first so a wandered monster
// never blocks a victory.
async function fightEvent($: EngineInterface, delays: number[], apply: (f: Fight, now: number) => Fight): Promise<void> {
  const now = await nowMs($)
  // Write and schedule only when the monsters or the event change.
  const before = await read($, fight)
  if (apply(prune(before, now), now) === before) {
    return
  }
  await update($, fight, f => apply(prune(f, now), now))
  for (const ms of [...delays, WANDER_MS]) {
    afterMs($, ms + 1)
  }
}

// A tool result that counts: it answered, and was not an error or only staged.
function isDone(result: unknown): result is { result: Record<string, unknown> } {
  const r = result as { result?: unknown; deny?: unknown; isError?: unknown } | null
  if (!r || r.deny !== undefined || r.isError || r.result === undefined || r.result === null) {
    return false
  }

  return typeof r.result === 'object' && !(r.result as { staged?: unknown }).staged
}

function hunksOf(result: Record<string, unknown>): Hunk[] | null {
  if (result.type === 'create' || !Array.isArray(result.structuredPatch) || !result.structuredPatch.length) {
    return null
  }

  return result.structuredPatch as Hunk[]
}

async function onEdited($: EngineInterface, out: unknown): Promise<void> {
  if (isDone(out) && typeof out.result.filePath === 'string') {
    const path = out.result.filePath
    const hunks = hunksOf(out.result)
    await fightEvent($, [HIT_MS, KO_MS, EVENT_MS], (f, now) => applyEdit(f, path, hunks, now)).catch(() => {})
  }
}

async function nowMs($: EngineInterface): Promise<number> {
  try {
    return await $.clock.now()
  } catch {
    return 0
  }
}

// The session's random species, picked on first use and kept for the rest of the session.
async function sessionRandomSpecies($: EngineInterface): Promise<Species> {
  const stored = await read($, randomPick)
  if (isSpecies(stored)) {
    return stored
  }
  const picked = randomSpecies()
  await update($, randomPick, () => picked)

  return picked
}

async function speciesNow($: EngineInterface, isRandom: boolean): Promise<Species> {
  if (isRandom) {
    try {
      return await sessionRandomSpecies($)
    } catch {
      // Without $.state the model's species stands in.
    }
  }

  return speciesFor(await read($, model))
}

// The config row of the random toggle. Its key is `<plugin>.<field>`; the plugin part can
// carry the marketplace (`spore-buddy@claude-mods`), so match the field and the name.
async function randomRow($: EngineInterface) {
  const rows = await $.config.list()

  return rows.find(row => row.key.endsWith(`.${RANDOM_FIELD}`) && row.key.startsWith('spore-buddy'))
}

// Flip the option as the config menu would; the engine then reloads the mod with it.
async function toggleRandom($: EngineInterface, current: boolean): Promise<string> {
  try {
    const row = await randomRow($)
    const isOn = typeof row?.value === 'boolean' ? row.value : current
    const result = await $.config.set({ key: row?.key ?? `spore-buddy.${RANDOM_FIELD}`, value: !isOn })
    if (result.deny) {
      return `Spore Buddy could not change the random mushroom option: ${result.deny}`
    }

    return isOn
      ? 'Spore Buddy follows the model again.'
      : 'Spore Buddy is a random mushroom now, picked once per session.'
  } catch (error) {
    return `Spore Buddy could not change the random mushroom option: ${error instanceof Error ? error.message : String(error)}`
  }
}

async function lookOf($: EngineInterface, isWorking: boolean): Promise<Look> {
  return { pose: poseFor(await read($, effort)), isAwake: isWorking }
}

const USAGE =
  'Usage: /spore-buddy shows or hides the mascot; /spore-buddy random switches the random mushroom on or off; ' +
  '/spore-buddy fight plays a sample boss fight (then fight hit, fight ko, fight march or fight clear).'

// The demo commands go through the same helper a real event does.
async function demoFight($: EngineInterface, sub: string): Promise<string> {
  if (sub === '') {
    await fightEvent($, [KO_MS, MARCH_MS, EVENT_MS], startDemo)

    return 'A sample fight started. Try /spore-buddy fight hit, fight ko, fight march or fight clear.'
  }
  if (sub === 'march' || sub === 'clear') {
    const now = await nowMs($)
    if (!firstDemo(prune(await read($, fight), now), now)) {
      return NO_DEMO
    }
    await fightEvent($, [MARCH_MS, EVENT_MS], (f, at) => marchAll(f, at))

    return 'The sample monsters march off.'
  }
  if (sub === 'hit' || sub === 'ko') {
    const now = await nowMs($)
    if (!firstDemo(prune(await read($, fight), now), now)) {
      return NO_DEMO
    }
    await fightEvent($, [HIT_MS, KO_MS, EVENT_MS], sub === 'hit' ? demoHit : demoKnockOut)

    return sub === 'hit' ? 'Bonk! The first sample monster takes a hit.' : 'The first sample monster is knocked out.'
  }

  return USAGE
}

const NO_DEMO = 'No demo fight: run /spore-buddy fight first.'

export const register: Register = (on, options) => {
  const isRandom = options[RANDOM_FIELD] === true
  const monsterArt = options.monsterArt === 'png' ? 'png' : 'vector'

  // The mascot is decoration: nothing here may fail the session's start.
  on('session.start', async ($, e, next) => {
    // A new session draws a new band: no pet frame is playing yet.
    petShown = null

    try {
      const stored = storedPets(await $.store.get(PETS_KEY))
      // A reload runs this again and keeps $.state, so never lower the count.
      await update($, pets, n => Math.max(n, stored))
    } catch {
      // A missing or unreadable store only means the count starts at zero.
    }

    try {
      await setModel($, await $.session.model())
    } catch {
      // Unknown until the first request names it: the button mushroom stands in.
    }

    if (isRandom) {
      // Pick now, so the first draw does not write $.state (and redraw) to pick.
      await sessionRandomSpecies($).catch(() => {})
    }

    try {
      await $.command.register({
        name: 'spore-buddy',
        description:
          'Show or hide the mushroom mascot; "random" switches between a random mushroom and one per model; "fight" plays a sample boss fight',
        argumentHint: '[random|fight]',
      })
    } catch {
      // Without the command the band still shows, and Hide still works.
    }

    return next(e)
  })

  on('command.run', { command: 'spore-buddy' }, async ($, e) => {
    const arg = e.args.trim().toLowerCase()
    if (arg === 'random') {
      return { text: await toggleRandom($, isRandom) }
    }
    if (arg === 'fight' || arg.startsWith('fight ')) {
      return { text: await demoFight($, arg.slice('fight'.length).trim()) }
    }
    if (arg !== '') {
      return { text: USAGE }
    }

    const wasHidden = await read($, isHidden)
    await update($, isHidden, () => !wasHidden)

    return { text: wasHidden ? 'Spore Buddy is back.' : 'Spore Buddy went to nap elsewhere.' }
  })

  // The mascot is decoration: a failed state write must never hold up a prompt or a tool call.
  on('prompt.submit', ($, e, next) => {
    update($, lastTool, () => null).catch(() => {})

    return next(e)
  })

  on('tool.call', ($, e, next) => {
    update($, lastTool, () => e.tool).catch(() => {})
    update($, toolCalls, n => n + 1).catch(() => {})
    $.clock
      .now()
      .then(now => update($, toolCallAt, () => now))
      .catch(() => {})

    return next(e)
  })

  // The fight follows tool results. Each hook hands the result on untouched and only
  // feeds the rules when the tool really ran; a failure here never touches the call.
  on('tool.call', { tool: 'ReportFindings' }, async ($, e, next) => {
    const out = await next(e)
    if (isDone(out)) {
      const findings = findingsOf(e)
      await fightEvent($, [KO_MS, MARCH_MS, EVENT_MS], (f, now) => applyReport(f, findings, now)).catch(() => {})
    }

    return out
  })

  on('tool.call', { tool: 'Edit' }, async ($, e, next) => {
    const out = await next(e)
    await onEdited($, out)

    return out
  })
  on('tool.call', { tool: 'Write' }, async ($, e, next) => {
    const out = await next(e)
    await onEdited($, out)

    return out
  })

  on('tool.call', { tool: 'Bash' }, async ($, e, next) => {
    const out = await next(e)
    if (isDone(out) && isSendOff(String((e as { command?: unknown }).command ?? ''))) {
      await fightEvent($, [MARCH_MS, EVENT_MS], (f, now) => marchAll(f, now)).catch(() => {})
    }

    return out
  })

  // Effort is seen only on a model request: observe the main loop's and pass the step on.
  // The step's model also follows a /model switch made mid-session.
  on('turn.step', async function* ($, e, next) {
    if (e.agentId === undefined) {
      setModel($, e.model).catch(() => {})
      setEffort($, effortLevel(e.effort)).catch(() => {})
    }

    return yield* next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    // Wrap what the plugins beneath draw, so other bands share the space.
    const below = await next(e)
    if (e.props.hasSurvey || (await read($, isHidden))) {
      if (e.surface === 'desktop') {
        petShown = null
      }
      return below
    }

    const { isWorking } = e.props
    const tool = await read($, lastTool)
    const petCount = await read($, pets)
    // The fight is drawn from wall time and never written here.
    const now = await nowMs($)
    const current = await read($, fight)
    const monsters = standing(current, now)
    const drawn = monsters.slice(0, MAX_DRAWN)
    const more = monsters.length - drawn.length
    const line = battleLine(current, now) ?? speech(isWorking, tool, petCount)
    const pet = () => {
      // The hearts first, so they rise on the press rather than after the store write.
      nowMs($)
        .then(now => startHearts($, now))
        .catch(() => {})
      void addPet($)
      $.ui.toast(isWorking ? 'Spore Buddy wiggles happily, still busy.' : 'Spore Buddy stirs and smiles in its sleep.')
    }
    const hide = () => update($, isHidden, () => true)

    const species = await speciesNow($, isRandom)
    const look = await lookOf($, isWorking)
    const art = SPECIES[species]

    if (e.surface === 'desktop') {
      const { Box, Button, Svg, Text } = $.ui.resolve(e)
      // The pet's source and alt stay the same across tool calls, so its loop keeps
      // running: a species with a tool-call animation plays it in a second Svg laid
      // over the pet, and only for the puff's moment, so a later redraw (the turn
      // ending, an effort change) does not play it again.
      const source = mascotSvg(species, look)
      const shownAt = petShown?.source === source ? petShown.at : await nowMs($)
      petShown = { source, at: shownAt }
      const puff =
        art.toolCall && (await isPuffingNow($))
          ? puffSvg(species, look, await read($, toolCalls), (await read($, toolCallAt)) - shownAt)
          : null
      const overlay = puff ? (
        <Box position="absolute" top={0} left={0}>
          <Svg source={puff} alt="a puff of spores" width={PET_WIDTH} height={PET_HEIGHT} isInteractive />
        </Box>
      ) : null
      // The hearts on a pet, in their own Svg over the pet like the puff, so the pet's
      // loop keeps running under them.
      const heartsAt = await petHeartsAt($)
      const hearts =
        heartsAt === null ? null : (
          <Box position="absolute" top={0} left={0}>
            <Svg source={heartsSvg(heartsAt)} alt="hearts" width={PET_WIDTH} height={PET_HEIGHT} isInteractive />
          </Box>
        )

      // Pet and Hide show only while the pointer is over the band, so at rest the row is
      // the sprite and its line. The keyed row is the hover scope; the controls' Box has
      // no key, since a keyed Box is its own scope and a hidden one is never hovered.
      return (
        <Box flexDirection="column">
          <Box key="spore-buddy-band" position="relative" flexDirection="row" alignItems="center" gap={1}>
            <Box position="relative">
              <Svg
                source={source}
                alt={`Spore Buddy, a ${art.name} mushroom-person`}
                width={PET_WIDTH}
                height={PET_HEIGHT}
                isInteractive
              />
              {overlay}
              {hearts}
            </Box>
            {drawn.length > 0 ? (
              <Box flexDirection="row" alignItems="flex-end" alignSelf="flex-end" gap={1}>
                {drawn.map(m => {
                  const source = monsterSvg(m, now, monsterArt)
                  const size = MONSTER_FRAME * ZOOM[m.size]

                  return source === null ? null : (
                    <Svg
                      key={`monster-${m.id}`}
                      source={source}
                      alt={monsterAlt(m)}
                      width={size}
                      height={size}
                      isInteractive={monsterArt === 'vector' ? true : undefined}
                    />
                  )
                })}
                {more > 0 ? <Text>{`+${more}`}</Text> : null}
              </Box>
            ) : null}
            <Text>{line}</Text>
            <Box position="absolute" right={0} display="none" hover={{ display: 'flex' }} gap={1}>
              <Button key="pet" label="Pet" plain dimColor onPress={pet}>
                ♥
              </Button>
              <Button key="hide" label="Hide" plain dimColor onPress={hide}>
                ×
              </Button>
            </Box>
          </Box>
          {below}
        </Box>
      )
    }

    if (e.surface === 'terminal') {
      startTicker($)
    }
    const clockTick = await read($, tick)
    const isPuffing = art.toolCall ? await isPuffingNow($) : false
    const shown = terminalPet(species, look, clockTick, isPuffing)
    const isPetted = (await petHeartsAt($)) !== null
    const { Box, Button, Text } = $.ui.resolve(e)

    return (
      <Box flexDirection="column">
        <Box flexDirection="row" gap={1}>
          <Text>
            {shown.lead}
            <Text color={shown.color}>{shown.face}</Text>
            <Text dimColor>{shown.trail}</Text>
            {isPetted ? <Text color={HEART_COLOR}> ♥</Text> : null}
          </Text>
          {drawn.length > 0 ? <Text dimColor> vs </Text> : null}
          {drawn.map(m => {
            const glyph = terminalMonster(m, now, Math.floor(now / TICK_MS))

            return glyph === null ? null : (
              <Text key={`monster-${m.id}`} color={glyph.color}>
                {glyph.text}
              </Text>
            )
          })}
          {more > 0 ? <Text>{`+${more}`}</Text> : null}
          <Text>{line}</Text>
          <Button key="pet" label="Pet" onPress={pet} />
          <Button key="hide" label="Hide" onPress={hide} />
        </Box>
        {below}
      </Box>
    )
  })
}
