import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  applyMode, applyTheme, saveMode, saveTheme, storedMode, storedTheme, systemDark, THEMES, type Mode, type ThemeInfo,
} from './theme'

interface ThemeContextValue {
  themes: ThemeInfo[]
  theme: string
  mode: Mode
  /** The mode in effect: system resolved to light or dark. */
  dark: boolean
  setTheme: (id: string) => void
  setMode: (mode: Mode) => void
  /** Show a theme without choosing it (hovering the picker); null restores the chosen one. */
  preview: (id: string | null) => void
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState(storedTheme)
  const [mode, setModeState] = useState(storedMode)
  const [osDark, setOsDark] = useState(systemDark)
  const dark = mode === 'dark' || (mode === 'system' && osDark)

  useEffect(() => applyTheme(theme), [theme])
  useEffect(() => applyMode(dark ? 'dark' : 'light'), [dark])

  useEffect(() => {  // follow the operating system's preference (used in system mode)
    const query = window.matchMedia('(prefers-color-scheme: dark)')
    const follow = () => setOsDark(query.matches)
    query.addEventListener('change', follow)
    return () => query.removeEventListener('change', follow)
  }, [])

  const setTheme = useCallback((id: string) => {
    setThemeState(id)
    saveTheme(id)
    applyTheme(id)
  }, [])

  const setMode = useCallback((next: Mode) => {
    setModeState(next)
    saveMode(next)
  }, [])

  const preview = useCallback((id: string | null) => applyTheme(id ?? theme), [theme])

  const value = useMemo(
    () => ({ themes: THEMES, theme, mode, dark, setTheme, setMode, preview }),
    [theme, mode, dark, setTheme, setMode, preview],
  )
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

// eslint-disable-next-line react/only-export-components
export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext)
  if (!context) throw new Error('useTheme needs a ThemeProvider')
  return context
}
