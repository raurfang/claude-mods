/** Mordeczka's line in the band above the prompt, and when it was shown (ms, `$.clock.now()`). */
export type Said = { text: string; at: number }

declare module 'claude-code' {
  interface PluginState {
    mordeczka: { said: Said | null }
  }
}
