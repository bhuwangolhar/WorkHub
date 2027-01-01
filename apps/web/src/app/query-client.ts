import { MutationCache, QueryClient } from '@tanstack/react-query';
import { ApiError } from '@/lib/api-client';
import { retryDelay, shouldRetry } from '@/lib/retry';

export function createQueryClient(): QueryClient {
  const client: QueryClient = new QueryClient({
    mutationCache: new MutationCache({
      // A refused action can mean the screen's permissions are out of date: read them again.
      onError: (error) => {
        if (error instanceof ApiError && error.status === 403) {
          void client.invalidateQueries({ queryKey: ['organizations'] });
        }
      },
    }),
    defaultOptions: {
      queries: {
        retry: shouldRetry,
        retryDelay,
        staleTime: 10_000,
        refetchOnWindowFocus: false,
      },
      mutations: { retry: false },
    },
  });
  return client;
}
