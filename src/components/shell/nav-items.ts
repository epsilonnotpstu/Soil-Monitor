import {
  ChartSpline,
  GitCompareArrows,
  Gauge,
  SlidersHorizontal,
  Table2,
  type LucideIcon,
} from 'lucide-react';

export type NavItem = {
  href: string;
  /** Key under the `nav` translation namespace. */
  key: 'dashboard' | 'compare' | 'calibration' | 'analysis' | 'records';
  icon: LucideIcon;
  /**
   * CSS custom property holding this destination's hue.
   *
   * Same discipline as the metric registry: one hue per destination, used for
   * its icon, its active state and its page rule, so the colour identifies the
   * section rather than decorating it. The `-ink`, `-tint` and `-line` variants
   * of each are derived in globals.css.
   */
  hue: string;
};

/**
 * Five destinations, in the order the work is actually done: watch the node,
 * compare it against the meters, derive a calibration, analyse the result, then
 * go to the underlying records.
 *
 * Settings lives in the header rather than here — it is not part of that flow,
 * and a sixth tab would crowd the bottom bar on a phone.
 */
export const navItems: readonly NavItem[] = [
  { href: '/', key: 'dashboard', icon: Gauge, hue: '--moisture' },
  { href: '/compare', key: 'compare', icon: GitCompareArrows, hue: '--salinity' },
  {
    href: '/calibration',
    key: 'calibration',
    icon: SlidersHorizontal,
    hue: '--vpd',
  },
  { href: '/analysis', key: 'analysis', icon: ChartSpline, hue: '--humidity' },
  { href: '/records', key: 'records', icon: Table2, hue: '--rain' },
];

/**
 * Reduce a pathname to the route it represents.
 *
 * Necessary because the two builds present the same route differently. On the
 * web the dashboard is `/`; in the Capacitor export the WebView actually sits
 * on `/en/compare/index.html`, so next-intl hands back `/compare/index.html`.
 * Comparing that against `/compare` fails, which on a device left every tab
 * looking inactive and every page title falling back to the neutral accent.
 */
export function normalisePath(pathname: string): string {
  let path = pathname;
  if (path.endsWith('/index.html')) {
    path = path.slice(0, -'index.html'.length);
  } else if (path.endsWith('.html')) {
    path = path.slice(0, -'.html'.length);
  }
  if (path.length > 1 && path.endsWith('/')) path = path.slice(0, -1);
  return path === '' ? '/' : path;
}

/** Whether `pathname` is inside the destination at `href`. */
export function isActivePath(pathname: string, href: string): boolean {
  const path = normalisePath(pathname);
  return href === '/' ? path === '/' : path === href || path.startsWith(`${href}/`);
}

/** The hue owned by whichever destination this path belongs to. */
export function hueForPath(pathname: string): string {
  const match = navItems.find((item) => isActivePath(pathname, item.href));
  return match?.hue ?? '--accent';
}
