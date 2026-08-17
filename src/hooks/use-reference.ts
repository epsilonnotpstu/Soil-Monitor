'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPost } from '@/lib/api-client';
import {
  okResponseSchema,
  pairsResponseSchema,
  referenceListApiResponseSchema,
  type ReferenceInput,
} from '@/lib/schemas';

export function useReferenceReadings(location?: string | null) {
  return useQuery({
    queryKey: ['reference', location ?? null] as const,
    queryFn: ({ signal }) =>
      apiGet(
        '/api/reference',
        referenceListApiResponseSchema,
        { location: location ?? undefined, limit: 20000 },
        signal,
      ),
    staleTime: 20_000,
  });
}

/**
 * Server-computed node↔reference pairs.
 *
 * `toleranceSeconds` is passed through so the view can widen or narrow what
 * counts as a pair without a redeploy; the server always returns the actual
 * separation, so the client can re-judge quality itself.
 */
export function usePairs(location?: string | null) {
  return useQuery({
    queryKey: ['pairs', location ?? null] as const,
    queryFn: ({ signal }) =>
      apiGet(
        '/api/analysis/pairs',
        pairsResponseSchema,
        { location: location ?? undefined },
        signal,
      ),
    staleTime: 20_000,
  });
}

/**
 * Submit a reference reading.
 *
 * On success the reference list and the pairs are both invalidated, because a
 * new reading changes the comparison immediately — leaving a stale scatter plot
 * after a save would show the student a regression that no longer matches the
 * data they just entered.
 */
export function useSubmitReference() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: ReferenceInput) =>
      apiPost('/api/reference', input, okResponseSchema),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['reference'] }),
        queryClient.invalidateQueries({ queryKey: ['pairs'] }),
        queryClient.invalidateQueries({ queryKey: ['health'] }),
      ]);
    },
  });
}
