import { directoryQuerySchema, type DirectoryQuery } from '@workhub/shared';
import { useCallback } from 'react';
import { Link, useSearchParams } from 'react-router';
import { QueryError } from '@/components/QueryError';
import { SearchField } from '@/components/SearchField';
import { SelectField } from '@/components/SelectField';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useDepartments } from '@/features/departments/hooks';
import { useOrgId } from '@/features/organizations/hooks';
import { useDirectory } from '../hooks';

const DEFAULTS = directoryQuerySchema.parse({});

function Directory({ orgId }: { orgId: string }) {
  const [params, setParams] = useSearchParams();
  const parsed = directoryQuerySchema.safeParse(Object.fromEntries(params));
  const query: DirectoryQuery = parsed.success ? parsed.data : DEFAULTS;
  const { data, error, isPending, refetch } = useDirectory(orgId, query);
  const departments = useDepartments(orgId);

  const update = useCallback(
    (changes: Record<string, string>) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          // A new search or filter starts again at page 1.
          if (!('page' in changes)) next.delete('page');
          for (const [key, value] of Object.entries(changes)) {
            if (value) next.set(key, value);
            else next.delete(key);
          }
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );
  const search = useCallback((value: string) => update({ search: value }), [update]);
  const pages = data ? Math.max(Math.ceil(data.total / query.pageSize), 1) : 1;

  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">Directory</h1>
      <div className="flex flex-wrap items-end gap-3">
        <SearchField
          placeholder="Name, email or job title"
          value={query.search ?? ''}
          onSearch={search}
        />
        <SelectField
          label="Department"
          value={query.department ?? ''}
          onChange={(event) => update({ department: event.target.value })}
        >
          <option value="">All departments</option>
          {departments.data?.map((department) => (
            <option key={department.id} value={department.id}>
              {department.name}
            </option>
          ))}
        </SelectField>
      </div>
      {isPending && <p role="status">Loading the directory...</p>}
      {error && <QueryError error={error} onRetry={() => void refetch()} />}
      {data?.items.length === 0 && <p>No one matches.</p>}
      {data && data.items.length > 0 && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Job title</TableHead>
              <TableHead>Department</TableHead>
              <TableHead>Manager</TableHead>
              <TableHead>Email</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.items.map((person) => (
              <TableRow key={person.memberId}>
                <TableCell>
                  {person.canViewProfile ? (
                    <Link to={person.memberId} className="underline">
                      {person.fullName}
                    </Link>
                  ) : (
                    person.fullName
                  )}
                </TableCell>
                <TableCell>{person.jobTitle}</TableCell>
                <TableCell>{person.departmentName}</TableCell>
                <TableCell>{person.managerName}</TableCell>
                <TableCell>{person.email}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {data && (
        <div className="flex items-center justify-between gap-3 text-sm">
          <p role="status">
            {data.total} {data.total === 1 ? 'person' : 'people'} · Page {query.page} of {pages}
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
    </section>
  );
}

export function DirectoryPage() {
  const orgId = useOrgId();
  return <Directory key={orgId} orgId={orgId} />;
}
