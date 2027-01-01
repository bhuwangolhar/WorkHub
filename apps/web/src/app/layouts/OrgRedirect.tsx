import { Navigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { useMyOrganizations } from '@/features/organizations/hooks';

/** /app has no screen of its own: it opens the first organization. */
export function OrgRedirect() {
  const { data, error, isPending, refetch } = useMyOrganizations();

  if (isPending) {
    return (
      <p role="status" className="p-6">
        Loading your organizations...
      </p>
    );
  }
  if (error) {
    return (
      <div className="space-y-3 p-6">
        <p role="alert" className="text-destructive">
          {error.message}
        </p>
        <Button onClick={() => void refetch()}>Try again</Button>
      </div>
    );
  }
  const first = data[0];
  if (!first) {
    return <p className="p-6">You don’t belong to any organization yet.</p>;
  }
  return <Navigate to={`/app/${first.orgId}`} replace />;
}
