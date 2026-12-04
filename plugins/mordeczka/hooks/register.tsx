import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'
import type { Said } from '../types'
import { changesFrom, formatCommands, formatDiff } from './diff'
import type { FileChange } from './diff'
import { cleanReply, isPass, pickCanned } from './lines'
import type { Language } from './lines'
import { isStyleId, pickStyle, promptFor, RANDOM, STYLE_IDS, styleName, systemFor } from './styles'
import type { StyleId } from './styles'

// Not 'recent': the lines stored under it until 0.5.0 all share one pattern and would prime it again.
// One list per language: Polish lines shown to the English call would invite a Polish reply.
const RECENT_KEYS: Record<Language, string> = { pl: 'lines', en: 'lines_en' }
// Few: each recent line he is shown is also an example he copies the shape of.
const RECENT_MAX = 5
const EXCERPT_MAX = 300
const ENABLED_FIELD = 'enabled'
const STYLE_FIELD = 'style'
// How long his line stays above the prompt, unless a newer one replaces it.
const SHOW_MS = 60_000
// Prompts that are not the user's: a background task's notice, a /loop or scheduled wakeup, another
// session, a plugin. A deny-list, so a kind he does not know (the desktop app's, say) counts as the user's.
const SYSTEM_ORIGINS = new Set([
  'task-notification',
  'scheduled-trigger',
  'peer',
  'peer-send-message',
  'projects-relay',
  'coordinator',
  'observer',
  'observer-activity',
  'auto-continuation',
  'plugin',
])
const NOT_THE_USERS_MAX = 20

const said = atom({ plugin: 'mordeczka', key: 'said' } as const, null as Said | null)

// Puts the line in the band and clears it after SHOW_MS, unless a newer line took its place.
async function say($: EngineInterface, text: string) {
  try {
    const at = await $.clock.now()
    await update($, said, () => ({ text, at }))
    $.clock.after(SHOW_MS, () => {
      update($, said, s => (s?.at === at ? null : s)).catch(() => {})
    })
  } catch {
    // No row this time.
  }
}

// The turn's edits and Bash commands, whether the turn had a prompt of its own, the user's last
// prompt, and mordeczka's recent lines. A reload starts them over; `recent` comes back from the store
// at the next session.start.
let edits: FileChange[] = []
let commands: string[] = []
let hasOwnText = false
let excerpt = ''
// Prompts the engine or another session sent, by text, from prompt.submit to their turn.start.
const notTheUsers = new Set<string>()
let recent: string[] = []
let lastCanned: string | undefined

function storedRecent(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string').slice(-RECENT_MAX) : []
}

// Sonnet writes a line in about 50 tokens and a second, unthinking. Haiku without thinking writes flat
// lines; with it (as the CLI runs it) it spends 500-900 tokens thinking first, measured 2026-12-04.
function modelLimits(model: string): { thinking: boolean; maxTokens: number } {
  return /haiku/i.test(model) ? { thinking: true, maxTokens: 4096 } : { thinking: false, maxTokens: 400 }
}

type Roast = {
  changes: FileChange[]
  commands: string[]
  cwd: string
  model: string
  style: unknown
  excerpt: string
  language: Language
}

// On a turn with no changed files he may pass, and a failed call there shows nothing: the canned
// lines are about code. On a turn with changes he always says something.
async function roast($: EngineInterface, { changes, commands, cwd, model, style, excerpt, language }: Roast) {
  const mayPass = changes.length === 0
  let line: string | undefined
  try {
    const id = pickStyle(style)
    const reply = await $.model.complete({
      model,
      system: systemFor(id, language),
      prompt: promptFor(id, {
        excerpt,
        recent,
        commands: formatCommands(commands),
        diff: mayPass ? '' : formatDiff(changes, cwd),
        mayPass,
        language,
      }),
      effort: 'medium',
      ...modelLimits(model),
      timeoutMs: 15_000,
    })
    if (reply.isAnswered && isPass(reply.text, language)) {
      if (mayPass) return
    } else if (reply.isAnswered) {
      line = cleanReply(reply.text, language)
    }
  } catch {
    // A refused request: a canned line below, on a turn with changes.
  }
  if (line !== undefined) {
    await say($, line)
    recent = [...recent, line].slice(-RECENT_MAX)
    try {
      await $.store.set(RECENT_KEYS[language], recent)
    } catch {
      // He still remembers it until the session ends.
    }

    return
  }
  if (mayPass) return
  lastCanned = pickCanned(lastCanned, Math.random, language)
  await say($, lastCanned)
}

// The config row of the switch. Its key is `<plugin>.<field>`; the plugin part can carry the
// marketplace (`mordeczka@claude-mods`), so match the field and the name, as spore-buddy does.
async function configRow($: EngineInterface, field: string) {
  const rows = await $.config.list()

  return rows.find(row => row.key.endsWith(`.${field}`) && row.key.startsWith('mordeczka'))
}

const STYLE_LIST = [...STYLE_IDS, RANDOM].join(', ')

// What /mordeczka answers, in his language. The style ids stay the same in both.
const REPLIES: Record<
  Language,
  { off: string; on: string; usage: string; failed: string; random: string; style: string; styleFailed: string }
> = {
  pl: {
    off: 'Mordeczka spada, elo.',
    on: 'Mordeczka wraca, siema.',
    usage: `Użycie: /mordeczka włącza albo wyłącza mordeczkę; /mordeczka <styl> zmienia styl: ${STYLE_LIST}.`,
    failed: 'Nie dało się przełączyć mordeczki',
    random: 'Styl: losowy, co turę ktoś inny.',
    style: 'Styl',
    styleFailed: 'Nie dało się zmienić stylu',
  },
  en: {
    off: 'Mordeczka is off, laters.',
    on: 'Mordeczka is back, alright.',
    usage: `Usage: /mordeczka switches mordeczka off or on; /mordeczka <style> changes the style: ${STYLE_LIST}.`,
    failed: 'Could not switch mordeczka',
    random: 'Style: losowy, someone different every turn.',
    style: 'Style',
    styleFailed: 'Could not change the style',
  },
}

async function toggle($: EngineInterface, current: boolean, language: Language): Promise<string> {
  const say = REPLIES[language]
  try {
    const row = await configRow($, ENABLED_FIELD)
    const isOn = typeof row?.value === 'boolean' ? row.value : current
    const result = await $.config.set({ key: row?.key ?? `mordeczka.${ENABLED_FIELD}`, value: !isOn })
    if (result.deny) return `${say.failed}: ${result.deny}`

    return isOn ? say.off : say.on
  } catch (error) {
    return `${say.failed}: ${error instanceof Error ? error.message : String(error)}`
  }
}

// Sets the style option; it applies from the next turn, as the reload after a config change runs register again.
async function setStyle($: EngineInterface, value: StyleId | typeof RANDOM, language: Language): Promise<string> {
  const say = REPLIES[language]
  try {
    const row = await configRow($, STYLE_FIELD)
    const result = await $.config.set({ key: row?.key ?? `mordeczka.${STYLE_FIELD}`, value })
    if (result.deny) return `${say.styleFailed}: ${result.deny}`

    return value === RANDOM ? say.random : `${say.style}: ${styleName(value, language)}.`
  } catch (error) {
    return `${say.styleFailed}: ${error instanceof Error ? error.message : String(error)}`
  }
}

export const register: Register = (on, options) => {
  const isEnabled = options[ENABLED_FIELD] !== false
  const model = typeof options.model === 'string' ? options.model : 'sonnet'
  const language: Language = options.language === 'en' ? 'en' : 'pl'
  const style: unknown = options[STYLE_FIELD]

  on('session.start', async ($, e, next) => {
    try {
      recent = storedRecent(await $.store.get(RECENT_KEYS[language]))
    } catch {
      // An unreadable store only means he starts with no memory.
    }
    try {
      await $.command.register({ name: 'mordeczka', description: 'Mordeczka: switch him off or on, or /mordeczka <style> to change his style' })
    } catch {
      // Without the command he still talks; the config menu still switches him.
    }

    return next(e)
  })

  on('prompt.submit', ($, e, next) => {
    try {
      if (SYSTEM_ORIGINS.has(e.origin?.kind)) {
        notTheUsers.add(e.text)
        if (notTheUsers.size > NOT_THE_USERS_MAX) notTheUsers.delete(notTheUsers.values().next().value ?? '')
      }
    } catch {
      // Unknown origin: the prompt counts as the user's.
    }

    return next(e)
  })

  // The excerpt comes from the turn itself, not prompt.submit: a prompt typed while a turn runs
  // fires prompt.submit with that turn, and would pair the next request with this turn's diff.
  on('turn.start', ($, e, next) => {
    if (e.agentId === undefined) {
      edits = []
      commands = []
      // A continuation turn has no text of its own: keep the request it continues.
      // A system prompt is not his material either: no call without changes, and the excerpt stays.
      hasOwnText = e.text.trim() !== '' && !notTheUsers.delete(e.text)
      if (hasOwnText) {
        const chars = Array.from(e.text)
        // The "…" tells him the cut is ours: unmarked, he mocks the prompt for stopping mid-sentence.
        excerpt = chars.length > EXCERPT_MAX ? `${chars.slice(0, EXCERPT_MAX).join('')}…` : e.text
      }
    }

    return next(e)
  })

  on('tool.call', { tool: ['Edit', 'Write', 'Bash'] }, async ($, e, next) => {
    const ran = await next(e)
    try {
      if (e.tool === 'Bash' && typeof e.command === 'string') commands.push(e.command)
      edits.push(...changesFrom(String(e.tool), ran))
    } catch {
      // Never let mordeczka change what a tool returned.
    }

    return ran
  })

  on('turn.complete', async ($, e, next) => {
    const done = await next(e)
    if (e.agentId !== undefined) return done
    const changes = edits
    const ran = commands
    edits = []
    commands = []
    // A continuation with no changes would roast the same prompt twice.
    if (!isEnabled || e.reason !== 'answer' || (changes.length === 0 && !hasOwnText)) return done
    try {
      const cwd = await $.session.cwd()
      // A timer of its own, so the turn's end never waits for him.
      const job: Roast = { changes, commands: ran, cwd, model, style, excerpt, language }
      $.clock.after(0, () => void roast($, job))
    } catch {
      // No line this turn.
    }

    return done
  })

  // A row above the prompt with his line and no name on it, in full text colour (not dim) so it reads
  // over a busy backdrop. The age check covers a line whose clearing timer a reload ended.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const line = await read($, said)
    if (line === null || e.props.hasSurvey || (await $.clock.now()) - line.at >= SHOW_MS) return next(e)
    const { Box, Text } = $.ui.resolve(e)

    return (
      <Box>
        <Text>{line.text}</Text>
      </Box>
    )
  })

  on('command.run', { command: 'mordeczka' }, async ($, e) => {
    const arg = e.args.trim().toLowerCase()
    if (arg === '') return { text: await toggle($, isEnabled, language) }
    if (arg === RANDOM || isStyleId(arg)) return { text: await setStyle($, arg, language) }

    return { text: REPLIES[language].usage }
  })
}
