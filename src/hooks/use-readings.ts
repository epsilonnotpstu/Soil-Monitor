'use client';

import { useQuery } from '@tanstack/react-query';
import { apiGet } from '@/lib/api-client';
import {
  latestResponseSchema,
  locationsApiResponseSchema,
  readingsResponseSchema,
} from '@/lib/schemas';
import { rangeFromIso, type TimeRange } from '@/lib/series';

/** How often the dashboard re-asks. The node writes every 30 s. */
export const REFRESH_INTERVAL_MS = 30_000;

export type ReadingsArgs = {
  range: TimeRange;
  location: string | null;
  paused?: boolean;
};

/**
 * Readings for a range and location.
 *
 * The query key holds the *range*, not a computed `from` instant. Putting a
 * `Date.now()`-derived timestamp in the key would mint a new key on every render
 * and refetch forever; the lower bound is computed inside the query function
 * instead, where it is evaluated once per actual fetch.
 */
export function useReadings({ range, location, paused = false }: ReadingsArgs) {
  return useQuery({
    queryKey: ['readings', range, location] as const,
    queryFn: ({ signal }) =>
      apiGet(
        '/api/readings',
        readingsResponseSchema,
        {
          from: rangeFromIso(range),
          location: location ?? undefined,
          limit: 20000,
        },
        signal,
      ),
    refetchInterval: paused ? false : REFRESH_INTERVAL_MS,
    staleTime: REFRESH_INTERVAL_MS - 10_000,
  });
}

/** Newest record per location, for the metric cards. */
export function useLatestReadings(paused = false) {
  return useQuery({
    queryKey: ['readings', 'latest'] as const,
    queryFn: ({ signal }) =>
      apiGet('/api/readings/latest', latestResponseSchema, undefined, signal),
    refetchInterval: paused ? false : REFRESH_INTERVAL_MS,
    staleTime: 10_000,
  });
}

/** Every point tag, with counts and last-seen times. Changes rarely. */
export function useLocations() {
  return useQuery({
    queryKey: ['locations'] as const,
    queryFn: ({ signal }) =>
      apiGet('/api/locations', locationsApiResponseSchema, undefined, signal),
    staleTime: 5 * 60_000,
  });
}
