// What a Bash command says about the tests: whether it ran any, and whether they passed.
// Pure functions, no drawing. An unclear result is no feeling: a pet that cheers at a
// failure is worse than one that misses a pass.

import type { Feeling } from '../../types'

// What may stand before the runner: a variable, a wrapper, a package manager's exec.
const PREFIX =
  /^(?:(?:do|then|else|time|exec|env|command)\s+|\w+=(?:"[^"]*"|'[^']*'|\S*)\s+|g?timeout\s+(?:-\S+\s+)*\S+\s+|(?:npx|bunx|pnpx)\s+(?:-\S+\s+)*|(?:npm|pnpm|yarn|bun)\s+(?:(?:exec|dlx|run|x)\s+)?(?:--\s+)?(?=vitest|jest|mocha|ava|playwright|cypress)|(?:uv|poetry|pipenv|hatch)\s+run\s+(?:\S+\s+)*?(?=python|pytest))/

const RUNNERS = [
  /^(?:\S*\/)?(?:vitest|jest|mocha|ava|pytest|phpunit|rspec|tox|nox|ctest|bats)(?=\s|$)/,
  /^(?:\S*\/)?python[\d.]*\s+(?:-\w\s+)*?-m\s+(?:pytest|unittest)(?=\s|$)/,
  /^(?:npm|pnpm|yarn|bun|deno)\s+(?!(?:install|i|add|remove|why|create)\s)(?:\S+\s+)*?test(?::\S+)?(?=\s|$)/,
  /^node\s+(?:\S+\s+)*?--test(?=\s|$)/,
  /^(?:go|cargo|dotnet|swift|mvn|\.\/mvnw|gradle|\.\/gradlew|make|just|mix|flutter|dart|rake|rails|sbt|bazel|xcodebuild|playwright|cypress)\s+(?:\S+\s+)*?(?:\S*:)?(?:test|nextest)(?=\s|$)/,
  // A Claude Code mod's own tests; the engine's path is often quoted.
  /^(?:"[^"]*"|\S+)\s+plugin\s+test(?=\s|$)/,
]
const RUNS_NOTHING = /\s(?:--help|-h|--version|--list|--listTests|--list-tests|--collect-only|--co)(?=\s|$)/

// The commands of a line, without redirections (their `&` would split it) and `cd`s.
function commandsOf(line: string): string[] {
  return line
    .replace(/\d*>>?\s*(?:&\d|\S+)/g, ' ')
    .split(/\n|&&|\|\|?|[;&()]/)
    .map(part => part.trim())
    .filter(part => part !== '' && !/^(?:cd|set|export)\s/.test(part))
}

function isRunner(command: string): boolean {
  let rest = command
  for (let match = PREFIX.exec(rest); match !== null; match = PREFIX.exec(rest)) {
    rest = rest.slice(match[0].length)
  }

  return RUNNERS.some(runner => runner.test(rest)) && !RUNS_NOTHING.test(rest)
}

export const isTestRun = (line: string): boolean => commandsOf(line).some(isRunner)

const sum = (text: string, count: RegExp): number =>
  [...text.matchAll(count)].reduce((total, match) => total + Number(match[1]), 0)

// A runner's summary line: how many passed and how many failed. Each pattern takes the
// whole start of a line, so a test's own title ("shows 3 failed rows") is not one.
const SUMMARIES: ReadonlyArray<readonly [RegExp, (match: RegExpExecArray) => readonly [number, number]]> = [
  // bun and Claude Code's mod tests; mocha; playwright
  [/^\s*(\d+) (?:pass|passing|passed)(?: \(.*\))?\s*$/, m => [Number(m[1]), 0]],
  [/^\s*(\d+) (?:fail|failing|failed)\s*$/, m => [0, Number(m[1])]],
  // vitest and jest
  [/^\s*Tests:?\s+(\d+ (?:passed|failed|skipped|todo|total).*)$/, m => [sum(m[1] ?? '', /(\d+) passed/g), sum(m[1] ?? '', /(\d+) failed/g)]],
  // pytest
  [
    /^(?:=+ )?(\d+ (?:passed|failed|errors?|skipped|deselected|xfailed|xpassed|warnings?)\b.*) in [\d.]+s/,
    m => [sum(m[1] ?? '', /(\d+) passed/g), sum(m[1] ?? '', /(\d+) (?:failed|errors?)\b/g)],
  ],
  // node --test
  [/^(?:#|ℹ) pass (\d+)$/, m => [Number(m[1]), 0]],
  [/^(?:#|ℹ) fail (\d+)$/, m => [0, Number(m[1])]],
  // cargo
  [/^test result: \w+\. (\d+) passed; (\d+) failed/, m => [Number(m[1]), Number(m[2])]],
  // go
  [/^ok\s+\S+\s+(?:[\d.]+s|\(cached\))/, () => [1, 0]],
  [/^(?:FAIL\s+\S+|--- FAIL: )/, () => [0, 1]],
  // dotnet
  [/^\s*(?:Passed|Failed)!\s+-\s+Failed:\s+(\d+), Passed:\s+(\d+)/, m => [Number(m[2]), Number(m[1])]],
  // unittest and phpunit
  [/^OK(?: \(.*\))?$/, () => [1, 0]],
  [/^FAILED \((?:failures|errors)=/, () => [0, 1]],
  // XCTest, RSpec, Maven
  [/^\s*Executed (\d+) tests?, with (\d+) failures?/, m => [Number(m[1]) - Number(m[2]), Number(m[2])]],
  [/^(\d+) examples?, (\d+) failures?/, m => [Number(m[1]) - Number(m[2]), Number(m[2])]],
  [
    /Tests run: (\d+), Failures: (\d+), Errors: (\d+)/,
    m => [Number(m[1]) - Number(m[2]) - Number(m[3]), Number(m[2]) + Number(m[3])],
  ],
]

function countsIn(text: string): { passed: number; failed: number } {
  const counts = { passed: 0, failed: 0 }
  for (const line of text.replace(/\u001b\[[\d;]*m/g, '').split(/\r?\n/)) {
    for (const [pattern, read] of SUMMARIES) {
      const match = pattern.exec(line)
      if (match) {
        const [passed, failed] = read(match)
        counts.passed += passed
        counts.failed += failed
        break
      }
    }
  }

  return counts
}

type Outcome = { deny?: unknown; result?: unknown; text?: unknown; isError?: unknown }
type BashRecord = {
  stdout?: unknown
  stderr?: unknown
  interrupted?: unknown
  backgroundTaskId?: unknown
  // The engine's own finding: 'tests' when a pipe hid that tests failed. Seen in
  // Claude Code 2.1.358's transcripts; not in its types.
  hiddenRunFailure?: unknown
}

// How the pet takes what a Bash call answered; null when it ran no tests or it is unclear.
export function feelingAfter(command: string, outcome: unknown): Feeling | null {
  const out = outcome as Outcome | null
  if (!out || out.deny !== undefined || !isTestRun(command)) {
    return null
  }
  const record: BashRecord = typeof out.result === 'object' && out.result !== null ? out.result : {}
  if (record.interrupted || record.backgroundTaskId) {
    return null
  }
  const text =
    out.isError || typeof record.stdout !== 'string'
      ? String(out.text ?? out.result ?? '')
      : `${record.stdout}\n${record.stderr ?? ''}`
  const { passed, failed } = countsIn(text)
  if (failed > 0 || record.hiddenRunFailure === 'tests') {
    return 'sad'
  }
  if (!out.isError) {
    return passed > 0 ? 'cheer' : null
  }
  // The command failed and no summary says why. It is the tests only when nothing else ran;
  // 126 and up are a missing program or a signal.
  const code = Number(/^(?:Error: )?Exit code (\d+)/.exec(text)?.[1] ?? 0)

  return commandsOf(command).length === 1 && code > 0 && code < 126 ? 'sad' : null
}
