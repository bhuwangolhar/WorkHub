import type { Profile } from '@workhub/shared';
import { Link, useParams } from 'react-router';
import { QueryError } from '@/components/QueryError';
import { useDepartments } from '@/features/departments/hooks';
import { useOrgId } from '@/features/organizations/hooks';
import { ProfileForm } from '../components/ProfileForm';
import { useProfile } from '../hooks';

function Details({ profile }: { profile: Profile }) {
  const rows = [
    ['Email', profile.email],
    ['Job title', profile.jobTitle],
    ['Department', profile.departmentName],
    ['Manager', profile.managerName],
    ['Date of joining', profile.dateOfJoining],
    ['Employment type', profile.employmentType?.replace('_', ' ')],
    ['Phone', profile.phone],
  ] as const;

  return (
    <dl className="grid max-w-md grid-cols-[10rem_1fr] gap-2 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted-foreground">{label}</dt>
          <dd>{value ?? 'Not set'}</dd>
        </div>
      ))}
    </dl>
  );
}

function ProfileView({ orgId, memberId }: { orgId: string; memberId: string }) {
  const { data: profile, error, refetch } = useProfile(orgId, memberId);
  const departments = useDepartments(orgId);
  const failed = error ?? departments.error;

  return (
    <section className="space-y-6">
      <Link to={`/app/${orgId}/directory`} className="text-sm underline">
        Back to the directory
      </Link>
      {failed && (
        <QueryError
          error={failed}
          onRetry={() => {
            void refetch();
            void departments.refetch();
          }}
        />
      )}
      {!failed && (!profile || !departments.data) && <p role="status">Loading the profile...</p>}
      {profile && departments.data && (
        <>
          <h1 className="text-2xl font-semibold">{profile.fullName}</h1>
          <Details profile={profile} />
          {profile.editable !== 'none' && (
            <ProfileForm orgId={orgId} profile={profile} departments={departments.data} />
          )}
        </>
      )}
    </section>
  );
}

export function ProfilePage() {
  const orgId = useOrgId();
  const { memberId = '' } = useParams();
  return <ProfileView key={`${orgId}/${memberId}`} orgId={orgId} memberId={memberId} />;
}
