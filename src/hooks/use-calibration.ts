'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPost } from '@/lib/api-client';
import {
  calibrationListResponseSchema,
  okResponseSchema,
  type CalibrationInput,
} from '@/lib/schemas';

export function useCalibrationRuns() {
  return useQuery({
    queryKey: ['calibration'] as const,
    queryFn: ({ signal }) =>
      apiGet(
        '/api/calibration',
        calibrationListResponseSchema,
        undefined,
        signal,
      ),
    staleTime: 60_000,
    // A missing branch on the deployed script will not fix itself by asking
    // again; the UI tells the operator to deploy instead.
    retry: false,
  });
}

export function useSaveCalibration() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CalibrationInput) =>
      apiPost('/api/calibration', input, okResponseSchema),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['calibration'] });
    },
  });
}
