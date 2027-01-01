import { useId } from 'react';
import { useNavigate } from 'react-router';
import { useMyOrganizations, useOrgId } from '../hooks';

export function OrgSwitcher() {
  const id = useId();
  const orgId = useOrgId();
  const navigate = useNavigate();
  const { data: organizations = [] } = useMyOrganizations();

  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-sm text-muted-foreground">
        Organization
      </label>
      <select
        id={id}
        value={orgId}
        onChange={(event) => void navigate(`/app/${event.target.value}`)}
        className="h-8 rounded-md border bg-background px-2 text-sm"
      >
        {organizations.map((organization) => (
          <option key={organization.orgId} value={organization.orgId}>
            {organization.orgName}
          </option>
        ))}
      </select>
    </div>
  );
}
