// SHA-256 of a text's UTF-8 bytes, lowercase hex: what index.json and lock.json hold per file.
export async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))

  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('')
}

export async function hashFiles(files: Record<string, string>): Promise<Record<string, string>> {
  const hashes: Record<string, string> = {}

  for (const path of Object.keys(files).sort()) {
    hashes[path] = await sha256(files[path] ?? '')
  }

  return hashes
}
