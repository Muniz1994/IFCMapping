// Per-browser preferences in localStorage. Storage can be unavailable (private window, blocked site
// data), so reads fall back to null and failed writes are ignored: the choice then lasts for this page only.

export function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function writeStored(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // storage unavailable: keep the choice in memory only
  }
}
