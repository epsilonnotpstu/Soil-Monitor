import 'server-only';
import { SheetsProvider } from './sheets-provider';
import type { DataProvider } from './types';

export type { DataProvider } from './types';

let cached: DataProvider | null = null;

/**
 * The single place the concrete data source is chosen. Swapping backends later
 * is a change here and nowhere else.
 */
export function getProvider(): DataProvider {
  cached ??= new SheetsProvider();
  return cached;
}
