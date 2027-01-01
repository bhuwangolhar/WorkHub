import { Navigate, Outlet, useLocation } from 'react-router';
import { SessionPending } from '@/features/auth/components/SessionPending';
import { useSession } from '@/features/auth/session';

export function RequireSession() {
  const session = useSession();
  const location = useLocation();

  if (session.status === 'loading') return <SessionPending failed={false} />;
  if (session.status === 'error') return <SessionPending failed />;
  if (session.status === 'anonymous') {
    // Remember the page when a session ran out, but not after a sign-out: the next person to
    // sign in may be someone else.
    const state = session.signedOut ? null : { from: location.pathname };
    return <Navigate to="/login" replace state={state} />;
  }
  return <Outlet />;
}
