import { directoryQuerySchema } from '@workhub/shared';
import { useId, useState } from 'react';
import { Input } from '@/components/ui/input';
import { useDirectory } from '../hooks';

export interface PickedMember {
  id: string;
  name: string;
}

interface MemberPickerProps {
  label: string;
  orgId: string;
  value: PickedMember | null;
  onChange: (member: PickedMember | null) => void;
  /** Someone who must not be offered, such as the person choosing their own manager. */
  excludeId?: string;
  /** What choosing nobody means here. */
  emptyLabel?: string;
}

/**
 * Search, then choose. The server returns a short list of matches, so this still works when an
 * organization has thousands of members.
 */
export function MemberPicker({
  label,
  orgId,
  value,
  onChange,
  excludeId,
  emptyLabel = 'None',
}: MemberPickerProps) {
  const id = useId();
  const [search, setSearch] = useState('');
  const query = directoryQuerySchema.parse({ search: search.trim() || undefined });
  const { data, error } = useDirectory(orgId, query);
  const matches = (data?.items ?? []).filter(
    (item) => item.memberId !== excludeId && item.memberId !== value?.id,
  );

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <Input
        type="search"
        aria-label={`Search for ${label.toLowerCase()}`}
        placeholder="Type a name"
        maxLength={100}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      <select
        id={id}
        className="h-8 rounded-md border bg-background px-2 text-sm"
        value={value?.id ?? ''}
        onChange={(event) => {
          const match = matches.find((item) => item.memberId === event.target.value);
          onChange(match ? { id: match.memberId, name: match.fullName } : null);
        }}
      >
        <option value="">{emptyLabel}</option>
        {value && <option value={value.id}>{value.name}</option>}
        {matches.map((item) => (
          <option key={item.memberId} value={item.memberId}>
            {item.fullName}
          </option>
        ))}
      </select>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      )}
    </div>
  );
}
