// The look format v1 checker. One dependency-free ES module: library CI, the gallery build and
// (vendored) the looks mod all run this same file. It never throws and never evaluates anything
// from a look; every problem comes back as a line in `errors` or `warnings`, each starting with
// the field path it is about.

import { makeColors } from './make-colors.js'

export const FORMAT = 1

// Shader name to the refs allowed to use it. candy-paint hard-codes Candy Console's geometry, so
// on any other scene its steam would rise from an empty spot.
export const SHADERS = Object.freeze({
  'candy-paint': Object.freeze(['raurfang/candy-console', 'candy-console']),
})

// Clock name to the refs allowed to use it. The mod replaces a scene's `/*clock*/` mark with a CSS
// rule lighting the current local time and redraws each minute. seven-segment lights the classes
// s<position><segment>: position 0-3 (H H M M), segment a-g.
export const CLOCKS = Object.freeze({
  'seven-segment': Object.freeze(['raurfang/breadboard', 'breadboard']),
})

const CLOCK_MARK = '/*clock*/'

export const LIMITS = Object.freeze({ scene: 131072, look: 1048576 })

export const TOP_LEVEL_KEYS = Object.freeze([
  'format',
  'id',
  'author',
  'name',
  'version',
  'description',
  'license',
  'tags',
  'palette',
  'scenes',
  'backdrop',
  'variants',
  'shader',
  'clock',
])

const OPTIONAL_KEYS = new Set(['backdrop', 'clock'])

export const PATTERNS = Object.freeze({
  id: /^[a-z0-9-]{1,48}$/,
  author: /^[a-z0-9][a-z0-9_-]{0,38}$/,
  scene: /^[a-z0-9-]{1,32}$/,
  // Semantic Versioning 2.0.0, without the leading-zero rules.
  version: /^\d+\.\d+\.\d+(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/,
  tag: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
})

const MAX_NAME = 64
const MAX_DESCRIPTION = 200
const MAX_TAGS = 8
const MAX_TAG = 32

const isRecord = value => typeof value === 'object' && value !== null && !Array.isArray(value)
const shown = value => (value === undefined ? 'undefined' : JSON.stringify(value))

export function checkLook(look, readScene, options = {}) {
  const result = { errors: [], warnings: [], colors: undefined, contrastCount: 0 }

  try {
    checkInto(result, look, readScene, isRecord(options) ? options : {})
  } catch (error) {
    result.errors.push(`checker: stopped on an unexpected error: ${error?.message ?? String(error)}`)
  }

  return result
}

function checkInto(result, look, readScene, options) {
  const { errors } = result

  if (!isRecord(look)) {
    errors.push(`look.json must be an object; got ${Array.isArray(look) ? 'an array' : shown(look)}`)
    return
  }

  if (look.format !== FORMAT) {
    errors.push(
      typeof look.format === 'number' && look.format > FORMAT
        ? `format: format ${look.format} is not known to this checker; this look needs a newer looks mod`
        : `format: must be ${FORMAT}; got ${shown(look.format)}`,
    )
    return
  }

  checkStructure(look, errors)

  const sceneTexts = readScenes(look.scenes, readScene, result)
  const ref = typeof options.ref === 'string' ? options.ref : `${look.author}/${look.id}`

  checkSceneReferences(look, errors)
  checkSize(look, [...sceneTexts.values()], errors)
  checkPalette(look, result)
  checkShader(look, ref, errors)
  checkClock(look, ref, sceneTexts, result)
  checkVariants(look.variants, errors)
  checkBackdrops(look, errors)
}

function checkStructure(look, errors) {
  for (const key of Object.keys(look)) {
    if (!TOP_LEVEL_KEYS.includes(key)) {
      errors.push(`${key}: unknown key`)
    }
  }
  for (const key of TOP_LEVEL_KEYS) {
    if (!OPTIONAL_KEYS.has(key) && !Object.hasOwn(look, key)) {
      errors.push(`${key}: required`)
    }
  }

  checkPattern(look, 'id', errors)
  checkPattern(look, 'author', errors)

  if (Object.hasOwn(look, 'name')) {
    checkText(look.name, 'name', 1, MAX_NAME, errors)
  }
  if (Object.hasOwn(look, 'version') && !(typeof look.version === 'string' && PATTERNS.version.test(look.version))) {
    errors.push(`version: must be a semantic version such as 1.0.0; got ${shown(look.version)}`)
  }
  if (Object.hasOwn(look, 'description')) {
    checkText(look.description, 'description', 0, MAX_DESCRIPTION, errors)
  }
  if (Object.hasOwn(look, 'license') && !(typeof look.license === 'string' && /^\S+$/.test(look.license))) {
    errors.push(`license: must be a license id with no spaces, such as CC-BY-4.0; got ${shown(look.license)}`)
  }
  if (Object.hasOwn(look, 'tags')) {
    checkTags(look.tags, errors)
  }
  if (Object.hasOwn(look, 'palette') && !isRecord(look.palette)) {
    errors.push(`palette: must be an object; got ${shown(look.palette)}`)
  }
  if (Object.hasOwn(look, 'scenes')) {
    checkSceneEntries(look.scenes, errors)
  }
}

function checkPattern(look, key, errors) {
  if (Object.hasOwn(look, key) && !(typeof look[key] === 'string' && PATTERNS[key].test(look[key]))) {
    errors.push(`${key}: must match ${PATTERNS[key].source}; got ${shown(look[key])}`)
  }
}

function checkText(value, path, min, max, errors) {
  if (typeof value !== 'string') {
    errors.push(`${path}: must be a string; got ${shown(value)}`)
  } else if (value.length < min || value.length > max) {
    errors.push(`${path}: must be ${min} to ${max} characters; got ${value.length}`)
  }
}

function checkTags(tags, errors) {
  if (!Array.isArray(tags)) {
    errors.push(`tags: must be a list; got ${shown(tags)}`)
    return
  }
  if (tags.length > MAX_TAGS) {
    errors.push(`tags: at most ${MAX_TAGS}; got ${tags.length}`)
    return
  }
  tags.forEach((tag, i) => {
    if (!(typeof tag === 'string' && tag.length <= MAX_TAG && PATTERNS.tag.test(tag))) {
      errors.push(`tags[${i}]: must be one lowercase word (a-z, 0-9, hyphens), at most ${MAX_TAG} characters; got ${shown(tag)}`)
    }
  })
}

const SCENE_KEYS = ['file', 'alt']

function checkSceneEntries(scenes, errors) {
  if (!isRecord(scenes)) {
    errors.push(`scenes: must be an object of scene name to { file, alt }; got ${shown(scenes)}`)
    return
  }
  for (const [name, entry] of Object.entries(scenes)) {
    const path = `scenes.${name}`

    if (!PATTERNS.scene.test(name)) {
      errors.push(`${path}: a scene name must match ${PATTERNS.scene.source}`)
      continue
    }
    if (!isRecord(entry)) {
      errors.push(`${path}: must be an object { file, alt }; got ${shown(entry)}`)
      continue
    }
    for (const key of Object.keys(entry)) {
      if (!SCENE_KEYS.includes(key)) {
        errors.push(`${path}.${key}: unknown key`)
      }
    }
    for (const key of SCENE_KEYS) {
      if (!Object.hasOwn(entry, key)) {
        errors.push(`${path}.${key}: required`)
      } else if (typeof entry[key] !== 'string' || entry[key] === '') {
        errors.push(`${path}.${key}: must be a non-empty string; got ${shown(entry[key])}`)
      }
    }
    if (typeof entry.file === 'string' && entry.file !== '' && !SCENE_FILE.test(entry.file)) {
      errors.push(`${path}.file: must match ${SCENE_FILE.source}; got ${shown(entry.file)}`)
    }
  }
}

// A scene's file sits in the look's own scenes/ folder, so a path never leaves the look.
export const SCENE_FILE = /^scenes\/[a-z0-9-]{1,32}\.svg$/

// Scene entries whose name and file passed the structure checks, so their file is safe to read.
function readableScenes(scenes) {
  if (!isRecord(scenes)) {
    return []
  }
  return Object.entries(scenes).filter(
    ([name, entry]) => PATTERNS.scene.test(name) && isRecord(entry) && typeof entry.file === 'string' && SCENE_FILE.test(entry.file),
  )
}

// Reads and checks each scene; returns the texts read by scene name, for the size and clock checks.
function readScenes(scenes, readScene, result) {
  const texts = new Map()
  const entries = readableScenes(scenes)

  if (entries.length > 0 && typeof readScene !== 'function') {
    result.errors.push('checker: readScene must be a function that returns a scene file as text')
    return texts
  }
  for (const [name, { file }] of entries) {
    let text

    try {
      text = readScene(file)
    } catch (error) {
      result.errors.push(`scenes.${name}.file: could not read ${file}: ${error?.message ?? String(error)}`)
      continue
    }
    if (text === undefined) {
      result.errors.push(`scenes.${name}.file: missing ${file}`)
      continue
    }
    if (typeof text !== 'string') {
      result.errors.push(`scenes.${name}.file: ${file} must be read as text`)
      continue
    }
    texts.set(name, text)
    checkSceneText(text, `scenes.${name}`, result)
  }
  return texts
}

// What the engine refuses in a scene's SVG, from the Backdrop render answer in the engine types
// (claude-code.d.ts 2.1.326). It reads comment words too, so a word such as `href` inside a
// comment is refused like an attribute. Each rule reports once per scene.
const SCENE_RULES = [
  [/<image/i, 'holds <image; a scene is pure vector, with no embedded pictures'],
  [/data:/i, 'holds data:; a scene takes no data: URIs'],
  [/\sdata-[^\s=>]*\s*=/i, DATA_ATTRIBUTE()],
  [/<script/i, 'holds <script; a scene runs no code'],
  [/<foreignObject/i, 'holds <foreignObject, which the engine refuses'],
  [/<!\[CDATA\[/i, 'holds a CDATA section, which the engine refuses'],
  [/href/i, 'holds the word href (in an attribute, text or comment); this checker refuses every href'],
  [/url\((?!\s*['"]?\s*#)/i, 'holds an external url( reference; only url(#id) is allowed'],
  [/base64/i, 'holds the word base64, which the engine refuses'],
  [/<feImage/i, 'holds <feImage, which the engine refuses'],
  [/@font-face/i, 'holds @font-face; a scene takes no fonts'],
  [/@import/i, 'holds @import, which the engine refuses'],
  [/image-set\s*\(/i, 'holds image-set(), which the engine refuses'],
  [/(?<![\w-])src\s*\(/i, 'holds src(), which the engine refuses'],
  [/cross-fade\s*\(/i, 'holds cross-fade(), which the engine refuses'],
  [/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/, 'holds a control character, which the engine refuses'],
  [/<!DOCTYPE/i, 'holds a DOCTYPE, which the engine refuses'],
  [/<!ENTITY/i, 'holds an ENTITY declaration, which the engine refuses'],
]

function DATA_ATTRIBUTE() {
  return 'holds a data- attribute, which the engine refuses'
}

const ANIMATION = /<animate|<set[\s/>]|@keyframes/i

// The desktop draws a scene that moves through its backdrop player, which takes only the
// elements, at-rules and CSS functions below. One thing off these lists sends the whole scene
// down the still route, whose scrub removes every animation: the look paints, but stands still.
// Read from the player's scene check in Claude.app 20.3155.1 on 2026-12-27 (claude-mods
// tools/svg-probe extracts it); a later app may take more.
const PLAYER_SMIL = new Set(['animate', 'animateMotion', 'animateTransform', 'set'])
const PLAYER_ELEMENTS = new Set([
  ...PLAYER_SMIL,
  'circle', 'clipPath', 'defs', 'desc', 'ellipse', 'feBlend', 'feColorMatrix', 'feComponentTransfer',
  'feComposite', 'feConvolveMatrix', 'feDisplacementMap', 'feDropShadow', 'feFlood', 'feFuncA',
  'feFuncB', 'feFuncG', 'feFuncR', 'feGaussianBlur', 'feMerge', 'feMergeNode', 'feMorphology',
  'feOffset', 'feTurbulence', 'filter', 'g', 'line', 'linearGradient', 'marker', 'mask', 'mpath',
  'path', 'pattern', 'polygon', 'polyline', 'radialGradient', 'rect', 'stop', 'style', 'svg',
  'symbol', 'text', 'textPath', 'title', 'tspan', 'use',
  // Removed before the check, with comments.
  'metadata',
])
const PLAYER_AT_RULES = new Set([
  '-webkit-keyframes', 'charset', 'container', 'counter-style', 'keyframes', 'layer', 'media', 'page',
  'position-try', 'property', 'scope', 'starting-style', 'supports', 'view-transition',
])
const PLAYER_FUNCTIONS = new Set([
  'url',
  ...('alpha.color.color-mix.contrast-color.dynamic-range-limit-mix.hsl.hsla.hwb.lab.lch.light-dark.' +
    'oklab.oklch.palette-mix.rgb.rgba.-webkit-calc.abs.acos.add.anchor.anchor-size.asin.atan.atan2.' +
    'calc.calc-size.clamp.cos.exp.fit-content.hypot.log.max.min.minmax.mod.pow.progress.rem.repeat.' +
    'round.sibling-count.sibling-index.sign.sin.sqrt.superellipse.tan.env.if.var.anchored.at-rule.' +
    'font-format.font-tech.media.named-feature.scroll-state.selector.style.supports.circle.ellipse.' +
    'inset.path.polygon.ray.rect.shape.xywh.-webkit-gradient.-webkit-linear-gradient.' +
    '-webkit-radial-gradient.-webkit-repeating-linear-gradient.-webkit-repeating-radial-gradient.' +
    'color-stop.conic-gradient.from.linear-gradient.radial-gradient.repeating-conic-gradient.' +
    'repeating-linear-gradient.repeating-radial-gradient.to.matrix.matrix3d.perspective.rotate.' +
    'rotate3d.rotatex.rotatey.rotatez.scale.scale3d.scalex.scaley.scalez.skew.skewx.skewy.translate.' +
    'translate3d.translatex.translatey.translatez.accesskey.cubic-bezier.linear.scroll.steps.view.' +
    'wallclock.blur.brightness.contrast.drop-shadow.grayscale.hue-rotate.invert.opacity.saturate.' +
    'sepia.annotation.character-variant.counter.counters.ornaments.styleset.stylistic.swash.' +
    '-webkit-any.active-view-transition-type.cue.dir.has.highlight.host.host-context.is.lang.not.' +
    'nth-child.nth-last-child.nth-last-of-type.nth-of-type.part.picker.scroll-button.slotted.state.' +
    'view-transition-group.view-transition-group-children.view-transition-image-pair.' +
    'view-transition-new.view-transition-old.where').split('.'),
])
// What makes the player take a scene: a SMIL element, or one of these words in a <style> block or
// a style attribute.
const PLAYER_MOTION = /animation|transition|@keyframes/i
// The player's own pattern for a CSS function name, run over <style> text and attribute values.
const CSS_FUNCTION = /([^\s()[\]{}<>;:,.'"`=+*/!@#$%^&|~?]{0,64})\(/g
const CSS_AT_RULE = /@(-?[A-Za-z][\w-]*)/g
// The one form of prefers-color-scheme the player keeps (it rewrites it to the app's scheme).
const PLAIN_SCHEME = /\(\s*prefers-color-scheme(?:\s*:\s*(?:dark|light))?\s*\)/gi

// What the player refuses in CSS text or an attribute value.
function playerCssRefusals(value, refused) {
  if (/prefers-color-scheme/i.test(value.replace(PLAIN_SCHEME, ''))) {
    refused.add('prefers-color-scheme outside a plain (prefers-color-scheme: dark) or (... light) query')
  }
  for (const [, name] of value.matchAll(CSS_FUNCTION)) {
    const lower = name.toLowerCase()

    if (lower !== '' && !PLAYER_FUNCTIONS.has(lower)) {
      refused.add(`${lower}()`)
    }
  }
  for (const [, name] of value.matchAll(CSS_AT_RULE)) {
    if (!PLAYER_AT_RULES.has(name.toLowerCase())) {
      refused.add(`@${name.toLowerCase()}`)
    }
  }
}

// What the backdrop player refuses in a scene that moves, in the order found; empty for a scene
// that does not move, which the player never sees. Rules the engine list already refuses (href,
// data:, an external url(), a backslash) are left to it.
function movingSceneRefusals(text) {
  const withoutComments = text.replace(/<!--[\s\S]*?(?:-->|$)/g, ' ')
  const refused = new Set()
  let moves = false
  let withoutStyles = ''
  let kept = 0

  for (const { css, cssStart, cssEnd } of styleBlocks(withoutComments)) {
    moves ||= PLAYER_MOTION.test(css)
    playerCssRefusals(css, refused)
    withoutStyles += `${withoutComments.slice(kept, cssStart)} `
    kept = cssEnd
  }
  withoutStyles += withoutComments.slice(kept)

  for (const [tag] of withoutStyles.matchAll(START_TAG)) {
    const name = /^<([^\s/>]+)/.exec(tag)?.[1] ?? ''
    const inner = tag.slice(1, tag.endsWith('/>') ? -2 : -1).slice(name.length)

    if (PLAYER_SMIL.has(name)) {
      moves = true
    } else if (!PLAYER_ELEMENTS.has(name)) {
      refused.add(`<${name}>`)
    }
    ATTRIBUTE.lastIndex = 0
    let match

    while (ATTRIBUTE.lastIndex < inner.length && (match = ATTRIBUTE.exec(inner)) !== null) {
      const [, attribute, quoted = ''] = match
      const value = quoted.replace(/^(["'])([\s\S]*)\1$/, '$2')
      const lower = attribute.toLowerCase()

      if (lower === 'style') {
        moves ||= PLAYER_MOTION.test(value)
      }
      if (PLAYER_SMIL.has(name) && lower === 'attributename' && value.trim().toLowerCase().replace(/^.*:/s, '') === 'style') {
        refused.add('SMIL on the style attribute')
      }
      playerCssRefusals(value, refused)
    }
  }
  return moves ? [...refused] : []
}

// A leading XML declaration, which the engine allows when its encoding is UTF-8 or absent.
const XML_DECLARATION = /^<\?xml\s[^?]*\?>/

// One attribute in a tag: name, then optionally = and a quoted or bare value.
const ATTRIBUTE = /\s*([^\s=/>"']+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s"'>]+))?/y

// A start or empty tag, skipping `>` inside quoted values. End tags, comments and declarations
// start with `</`, `<!` or `<?` and are not matched. An unquoted `<` ends the attempt, so the
// pattern never re-scans the rest of the scene from every `<` (a run of `<` took 30 s).
const START_TAG = /<(?![!?/])(?:[^<>"']|"[^"]*"|'[^']*')*>/g

// The closed <style> blocks of a scene, found in one pass with indexOf: a pattern with a lazy body
// re-scanned the rest of the scene from every unclosed <style> (0.3 s at the size limit, doubled
// once the clock check read the blocks too).
function styleBlocks(text) {
  const lower = text.toLowerCase()
  const blocks = []
  let at = 0

  for (;;) {
    const open = lower.indexOf('<style', at)

    if (open === -1) {
      break
    }
    if (!/[\s>/]/.test(lower[open + 6] ?? '')) {
      at = open + 6
      continue
    }
    const cssStart = lower.indexOf('>', open) + 1
    const cssEnd = cssStart === 0 ? -1 : lower.indexOf('</style', cssStart)

    if (cssEnd === -1) {
      break
    }
    blocks.push({ css: text.slice(cssStart, cssEnd), cssStart, cssEnd })
    at = cssEnd + 7
  }
  return blocks
}

// Problems in how the SVG is put together: the parts of the engine's list that a plain pattern
// cannot see (comments, <style> blocks, tags and attributes, character references, the root).
function structureProblems(text) {
  const problems = []
  let body = text.replace(/^﻿/, '')
  const declaration = XML_DECLARATION.exec(body)

  if (declaration) {
    const encoding = /encoding\s*=\s*["']([^"']*)["']/.exec(declaration[0])

    if (encoding && encoding[1].toLowerCase() !== 'utf-8') {
      problems.push(`declares the encoding ${encoding[1]}; a scene is UTF-8`)
    }
    body = body.slice(declaration[0].length)
  }
  if (body.includes('<?')) {
    problems.push('holds <? (a processing instruction such as <?xml-stylesheet), which the engine refuses')
  }
  if (!(body.trimStart().startsWith('<svg') && body.trimEnd().endsWith('</svg>'))) {
    problems.push('must be one <svg ...>...</svg> document')
  }

  // Comments: a plain one stands; one holding < or --, or left open, hides markup.
  const withoutComments = body.replace(/<!--([\s\S]*?)(-->|$)/g, (_, inner, close) => {
    if (close === '') {
      problems.push('holds a comment with no end (-->)')
    } else if (inner.includes('<') || inner.includes('--')) {
      problems.push('holds a comment with < or -- inside it, which the engine refuses')
    }
    return ' '
  })

  // <style> blocks: closed, no element inside, no backslash.
  const opened = (withoutComments.match(/<style[\s>]/gi) ?? []).length
  const closed = (withoutComments.match(/<\/style\s*>/gi) ?? []).length

  if (opened > closed) {
    problems.push('holds a <style> with no end tag, which the engine refuses')
  }
  let withoutStyles = ''
  let kept = 0

  for (const { css, cssStart, cssEnd } of styleBlocks(withoutComments)) {
    // CDATA has its own rule; its markers are not an element.
    if (css.replace(/<!\[CDATA\[|\]\]>/g, '').includes('<')) {
      problems.push('holds an element inside <style>, which the engine refuses')
    }
    if (css.includes('\\')) {
      problems.push('holds a backslash in <style>, which the engine refuses')
    }
    withoutStyles += `${withoutComments.slice(kept, cssStart)} `
    kept = cssEnd
  }
  withoutStyles += withoutComments.slice(kept)

  // Character references: only the five named ones.
  if (/&(?!(?:amp|lt|gt|quot|apos);)/.test(withoutStyles)) {
    problems.push('holds a character reference other than &amp; &lt; &gt; &quot; &apos;, which the engine refuses')
  }

  // Tags and attributes.
  for (const [tag] of withoutStyles.matchAll(START_TAG)) {
    if (tag.includes('\\')) {
      problems.push('holds a backslash in a tag, which the engine refuses')
    }
    const inner = tag.slice(1, tag.endsWith('/>') ? -2 : -1).replace(/^[^\s/>]+/, '')

    ATTRIBUTE.lastIndex = 0
    let match

    while (ATTRIBUTE.lastIndex < inner.length && (match = ATTRIBUTE.exec(inner)) !== null) {
      const [, name, value] = match

      if (value === undefined) {
        problems.push('holds an attribute with no value, which the engine refuses')
      } else if (/[<>]/.test(value)) {
        problems.push('holds an attribute value with < or > in it, which the engine refuses')
      }
      if (/^data-/i.test(name)) {
        problems.push(DATA_ATTRIBUTE())
      }
    }
    if (inner.slice(ATTRIBUTE.lastIndex).trim() !== '' && match === null) {
      problems.push('holds a tag the checker cannot read')
    }
  }
  // A `<` that opens a tag the pattern above could not read (an unclosed quote, say).
  if (/<[A-Za-z]/.test(withoutStyles.replace(START_TAG, ' '))) {
    problems.push('holds a tag the checker cannot read')
  }
  return problems
}

function checkSceneText(text, path, { errors, warnings }) {
  if (text.length > LIMITS.scene) {
    errors.push(`${path}: ${text.length} characters, over the scene limit of ${LIMITS.scene}`)
  }
  if (text.startsWith('﻿')) {
    errors.push(`${path}: starts with a byte-order mark; save the file as UTF-8 without one`)
  }

  const problems = new Set(SCENE_RULES.filter(([pattern]) => pattern.test(text)).map(([, message]) => message))

  for (const problem of structureProblems(text)) {
    problems.add(problem)
  }
  for (const problem of problems) {
    errors.push(`${path}: ${problem}`)
  }
  if (ANIMATION.test(text) && !/viewBox/.test(text)) {
    warnings.push(`${path}: animated but has no viewBox anywhere, so it may not scale to the window`)
  }
  const refused = movingSceneRefusals(text)

  if (refused.length > 0) {
    const shownRefused = refused.length > 6 ? [...refused.slice(0, 6), `${refused.length - 6} more`] : refused
    warnings.push(
      `${path}: moves, but the desktop's backdrop player refuses ${shownRefused.join(', ')}, so the desktop draws it still (player list from Claude 20.3155.1)`,
    )
  }
}

// Every backdrop that names a scene must name one in `scenes`.
function checkSceneReferences(look, errors) {
  const names = isRecord(look.scenes) ? new Set(Object.keys(look.scenes)) : new Set()
  const check = (backdrop, path) => {
    if (isRecord(backdrop) && Object.hasOwn(backdrop, 'scene') && !(typeof backdrop.scene === 'string' && names.has(backdrop.scene))) {
      errors.push(`${path}.scene: no scene named ${shown(backdrop.scene)} in scenes`)
    }
  }

  check(look.backdrop, 'backdrop')
  if (Array.isArray(look.variants)) {
    look.variants.forEach((variant, i) => check(isRecord(variant) ? variant.backdrop : undefined, `variants[${i}].backdrop`))
  }
}

// The whole look, measured the same way everywhere: UTF-8 bytes of JSON.stringify(look) plus
// each scene's text.
function checkSize(look, sceneTexts, errors) {
  const encoder = new TextEncoder()
  const bytes = sceneTexts.reduce((sum, text) => sum + encoder.encode(text).length, encoder.encode(JSON.stringify(look)).length)

  if (bytes > LIMITS.look) {
    errors.push(`look: ${bytes} bytes in all, over the 1 MiB limit (${LIMITS.look} bytes)`)
  }
}

// The palette is the makeColors input minus `label` and `id`; the mod fills `label` from `name`.
function checkPalette(look, result) {
  const { palette } = look

  if (!isRecord(palette)) {
    return
  }
  for (const key of ['label', 'id']) {
    if (Object.hasOwn(palette, key)) {
      result.errors.push(`palette.${key}: leave it out; the mod fills it in`)
    }
  }
  if (Object.hasOwn(palette, 'label') || Object.hasOwn(palette, 'id')) {
    return
  }

  const label = typeof look.name === 'string' && look.name.length >= 1 && look.name.length <= MAX_NAME ? look.name : 'Look'
  let made

  try {
    made = makeColors({ ...palette, label })
  } catch (error) {
    result.errors.push(`palette: makeColors refused it: ${error?.message ?? String(error)}`)
    return
  }

  const refused = made.problems.filter(line => line.startsWith("Desktop won't paint"))
  const contrast = made.problems.filter(line => !line.startsWith("Desktop won't paint"))

  result.colors = made.theme
  result.contrastCount = contrast.length
  result.errors.push(...refused.map(line => `palette: ${line}`))
  if (contrast.length > 0) {
    result.warnings.push(`palette: ${contrast.length} contrast lines under the bar`)
  }
}

function checkShader(look, ref, errors) {
  const { shader } = look

  if (shader === null || !Object.hasOwn(look, 'shader')) {
    return
  }
  if (typeof shader !== 'string') {
    errors.push(`shader: must be null or a shader name; got ${shown(shader)}`)
  } else if (!Object.hasOwn(SHADERS, shader)) {
    errors.push(`shader: unknown shader ${shader}`)
  } else if (!SHADERS[shader].includes(ref)) {
    errors.push(`shader: ${shader} is not open to ${ref}; only ${SHADERS[shader].join(', ')} may use it`)
  }
}

// Every scene the backdrop or a variant shows must carry the clock mark once, inside <style>.
function checkClock(look, ref, sceneTexts, { errors, warnings }) {
  const { clock } = look

  if (clock === null || !Object.hasOwn(look, 'clock')) {
    return
  }
  if (typeof clock !== 'string') {
    errors.push(`clock: must be null or a clock name; got ${shown(clock)}`)
    return
  }
  if (!Object.hasOwn(CLOCKS, clock)) {
    errors.push(`clock: unknown clock ${clock}`)
    return
  }
  if (!CLOCKS[clock].includes(ref)) {
    errors.push(`clock: ${clock} is not open to ${ref}; only ${CLOCKS[clock].join(', ')} may use it`)
  }

  const backdrops = [look.backdrop, ...(Array.isArray(look.variants) ? look.variants.map(v => (isRecord(v) ? v.backdrop : undefined)) : [])]
  const named = new Set(backdrops.filter(b => isRecord(b) && typeof b.scene === 'string').map(b => b.scene))

  for (const name of named) {
    const text = sceneTexts.get(name)

    if (text === undefined) {
      continue
    }
    const all = countOf(text, CLOCK_MARK)
    const styled = styleBlocks(text).reduce((sum, { css }) => sum + countOf(css, CLOCK_MARK), 0)

    if (all !== 1 || styled !== 1) {
      errors.push(
        all === 1
          ? `scenes.${name}: the clock mark ${CLOCK_MARK} must sit inside a <style> element`
          : `scenes.${name}: the ${clock} clock needs the mark ${CLOCK_MARK} exactly once, inside a <style> element; found ${all}`,
      )
    }
    if (!SEGMENT_CLASS.test(text)) {
      warnings.push(`scenes.${name}: no element has a clock segment class (s0a to s3g), so the ${clock} clock lights nothing`)
    }
  }
}

// A class attribute naming one of s0a..s3g.
const SEGMENT_CLASS = /\sclass\s*=\s*(?:"[^"]*?(?<![\w-])s[0-3][a-g](?![\w-])[^"]*"|'[^']*?(?<![\w-])s[0-3][a-g](?![\w-])[^']*')/

function countOf(text, part) {
  let count = 0

  for (let at = text.indexOf(part); at !== -1; at = text.indexOf(part, at + part.length)) {
    count += 1
  }
  return count
}

const VARIANT_KEYS = ['when', 'backdrop']

// Each `when` key: its range and what one entry must be.
const WHEN_NUMBERS = {
  months: [1, 12],
  weekdays: [1, 7],
  hours: [0, 23],
}

const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

// "MM-DD" as month * 100 + day, or undefined when it is not a real calendar day.
function monthDay(text) {
  const match = /^(\d{2})-(\d{2})$/.exec(text)

  if (!match) {
    return undefined
  }
  const month = Number(match[1])
  const day = Number(match[2])

  return month >= 1 && month <= 12 && day >= 1 && day <= DAYS_IN_MONTH[month - 1] ? month * 100 + day : undefined
}

// A `dates` entry as [from, to] in month * 100 + day, or undefined when it is malformed.
function dateRange(entry) {
  if (typeof entry !== 'string') {
    return undefined
  }
  const parts = entry.split('..')

  if (parts.length > 2) {
    return undefined
  }
  const [from, to] = [monthDay(parts[0]), monthDay(parts[parts.length - 1])]

  return from === undefined || to === undefined ? undefined : [from, to]
}

function checkVariants(variants, errors) {
  if (!Array.isArray(variants)) {
    if (variants !== undefined) {
      errors.push(`variants: must be a list; got ${shown(variants)}`)
    }
    return
  }
  variants.forEach((variant, i) => {
    const path = `variants[${i}]`

    if (!isRecord(variant)) {
      errors.push(`${path}: must be an object { when, backdrop }; got ${shown(variant)}`)
      return
    }
    for (const key of Object.keys(variant)) {
      if (!VARIANT_KEYS.includes(key)) {
        errors.push(`${path}.${key}: unknown key; a variant changes the backdrop only`)
      }
    }
    if (!isRecord(variant.backdrop)) {
      errors.push(`${path}.backdrop: required, an object`)
    }
    checkWhen(variant.when, `${path}.when`, errors)
  })
}

function checkWhen(when, path, errors) {
  if (!isRecord(when)) {
    errors.push(`${path}: required, an object of months, weekdays, hours or dates`)
    return
  }
  for (const [key, values] of Object.entries(when)) {
    const keyPath = `${path}.${key}`

    if (!Object.hasOwn(WHEN_NUMBERS, key) && key !== 'dates') {
      errors.push(`${keyPath}: unknown key; use months, weekdays, hours or dates`)
      continue
    }
    if (!Array.isArray(values) || values.length === 0) {
      errors.push(`${keyPath}: must be a non-empty list; got ${shown(values)}`)
      continue
    }
    if (key === 'dates') {
      values.forEach((entry, i) => {
        if (dateRange(entry) === undefined) {
          errors.push(`${keyPath}[${i}]: must be "MM-DD" or "MM-DD..MM-DD" with real days; got ${shown(entry)}`)
        }
      })
      continue
    }
    const [min, max] = WHEN_NUMBERS[key]

    values.forEach((value, i) => {
      if (!(Number.isInteger(value) && value >= min && value <= max)) {
        errors.push(`${keyPath}[${i}]: must be a whole number from ${min} to ${max}; got ${shown(value)}`)
      }
    })
  }
}

function inRange([from, to], day) {
  return from <= to ? day >= from && day <= to : day >= from || day <= to
}

function whenMatches(when, now) {
  if (!isRecord(when)) {
    return false
  }
  const month = now.getMonth() + 1
  const weekday = now.getDay() === 0 ? 7 : now.getDay()
  const day = month * 100 + now.getDate()
  const has = (key, value) => !Object.hasOwn(when, key) || (Array.isArray(when[key]) && when[key].includes(value))

  return (
    has('months', month) &&
    has('weekdays', weekday) &&
    has('hours', now.getHours()) &&
    (!Object.hasOwn(when, 'dates') ||
      (Array.isArray(when.dates) && when.dates.some(entry => {
        const range = dateRange(entry)
        return range !== undefined && inRange(range, day)
      })))
  )
}

// The backdrop for a moment in local time: the first variant whose `when` matches, else the
// look's own backdrop.
export function pickBackdrop(look, now) {
  const variants = isRecord(look) && Array.isArray(look.variants) ? look.variants : []
  const match = variants.find(variant => isRecord(variant) && whenMatches(variant.when, now))

  return match !== undefined ? match.backdrop : isRecord(look) ? look.backdrop : undefined
}

// The design system's color names, from ThemeColorName in the engine types (claude-code.d.ts
// 2.1.326). A surface works each one out from the look's colors, or the app's own where the look
// gives none, so any of them is a valid ground color.
export const COLOR_NAMES = Object.freeze([
  'surface-0', 'surface-1', 'surface-2', 'surface-3',
  'text-primary', 'text-secondary', 'text-muted', 'text-disabled',
  'fill-primary', 'on-primary', 'border', 'border-strong', 'border-stronger',
  'fill-accent', 'text-accent', 'bg-accent', 'on-accent', 'border-accent',
  'fill-danger', 'text-danger', 'bg-danger', 'on-danger', 'border-danger',
  'fill-success', 'text-success', 'bg-success', 'on-success', 'border-success',
  'fill-warning', 'text-warning', 'bg-warning', 'on-warning', 'border-warning',
  'fill-pro', 'text-pro', 'bg-pro', 'on-pro', 'border-pro',
])

const COLOR_NAME_SET = new Set(COLOR_NAMES)

// Backdrop limits from the engine types (ThemeBackdropGlass, ThemeGradient, ThemeVector,
// ThemeTiling in claude-code.d.ts 2.1.326).
const BACKDROP = {
  blur: [0, 64],
  opacity: [0, 1],
  stops: [2, 16],
  angle: [-360, 360],
  side: [1, 256],
  paths: [1, 64],
  d: 16384,
  pathNumber: 1000000,
  strokeWidth: 64,
}

// SVG path data: a moveto first, then only path commands, numbers, separators and whitespace.
const PATH_DATA = /^\s*[Mm][MmZzLlHhVvCcSsQqTtAa0-9eE.,+\-\s]*$/
const PATH_NUMBER = /[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g

const KINDS = ['scene', 'color', 'gradient', 'vector']

// A raw color: #hex, or rgb(), rgba(), hsl(), hsla() of numbers. Names and theme keys are not raw.
const RAW_COLOR = /^(?:#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|(?:rgba?|hsla?)\((?:[\d.,%\s/+-]|deg)+\))$/i

const isRawColor = value => typeof value === 'string' && RAW_COLOR.test(value)
const isNumberIn = (value, [min, max]) => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max

function checkBackdrops(look, errors) {
  const tokenNames = COLOR_NAME_SET

  if (Object.hasOwn(look, 'backdrop')) {
    checkBackdrop(look.backdrop, 'backdrop', tokenNames, errors)
  }
  if (Array.isArray(look.variants)) {
    look.variants.forEach((variant, i) => {
      if (isRecord(variant) && isRecord(variant.backdrop)) {
        checkBackdrop(variant.backdrop, `variants[${i}].backdrop`, tokenNames, errors)
      }
    })
  }
}

function checkBackdrop(backdrop, path, tokenNames, errors) {
  if (!isRecord(backdrop)) {
    errors.push(`${path}: must be an object; got ${shown(backdrop)}`)
    return
  }
  const kinds = KINDS.filter(kind => Object.hasOwn(backdrop, kind))

  if (kinds.length !== 1) {
    errors.push(
      kinds.length === 0
        ? `${path}: needs one of ${KINDS.join(', ')}`
        : `${path}: takes one of ${KINDS.join(', ')}; got ${kinds.join(' and ')}`,
    )
    return
  }
  const [kind] = kinds
  const groundColor = (value, at) => {
    if (!(isRawColor(value) || value === 'transparent' || (typeof value === 'string' && tokenNames.has(value)))) {
      errors.push(`${at}: must be a raw color (#hex, rgb(), hsl()), transparent, or a design-system color name; got ${shown(value)}`)
    }
  }

  for (const key of Object.keys(backdrop)) {
    if (key === kind || (key === 'glass' && kind === 'scene')) {
      continue
    }
    errors.push(key === 'glass' ? `${path}.glass: a still ground takes no glass; only a scene backdrop does` : `${path}.${key}: unknown key`)
  }

  if (kind === 'scene') {
    if (Object.hasOwn(backdrop, 'glass')) {
      checkGlass(backdrop.glass, `${path}.glass`, errors)
    }
  } else if (kind === 'color') {
    groundColor(backdrop.color, `${path}.color`)
  } else if (kind === 'gradient') {
    checkGradient(backdrop.gradient, `${path}.gradient`, groundColor, errors)
  } else {
    checkVector(backdrop.vector, `${path}.vector`, groundColor, errors)
  }
}

function checkKeys(value, allowed, path, errors) {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) {
      errors.push(`${path}.${key}: unknown key`)
    }
  }
}

function checkGlass(glass, path, errors) {
  if (glass === false) {
    return
  }
  if (!isRecord(glass)) {
    errors.push(`${path}: must be false or an object { blur?, opacity?, tint? }; got ${shown(glass)}`)
    return
  }
  checkKeys(glass, ['blur', 'opacity', 'tint'], path, errors)
  if (Object.hasOwn(glass, 'blur') && !isNumberIn(glass.blur, BACKDROP.blur)) {
    errors.push(`${path}.blur: must be a number from 0 to 64; got ${shown(glass.blur)}`)
  }
  if (Object.hasOwn(glass, 'opacity') && !isNumberIn(glass.opacity, BACKDROP.opacity)) {
    errors.push(`${path}.opacity: must be a number from 0 to 1; got ${shown(glass.opacity)}`)
  }
  if (Object.hasOwn(glass, 'tint') && !isRawColor(glass.tint)) {
    errors.push(`${path}.tint: must be a raw color (#hex, rgb(), rgba(), hsl(), hsla()); a name is refused; got ${shown(glass.tint)}`)
  }
}

function checkTiling(value, path, errors) {
  if (Object.hasOwn(value, 'size')) {
    const { size } = value

    if (!(Array.isArray(size) && size.length === 2 && size.every(side => isNumberIn(side, BACKDROP.side)))) {
      errors.push(`${path}.size: must be [width, height], each from 1 to 256; got ${shown(size)}`)
    }
  }
  if (Object.hasOwn(value, 'repeat') && typeof value.repeat !== 'boolean') {
    errors.push(`${path}.repeat: must be true or false; got ${shown(value.repeat)}`)
  }
}

function checkGradient(gradient, path, groundColor, errors) {
  if (!isRecord(gradient)) {
    errors.push(`${path}: must be an object { stops, angle?, shape?, size?, repeat? }; got ${shown(gradient)}`)
    return
  }
  checkKeys(gradient, ['stops', 'angle', 'shape', 'size', 'repeat'], path, errors)
  checkTiling(gradient, path, errors)

  const { stops } = gradient

  if (!(Array.isArray(stops) && stops.length >= BACKDROP.stops[0] && stops.length <= BACKDROP.stops[1])) {
    errors.push(`${path}.stops: must be a list of 2 to 16 stops; got ${Array.isArray(stops) ? `${stops.length}` : shown(stops)}`)
  } else {
    // A bare color takes the place its index gives; the places must run in order.
    const places = []
    let placed = true

    stops.forEach((stop, i) => {
      const at = `${path}.stops[${i}]`

      if (isRecord(stop)) {
        checkKeys(stop, ['at', 'color'], at, errors)
        groundColor(stop.color, `${at}.color`)
        if (isNumberIn(stop.at, [0, 1])) {
          places.push(stop.at)
        } else {
          errors.push(`${at}.at: must be a number from 0 to 1; got ${shown(stop.at)}`)
          placed = false
        }
      } else {
        groundColor(stop, at)
        places.push(i / (stops.length - 1))
      }
    })
    if (placed && places.some((place, i) => i > 0 && place < places[i - 1])) {
      errors.push(`${path}.stops: the stops' places must run in order from 0 to 1; got ${places.map(p => Number(p.toFixed(3))).join(', ')}`)
    }
  }
  if (Object.hasOwn(gradient, 'angle') && !isNumberIn(gradient.angle, BACKDROP.angle)) {
    errors.push(`${path}.angle: must be a number from -360 to 360; got ${shown(gradient.angle)}`)
  }
  if (Object.hasOwn(gradient, 'shape') && gradient.shape !== 'linear' && gradient.shape !== 'radial') {
    errors.push(`${path}.shape: must be linear or radial; got ${shown(gradient.shape)}`)
  }
}

function checkVector(vector, path, groundColor, errors) {
  if (!isRecord(vector)) {
    errors.push(`${path}: must be an object { viewBox, paths, color?, size?, repeat? }; got ${shown(vector)}`)
    return
  }
  checkKeys(vector, ['viewBox', 'paths', 'color', 'size', 'repeat'], path, errors)
  checkTiling(vector, path, errors)

  const { viewBox, paths } = vector
  const sideOk = side => isNumberIn(side, BACKDROP.side)

  if (!(sideOk(viewBox) || (Array.isArray(viewBox) && viewBox.length === 2 && viewBox.every(sideOk)))) {
    errors.push(`${path}.viewBox: must be a number or [width, height], each from 1 to 256; got ${shown(viewBox)}`)
  }
  if (Object.hasOwn(vector, 'color')) {
    groundColor(vector.color, `${path}.color`)
  }
  if (!(Array.isArray(paths) && paths.length >= BACKDROP.paths[0] && paths.length <= BACKDROP.paths[1])) {
    errors.push(`${path}.paths: must be a list of 1 to 64 paths; got ${Array.isArray(paths) ? `${paths.length}` : shown(paths)}`)
    return
  }
  const checkD = (d, at) => {
    if (!(typeof d === 'string' && d.length >= 1 && d.length <= BACKDROP.d)) {
      errors.push(`${at}: path data must be 1 to ${BACKDROP.d} characters; got ${typeof d === 'string' ? `${d.length}` : shown(d)}`)
    } else if (!PATH_DATA.test(d)) {
      errors.push(`${at}: must be SVG path data starting with M or m, using only path commands and numbers`)
    } else if ((d.match(PATH_NUMBER) ?? []).some(number => Math.abs(Number(number)) > BACKDROP.pathNumber)) {
      errors.push(`${at}: path data holds a number past ${BACKDROP.pathNumber}, which a surface refuses`)
    }
  }

  // A path with neither its own color nor the vector's draws nothing, and a surface refuses a
  // drawing left with no path.
  if (!Object.hasOwn(vector, 'color') && !paths.some(entry => isRecord(entry) && Object.hasOwn(entry, 'color'))) {
    errors.push(`${path}.color: required when no path names its own color; otherwise nothing is drawn`)
  }
  paths.forEach((entry, i) => {
    const at = `${path}.paths[${i}]`

    if (typeof entry === 'string') {
      checkD(entry, at)
      return
    }
    if (!isRecord(entry)) {
      errors.push(`${at}: must be a string or { d, strokeWidth?, color? }; got ${shown(entry)}`)
      return
    }
    checkKeys(entry, ['d', 'strokeWidth', 'color'], at, errors)
    checkD(entry.d, `${at}.d`)
    if (Object.hasOwn(entry, 'strokeWidth') && !(typeof entry.strokeWidth === 'number' && entry.strokeWidth > 0 && entry.strokeWidth <= BACKDROP.strokeWidth)) {
      errors.push(`${at}.strokeWidth: must be above 0 and at most 64; got ${shown(entry.strokeWidth)}`)
    }
    if (Object.hasOwn(entry, 'color')) {
      groundColor(entry.color, `${at}.color`)
    }
  })
}
