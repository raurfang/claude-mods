import { expect, test } from 'claude-code/testing'
import { SYSTEM, SYSTEM_EN } from '../hooks/lines'
import { isStyleId, pickStyle, promptFor, RANDOM, STYLE_IDS, styleName, systemFor } from '../hooks/styles'

function seeded(seed: number) {
  let s = seed

  return () => {
    s = (s * 1103515245 + 12345) % 2147483648

    return s / 2147483648
  }
}

const TURN = { excerpt: 'zerknij', recent: [], commands: 'gh pr view 1', diff: '', mayPass: true }

test('there are nine styles, mordeczka first, and losowy is not one of them', () => {
  expect(STYLE_IDS.length).toBe(9)
  expect(STYLE_IDS[0]).toBe('mordeczka')
  expect(isStyleId(RANDOM)).toBe(false)
  for (const id of STYLE_IDS) expect(isStyleId(id)).toBe(true)
})

test('pickStyle keeps a known style, falls back to mordeczka, and losowy reaches every style', () => {
  expect(pickStyle('babcia')).toBe('babcia')
  expect(pickStyle('nieznany')).toBe('mordeczka')
  expect(pickStyle(undefined)).toBe('mordeczka')
  const random = seeded(11)
  const seen = new Set(Array.from({ length: 300 }, () => pickStyle(RANDOM, random)))
  expect(seen.size).toBe(STYLE_IDS.length)
})

test('mordeczka keeps his own system prompt and prompt shape', () => {
  expect(systemFor('mordeczka')).toBe(SYSTEM)
  expect(promptFor('mordeczka', TURN, seeded(1))).not.toContain('Rola:')
})

test('every other style has its own persona, the shared rules, a form and a cue in each call', () => {
  for (const id of STYLE_IDS.filter(id => id !== 'mordeczka')) {
    const system = systemFor(id)
    expect(system).not.toBe(SYSTEM)
    expect(system).toContain('90 znaków')
    expect(system).toContain('<komendy>')
    expect(system).toContain('nasze cięcie')
    const random = seeded(5)
    for (let i = 0; i < 20; i++) {
      const prompt = promptFor(id, TURN, random)
      expect(prompt).toMatch(/<zadanie>\nCel: [^\n]+\nForma: [^\n]+\nRola: [^\n]+\n<\/zadanie>/)
      expect(prompt).toContain('<prośba>\nzerknij\n</prośba>')
      expect(prompt).toContain('PAS')
      expect(prompt).not.toContain('<zmiany>')
    }
    expect(styleName(id).length).toBeGreaterThan(0)
  }
})

test('a style swears only where its cue allows it: babcia, the clerk and the priest never do', () => {
  for (const id of ['babcia', 'urzedniczka', 'proboszcz'] as const) {
    expect(promptFor(id, TURN, seeded(2))).toMatch(/[Nn]ie klnie|Nigdy nie klnie/)
  }
})

// English: each style is an English character of its own, with the same swearing rule.
const TURN_EN = { ...TURN, language: 'en' as const }

test('in en mordeczka keeps his English prompt and every other style gets an English one', () => {
  expect(systemFor('mordeczka', 'en')).toBe(SYSTEM_EN)
  for (const id of STYLE_IDS.filter(id => id !== 'mordeczka')) {
    const system = systemFor(id, 'en')
    expect(system.startsWith('You are ')).toBe(true)
    expect(system).toContain('90 characters')
    expect(system).toContain('<commands>')
    expect(system).toContain('our cut')
    expect(system).not.toMatch(/[ąćęłńóśźż]/i)
    expect(system).not.toBe(systemFor(id))
    expect(styleName(id, 'en')).not.toBe(styleName(id))
    const random = seeded(5)
    for (let i = 0; i < 20; i++) {
      const prompt = promptFor(id, TURN_EN, random)
      expect(prompt).toMatch(/<task>\nTarget: [^\n]+\nForm: [^\n]+\nRole: [^\n]+\n<\/task>/)
      expect(prompt).toContain('<prompt>\nzerknij\n</prompt>')
      expect(prompt).toContain('answer only: PASS')
      expect(prompt).not.toMatch(/prośba|zadanie|Cel:|Forma:|Rola:/)
    }
  }
})

test('in en the same styles swear as in Polish: the nan, the clerk, the vicar, the coach and the narrator never do', () => {
  for (const id of ['babcia', 'urzedniczka', 'proboszcz', 'coach', 'narrator'] as const) {
    expect(promptFor(id, TURN_EN, seeded(2))).toMatch(/[Nn]ever swears/)
  }
  expect(promptFor('wujek', TURN_EN, seeded(2))).toContain('No swearing in this line')
  expect(promptFor('fatalista', TURN_EN, seeded(2))).toContain('No exclamation marks')
})

test('every English style has five forms and two examples, like the Polish one', () => {
  for (const id of STYLE_IDS.filter(id => id !== 'mordeczka')) {
    const forms = new Set(Array.from({ length: 200 }, (_, i) => promptFor(id, TURN_EN, seeded(i + 1)).match(/\nForm: [^\n]+/)?.[0]))
    expect(forms.size).toBe(5)
    const examples = systemFor(id, 'en').split("only their length, edge and voice):\n")[1]?.split('\n') ?? []
    expect(examples.length).toBe(2)
  }
})
