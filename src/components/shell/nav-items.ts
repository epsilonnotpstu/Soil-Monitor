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
  { href: '/', key: 'dashboard', icon: Gauge },
  { href: '/compare', key: 'compare', icon: GitCompareArrows },
  { href: '/calibration', key: 'calibration', icon: SlidersHorizontal },
  { href: '/analysis', key: 'analysis', icon: ChartSpline },
  { href: '/records', key: 'records', icon: Table2 },
];
