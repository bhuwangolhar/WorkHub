import { Button } from '@/components/ui/button';
import { useIsSlow } from '@/lib/useIsSlow';
import { useSessionStore } from '../session';

/** Shown until we know whether the visitor is signed in. */
export function SessionPending({ failed }: { failed: boolean }) {
  const store = useSessionStore();
  const isSlow = useIsSlow(!failed);

  if (failed) {
    return (
      <div className="space-y-3 p-6">
        <p role="alert" className="text-destructive">
          Cannot reach the server.
        </p>
        <Button onClick={() => void store.restore()}>Try again</Button>
      </div>
    );
  }

  return (
    <p role="status" className="p-6">
      {isSlow ? 'Server is waking up (about 1 min). Please wait...' : 'Loading...'}
    </p>
  );
}
