'use client';

import { useQuery } from '@tanstack/react-query';
import { apiGet } from '@/lib/api-client';
import { healthResponseSchema } from '@/lib/schemas';

export const healthQueryKey = ['health'] as const;

/**
 * Upstream reachability, polled for the header status indicator.
 *
 * Refetches on the same 30 s cadence the node writes on. There is no point
 * asking faster, and Apps Script quota is a real constraint.
 */
export function useHealth() {
  return useQuery({
    queryKey: healthQueryKey,
    queryFn: ({ signal }) =>
      apiGet('/api/health', healthResponseSchema, undefined, signal),
    refetchInterval: 30_000,
    staleTime: 10_000,
  });
}
