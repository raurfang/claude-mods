// A look's picture for the browse pane: a small window with the look's scene on its page colour, a
// message drawn as the look draws yours, a reply sketched as bars, and the role colours as dots.
// One Svg, drawn as an image. Light and dark follow the app through prefers-color-scheme, the way
// the scenes do, so the scene and what is sketched over it always agree.

import type { ThemeMessageRule } from 'claude-code'

import type { LoadedLook } from './load'

export const CARD = { width: 640, height: 400 }

// The most characters the engine takes in one Svg.
export const SVG_LIMIT = 131_072

const MODES = ['light', 'dark'] as const

type Mode = (typeof MODES)[number]

const HEX = /^#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/

// Drawn where a palette leaves a colour out.
const PLAIN: Record<Mode, { page: string; text: string }> = {
  light: { page: '#ffffff', text: '#1a1a1a' },
  dark: { page: '#1a1a1a', text: '#f2f2f2' },
}

const ROLES = ['accent', 'success', 'warning', 'danger', 'pro'] as const

// The colours the card declares as custom properties, by the name a message style may use.
type Colors = Record<string, string>

type UserMessage = ThemeMessageRule

function field(value: unknown, ...path: string[]): unknown {
  return path.reduce<unknown>((at, key) => (typeof at === 'object' && at !== null ? (at as Record<string, unknown>)[key] : undefined), value)
}

// The first of `values` that is a colour. A library look's palette is text from elsewhere, so
// nothing else gets into the markup.
function firstHex(...values: unknown[]): string | undefined {
  return values.find((value): value is string => typeof value === 'string' && HEX.test(value))
}

function colorsOf(look: LoadedLook, mode: Mode): Colors {
  const anchor = (name: string) => field(look.palette, mode, 'gray', 'anchors', name)
  const page = firstHex(anchor('surface-0')) ?? PLAIN[mode].page
  const text = firstHex(anchor('text-primary')) ?? PLAIN[mode].text
  const panel = firstHex(anchor('surface-1')) ?? page
  const raised = firstHex(anchor('surface-2')) ?? panel
  const secondary = firstHex(anchor('text-secondary')) ?? text
  const muted = firstHex(anchor('text-muted')) ?? secondary
  const message = (name: string) => firstHex(field(look.theme.colors, 'inputs', mode, name))
  const colors: Colors = {
    'surface-0': page,
    'surface-1': panel,
    'surface-2': raised,
    'text-primary': text,
    'text-secondary': secondary,
    'text-muted': muted,
    'bg-user-message': message('bg-user-message') ?? raised,
    'text-user-message': message('text-user-message') ?? text,
  }

  for (const role of ROLES) {
    const of = (roles: unknown) => [field(roles, role), field(roles, role, 'seed')]

    colors[role] = firstHex(...of(field(look.palette, mode, 'roles')), ...of(field(look.palette, 'roles'))) ?? muted
  }

  return colors
}

function rule(colors: Colors): string {
  return `.lkc{${Object.entries(colors)
    .map(([name, color]) => `--lkc-${name}:${color}`)
    .join(';')}}`
}

// A style's colour as CSS: a hex as it is, a name the card declares, or the quiet text colour.
function paint(color: unknown, declared: Colors): string {
  if (typeof color !== 'string') {
    return 'var(--lkc-text-muted)'
  }

  return HEX.test(color) ? color : `var(--lkc-${Object.hasOwn(declared, color) ? color : 'text-muted'})`
}

const round = (value: number) => Math.round(value * 100) / 100

const bar = (x: number, y: number, width: number, color: string, height = 8) =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${height / 2}" style="fill:var(--lkc-${color})"/>`

type Frame = { x: number; y: number; width: number; height: number }

type Sides = readonly [number, number, number, number]

const sides = (value: number | readonly number[] | undefined, absent: number): Sides => {
  const [a = absent, b = a, c = a, d = b] = typeof value === 'number' ? [value] : (value ?? [])

  return [a, b, c, d]
}

// One axis of a sliced drawing as [from, length, to, drawn length]: the near corner, the middle
// (in whole tiles when it repeats, stretched when not) and the far corner.
function cuts(size: number, near: number, far: number, length: number, isRepeated: boolean): [number, number, number, number][] {
  const middle = size - near - far
  const room = length - near - far
  const count = isRepeated && middle > 0 ? Math.max(1, Math.round(room / middle)) : 1
  const tiles = Array.from({ length: count }, (_, i): [number, number, number, number] => [near, middle, near + (i * room) / count, room / count])

  return [[0, near, 0, near] as [number, number, number, number], ...tiles, [size - far, far, length - far, far] as [number, number, number, number]].filter(
    ([, from, , to]) => from > 0 && to > 0,
  )
}

const LAP = 1.5

// The message's own drawing cut in nine and fitted to `frame`, as the app fits it to your words.
function slicedShape(vector: NonNullable<NonNullable<UserMessage['fill']>['vector']>, frame: Frame, declared: Colors): string {
  const [width, height] = typeof vector.viewBox === 'number' ? [vector.viewBox, vector.viewBox] : vector.viewBox
  const [top, right, bottom, left] = sides(vector.slice, 0)
  const isRepeated = vector.repeat === true
  const paths = vector.paths
    .map(path => {
      const { d, color, strokeWidth } = typeof path === 'string' ? { d: path, color: undefined, strokeWidth: undefined } : path
      const css = paint(color ?? vector.color, declared)

      return `<path d="${d}" style="${strokeWidth === undefined ? `fill:${css};fill-rule:evenodd` : `fill:none;stroke:${css};stroke-width:${strokeWidth};vector-effect:non-scaling-stroke`}"/>`
    })
    .join('')
  const cells = cuts(height, top, bottom, frame.height, isRepeated).flatMap(([sy, sh, dy, dh]) =>
    cuts(width, left, right, frame.width, isRepeated).map(([sx, sw, dx, dw]) => {
      // Each piece runs on a little under the next one, which hides the hairline between them.
      const w = Math.min(dw + LAP, frame.width - dx)
      const h = Math.min(dh + LAP, frame.height - dy)
      const view = [sx, sy, (sw * w) / dw, (sh * h) / dh].map(round).join(' ')

      return `<svg x="${round(frame.x + dx)}" y="${round(frame.y + dy)}" width="${round(w)}" height="${round(h)}" viewBox="${view}" preserveAspectRatio="none"><use href="#lkc-message"/></svg>`
    }),
  )

  // The opacity makes the browser paint a piece whole before it cuts it. Without it each path is cut
  // by itself, and the frame's colour shows through along the cuts.
  return `<defs><g id="lkc-message" opacity=".99">${paths}</g></defs>${cells.join('')}`
}

function roundedShape(style: UserMessage | undefined, { x, y, width, height }: Frame, declared: Colors): string {
  const [a, b, c, d] = sides(style?.radius as number | readonly number[] | undefined, 12)
  const outline = `M${x + a} ${y}H${x + width - b}a${b} ${b} 0 0 1 ${b} ${b}V${y + height - c}a${c} ${c} 0 0 1 -${c} ${c}H${x + d}a${d} ${d} 0 0 1 -${d} -${d}V${y + a}a${a} ${a} 0 0 1 ${a} -${a}Z`
  const border = style?.borderWidth === undefined ? '' : `;stroke:${paint(style.borderColor, declared)};stroke-width:${style.borderWidth}`

  return `<path d="${outline}" style="fill:${paint(style?.backgroundColor ?? 'bg-user-message', declared)}${border}"/>`
}

// Kept to the left and clear of the bottom, where the scenes have least to show.
const COLUMN = { x: 40, width: 330 }

function sketch(look: LoadedLook, declared: Colors): string {
  // A list of rules starts with the one that holds in general.
  const rules = look.theme.style?.UserMessage
  const style: UserMessage | undefined = Array.isArray(rules) ? rules[0] : (rules as UserMessage | undefined)
  const vector = style?.fill?.vector
  const top = style?.paddingTop ?? style?.paddingY ?? 12
  const left = style?.paddingLeft ?? style?.paddingX ?? 16
  const right = style?.paddingRight ?? style?.paddingX ?? 16
  const bottom = style?.paddingBottom ?? style?.paddingY ?? 12
  const words = 190
  const width = left + words + right
  const frame = { x: COLUMN.x + COLUMN.width - width, y: 34, width, height: top + 24 + bottom }
  const message = vector?.slice === undefined ? roundedShape(style, frame, declared) : slicedShape(vector, frame, declared)
  const y = frame.y + frame.height + 28

  return [
    message,
    bar(frame.x + left, frame.y + top, words, 'text-user-message'),
    bar(frame.x + left, frame.y + top + 17, words * 0.62, 'text-user-message'),
    bar(COLUMN.x, y, 300, 'text-primary'),
    bar(COLUMN.x, y + 18, 262, 'text-secondary'),
    bar(COLUMN.x, y + 36, 286, 'text-secondary'),
    bar(COLUMN.x, y + 54, 150, 'text-muted'),
    ...ROLES.map((role, i) => `<circle cx="${COLUMN.x + 9 + i * 27}" cy="${y + 90}" r="9" style="fill:var(--lkc-${role})"/>`),
  ].join('')
}

// The scene filling the card as it fills the window. Undefined for a root this cannot place.
function placedScene(source: string): string | undefined {
  const start = source.indexOf('<svg')
  const end = source.indexOf('>', start)

  if (start < 0 || end < 0) {
    return undefined
  }
  const root = source.slice(start, end).replace(/\s(?:x|y|width|height)\s*=\s*(?:"[^"]*"|'[^']*')/g, '')

  return `${root} width="${CARD.width}" height="${CARD.height}"${source.slice(end)}`
}

// Under Reduce Motion the scenes' CSS animations hold. SMIL ones (Night Drive Vector's) have no such
// switch in an image and go on.
const STILL = '@media (prefers-reduced-motion: reduce){*{animation-play-state:paused!important}}'

// The card, or undefined when it would be longer than one Svg may be: the row then shows its
// colours alone, since one refused Svg would take the whole pane with it.
export function lookCard(look: LoadedLook): string | undefined {
  const [light, dark] = [colorsOf(look, 'light'), colorsOf(look, 'dark')]
  const { width, height } = CARD
  const scene = look.scene === undefined ? '' : placedScene(look.scene.source)

  if (scene === undefined) {
    return undefined
  }
  const card =
    `<svg xmlns="http://www.w3.org/2000/svg" class="lkc" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">` +
    `<style>${rule(light)}@media (prefers-color-scheme: dark){${rule(dark)}}${STILL}</style>` +
    `<defs><clipPath id="lkc-window"><rect width="${width}" height="${height}" rx="14"/></clipPath></defs>` +
    `<g clip-path="url(#lkc-window)"><rect width="${width}" height="${height}" style="fill:var(--lkc-surface-0)"/>${scene}${sketch(look, light)}</g></svg>`

  return card.length > SVG_LIMIT ? undefined : card
}
