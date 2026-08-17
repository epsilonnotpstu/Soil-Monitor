'use client';

import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { useState } from 'react';
import { ApiClientError } from '@/lib/api-client';
import { queryCacheStorage } from '@/lib/storage';

/**
 * All data fetching goes through TanStack Query on the client.
 *
 * Nothing here runs on the server: the mobile target is a static export with no
 * server of its own, so a server component reading the sheet would work on the
 * web and silently render an empty page on Android. Fetching client-side from
 * the first commit is what keeps one codebase serving both.
 *
 * The cache is persisted, so launching without a network shows the last known
 * readings instead of an empty dashboard. That is only defensible because the
 * offline banner states how old the cache is — stale data presented as current
 * is worse than no data at all, which is the same rule the staleness treatment
 * on the metric cards follows.
 */

/** How long a persisted cache stays usable before it is discarded. */
const CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // The node writes every 30 s. Treating data as fresh for 20 s means a
        // remount does not immediately re-hit Apps Script quota.
        staleTime: 20_000,
        gcTime: CACHE_MAX_AGE_MS,
        refetchOnWindowFocus: true,
        retry(failureCount, error) {
          // A rejected token or an unconfigured upstream will not fix itself by
          // being asked again; retrying only delays an accurate message.
          if (error instanceof ApiClientError) {
            if (
              error.code === 'UNAUTHORISED' ||
              error.code === 'NOT_CONFIGURED' ||
              error.code === 'BAD_REQUEST' ||
              error.code === 'UPSTREAM_ACTION_MISSING'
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
  const [persister] = useState(() =>
    createAsyncStoragePersister({
      storage: queryCacheStorage,
      key: 'mrittika.query-cache',
      throttleTime: 2000,
    }),
  );

  return (
    <PersistQueryClientProvider
      client={client}
      persistOptions={{
        persister,
        maxAge: CACHE_MAX_AGE_MS,
        // Mutations are not restored. Replaying a queued reference reading on
        // next launch could duplicate a row in the study's data, and a silent
        // duplicate is worse than a lost draft the observer can retype.
        dehydrateOptions: { shouldDehydrateMutation: () => false },
      }}
    >
      {children}
    </PersistQueryClientProvider>
  );
}
