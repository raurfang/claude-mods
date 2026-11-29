import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'
import type { Said } from '../types'
import { changesFrom, formatCommands, formatDiff } from './diff'
import type { FileChange } from './diff'
import { buildPrompt, cleanReply, isPass, pickCanned, SYSTEM } from './lines'

const RECENT_KEY = 'recent'
const RECENT_MAX = 20
const EXCERPT_MAX = 300
const ENABLED_FIELD = 'enabled'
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

type Roast = { changes: FileChange[]; commands: string[]; cwd: string; model: string; excerpt: string }

// On a turn with no changed files he may pass, and a failed call there shows nothing: the canned
// lines are about code. On a turn with changes he always says something.
async function roast($: EngineInterface, { changes, commands, cwd, model, excerpt }: Roast) {
  const mayPass = changes.length === 0
  let line: string | undefined
  try {
    const reply = await $.model.complete({
      model,
      system: SYSTEM,
      prompt: buildPrompt({
        excerpt,
        recent,
        commands: formatCommands(commands),
        diff: mayPass ? '' : formatDiff(changes, cwd),
        mayPass,
      }),
      effort: 'low',
      maxTokens: 400,
      timeoutMs: 8000,
    })
    if (reply.isAnswered && isPass(reply.text)) {
      if (mayPass) return
    } else if (reply.isAnswered) {
      line = cleanReply(reply.text)
    }
  } catch {
    // A refused request: a canned line below, on a turn with changes.
  }
  if (line !== undefined) {
    await say($, line)
    recent = [...recent, line].slice(-RECENT_MAX)
    try {
      await $.store.set(RECENT_KEY, recent)
    } catch {
      // He still remembers it until the session ends.
    }

    return
  }
  if (mayPass) return
  lastCanned = pickCanned(lastCanned)
  await say($, lastCanned)
}

// The config row of the switch. Its key is `<plugin>.<field>`; the plugin part can carry the
// marketplace (`mordeczka@claude-mods`), so match the field and the name, as spore-buddy does.
async function enabledRow($: EngineInterface) {
  const rows = await $.config.list()

  return rows.find(row => row.key.endsWith(`.${ENABLED_FIELD}`) && row.key.startsWith('mordeczka'))
}

async function toggle($: EngineInterface, current: boolean): Promise<string> {
  try {
    const row = await enabledRow($)
    const isOn = typeof row?.value === 'boolean' ? row.value : current
    const result = await $.config.set({ key: row?.key ?? `mordeczka.${ENABLED_FIELD}`, value: !isOn })
    if (result.deny) return `Nie dało się przełączyć mordeczki: ${result.deny}`

    return isOn ? 'Mordeczka spada, elo.' : 'Mordeczka wraca, siema.'
  } catch (error) {
    return `Nie dało się przełączyć mordeczki: ${error instanceof Error ? error.message : String(error)}`
  }
}

export const register: Register = (on, options) => {
  const isEnabled = options[ENABLED_FIELD] !== false
  const model = typeof options.model === 'string' ? options.model : 'haiku'

  on('session.start', async ($, e, next) => {
    try {
      recent = storedRecent(await $.store.get(RECENT_KEY))
    } catch {
      // An unreadable store only means he starts with no memory.
    }
    try {
      await $.command.register({ name: 'mordeczka', description: 'Mordeczka: switch him off or on' })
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
      if (hasOwnText) excerpt = Array.from(e.text).slice(0, EXCERPT_MAX).join('')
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
      const job: Roast = { changes, commands: ran, cwd, model, excerpt }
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
    if (e.args.trim() !== '') return { text: 'Użycie: /mordeczka włącza albo wyłącza mordeczkę.' }

    return { text: await toggle($, isEnabled) }
  })
}
