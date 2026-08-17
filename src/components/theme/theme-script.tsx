import { STORAGE_KEYS } from '@/lib/storage';

/**
 * Applies the stored theme before first paint.
 *
 * Without this the page renders light, then snaps to dark once React hydrates —
 * a flash that reads as a bug and is especially harsh on a phone at night in the
 * field. The script is deliberately tiny and dependency-free so it can run
 * synchronously in the head.
 */
const script = `
(function () {
  try {
    var stored = localStorage.getItem('${STORAGE_KEYS.theme}');
    var dark = stored === 'dark' ||
      ((stored === null || stored === 'system') &&
        window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', dark);
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  } catch (e) {}
})();
`;

export function ThemeScript() {
  return (
    <script
      // Static, self-authored string with no interpolated user input.
      dangerouslySetInnerHTML={{ __html: script }}
      suppressHydrationWarning
    />
  );
}
