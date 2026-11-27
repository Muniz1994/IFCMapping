// Theme and light/dark mode: applied as data-theme and the .dark class on <html>, remembered per
// browser. index.html applies the stored choice before the first paint (keep the keys in sync).
import { fontLoaders } from '@/themes/generated/fonts'
import manifest from '@/themes/generated/themes.json'

export type Mode = 'light' | 'dark' | 'system'
export type ThemeInfo = (typeof manifest)['themes'][number]

export const THEMES: ThemeInfo[] = manifest.themes
export const DEFAULT_THEME: string = manifest.default
export const THEME_KEY = 'ifcm-theme'
export const MODE_KEY = 'ifcm-mode'
const MODES: Mode[] = ['light', 'dark', 'system']

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // storage unavailable (private window, blocked site data): the choice lasts for this page only
  }
}

export function storedTheme(): string {
  const id = read(THEME_KEY)
  return id && THEMES.some((t) => t.id === id) ? id : DEFAULT_THEME
}

export function storedMode(): Mode {
  const mode = read(MODE_KEY)
  return MODES.includes(mode as Mode) ? (mode as Mode) : 'system'
}

export function saveTheme(id: string): void {
  write(THEME_KEY, id)
}

export function saveMode(mode: Mode): void {
  write(MODE_KEY, mode)
}

export const systemDark = (): boolean => window.matchMedia('(prefers-color-scheme: dark)').matches

export function isDark(mode: Mode): boolean {
  return mode === 'dark' || (mode === 'system' && systemDark())
}

export function applyTheme(id: string): void {
  document.documentElement.dataset.theme = id
  void loadFonts(id)
}

export function applyMode(mode: Mode): void {
  const dark = isDark(mode)
  const root = document.documentElement
  root.classList.toggle('dark', dark)
  root.style.colorScheme = dark ? 'dark' : 'light'
}

const loaded = new Set<string>()

/** Load a theme's fonts (bundled with the app, so this works offline). */
export async function loadFonts(id: string): Promise<void> {
  if (loaded.has(id)) return
  loaded.add(id)
  try {
    await fontLoaders[id]?.()
  } catch {
    loaded.delete(id)
  }
}
