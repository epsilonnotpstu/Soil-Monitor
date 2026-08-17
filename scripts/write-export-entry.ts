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

        var path = window.location.pathname;

        /*
         * Capacitor's asset server does not resolve a directory URL to its
         * index.html the way a web server does. It serves THIS document
         * instead, for any such path — so a hard load of /bn/settings/ lands
         * here rather than on the settings page, and an unguarded relative
         * redirect appends the locale again and again (observed on a device as
         * /bn/bn/bn/...).
         *
         * Asking for the index file explicitly resolves it, and covers every
         * route rather than only the locale roots.
         */
        if (path.length > 1 && path.charAt(path.length - 1) === '/') {
          window.location.replace(path + 'index.html');
          return;
        }

        /*
         * Already on a real document inside a locale: nothing to do. This also
         * stops the redirect above from looping if index.html itself ever fails
         * to resolve — a serving fault then shows as a blank screen, which is
         * diagnosable, rather than as an endless redirect, which is not.
         */
        for (var i = 0; i < supported.length; i++) {
          if (path.indexOf('/' + supported[i] + '/') !== -1) return;
        }

        var target = '${defaultLocale}';
        try {
          var stored = localStorage.getItem('${STORAGE_KEYS.locale}');
          if (stored && supported.indexOf(stored) !== -1) target = stored;
        } catch (e) {}

        /*
         * index.html explicitly, not the bare directory: the Android WebView's
         * asset server does not resolve a directory to its index the way a web
         * server does.
         */
        window.location.replace('./' + target + '/index.html');
      })();
    </script>
    <noscript>
      <meta http-equiv="refresh" content="0; url=./${defaultLocale}/index.html" />
    </noscript>
  </head>
  <body></body>
</html>
`;

writeFileSync(join(OUT_DIR, 'index.html'), html, 'utf8');
process.stdout.write(
  `write-export-entry — out/index.html redirects to the stored locale, default ${defaultLocale}\n`,
);
