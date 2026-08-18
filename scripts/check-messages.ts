/**
 * Message parity check.
 *
 * A missing key must fail the build rather than render as its own dotted path.
 * The app is English-only now, so this guards a single file — but it stays in
 * `verify` because it is also what catches a key referenced from a component
 * and never added to the bundle.
 *
 * Runs as `prebuild` for both targets and inside `npm run verify`.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const MESSAGES_DIR = join(process.cwd(), 'src', 'messages');

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

function flatten(value: Json, prefix = ''): string[] {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return [prefix];
  }

  return Object.entries(value).flatMap(([key, child]) =>
    flatten(child, prefix ? `${prefix}.${key}` : key),
  );
}

function readLocale(file: string): { locale: string; keys: Set<string> } {
  const locale = file.replace(/\.json$/, '');
  const raw = readFileSync(join(MESSAGES_DIR, file), 'utf8');
  const parsed = JSON.parse(raw) as Json;
  return { locale, keys: new Set(flatten(parsed)) };
}

const files = readdirSync(MESSAGES_DIR).filter((f) => f.endsWith('.json'));

if (files.length < 1) {
  process.stderr.write(
    `check:messages — expected at least one locale file in src/messages, found ${files.length}\n`,
  );
  process.exit(1);
}

const locales = files.map(readLocale);
const allKeys = new Set(locales.flatMap((l) => [...l.keys]));

let failures = 0;

for (const { locale, keys } of locales) {
  const missing = [...allKeys].filter((key) => !keys.has(key)).sort();
  if (missing.length > 0) {
    failures += missing.length;
    process.stderr.write(
      `\ncheck:messages — ${locale}.json is missing ${missing.length} key(s):\n`,
    );
    for (const key of missing) {
      process.stderr.write(`  ${key}\n`);
    }
  }
}

if (failures > 0) {
  process.stderr.write(
    `\ncheck:messages failed: ${failures} missing key(s). Every string must exist in every locale.\n`,
  );
  process.exit(1);
}

process.stdout.write(
  `check:messages — ${allKeys.size} keys, ${locales.map((l) => l.locale).join(' / ')}, no gaps\n`,
);
