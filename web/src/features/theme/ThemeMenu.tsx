import { CheckIcon, MonitorIcon, MoonIcon, PaletteIcon, SunIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { Mode, ThemeInfo } from './theme'
import { useTheme } from './ThemeProvider'

function Swatch({ theme, dark }: { theme: ThemeInfo; dark: boolean }) {
  const { background, colors } = dark ? theme.swatches.dark : theme.swatches.light
  return (
    <span className="flex items-center gap-0.5 rounded-full border px-1 py-0.5" style={{ background }} aria-hidden>
      {colors.map((color, i) => (
        <span key={i} className="size-2.5 rounded-full" style={{ background: color }} />
      ))}
    </span>
  )
}

const MODES: { value: Mode; label: string; icon: typeof SunIcon }[] = [
  { value: 'light', label: 'Light', icon: SunIcon },
  { value: 'dark', label: 'Dark', icon: MoonIcon },
  { value: 'system', label: 'System', icon: MonitorIcon },
]

/** Header menu: pick a theme (hover previews it) and the light/dark/system mode. */
export function ThemeMenu() {
  const { themes, theme, mode, dark, setTheme, setMode, preview } = useTheme()
  return (
    <DropdownMenu onOpenChange={(open) => !open && preview(null)}>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Theme">
              <PaletteIcon />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>Theme</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="w-56" onPointerLeave={() => preview(null)}>
        <DropdownMenuLabel>Theme</DropdownMenuLabel>
        {themes.map((t) => (
          <DropdownMenuItem
            key={t.id}
            onSelect={() => setTheme(t.id)}
            onPointerEnter={() => preview(t.id)}
            onFocus={() => preview(t.id)}
          >
            <Swatch theme={t} dark={dark} />
            <span className="grow">{t.name}</span>
            {t.id === theme && <CheckIcon />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Mode</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={mode} onValueChange={(value) => setMode(value as Mode)}>
          {MODES.map(({ value, label, icon: Icon }) => (
            <DropdownMenuRadioItem key={value} value={value} onSelect={(e) => e.preventDefault()}>
              <Icon />
              {label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
