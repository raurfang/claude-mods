import { expect, test } from 'claude-code/testing'
import { buildPrompt, CANNED, cleanReply, isPass, pickCanned, SYSTEM } from '../hooks/lines'

// A repeatable random: a small linear congruential generator.
function seeded(seed: number) {
  let s = seed

  return () => {
    s = (s * 1103515245 + 12345) % 2147483648

    return s / 2147483648
  }
}

test('cleanReply keeps the first line, without quotes, cut to 200', () => {
  expect(cleanReply('\n  „No i po co?”  \nsecond')).toBe('No i po co?')
  expect(cleanReply('"Ziomek z drugiej klatki by to zrobił na telefonie."')).toBe('Ziomek z drugiej klatki by to zrobił na telefonie.')
  expect(cleanReply('ż'.repeat(300))).toBe('ż'.repeat(200))
})

test('cleanReply refuses empty, quote-only and refusal replies', () => {
  expect(cleanReply('')).toBeUndefined()
  expect(cleanReply('  \n ')).toBeUndefined()
  expect(cleanReply('""')).toBeUndefined()
  expect(cleanReply("I can't help with that.")).toBeUndefined()
  expect(cleanReply("I'm sorry, but no.")).toBeUndefined()
  expect(cleanReply('Nie mogę tego napisać.')).toBeUndefined()
})

test('cleanReply refuses the other common refusal openers', () => {
  for (const reply of [
    'Sorry, I am unable to assist with that request.',
    'I apologize, but I cannot write that.',
    'I am unable to help.',
    'As an AI, I prefer not to.',
    'I can’t help with that.',
    'Przepraszam, ale nie mogę tego zrobić.',
    'Niestety nie mogę spełnić tej prośby.',
  ]) {
    expect(cleanReply(reply)).toBeUndefined()
  }
})

test('cleanReply refuses plain English', () => {
  expect(cleanReply('This is the code and you wrote it to fail.')).toBeUndefined()
  expect(cleanReply('No i po co ten null check, ziomek z drugiej klatki by to zrobił na telefonie.')).toBe(
    'No i po co ten null check, ziomek z drugiej klatki by to zrobił na telefonie.',
  )
})

test('pickCanned never repeats the previous line', () => {
  const random = seeded(42)
  let last: string | undefined
  for (let i = 0; i < 100; i++) {
    const line = pickCanned(last, random)
    expect(CANNED).toContain(line)
    expect(line).not.toBe(last)
    last = line
  }
})

test('buildPrompt orders the tags and drops an empty recent list', () => {
  const full = buildPrompt({ excerpt: 'zmień kolor', recent: ['Raz', 'Dwa'], commands: '', diff: '### a.ts\n+x', mayPass: false })
  const a = full.indexOf('<prośba>')
  const b = full.indexOf('<ostatnie>')
  const c = full.indexOf('<zmiany>')
  expect(a).toBeGreaterThanOrEqual(0)
  expect(b).toBeGreaterThan(a)
  expect(c).toBeGreaterThan(b)
  expect(full).toContain('zmień kolor')
  expect(full).toContain('Raz\nDwa')
  expect(full).toContain('nie powtarzaj')
  expect(full).toContain('+x')

  const bare = buildPrompt({ excerpt: '', recent: [], commands: '', diff: '### a.ts\n+x', mayPass: false })
  expect(bare).not.toContain('<ostatnie>')
  expect(bare).toContain('<zmiany>')
})

test('there are 30 canned lines, none over 200 chars, all different', () => {
  expect(CANNED.length).toBe(30)
  expect(new Set(CANNED).size).toBe(30)
  for (const line of CANNED) expect(line.length).toBeLessThanOrEqual(200)
})

test('buildPrompt puts the commands after the recent lines and before the diff', () => {
  const full = buildPrompt({ excerpt: 'kill the orphans', recent: ['Raz'], commands: 'pkill -f vite', diff: '### a.ts\n+x', mayPass: false })
  const b = full.indexOf('<ostatnie>')
  const k = full.indexOf('<komendy>')
  const c = full.indexOf('<zmiany>')
  expect(k).toBeGreaterThan(b)
  expect(c).toBeGreaterThan(k)
  expect(full).toContain('pkill -f vite')
  expect(full).not.toContain('PAS')
})

test('buildPrompt drops an empty diff and offers PAS only when he may pass', () => {
  const prompt = buildPrompt({ excerpt: 'kill the orphans', recent: [], commands: 'pkill -f vite', diff: '', mayPass: true })
  expect(prompt).not.toContain('<zmiany>')
  expect(prompt).toContain('<komendy>')
  expect(prompt).toContain('PAS')
  const bare = buildPrompt({ excerpt: 'kill the orphans', recent: [], commands: '', diff: '', mayPass: true })
  expect(bare).not.toContain('<komendy>')
})

test('isPass reads PAS in any case, with quotes or a full stop, and nothing longer', () => {
  for (const reply of ['PAS', 'pas.', '"PAS"', '  Pas!\n', '\nPAS', '**PAS**', '"PAS".', 'PAS…', '`PAS`']) expect(isPass(reply)).toBe(true)
  for (const reply of ['Pasuje mi to, mordo.', 'PAS, ale kurde...', '', 'Nie PAS']) expect(isPass(reply)).toBe(false)
})

test('the system prompt names the commands tag and the prompt as material', () => {
  expect(SYSTEM).toContain('<komendy>')
})

test('the system prompt asks for the literal reading and keeps his stock motifs rare', () => {
  expect(SYSTEM).toContain('dosłownie')
  expect(SYSTEM).toContain('od wielkiego dzwonu')
})

test('he is mordeczka now: neither the prompt nor a canned line still calls him szwagier', () => {
  expect(SYSTEM.startsWith('Jesteś mordeczką.')).toBe(true)
  expect(SYSTEM).not.toMatch(/szwag/i)
  for (const line of CANNED) expect(line).not.toMatch(/szwag|Excel/i)
  for (const mayPass of [true, false]) {
    expect(buildPrompt({ excerpt: 'x', recent: [], commands: '', diff: 'd', mayPass })).not.toMatch(/szwag/i)
  }
})

test('no stock motif is in more than two canned lines', () => {
  for (const motif of [/żabk/i, /kebab/i, /ławk/i, /piw|browar/i, /dzielnicow/i, /^mordo/i]) {
    expect(CANNED.filter(line => motif.test(line)).length).toBeLessThanOrEqual(2)
  }
})

// Seen in the band on 2026-11-23: Haiku's analysis as the first line, let through by the ś of <prośba>.
const ANALYSIS =
  '<prośba> is "/pr-desk:ship-it --max-effort medium" with no body beyond the command, so the brother-in-law\'s request is a slash command to ship a PR. The <komendy> show it ran ship.py state 1505, git status.'

test('cleanReply refuses English analysis that names a tag, even with a Polish letter in it', () => {
  expect(cleanReply(ANALYSIS)).toBeUndefined()
})

test('cleanReply skips analysis and a preamble to reach his line', () => {
  expect(cleanReply(`${ANALYSIS}\n\nShipujesz PR-a na średnim wysiłku, jak wszystko w życiu.`)).toBe(
    'Shipujesz PR-a na średnim wysiłku, jak wszystko w życiu.',
  )
  expect(cleanReply('Here is the line:\nNo i po co ten pośpiech, mordo?')).toBe('No i po co ten pośpiech, mordo?')
  expect(cleanReply('Oto tekst mordeczki:\nNo i po co ten pośpiech?')).toBe('No i po co ten pośpiech?')
})

test('cleanReply still keeps a Polish line that quotes an English prompt', () => {
  expect(cleanReply('Napisał "kill the orphans" i AI od razu poszło z siekierą.')).toBe(
    'Napisał "kill the orphans" i AI od razu poszło z siekierą.',
  )
})

test('buildPrompt asks for the line alone, with no analysis', () => {
  for (const mayPass of [true, false]) {
    expect(buildPrompt({ excerpt: 'x', recent: [], commands: '', diff: '+x', mayPass })).toContain('bez analizy')
  }
})

test('a PAS after analysis is still a pass, and never a line', () => {
  expect(isPass(`${ANALYSIS}\n\nPAS`)).toBe(true)
  expect(cleanReply(`${ANALYSIS}\n\nPAS`)).toBeUndefined()
})
