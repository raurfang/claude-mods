// One loader for every look: a parsed look.json and a scene reader in, a theme, a scene and a
// shader out. Bundled looks read scenes from bundled.generated.ts; installed looks from files.

import type { ThemeBackdrop, ThemeColors, ThemeSetArgs } from 'claude-code'

import { checkLook, type LookJson, pickBackdrop } from '../look-check.js'
import { BUNDLED } from '../looks/bundled.generated'
import { FLAIR } from './flair'
import { sceneKey } from './scene-key'

export type LoadedLook = {
  ref: string
  label: string
  theme: ThemeSetArgs
  scene: { key: string; source: string; alt: string } | undefined
  shader: string | null
  // A clock the mod draws into the scene (lib/clock.ts), or null.
  clock: string | null
  // The palette as look.json gives it, for the browse pane's card.
  palette: object
}

export type LoadResult = { ok: true; look: LoadedLook; warnings: string[] } | { ok: false; ref: string; error: string }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// The ref a look.json names for itself: the bare id for a bundled ref, `<author>/<id>` otherwise.
function ownRef(ref: string, look: LookJson): string {
  return ref.includes('/') ? `${look.author}/${look.id}` : look.id
}

export function loadLook(
  ref: string,
  look: unknown,
  readScene: (file: string) => string | undefined,
  now: Date,
): LoadResult {
  const result = checkLook(look, readScene, { ref })

  if (result.errors.length > 0) {
    return { ok: false, ref, error: result.errors[0] ?? 'did not pass the check' }
  }
  // The checker passed, so the shape is a v1 look.
  const json = look as LookJson

  if (ownRef(ref, json) !== ref) {
    return { ok: false, ref, error: `look.json names ${ownRef(ref, json)}, not ${ref}` }
  }
  const picked = pickBackdrop(json, now)
  let backdrop: ThemeBackdrop | undefined
  let scene: LoadedLook['scene']

  if (isRecord(picked) && typeof picked.scene === 'string') {
    // The checker refused a backdrop naming a scene the look lacks, or a missing scene file.
    const entry = json.scenes[picked.scene] ?? { file: '', alt: '' }
    const key = sceneKey(ref, picked.scene)

    backdrop = picked.glass === undefined ? { scene: key } : ({ scene: key, glass: picked.glass } as ThemeBackdrop)
    scene = { key, source: readScene(entry.file) ?? '', alt: entry.alt }
  } else if (isRecord(picked)) {
    backdrop = picked as ThemeBackdrop
  }
  const theme: ThemeSetArgs = { colors: result.colors as ThemeColors }

  if (backdrop !== undefined) {
    theme.backdrop = backdrop
  }
  const flair = Object.hasOwn(FLAIR, ref) ? FLAIR[ref] : undefined

  if (flair?.messages !== undefined && theme.colors !== undefined) {
    const { light, dark } = theme.colors.inputs

    theme.colors = {
      ...theme.colors,
      inputs: {
        ...(light === undefined ? {} : { light: { ...light, ...flair.messages.light } }),
        ...(dark === undefined ? {} : { dark: { ...dark, ...flair.messages.dark } }),
      },
    }
  }
  if (flair?.style !== undefined) {
    theme.style = flair.style
  }
  const sound = (isRecord(picked) && typeof picked.scene === 'string' ? flair?.soundByScene?.[picked.scene] : undefined) ?? flair?.sound

  if (sound !== undefined) {
    theme.sound = sound
  }

  return {
    ok: true,
    look: { ref, label: json.name, theme, scene, shader: json.shader, clock: json.clock ?? null, palette: json.palette },
    warnings: result.warnings,
  }
}

export function loadBundled(id: string, now: Date): LoadResult {
  const bundled = Object.hasOwn(BUNDLED, id) ? BUNDLED[id] : undefined

  if (bundled === undefined) {
    return { ok: false, ref: id, error: `no bundled look ${id}` }
  }
  const { look, scenes } = bundled

  return loadLook(id, look, file => (Object.hasOwn(scenes, file) ? scenes[file] : undefined), now)
}
