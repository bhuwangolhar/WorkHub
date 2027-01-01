import type { InvitationPreview } from '@workhub/shared';
import { Link, useLocation } from 'react-router';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { SessionPending } from '@/features/auth/components/SessionPending';
import { useSession, useSessionStore } from '@/features/auth/session';
import { useIsSlow } from '@/lib/useIsSlow';
import { CreateAccountForm, SignInForm } from '../components/AcceptForms';
import { useAcceptInvitation, useInvitationPreview } from '../hooks';

function Acceptance({ token, invitation }: { token: string; invitation: InvitationPreview }) {
  const session = useSession();
  const store = useSessionStore();
  const accept = useAcceptInvitation();

  async function signOut() {
    try {
      await store.logout();
    } catch {
      toast.add({ title: 'Could not sign out. Try again.', type: 'error' });
    }
  }

  function renderAction() {
    if (session.status !== 'authenticated') {
      return invitation.accountExists ? (
        <SignInForm invitation={invitation} />
      ) : (
        <CreateAccountForm
          token={token}
          email={invitation.email}
          pending={accept.isPending}
          onAccept={accept.mutate}
        />
      );
    }
    if (session.user.email.toLowerCase() !== invitation.email.toLowerCase()) {
      return (
        <div className="space-y-3">
          <p>
            You are signed in as {session.user.email}, but this invitation is for {invitation.email}
            .
          </p>
          <Button variant="outline" onClick={() => void signOut()}>
            Sign out
          </Button>
        </div>
      );
    }
    return (
      <Button disabled={accept.isPending} onClick={() => accept.mutate({ token })}>
        {accept.isPending ? 'Joining...' : `Join ${invitation.orgName}`}
      </Button>
    );
  }

  return (
    <>
      <p>
        You are invited to join <strong>{invitation.orgName}</strong> as {invitation.role}.
      </p>
      {renderAction()}
      {accept.error && (
        <p role="alert" className="text-destructive">
          {accept.error.message}
        </p>
      )}
    </>
  );
}

function Invitation({ token }: { token: string }) {
  const { data, error, isPending, refetch } = useInvitationPreview(token);
  const isSlow = useIsSlow(isPending);

  if (isPending) {
    return (
      <p role="status">
        {isSlow
          ? 'Server is waking up (about 1 min). Please wait...'
          : 'Checking the invitation...'}
      </p>
    );
  }
  if (error) {
    return (
      <div className="space-y-3">
        <p role="alert" className="text-destructive">
          {error.message}
        </p>
        <Button variant="outline" onClick={() => void refetch()}>
          Try again
        </Button>
        <p>
          <Link to="/app" className="underline">
            Go to the app
          </Link>
        </p>
      </div>
    );
  }
  return <Acceptance token={token} invitation={data} />;
}

export function AcceptInvitationPage() {
  const session = useSession();
  // After "#", so it is never sent to a server with the page request.
  const token = new URLSearchParams(useLocation().hash.slice(1)).get('token') ?? '';

  // Know who is asking before offering a way to accept.
  if (session.status === 'loading') return <SessionPending failed={false} />;
  if (session.status === 'error') return <SessionPending failed />;

  return (
    <section className="max-w-sm space-y-4">
      <h1 className="text-2xl font-semibold">Invitation</h1>
      {token ? (
        <Invitation key={token} token={token} />
      ) : (
        <p>This link is incomplete. Ask for the whole invitation link again.</p>
      )}
    </section>
  );
}
