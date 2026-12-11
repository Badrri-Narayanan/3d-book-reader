import { useThemeStore } from '../../store/themeStore';
import type { ThemeId } from '../../types/settings';

const OPTIONS: { id: ThemeId; label: string; short: string }[] = [
  { id: 'realistic', label: 'Photorealistic', short: 'Real' },
  { id: 'stylized', label: 'Stylized', short: 'Stylized' },
];

/** Segmented theme selector. Switching never reloads the document or loses the page. */
export function ThemeSwitch({ compact = false }: { compact?: boolean }) {
  const theme = useThemeStore((s) => s.theme);
  const setTheme = useThemeStore((s) => s.setTheme);
  return (
    <div role="radiogroup" aria-label="Visual theme" className="flex rounded-full bg-black/15 p-1 text-xs font-medium">
      {OPTIONS.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={theme === o.id}
          onClick={() => setTheme(o.id)}
          data-testid={`theme-${o.id}`}
          className={`min-h-9 rounded-full px-3 transition ${theme === o.id ? 'bg-white/90 text-ink-900 shadow' : 'opacity-75 hover:opacity-100'}`}
        >
          {compact ? o.short : o.label}
        </button>
      ))}
    </div>
  );
}
