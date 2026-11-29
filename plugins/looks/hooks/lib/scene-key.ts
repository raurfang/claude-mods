// The engine scene key of a look's scene: 1 to 64 characters of [A-Za-z0-9_-], which
// `<author>/<id>/<scene>` can pass. `lk-` plus the FNV-1a 32-bit hash of `<ref>/<scene>`, so
// always 11 characters.

const FNV_OFFSET = 0x811c9dc5
const FNV_PRIME = 0x01000193

export function sceneKey(ref: string, sceneName: string): string {
  let hash = FNV_OFFSET

  for (const byte of new TextEncoder().encode(`${ref}/${sceneName}`)) {
    hash = Math.imul(hash ^ byte, FNV_PRIME) >>> 0
  }

  return `lk-${hash.toString(16).padStart(8, '0')}`
}
