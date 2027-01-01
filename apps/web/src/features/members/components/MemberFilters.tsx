import { SYSTEM_ROLES, type ListMembersQuery } from '@workhub/shared';
import { useCallback } from 'react';
import { SearchField } from '@/components/SearchField';
import { SelectField } from '@/components/SelectField';
import { useDepartments } from '@/features/departments/hooks';
import type { useMemberListQuery } from '../useMemberListQuery';

interface MemberFiltersProps {
  orgId: string;
  query: ListMembersQuery;
  onChange: ReturnType<typeof useMemberListQuery>['update'];
}

export function MemberFilters({ orgId, query, onChange }: MemberFiltersProps) {
  const departments = useDepartments(orgId);
  const search = useCallback((value: string) => onChange({ search: value }), [onChange]);

  return (
    <div className="flex flex-wrap items-end gap-3">
      <SearchField placeholder="Name or email" value={query.search ?? ''} onSearch={search} />
      <SelectField
        label="Filter by role"
        value={query.role ?? ''}
        onChange={(event) => onChange({ role: event.target.value })}
      >
        <option value="">All roles</option>
        {SYSTEM_ROLES.map((role) => (
          <option key={role} value={role}>
            {role}
          </option>
        ))}
      </SelectField>
      <SelectField
        label="Filter by status"
        value={query.status ?? ''}
        onChange={(event) => onChange({ status: event.target.value })}
      >
        <option value="">All statuses</option>
        <option value="active">active</option>
        <option value="deactivated">deactivated</option>
      </SelectField>
      <SelectField
        label="Filter by department"
        value={query.department ?? ''}
        onChange={(event) => onChange({ department: event.target.value })}
      >
        <option value="">All departments</option>
        {departments.data?.map((department) => (
          <option key={department.id} value={department.id}>
            {department.name}
          </option>
        ))}
      </SelectField>
    </div>
  );
}
