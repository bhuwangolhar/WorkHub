import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { useEffect, type ReactNode } from 'react';
import { Toaster } from '@/components/ui/toast';
import { SessionContext } from '@/features/auth/session';
import type { SessionStore } from '@/features/auth/session-store';

interface AppProvidersProps {
  sessionStore: SessionStore;
  queryClient: QueryClient;
  children: ReactNode;
}

export function AppProviders({ sessionStore, queryClient, children }: AppProvidersProps) {
  // Cached data belongs to one user: drop it when someone signs out or another person signs in.
  useEffect(() => {
    let userId: string | undefined;
    const check = () => {
      const state = sessionStore.getState();
      if (state.status === 'loading' || state.status === 'error') return;
      const next = state.status === 'authenticated' ? state.user.id : undefined;
      if (userId !== undefined && userId !== next) queryClient.clear();
      userId = next;
    };
    check();
    return sessionStore.subscribe(check);
  }, [sessionStore, queryClient]);

  return (
    <SessionContext value={sessionStore}>
      <QueryClientProvider client={queryClient}>
        {children}
        <Toaster />
      </QueryClientProvider>
    </SessionContext>
  );
}
