/**
 * Writes `out/index.html` for the mobile static export.
 *
 * Every route in this app lives under a locale prefix, because the export has no
 * server to negotiate a language at request time. That leaves `/` with nothing
 * to render — fine on the web, where next.config's `redirects()` handles it, but
 * fatal in Capacitor: the Android WebView opens the webDir root and would find
 * no document at all.
 *
 * So the export gets a tiny entry document that honours the stored language
 * preference and otherwise falls back to Bengali. It is deliberately plain HTML
 * with no framework code, so it cannot fail while the bundle is still loading.
 */
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defaultLocale, locales } from '../src/i18n/routing';
import { STORAGE_KEYS } from '../src/lib/storage';

const OUT_DIR = join(process.cwd(), 'out');

if (!existsSync(OUT_DIR)) {
  process.stderr.write(
    'write-export-entry — no out/ directory. Run the export build first.\n',
  );
  process.exit(1);
}

const html = `<!doctype html>
<html lang="${defaultLocale}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <title>Mrittika</title>
    <script>
      (function () {
        var supported = ${JSON.stringify(locales)};
        var target = '${defaultLocale}';
        try {
          var stored = localStorage.getItem('${STORAGE_KEYS.locale}');
          if (stored && supported.indexOf(stored) !== -1) target = stored;
        } catch (e) {}
        location.replace('./' + target + '/');
      })();
    </script>
    <noscript>
      <meta http-equiv="refresh" content="0; url=./${defaultLocale}/" />
    </noscript>
  </head>
  <body></body>
</html>
`;

writeFileSync(join(OUT_DIR, 'index.html'), html, 'utf8');
process.stdout.write(
  `write-export-entry — out/index.html redirects to the stored locale, default ${defaultLocale}\n`,
);
