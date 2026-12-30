import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, Timer } from 'claude-code'
import { FEELING_MS, heartsSvg, HEARTS_MS, mascotSvg, moodOf, outfitOf, PET_HEIGHT, PET_WIDTH, PET_WINDOW, puffSvg, SPECIES, terminalPet, TICK_MS } from './pet/art'
import { characterFor, effortLevel, isMushroom, poseFor, randomMushroom, speciesFor } from './pet/choose'
import type { Character, Mushroom, Species } from './pet/choose'
import type { Feeling, Look } from './pet/art'
import { FOLDER_SCRIPT, folderLine, WAITING_SCRIPT, waitingLine } from './pet/start-line'
import { giftAt, stageFor } from './pet/outfit'
import { feelingAfter } from './pet/test-run'
import type { BesideMessage, BesideProps } from './pet/beside'
import { bubble } from './pet/bubble'
import { COLUMNS, ROWS } from './pet/place'
import type { EffortLevel } from '../types'
import { demoHit, demoKnockOut, firstDemo, startDemo } from './fight/demo'
import { monsterAlt, monsterSvg, terminalMonster, MONSTER_SIDE } from './fight/art'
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
const fight = atom({ plugin: 'sidekick', key: 'fight' } as const, EMPTY_FIGHT)
const lastTool = atom({ plugin: 'sidekick', key: 'lastTool' } as const, null)
const pets = atom({ plugin: 'sidekick', key: 'pets' } as const, 0)
const isHidden = atom({ plugin: 'sidekick', key: 'isHidden' } as const, false)
// The main loop's model and the effort of its latest request; null until seen.
const model = atom({ plugin: 'sidekick', key: 'model' } as const, null)
const effort = atom({ plugin: 'sidekick', key: 'effort' } as const, null)
// The terminal's animation clock, and when the latest tool call came (Haiku puffs on it).
const tick = atom({ plugin: 'sidekick', key: 'tick' } as const, 0)
const toolCalls = atom({ plugin: 'sidekick', key: 'toolCalls' } as const, 0)
const toolCallAt = atom({ plugin: 'sidekick', key: 'toolCallAt' } as const, 0)
// When the Pet button was last pressed: hearts rise for HEARTS_MS after it.
const petAt = atom({ plugin: 'sidekick', key: 'petAt' } as const, null)
// How the pet took the latest test run or a gift, for as long as its sheet plays.
const feeling = atom({ plugin: 'sidekick', key: 'feeling' } as const, null)
// Set while Claude waits for the person: the pet calls.
const call = atom({ plugin: 'sidekick', key: 'call' } as const, null)
// What the pet says before the first message; null for its usual line.
const startLine = atom({ plugin: 'sidekick', key: 'startLine' } as const, null)
// This session's random mushroom, kept in $.state so a reload (such as the option's own
// change) keeps the same mushroom.
const randomPick = atom({ plugin: 'sidekick', key: 'randomSpecies' } as const, null)
// Whether the gutter beside the message box is wide enough for the pet: its Client there
// says so. False until it does, so the pet starts in the band.
const hasRoom = atom({ plugin: 'sidekick', key: 'hasRoom' } as const, false)
// Whether the pointer is on the pet beside the box, and its place left of the box: for its bubble.
const isHovered = atom({ plugin: 'sidekick', key: 'isHovered' } as const, false)
const spot = atom({ plugin: 'sidekick', key: 'spot' } as const, null)
// The userConfig fields behind the two toggles and the pet's place on the desktop.
const RANDOM_FIELD = 'randomSpecies'
const LOOK_FIELD = 'followLook'
const PLACE_FIELD = 'place'
const PETS_KEY = 'pets'
// How long `/sidekick call` shows the call: its loop, twice.
const CALL_DEMO_MS = 7400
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

const FEELING_LINES: Record<Feeling, string> = { cheer: 'The tests pass!', sad: 'Some tests failed...' }

const CALL_LINE = 'Psst! Claude is waiting for you.'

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
// Some pets bring a gift: the pet puts it on, cheers and says thank you.
let petQueue: Promise<void> = Promise.resolve()

function addPet($: EngineInterface, isWorking: boolean): Promise<void> {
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
    const gift = giftAt(total)
    $.ui.toast(gift ? `${total} pets: Sidekick earned ${gift.name}.` : petToast(isWorking))
    if (gift) {
      await feel($, 'cheer', gift.thanks)
    }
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

// The tools a model step asks for: the last one is named, and all of them count for the puff.
async function noteTools($: EngineInterface, uses: ReadonlyArray<{ name: string }>): Promise<void> {
  const last = uses[uses.length - 1]
  if (last === undefined) {
    return
  }
  await update($, lastTool, () => last.name)
  await update($, toolCalls, n => n + uses.length)
  const now = await $.clock.now()
  await update($, toolCallAt, () => now)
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

// The feeling that shows now, by wall time, like the hearts.
async function feelingNow($: EngineInterface): Promise<Feeling | null> {
  const current = await read($, feeling)

  return current !== null && (await nowMs($)) - current.at < FEELING_MS[current.kind] ? current.kind : null
}

// Show a feeling once, then clear it, which redraws the pet. The same feeling again while
// it plays changes nothing: its loop would not start over, and would be cut off midway. A
// gift always starts it: the new outfit is a new picture, and that begins from its start.
async function feel($: EngineInterface, kind: Feeling, thanks?: string): Promise<void> {
  if (thanks === undefined && (await feelingNow($)) === kind) {
    return
  }
  const at = await $.clock.now()
  await update($, feeling, () => (thanks === undefined ? { kind, at } : { kind, at, thanks }))
  $.clock.after(FEELING_MS[kind] + 1, () => {
    update($, feeling, f => (f?.at === at && f.kind === kind ? null : f)).catch(() => {})
  })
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

// The session's random mushroom, picked on first use and kept for the rest of the session.
async function sessionRandomMushroom($: EngineInterface): Promise<Mushroom> {
  const stored = await read($, randomPick)
  if (isMushroom(stored)) {
    return stored
  }
  const picked = randomMushroom()
  await update($, randomPick, () => picked)

  return picked
}

// The look on screen, as the looks mod keeps it: undefined before its first look and without that mod
// or with an old one, null where it cannot be read. Read while drawing, so a new look draws the pet again.
async function lookNow($: EngineInterface): Promise<{ ref: string } | null | undefined> {
  try {
    return (await $.state.get({ plugin: 'looks', key: 'look' } as const)).value
  } catch {
    return null
  }
}

// The character of the look on screen, if it has one.
async function characterNow($: EngineInterface, isFollowing: boolean): Promise<Character | null> {
  return isFollowing ? characterFor((await lookNow($))?.ref) : null
}

// The band draws before the looks mod has set its look, so at a start the pet waits for that: until the
// look is there or the start has been through every mod, and LOOK_WAIT_MS at most. In the module, not in
// $.state: /clear empties that, and no start follows it.
const LOOK_WAIT_MS = 1000
let isWaitOver = false
let waitTimer: Timer | null = null

function endWait($: EngineInterface): void {
  isWaitOver = true
  $.ui.invalidate('ui.render')
}

async function isLookPending($: EngineInterface, isFollowing: boolean): Promise<boolean> {
  if (isWaitOver || !isFollowing || (await lookNow($)) !== undefined) {
    return false
  }
  try {
    await $.clock.now()
    waitTimer ??= $.clock.after(LOOK_WAIT_MS, () => endWait($))

    return !isWaitOver
  } catch {
    // Without a clock nothing would end the wait.
    return false
  }
}

async function speciesNow($: EngineInterface, isRandom: boolean, isFollowing: boolean): Promise<Species> {
  const character = await characterNow($, isFollowing)
  if (character !== null) {
    return character
  }
  if (isRandom) {
    try {
      return await sessionRandomMushroom($)
    } catch {
      // Without $.state the model's mushroom stands in.
    }
  }

  return speciesFor(await read($, model))
}

// The config row of an option. Its key is `<plugin>.<field>`; the plugin part can
// carry the marketplace (`sidekick@claude-mods`), so match the field and the name.
async function configRow($: EngineInterface, field: string) {
  const rows = await $.config.list()

  return rows.find(row => row.key.endsWith(`.${field}`) && row.key.startsWith('sidekick'))
}

const TOGGLES = {
  [RANDOM_FIELD]: {
    name: 'random mushroom',
    on: 'Sidekick is a random mushroom now, picked once per session.',
    off: 'Sidekick follows the model again.',
  },
  [LOOK_FIELD]: {
    name: 'follow the look',
    on: 'Sidekick follows the look again.',
    off: 'Sidekick stays a mushroom, whatever the look.',
  },
}

// What follows a reply to `/sidekick random` while a character hides the change.
const UNDER_CHARACTER: Readonly<Record<string, string>> = {
  [TOGGLES[RANDOM_FIELD].on]: ' This look has its own character, so the mushroom shows on other looks.',
  [TOGGLES[RANDOM_FIELD].off]: " This look has its own character, so the model's mushroom shows on other looks.",
}

// What follows the reply when `/sidekick look` is switched on and the mushroom stays all the same.
function whyMushroom(look: { ref: string } | null | undefined): string {
  if (typeof look?.ref !== 'string') {
    return ' No look is known here (the looks mod sets it), so the mushroom stays.'
  }

  return characterFor(look.ref) === null ? ' This look has no character of its own, so the mushroom stays.' : ''
}

// Flip an option as the config menu would; the engine then reloads the mod with it.
async function toggle($: EngineInterface, field: keyof typeof TOGGLES, current: boolean): Promise<string> {
  const { name, on, off } = TOGGLES[field]
  try {
    const row = await configRow($, field)
    const isOn = typeof row?.value === 'boolean' ? row.value : current
    const result = await $.config.set({ key: row?.key ?? `sidekick.${field}`, value: !isOn })
    if (result.deny) {
      return `Sidekick could not change the ${name} option: ${result.deny}`
    }

    return isOn ? off : on
  } catch (error) {
    return `Sidekick could not change the ${name} option: ${error instanceof Error ? error.message : String(error)}`
  }
}

// Set the place option as the config menu would; the engine then reloads the mod with it.
const PLACES = {
  beside: 'Sidekick stands to the right of the message box where there is room, else in the band above it.',
  left: 'Sidekick stands to the left of the message box where there is room, else in the band above it.',
  band: 'Sidekick stands in the band above the message box.',
}

async function setPlace($: EngineInterface, place: keyof typeof PLACES): Promise<string> {
  try {
    const row = await configRow($, PLACE_FIELD)
    const result = await $.config.set({ key: row?.key ?? `sidekick.${PLACE_FIELD}`, value: place })
    if (result.deny) {
      return `Sidekick could not change its place: ${result.deny}`
    }

    return PLACES[place]
  } catch (error) {
    return `Sidekick could not change its place: ${error instanceof Error ? error.message : String(error)}`
  }
}

// The boss fight needs the band: its monsters and its line have no room beside the box.
async function isFighting($: EngineInterface): Promise<boolean> {
  const now = await nowMs($)
  const current = await read($, fight)

  return standing(current, now).length > 0 || battleLine(current, now) !== null
}

async function lookOf($: EngineInterface, isWorking: boolean): Promise<Look> {
  return {
    pose: poseFor(await read($, effort)),
    isAwake: isWorking,
    feeling: await feelingNow($),
    isCalling: (await read($, call)) !== null,
    outfit: stageFor(await read($, pets)),
  }
}

// What the pet says outside a fight.
async function lineOf($: EngineInterface, isWorking: boolean): Promise<string> {
  if ((await read($, call)) !== null) {
    return CALL_LINE
  }
  const felt = await feelingNow($)
  if (felt) {
    return (await read($, feeling))?.thanks ?? FEELING_LINES[felt]
  }
  const atStart = isWorking ? null : await read($, startLine)

  return atStart ?? speech(isWorking, await read($, lastTool), await read($, pets))
}

// The lookup behind the start line. It begins with the first band the desktop draws rather than at
// session.start: most sessions are started by another session or on a schedule, and nobody sees
// their first screen. The session behind the New session screen has no project folder until the
// person starts typing; the app then moves it to the folder with no second session.start, so each
// draw compares the folder. Each lookup takes a number, and a start and the first message take one
// too, so a lookup that something newer overtook is dropped.
let lookup = 0
let lookedUpIn: string | null = null
let isPrompted = false

async function runHere($: EngineInterface, script: string, cwd: string): Promise<string | null> {
  try {
    const ran = await $.process.run(['/bin/sh', '-c', script], { cwd, timeoutMs: 5000 })

    return ran.exitCode === 0 ? ran.stdout : null
  } catch {
    return null
  }
}

async function setStartLine($: EngineInterface, value: string | null): Promise<void> {
  if ((await read($, startLine)) !== value) {
    await update($, startLine, () => value)
  }
}

async function lookUpStartLine($: EngineInterface, cwd: string, number: number): Promise<void> {
  const said = await $.session.messages({ last: 1 })
  if ('deny' in said || said.length > 0) {
    return
  }
  const inFolder = folderLine((await runHere($, FOLDER_SCRIPT, cwd)) ?? '')
  const line = inFolder ?? waitingLine((await runHere($, WAITING_SCRIPT, cwd)) ?? '', await $.clock.now())
  if (number === lookup) {
    await setStartLine($, line)
  }
}

// On the clock, so the draw does not wait for git.
async function startLookup($: EngineInterface): Promise<void> {
  if (isPrompted) {
    return
  }
  const cwd = await $.session.cwd()
  if (cwd === lookedUpIn || isPrompted) {
    return
  }
  lookedUpIn = cwd
  lookup += 1
  const number = lookup
  $.clock.after(0, () => {
    lookUpStartLine($, cwd, number).catch(() => {})
  })
}

const USAGE =
  'Usage: /sidekick shows or hides the mascot; /sidekick random switches the random mushroom on or off; ' +
  '/sidekick look switches between the character of the look (the looks mod) and always a mushroom; ' +
  '/sidekick right, left and band put it to the right of the message box, to its left or above it (desktop); ' +
  '/sidekick cheer and sad play what it does after a test run, and call what it does while Claude waits for you; ' +
  '/sidekick fight plays a sample boss fight (then fight hit, fight ko, fight march or fight clear).'

// The demo commands go through the same helper a real event does.
async function demoFight($: EngineInterface, sub: string): Promise<string> {
  if (sub === '') {
    await fightEvent($, [KO_MS, MARCH_MS, EVENT_MS], startDemo)

    return 'A sample fight started. Try /sidekick fight hit, fight ko, fight march or fight clear.'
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

function petToast(isWorking: boolean): string {
  return isWorking ? 'Sidekick wiggles happily, still busy.' : 'Sidekick stirs and smiles in its sleep.'
}

const FELT: Record<Feeling, string> = {
  cheer: 'Sidekick cheers, as after a passing test run.',
  sad: 'Sidekick is sad, as after a failing test run.',
}

// Play the call for a moment. A real one that comes meanwhile stays.
async function demoCall($: EngineInterface): Promise<string> {
  await update($, call, c => c ?? 'demo')
  $.clock.after(CALL_DEMO_MS, () => {
    update($, call, c => (c === 'demo' ? null : c)).catch(() => {})
  })

  return 'Sidekick calls you, as when Claude waits for an answer.'
}

const NO_DEMO = 'No demo fight: run /sidekick fight first.'

export const register: Register = (on, options) => {
  const isRandom = options[RANDOM_FIELD] === true
  const isFollowing = options[LOOK_FIELD] !== false
  const monsterArt = options.monsterArt === 'png' ? 'png' : 'vector'
  const isBesideWanted = options[PLACE_FIELD] !== 'band'
  const side = options[PLACE_FIELD] === 'left' ? 'left' : 'right'
  // Set when the pet's Client failed: it stays in the band until the mod loads again.
  let hasBesideFailed = false

  // The mascot is decoration: nothing here may fail the session's start.
  on('session.start', async ($, e, next) => {
    // A new session draws a new band: no pet frame is playing yet.
    petShown = null
    lookup += 1
    lookedUpIn = null
    await update($, call, () => null).catch(() => {})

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
      await sessionRandomMushroom($).catch(() => {})
    }

    try {
      await $.command.register({
        name: 'sidekick',
        description:
          'Show or hide the mascot; "random" switches between a random mushroom and one per model; "look" switches between the character of the look and always a mushroom; "right", "left" and "band" choose its place on the desktop; "cheer" and "sad" play what it does after a test run, "call" what it does while Claude waits for you; "fight" plays a sample boss fight',
        argumentHint: '[random|look|right|left|band|cheer|sad|call|fight]',
      })
    } catch {
      // Without the command the band still shows, and Hide still works.
    }

    try {
      return await next(e)
    } finally {
      endWait($)
    }
  })

  on('command.run', { command: 'sidekick' }, async ($, e) => {
    const arg = e.args.trim().toLowerCase()
    if (arg === 'random') {
      // Read first: the toggle reloads the mod.
      const hasCharacter = (await characterNow($, isFollowing)) !== null
      const text = await toggle($, RANDOM_FIELD, isRandom)

      return { text: hasCharacter ? text + (UNDER_CHARACTER[text] ?? '') : text }
    }
    if (arg === 'look') {
      const look = await lookNow($)
      const text = await toggle($, LOOK_FIELD, isFollowing)

      return { text: text === TOGGLES[LOOK_FIELD].on ? text + whyMushroom(look) : text }
    }
    if (arg === 'beside' || arg === 'right' || arg === 'left' || arg === 'band') {
      return { text: await setPlace($, arg === 'right' ? 'beside' : arg) }
    }
    if (arg === 'cheer' || arg === 'sad') {
      await feel($, arg)

      return { text: FELT[arg] }
    }
    if (arg === 'call') {
      return { text: await demoCall($) }
    }
    if (arg === 'fight' || arg.startsWith('fight ')) {
      return { text: await demoFight($, arg.slice('fight'.length).trim()) }
    }
    if (arg !== '') {
      return { text: USAGE }
    }

    const wasHidden = await read($, isHidden)
    await update($, isHidden, () => !wasHidden)

    return { text: wasHidden ? 'Sidekick is back.' : 'Sidekick went to nap elsewhere.' }
  })

  // The mascot is decoration: a failed state write must never hold up a prompt or a tool call.
  on('prompt.submit', ($, e, next) => {
    update($, lastTool, () => null).catch(() => {})
    isPrompted = true
    lookup += 1
    setStartLine($, null).catch(() => {})

    return next(e)
  })

  // Claude waits for the person: a question, a permission, a plan. A dialog they opened
  // themselves is no reason to call.
  on('session.state', async ($, e, next) => {
    const isWaiting = e.status === 'waiting' && e.waitingFor !== 'dialog open'
    const was = await read($, call)
    if (isWaiting ? was !== 'waiting' : was === 'waiting') {
      await update($, call, () => (isWaiting ? 'waiting' : null)).catch(() => {})
    }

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
    const command = String((e as { command?: unknown }).command ?? '')
    // A subagent's runs are its own: only the main loop's move the pet.
    const felt = e.agentId === undefined ? feelingAfter(command, out) : null
    if (felt !== null) {
      await feel($, felt).catch(() => {})
    }
    if (isDone(out) && isSendOff(command)) {
      await fightEvent($, [MARCH_MS, EVENT_MS], (f, now) => marchAll(f, now)).catch(() => {})
    }

    return out
  })

  // Effort is seen only on a model request: observe the main loop's and pass the step on.
  // The step's model also follows a /model switch made mid-session. The step's answer names
  // the tools about to run. A `tool.call` hook without a matcher would name them too, but a
  // hook that may match a tool turns off web fetch's and web search's move to the background
  // and a served call's live output (Claude Code 2.1.358).
  on('turn.step', async function* ($, e, next) {
    if (e.agentId !== undefined) {
      return yield* next(e)
    }
    setModel($, e.model).catch(() => {})
    setEffort($, effortLevel(e.effort)).catch(() => {})

    const result = yield* next(e)
    await noteTools($, result.toolUses).catch(() => {})

    return result
  })

  // The desktop keeps (48px - 1 line) / 2, about 14 px, free above and below the band.
  // A band that holds only the pet takes half a line of it back on each side. The app
  // drops a margin on the outermost Box and on an only child, so the Box with the margin
  // gets an empty sibling. With more rows the stack goes back as it came: the app draws
  // its line and gap between rows only while nothing wraps them.
  on('ui.render', { component: 'AbovePromptList' }, async ($, e, next) => {
    const band = await next(e)
    const isAlone = e.props.rows.length === 1 && e.props.rows[0]?.plugin === 'sidekick'
    if (e.surface !== 'desktop' || !isAlone || (await read($, isHidden))) {
      return band
    }
    const { Box } = $.ui.resolve(e)

    return (
      <Box flexDirection="column">
        <Box position="absolute" />
        <Box flexDirection="column" marginY={-1}>
          {band}
        </Box>
      </Box>
    )
  })

  // The pet beside the message box. The Client stays there with no width while the pet is
  // in the band (in a fight, and to call: the app hides this place while Claude asks), so it can say when there is room again.
  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    if (e.surface !== 'desktop' || !isBesideWanted || hasBesideFailed || (await read($, isHidden))) {
      return next(e)
    }
    const { isWorking } = e.props
    const fits = e.props.maxColumns >= COLUMNS
    // While the pet waits for its look the Client is here already, to say whether there is room. Asked
    // before the species: a look that comes between the two would end the wait with a mushroom still picked.
    const isWaiting = await isLookPending($, isFollowing)
    const species = await speciesNow($, isRandom, isFollowing)
    const { rows, toolCall } = SPECIES[species]
    const look = await lookOf($, isWorking)
    const isShown = (side === 'left' || fits) && !isWaiting && !look.isCalling && !(await isFighting($))
    const mood = moodOf(look)
    const puff = toolCall ? { calls: await read($, toolCalls), sheet: toolCall.rows, pores: toolCall.pores[mood] } : null
    const { Box, Client, Text } = $.ui.resolve(e)
    // There is no line of text there: the pet speaks under the pointer, and by itself while a
    // feeling plays.
    const place = side === 'left' ? await read($, spot) : { start: 0, room: e.props.maxColumns }
    const isSpeaking = isShown && ((await read($, isHovered)) || Boolean(look.feeling))
    const speechBubble =
      isSpeaking && place !== null ? bubble({ Box, Text }, await lineOf($, isWorking), { side, ...place }) : null
    const props = {
      pet: isShown ? rows[mood] : null,
      outfit: isShown ? outfitOf(species, look) : null,
      side,
      hasRoom: fits,
      isWorking,
      puff,
    } satisfies BesideProps
    if (side === 'left') {
      // From a cell with no width, at the box's right edge, the region floats left over the
      // whole pane.
      return (
        <Box width={0} height={1}>
          <Box position="absolute" right={0} bottom={0} width={e.props.floatColumns}>
            <Client key="beside" module="./pet/beside.tsx" width={e.props.floatColumns} height={ROWS} props={props} />
            {speechBubble}
          </Box>
        </Box>
      )
    }

    return (
      <Box width={isShown ? COLUMNS : 0} height={isShown ? ROWS : 1}>
        <Client
          key="beside"
          module="./pet/beside.tsx"
          width={isShown ? COLUMNS : 0}
          height={isShown ? ROWS : 1}
          props={props}
        />
        {speechBubble}
      </Box>
    )
  })

  on('ui.message', async ($, e) => {
    const said = e.data as BesideMessage
    if (said.petted) {
      void addPet($, said.petted.isWorking)
    }
    // Every write redraws, so only what changed is written.
    if ((await read($, hasRoom)) !== said.hasRoom) {
      await update($, hasRoom, () => said.hasRoom)
    }
    if ((await read($, isHovered)) !== said.isHovered) {
      await update($, isHovered, () => said.isHovered)
    }
    const was = await read($, spot)
    if (was?.start !== said.spot?.start || was?.room !== said.spot?.room) {
      await update($, spot, () => said.spot)
    }

    return {}
  })

  on('ui.fault', async ($, e, next) => {
    hasBesideFailed = true
    await update($, hasRoom, () => false)

    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    // Wrap what the plugins beneath draw, so other bands share the space.
    const below = await next(e)
    if (e.props.hasSurvey || (await read($, isHidden)) || (await isLookPending($, isFollowing))) {
      if (e.surface === 'desktop') {
        petShown = null
      }
      return below
    }
    // The pet that lives beside the box comes up here only to call, over its own place and as
    // it stands there: with no line and no buttons.
    const isVisiting =
      e.surface === 'desktop' && isBesideWanted && (await read($, hasRoom)) && !(await isFighting($))
    if (isVisiting && (await read($, call)) === null) {
      petShown = null

      return below
    }

    const { isWorking } = e.props
    if (e.surface === 'desktop' && !isWorking) {
      await startLookup($).catch(() => {})
    }
    // The fight is drawn from wall time and never written here.
    const now = await nowMs($)
    const current = await read($, fight)
    const monsters = standing(current, now)
    const drawn = monsters.slice(0, MAX_DRAWN)
    const more = monsters.length - drawn.length
    const pet = () => {
      // The hearts first, so they rise on the press rather than after the store write.
      nowMs($)
        .then(now => startHearts($, now))
        .catch(() => {})
      void addPet($, isWorking)
    }
    const hide = () => update($, isHidden, () => true)

    const species = await speciesNow($, isRandom, isFollowing)
    const look = await lookOf($, isWorking)
    const art = SPECIES[species]
    const line = battleLine(current, now) ?? (await lineOf($, isWorking))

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
          <Svg source={puff} alt="a puff of spores" width={PET_WIDTH} height={PET_HEIGHT} />
        </Box>
      ) : null
      // The hearts on a pet, in their own Svg over the pet like the puff, so the pet's
      // loop keeps running under them.
      const heartsAt = await petHeartsAt($)
      const hearts =
        heartsAt === null ? null : (
          <Box position="absolute" top={0} left={0}>
            <Svg source={heartsSvg(heartsAt)} alt="hearts" width={PET_WIDTH} height={PET_HEIGHT} />
          </Box>
        )

      // Pet and Hide show only while the pointer is over the band, so at rest the row is
      // the sprite and its line. The keyed row is the hover scope; the controls' Box has
      // no key, since a keyed Box is its own scope and a hidden one is never hovered.
      return (
        <Box flexDirection="column">
          <Box
            key="sidekick-band"
            position="relative"
            flexDirection="row"
            alignItems="center"
            justifyContent={isVisiting && side === 'right' ? 'flex-end' : 'flex-start'}
            gap={1}
          >
            <Box key="sidekick-pet" position="relative">
              {/* A window on a picture twice its height: `bottom` shows the plain pet in the
                  lower half; a hover pins the picture's top, so the hovered one shows. The
                  source stays the same, so the loop keeps its place. */}
              <Box position="relative" overflow="hidden">
                <Box position="absolute" left={0} bottom={0} flexDirection="column" hover={{ top: 0 }}>
                  <Svg
                    source={source}
                    alt={`Sidekick, ${art.name}`}
                    width={PET_WIDTH}
                    height={PET_HEIGHT * 2}
                  />
                </Box>
                <Svg source={PET_WINDOW} alt="" width={PET_WIDTH} height={PET_HEIGHT} />
              </Box>
              {overlay}
              {hearts}
            </Box>
            {drawn.length > 0 ? (
              <Box flexDirection="row" alignItems="flex-end" alignSelf="flex-end" gap={1}>
                {drawn.map(m => {
                  const source = monsterSvg(m, now, monsterArt)
                  const side = MONSTER_SIDE[m.size]

                  return source === null ? null : (
                    <Svg
                      key={`monster-${m.id}`}
                      source={source}
                      alt={monsterAlt(m)}
                      width={side}
                      height={side}
                      isInteractive={monsterArt === 'vector' ? true : undefined}
                    />
                  )
                })}
                {more > 0 ? <Text>{`+${more}`}</Text> : null}
              </Box>
            ) : null}
            {isVisiting ? null : <Text>{line}</Text>}
            {isVisiting ? null : (
              <Box position="absolute" right={0} display="none" hover={{ display: 'flex' }} gap={1}>
                <Button key="pet" label="Pet" plain dimColor onPress={pet}>
                  ♥
                </Button>
                <Button key="hide" label="Hide" plain dimColor onPress={hide}>
                  ×
                </Button>
              </Box>
            )}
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
