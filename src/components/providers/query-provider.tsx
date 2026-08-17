'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { ApiClientError } from '@/lib/api-client';

/**
 * All data fetching goes through TanStack Query on the client.
 *
 * Nothing here runs on the server: the mobile target is a static export with no
 * server of its own, so a server component reading the sheet would work on the
 * web and silently render an empty page on Android. Fetching client-side from
 * the first commit is what keeps one codebase serving both.
 */
function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // The node writes every 30 s. Treating data as fresh for 20 s means a
        // remount does not immediately re-hit Apps Script quota.
        staleTime: 20_000,
        gcTime: 24 * 60 * 60 * 1000,
        refetchOnWindowFocus: true,
        retry(failureCount, error) {
          // A rejected token or an unconfigured upstream will not fix itself by
          // being asked again; retrying only delays an accurate message.
          if (error instanceof ApiClientError) {
            if (
              error.code === 'UNAUTHORISED' ||
              error.code === 'NOT_CONFIGURED' ||
              error.code === 'BAD_REQUEST'
            ) {
              return false;
            }
          }
          return failureCount < 2;
        },
        retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
      },
    },
  });
}

export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [client] = useState(makeQueryClient);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
