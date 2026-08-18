import { describe, expect, it } from 'vitest';
import { hueForPath, isActivePath, navItems, normalisePath } from './nav-items';

/**
 * These exist because the bug they cover was invisible on the web and obvious
 * only on a phone: the static export serves /en/compare/index.html, so the
 * pathname carries a filename the route comparison knew nothing about, and
 * every tab rendered inactive on the device while looking fine in a browser.
 */
describe('path normalisation', () => {
  it('reduces an exported document path to its route', () => {
    expect(normalisePath('/index.html')).toBe('/');
    expect(normalisePath('/compare/index.html')).toBe('/compare');
    expect(normalisePath('/analysis/index.html')).toBe('/analysis');
  });

  it('reduces a trailing-slash path to its route', () => {
    expect(normalisePath('/')).toBe('/');
    expect(normalisePath('/records/')).toBe('/records');
  });

  it('leaves a plain web path alone', () => {
    expect(normalisePath('/')).toBe('/');
    expect(normalisePath('/calibration')).toBe('/calibration');
  });
});

describe('active destination', () => {
  it('matches the dashboard only at the root', () => {
    expect(isActivePath('/', '/')).toBe(true);
    expect(isActivePath('/index.html', '/')).toBe(true);
    // The dashboard must not claim every other page by prefix.
    expect(isActivePath('/compare', '/')).toBe(false);
    expect(isActivePath('/compare/index.html', '/')).toBe(false);
  });

  it('matches a section and anything nested inside it', () => {
    expect(isActivePath('/records', '/records')).toBe(true);
    expect(isActivePath('/records/index.html', '/records')).toBe(true);
    expect(isActivePath('/records/42', '/records')).toBe(true);
  });

  it('does not match a different section that shares a prefix', () => {
    expect(isActivePath('/recordsomething', '/records')).toBe(false);
  });
});

describe('destination hues', () => {
  it('gives every destination its own hue', () => {
    const hues = navItems.map((item) => item.hue);
    expect(new Set(hues).size).toBe(hues.length);
  });

  it('resolves the hue from an exported document path', () => {
    for (const item of navItems) {
      const exported =
        item.href === '/' ? '/index.html' : `${item.href}/index.html`;
      expect(hueForPath(exported)).toBe(item.hue);
    }
  });

  it('falls back to the accent on a path no destination owns', () => {
    expect(hueForPath('/settings')).toBe('--accent');
  });
});
