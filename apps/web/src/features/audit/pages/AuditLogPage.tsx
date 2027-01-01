import {
  AUDIT_ACTIONS,
  AUDIT_ENTITY_TYPES,
  auditLogQuerySchema,
  type AuditLogQuery,
  type Organization,
} from '@workhub/shared';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { QueryError } from '@/components/QueryError';
import { SelectField } from '@/components/SelectField';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { MemberPicker, type PickedMember } from '@/features/directory/components/MemberPicker';
import { useOrganization, useOrgId } from '@/features/organizations/hooks';
import { useAuditLog } from '../hooks';
import { ACTION_LABELS, actionLabel, describeMetadata, ENTITY_LABELS } from '../labels';

const DEFAULTS = auditLogQuerySchema.parse({});

function DateFilter({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={`audit-${label}`}>{label}</Label>
      <Input
        id={`audit-${label}`}
        type="date"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

function AuditLog({ organization }: { organization: Organization }) {
  const [params, setParams] = useSearchParams();
  const parsed = auditLogQuerySchema.safeParse(Object.fromEntries(params));
  const query: AuditLogQuery = parsed.success ? parsed.data : DEFAULTS;
  const { data, error, isPending, refetch } = useAuditLog(organization.id, query);
  const [picked, setPicked] = useState<PickedMember | null>(null);
  const times = new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'medium',
    timeZone: organization.timezone,
  });

  function update(changes: Record<string, string>) {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        // A new filter starts again at page 1.
        if (!('page' in changes)) next.delete('page');
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      },
      { replace: true },
    );
  }

  function filterByActor(actor: PickedMember | null) {
    setPicked(actor);
    update({ actor: actor?.id ?? '' });
  }

  // After a reload the URL holds only the id; the name comes from what was picked or listed.
  const actor = query.actor
    ? {
        id: query.actor,
        name:
          (picked?.id === query.actor ? picked.name : undefined) ??
          data?.items.find((item) => item.actorMemberId === query.actor)?.actorName ??
          'Selected member',
      }
    : null;
  const pages = data ? Math.max(Math.ceil(data.total / query.pageSize), 1) : 1;

  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        <MemberPicker
          label="Actor"
          emptyLabel="Anyone"
          orgId={organization.id}
          value={actor}
          onChange={filterByActor}
        />
        <SelectField
          label="Action"
          value={query.action ?? ''}
          onChange={(event) => update({ action: event.target.value })}
        >
          <option value="">All actions</option>
          {AUDIT_ACTIONS.map((action) => (
            <option key={action} value={action}>
              {ACTION_LABELS[action]}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Record type"
          value={query.entity ?? ''}
          onChange={(event) => update({ entity: event.target.value })}
        >
          <option value="">All records</option>
          {AUDIT_ENTITY_TYPES.map((entity) => (
            <option key={entity} value={entity}>
              {ENTITY_LABELS[entity]}
            </option>
          ))}
        </SelectField>
        <DateFilter
          label="From"
          value={query.from ?? ''}
          // Moving one end past the other moves both, so the range is never backwards.
          onChange={(from) => update(query.to && from > query.to ? { from, to: from } : { from })}
        />
        <DateFilter
          label="To"
          value={query.to ?? ''}
          onChange={(to) => update(query.from && to && to < query.from ? { from: to, to } : { to })}
        />
        <Button variant="ghost" onClick={() => setParams({}, { replace: true })}>
          Clear filters
        </Button>
      </div>
      {isPending && <p role="status">Loading the audit log...</p>}
      {error && <QueryError error={error} onRetry={() => void refetch()} />}
      {data?.total === 0 && <p>No entries match.</p>}
      {data && data.items.length > 0 && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>When</TableHead>
              <TableHead>Who</TableHead>
              <TableHead>What</TableHead>
              <TableHead>Record</TableHead>
              <TableHead>Details</TableHead>
              <TableHead>IP address</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.items.map((entry) => (
              <TableRow key={entry.id}>
                <TableCell>{times.format(new Date(entry.createdAt))}</TableCell>
                <TableCell>
                  {entry.actorMemberId ? (
                    <button
                      type="button"
                      className="underline"
                      title="Show only this person"
                      onClick={() =>
                        filterByActor({
                          id: entry.actorMemberId ?? '',
                          name: entry.actorName ?? 'Selected member',
                        })
                      }
                    >
                      {entry.actorName ?? 'Unknown'}
                    </button>
                  ) : (
                    'System'
                  )}
                </TableCell>
                <TableCell>{actionLabel(entry.action)}</TableCell>
                <TableCell title={entry.entityId ?? undefined}>
                  {entry.entityType} {entry.entityId?.slice(0, 8)}
                </TableCell>
                <TableCell className="whitespace-normal">
                  {describeMetadata(entry.metadata)}
                </TableCell>
                <TableCell title={entry.userAgent ?? undefined}>{entry.ip}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {data && (
        <div className="flex items-center justify-between gap-3 text-sm">
          <p role="status">
            {data.total} {data.total === 1 ? 'entry' : 'entries'} · Page {query.page} of {pages}
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={query.page <= 1}
              onClick={() => update({ page: String(query.page - 1) })}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={query.page >= pages}
              onClick={() => update({ page: String(query.page + 1) })}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </>
  );
}

export function AuditLogPage() {
  const { data: organization } = useOrganization(useOrgId());
  // The shell shows loading and errors for the organization itself.
  if (!organization) return null;

  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">Audit log</h1>
      {organization.permissions.includes('audit:read') ? (
        <AuditLog key={organization.id} organization={organization} />
      ) : (
        <p>You don’t have permission to view the audit log.</p>
      )}
    </section>
  );
}
