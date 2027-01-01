import { SYSTEM_ROLES, type ListMembersQuery } from '@workhub/shared';
import { useEffect, useId, useState } from 'react';
import { SelectField } from '@/components/SelectField';
import { Input } from '@/components/ui/input';
import type { useMemberListQuery } from '../useMemberListQuery';

const SEARCH_DELAY_MS = 300;

interface MemberFiltersProps {
  query: ListMembersQuery;
  onChange: ReturnType<typeof useMemberListQuery>['update'];
}

export function MemberFilters({ query, onChange }: MemberFiltersProps) {
  const searchId = useId();
  const urlSearch = query.search ?? '';
  const [search, setSearch] = useState(urlSearch);
  const [seenUrlSearch, setSeenUrlSearch] = useState(urlSearch);

  // The URL can change without typing (the sidebar link, say): the box then follows it. A space
  // still being typed is left alone.
  if (urlSearch !== seenUrlSearch) {
    setSeenUrlSearch(urlSearch);
    if (search.trim() !== urlSearch) setSearch(urlSearch);
  }

  // One request after typing pauses, not one per key.
  useEffect(() => {
    if (search.trim() === urlSearch) return;
    const timer = setTimeout(() => {
      onChange({ search: search.trim() });
    }, SEARCH_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [search, urlSearch, onChange]);

  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="flex flex-col gap-1">
        <label htmlFor={searchId} className="text-sm font-medium">
          Search
        </label>
        <Input
          id={searchId}
          type="search"
          placeholder="Name or email"
          maxLength={100}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>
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
    </div>
  );
}
