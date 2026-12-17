import { Moon, Sun } from 'lucide-react'
import { useTheme } from 'next-themes'
import { Button } from '@/components/ui/button'

export function ThemeToggle() {
  const { resolvedTheme, systemTheme, setTheme } = useTheme()
  const isDark = resolvedTheme === 'dark'
  const next = isDark ? 'light' : 'dark'

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={isDark ? 'Usar tema claro' : 'Usar tema escuro'}
      className="rounded-full text-foreground/80 hover:text-foreground"
      onClick={() => setTheme(next === systemTheme ? 'system' : next)}
    >
      {isDark ? (
        <Sun className="size-5 text-amber-400" />
      ) : (
        <Moon className="size-5 text-slate-700" />
      )}
    </Button>
  )
}
