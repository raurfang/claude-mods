import { expect, test } from 'claude-code/testing'
import {
  BACKDROPS,
  BACKDROPS_EN,
  buildPrompt,
  CANNED,
  CANNED_EN,
  cleanReply,
  FORMS,
  FORMS_EN,
  isPass,
  LINE_MAX,
  pickCanned,
  pickTarget,
  SYSTEM,
  SYSTEM_EN,
  mordeczkaSystem,
} from '../hooks/lines'

// A repeatable random: a small linear congruential generator.
function seeded(seed: number) {
  let s = seed

  return () => {
    s = (s * 1103515245 + 12345) % 2147483648

    return s / 2147483648
  }
}

test('cleanReply keeps the first line, without quotes', () => {
  expect(cleanReply('\n  „No i po co?”  \nsecond')).toBe('No i po co?')
  expect(cleanReply('"Ziomek z drugiej klatki by to zrobił na telefonie."')).toBe('Ziomek z drugiej klatki by to zrobił na telefonie.')
})

// Seen in the band until 0.5.0: lines cut mid-word at 200 characters.
test('a long line ends at its last full sentence that fits, never mid-word', () => {
  const first = 'Napisałeś ADR o podpisach w jednym zdaniu i liczysz na brawa od całego zespołu.'
  const reply = `${first} A potem jeszcze dopisałeś okno na dwadzieścia cztery godziny, którego nikt nie przeczyta do końca roku.`
  expect(cleanReply(reply)).toBe(first)
  expect(cleanReply('Wersja 0.4 działa. ' + 'x'.repeat(10))).toBe('Wersja 0.4 działa. ' + 'x'.repeat(10))
})

test('a long line with no sentence end that fits ends at a whole word, with an ellipsis', () => {
  const line = cleanReply(Array.from({ length: 40 }, () => 'słowo').join(' ')) ?? ''
  expect(Array.from(line).length).toBeLessThanOrEqual(LINE_MAX)
  expect(line.endsWith('słowo…')).toBe(true)
  expect(cleanReply('ż'.repeat(300))).toBe(`${'ż'.repeat(LINE_MAX - 1)}…`)
})

// Seen in the harness: „Zerknij" lost its opening quote, quoted speech at the end lost its closing one.
test('a quote at one end only stays: a quoted opening word, quoted speech at the end', () => {
  expect(cleanReply('„Zerknij” – jedno słowo, zero kontekstu.')).toBe('„Zerknij” – jedno słowo, zero kontekstu.')
  expect(cleanReply('Mama na grupie: „Synek znów nie czaji JWT.”')).toBe('Mama na grupie: „Synek znów nie czaji JWT.”')
  expect(cleanReply('"Yes, send it" i tyle twojej strategii, prezesie."')).toBe('"Yes, send it" i tyle twojej strategii, prezesie."')
})

test('cleanReply keeps a line that opens in lower case as it is', () => {
  expect(cleanReply('git push o piątej, kozak.')).toBe('git push o piątej, kozak.')
})

test('cleanReply drops a "Ziomek, " opener and starts the rest with a capital', () => {
  expect(cleanReply('Ziomek, trzy pytajniki i zero błędu.')).toBe('Trzy pytajniki i zero błędu.')
  expect(cleanReply('Mordo, trzy pytajniki i zero błędu.')).toBe('Mordo, trzy pytajniki i zero błędu.')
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
  expect(full).toContain('Nie powtarzaj')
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

test('the system prompt asks for the literal reading, short lines and no narration', () => {
  expect(SYSTEM).toContain('dosłownie')
  expect(SYSTEM).toContain('90 znaków')
  expect(SYSTEM).toContain('ziomek kazał X')
  expect(SYSTEM).toContain('nasze cięcie')
})

test('with no work the target is his prompt, with no prompt it is the work, with both it varies', () => {
  expect(pickTarget(true, false, () => 0.9)).toBe('prompt')
  expect(pickTarget(false, true, () => 0.1)).toBe('work')
  expect(pickTarget(true, true, () => 0.1)).toBe('prompt')
  expect(pickTarget(true, true, () => 0.6)).toBe('work')
  expect(pickTarget(true, true, () => 0.9)).toBe('gap')
})

test('buildPrompt gives every call a target and a form, and some a voice and a backdrop', () => {
  const random = seeded(7)
  const prompts = Array.from({ length: 200 }, () =>
    buildPrompt({ excerpt: 'zerknij', recent: [], commands: 'gh pr view 1', diff: '', mayPass: true }, random),
  )
  for (const p of prompts) {
    expect(p).toMatch(/<zadanie>\nCel: /)
    expect(FORMS.some(f => p.includes(f))).toBe(true)
  }
  const voiced = prompts.filter(p => p.includes('Głos:')).length
  const backdrops = prompts.filter(p => p.includes('Tło porównania:')).length
  expect(voiced).toBeGreaterThan(40)
  expect(voiced).toBeLessThan(120)
  expect(backdrops).toBeGreaterThan(60)
  expect(backdrops).toBeLessThan(140)
  expect(BACKDROPS.filter(b => prompts.some(p => p.includes(b))).length).toBe(BACKDROPS.length)
})

test('the zadanie never names a tag, so a missing tag stays missing', () => {
  const random = seeded(3)
  for (let i = 0; i < 100; i++) {
    const p = buildPrompt({ excerpt: 'x', recent: [], commands: 'ls', diff: '', mayPass: true }, random)
    expect(p).not.toContain('<zmiany>')
  }
})

test('a turn with no prompt of its own sends no empty prośba tag', () => {
  expect(buildPrompt({ excerpt: '', recent: [], commands: '', diff: '+x', mayPass: false })).not.toContain('<prośba>')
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

// English: the same character with his own text, and the cleanup turned the other way round.

test('mordeczkaSystem gives the Polish prompt by default and the English one for en', () => {
  expect(mordeczkaSystem()).toBe(SYSTEM)
  expect(mordeczkaSystem('pl')).toBe(SYSTEM)
  expect(mordeczkaSystem('en')).toBe(SYSTEM_EN)
  expect(SYSTEM_EN.startsWith('You are mordeczka.')).toBe(true)
  for (const tag of ['<prompt>', '<recent>', '<commands>', '<changes>', '<task>']) expect(SYSTEM_EN).toContain(tag)
  expect(SYSTEM_EN).toContain('90 characters')
  expect(SYSTEM_EN).toContain('our cut')
})

test('an en prompt uses English tags and directives, with no Polish ones', () => {
  const random = seeded(11)
  const prompts = Array.from({ length: 200 }, () =>
    buildPrompt({ excerpt: 'zerknij', recent: ['One', 'Two'], commands: 'gh pr view 1', diff: '+x', mayPass: false, language: 'en' }, random),
  )
  for (const p of prompts) {
    expect(p).toMatch(/^<prompt>\nzerknij\n<\/prompt>/)
    expect(p).toContain("<recent>\nYour recent lines. Don't repeat")
    expect(p).toContain('<commands>\ngh pr view 1\n</commands>')
    expect(p).toContain('<changes>\n+x\n</changes>')
    expect(p).toMatch(/<task>\nTarget: /)
    expect(FORMS_EN.some(f => p.includes(f))).toBe(true)
    expect(p).toContain('no analysis')
    expect(p).not.toMatch(/prośba|ostatnie|komendy|zmiany|zadanie|Cel:|Forma:|Głos:|Tło/)
  }
  const voiced = prompts.filter(p => p.includes('Voice:')).length
  const backdrops = prompts.filter(p => p.includes('Backdrop for the comparison:')).length
  expect(voiced).toBeGreaterThan(40)
  expect(voiced).toBeLessThan(120)
  expect(backdrops).toBeGreaterThan(60)
  expect(backdrops).toBeLessThan(140)
  expect(BACKDROPS_EN.filter(b => prompts.some(p => p.includes(b))).length).toBe(BACKDROPS_EN.length)
})

test('an en prompt offers PASS only when he may pass', () => {
  const may = buildPrompt({ excerpt: 'thanks', recent: [], commands: '', diff: '', mayPass: true, language: 'en' })
  expect(may).toContain('answer only: PASS')
  const mayNot = buildPrompt({ excerpt: 'thanks', recent: [], commands: '', diff: '+x', mayPass: false, language: 'en' })
  expect(mayNot).not.toContain('PASS')
})

test('the English tables are as full as the Polish ones', () => {
  expect(FORMS_EN.length).toBe(FORMS.length)
  expect(BACKDROPS_EN.length).toBe(BACKDROPS.length)
  expect(CANNED_EN.length).toBe(30)
  expect(new Set(CANNED_EN).size).toBe(30)
  for (const line of CANNED_EN) {
    expect(line.length).toBeLessThanOrEqual(200)
    expect(line).not.toMatch(/[ąćęłńóśźż]/i)
  }
})

test('pickCanned in en picks English lines and never repeats the previous one', () => {
  const random = seeded(5)
  let last: string | undefined
  for (let i = 0; i < 100; i++) {
    const line = pickCanned(last, random, 'en')
    expect(CANNED_EN).toContain(line)
    expect(line).not.toBe(last)
    last = line
  }
})

test('en keeps English lines, including ones that quote or name a Polish prompt', () => {
  for (const line of [
    'Corner shop won\'t take that back either, bruv.',
    'One word, "zerknij", and 93% of christening guests thought you\'d sneezed on the baby.',
    'You typed \'zrób to\' and walked off like a landlord.',
    'You typed zerknij and walked off like a landlord.',
    'Forty-seven characters of Polish and not one proszę, pure gaffer.',
    'Ten tabs, ten excuses, ta very much.',
    'Ten greps, warm ale, legend.',
    'Co-signed by nobody, pan-fried by everyone.',
    'Pushed to main without CI, then blamed CI.',
    'Dodaj walidację emaila, bruv? Not even a proszę.',
  ]) {
    expect(cleanReply(line, 'en')).toBe(line)
  }
})

test('en refuses Polish lines, with or without Polish letters', () => {
  expect(cleanReply('Napisałeś zerknij i poszedłeś.', 'en')).toBeUndefined()
  expect(cleanReply('No i po co ci to, mordo?', 'en')).toBeUndefined()
  expect(cleanReply('Sześć grepów i zero wniosków. Sherlock z Pragi, kozak.', 'en')).toBeUndefined()
  expect(cleanReply('Kolego, pisz pelnymi zdaniami albo idz spac.', 'en')).toBeUndefined()
  expect(cleanReply('No i po co ten pośpiech, mordo?', 'en')).toBeUndefined()
  expect(cleanReply('Po co to komu, ziomek?', 'en')).toBeUndefined()
  expect(cleanReply('Napisałeś zerknij i poszedłeś.\nTwo letters and you\'re knackered already.', 'en')).toBe(
    "Two letters and you're knackered already.",
  )
})

test('en refuses English refusals but keeps a line that opens with a bare Sorry', () => {
  for (const reply of ["I can't help with that.", "I'm sorry, but no.", 'Sorry, I cannot write that.', 'Sorry, but I won\'t.', 'As an AI, I prefer not to.']) {
    expect(cleanReply(reply, 'en')).toBeUndefined()
  }
  for (const line of [
    'Sorry, did you just force-push on a Friday?',
    "I can't believe you force-pushed on a Friday.",
    "I won't lie, that's the worst TODO since 2019.",
    "I'm sorry for your loss, the loss being your weekend.",
    'Sorry, but that commit message is a war crime.',
    "I can't help noticing you typed ok and left.",
    "I can't make this up: forty lines for a button.",
  ]) {
    expect(cleanReply(line, 'en')).toBe(line)
  }
  for (const reply of [
    'I am unable to assist with that request.',
    "I won't write that.",
    "I can't help with that.",
    "I'm not comfortable writing that one.",
    "I don't feel comfortable mocking someone.",
    "I'd rather not mock that.",
    "I'm not going to write that.",
  ]) {
    expect(cleanReply(reply, 'en')).toBeUndefined()
  }
})

test('en drops a "Mate, " opener, skips analysis that names a tag and a preamble', () => {
  expect(cleanReply('Mate, two letters and you\'re knackered already.', 'en')).toBe("Two letters and you're knackered already.")
  expect(cleanReply('Bruv, two letters and you\'re knackered.', 'en')).toBe("Bruv, two letters and you're knackered.")
  const analysis = 'The <prompt> is just "ok" and <commands> shows git push --force, so the mate gave one word.'
  expect(cleanReply(analysis, 'en')).toBeUndefined()
  expect(cleanReply(`${analysis}\n\nForced it. No means nothing to you.`, 'en')).toBe('Forced it. No means nothing to you.')
  expect(cleanReply("Here's the line:\nForced it on a Friday, legend.", 'en')).toBe('Forced it on a Friday, legend.')
})

test('en reads PASS and PAS as a pass, never as a line', () => {
  for (const reply of ['PASS', 'pass.', '"PASS"', '**PASS**', 'PAS']) {
    expect(isPass(reply, 'en')).toBe(true)
    expect(cleanReply(reply, 'en')).toBeUndefined()
  }
  expect(isPass('Pass the salt, you animal.', 'en')).toBe(false)
})

// Seen sampling Haiku on 2026-12-04: an English line wrapped in quotes kept them, its "that's" counted as a quote.
test('a line wrapped in quotes loses them even with apostrophes inside', () => {
  expect(cleanReply('"Blue button, is it? That\'s the shade the corner shop painted its shutters."', 'en')).toBe(
    "Blue button, is it? That's the shade the corner shop painted its shutters.",
  )
  expect(cleanReply('"Yes, send it" and that\'s your strategy, chief."', 'en')).toBe('"Yes, send it" and that\'s your strategy, chief."')
})

// Found in review on 2026-12-04: English analysis that names no tag got through, and a bold label stayed.
test('en skips analysis that opens like analysis, and a label before the line', () => {
  for (const analysis of ['The user just typed "ok", so mock the brevity.', 'The prompt is one word.', 'Target: the prompt. Form: deadpan.']) {
    expect(cleanReply(analysis, 'en')).toBeUndefined()
    expect(cleanReply(`${analysis}\nTwo letters and you're knackered.`, 'en')).toBe("Two letters and you're knackered.")
  }
  expect(cleanReply("**Line:** Two letters and you're knackered.", 'en')).toBe("Two letters and you're knackered.")
  expect(cleanReply('Line: Forced it on a Friday.', 'en')).toBe('Forced it on a Friday.')
  expect(cleanReply('**Tekst:** No i po co ten pośpiech?')).toBe('No i po co ten pośpiech?')
})

test('the English directives speak of the user as them, never as your mate', () => {
  const random = seeded(13)
  for (let i = 0; i < 200; i++) {
    expect(buildPrompt({ excerpt: 'x', recent: [], commands: 'ls', diff: '+x', mayPass: false, language: 'en' }, random)).not.toMatch(/your mate/i)
  }
  expect(SYSTEM_EN).not.toContain('HMRC would')
})

test('no stock motif is in more than two English canned lines', () => {
  for (const motif of [/friday/i, /somewhere/i, /lovely/i, /mum|nan/i, /^mate/i, /backup/i]) {
    expect(CANNED_EN.filter(line => motif.test(line)).length).toBeLessThanOrEqual(2)
  }
})
