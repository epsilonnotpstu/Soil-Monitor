import { STORAGE_KEYS } from '@/lib/storage';

/**
 * Applies the stored theme before first paint.
 *
 * Without this the page renders light, then snaps to dark once React hydrates —
 * a flash that reads as a bug and is especially harsh on a phone at night in the
 * field. The script is deliberately tiny and dependency-free so it can run
 * synchronously in the head.
 *
 * It sets only the class. It must NOT narrow `color-scheme` to a single value:
 * on Android that tells the WebView the page cannot do dark, and the WebView
 * then algorithmically darkens our own light theme. See the note in
 * globals.css.
 */
const script = `
(function () {
  try {
    var stored = localStorage.getItem('${STORAGE_KEYS.theme}');
    var dark = stored === 'dark' ||
      ((stored === null || stored === 'system') &&
        window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', dark);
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
