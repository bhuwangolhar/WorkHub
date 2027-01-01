import { Navigate, Outlet, useLocation } from 'react-router';
import { SessionPending } from '@/features/auth/components/SessionPending';
import { useSession } from '@/features/auth/session';

/** Where to go after signing in: only ever a page of this app. */
function destination(state: unknown): string {
  const from = (state as { from?: unknown } | null)?.from;
  return typeof from === 'string' && from.startsWith('/app') ? from : '/app';
}

export function RequireAnonymous() {
  const session = useSession();
  const location = useLocation();

  if (session.status === 'loading') return <SessionPending failed={false} />;
  if (session.status === 'error') return <SessionPending failed />;
  if (session.status === 'authenticated') {
    return <Navigate to={destination(location.state)} replace />;
  }
  return <Outlet />;
}
