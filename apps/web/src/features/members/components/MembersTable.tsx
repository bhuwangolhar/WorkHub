import {
  SYSTEM_ROLES,
  type ListMembersQuery,
  type Member,
  type MemberSort,
  type Organization,
} from '@workhub/shared';
import {
  createColumnHelper,
  functionalUpdate,
  rowPaginationFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type PaginationState,
  type SortingState,
  type Updater,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { useMemberListQuery } from '../useMemberListQuery';

// The server sorts and pages. The table only holds that state and draws the rows it is given.
const features = tableFeatures({ rowSortingFeature, rowPaginationFeature });
const column = createColumnHelper<typeof features, Member>();
const NO_MEMBERS: Member[] = [];

export interface MemberActions {
  changeRole: (member: Member, role: (typeof SYSTEM_ROLES)[number]) => void;
  changeStatus: (member: Member) => void;
  remove: (member: Member) => void;
}

interface MembersTableProps {
  members: Member[] | undefined;
  total: number;
  query: ListMembersQuery;
  onChange: ReturnType<typeof useMemberListQuery>['update'];
  organization: Organization;
  currentUserId: string;
  actions: MemberActions;
}

export function MembersTable({
  members,
  total,
  query,
  onChange,
  organization,
  currentUserId,
  actions,
}: MembersTableProps) {
  const columns = useMemo(() => {
    const isOwner = organization.role === 'owner';
    const canChangeRole = organization.permissions.includes('members:update_role');
    const canDeactivate = organization.permissions.includes('members:deactivate');
    // Mirrors the API's rules so that refused actions aren't offered.
    const editable = (member: Member) =>
      member.userId !== currentUserId && (isOwner || member.role !== 'owner');
    const dates = new Intl.DateTimeFormat('en-IN', {
      dateStyle: 'medium',
      timeZone: organization.timezone,
    });

    return column.columns([
      column.accessor('fullName', { id: 'name', header: 'Name' }),
      column.accessor('email', { id: 'email', header: 'Email' }),
      column.accessor('role', {
        id: 'role',
        header: 'Role',
        cell: ({ row }) => {
          const member = row.original;
          if (!canChangeRole || !editable(member)) return member.role;
          return (
            <select
              aria-label={`Role of ${member.fullName}`}
              value={member.role}
              onChange={(event) => {
                const role = SYSTEM_ROLES.find((item) => item === event.target.value);
                if (role) actions.changeRole(member, role);
              }}
              className="h-8 rounded-md border bg-background px-2 text-sm"
            >
              {SYSTEM_ROLES.filter((role) => isOwner || role !== 'owner').map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>
          );
        },
      }),
      column.accessor('status', { id: 'status', header: 'Status', enableSorting: false }),
      column.accessor('joinedAt', {
        id: 'joinedAt',
        header: 'Joined',
        cell: ({ getValue }) => dates.format(new Date(getValue())),
      }),
      column.display({
        id: 'actions',
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => {
          const member = row.original;
          if (!canDeactivate || !editable(member)) return null;
          const verb = member.status === 'active' ? 'Deactivate' : 'Reactivate';
          return (
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                aria-label={`${verb} ${member.fullName}`}
                onClick={() => actions.changeStatus(member)}
              >
                {verb}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Remove ${member.fullName}`}
                onClick={() => actions.remove(member)}
              >
                Remove
              </Button>
            </div>
          );
        },
      }),
    ]);
  }, [organization, currentUserId, actions]);

  const sorting: SortingState = [
    { id: query.sort.replace(/^-/, ''), desc: query.sort.startsWith('-') },
  ];
  const pagination: PaginationState = { pageIndex: query.page - 1, pageSize: query.pageSize };

  const table = useTable({
    features,
    columns,
    data: members ?? NO_MEMBERS,
    rowCount: total,
    getRowId: (member) => member.id,
    manualSorting: true,
    manualPagination: true,
    enableSortingRemoval: false,
    sortDescFirst: false,
    state: { sorting, pagination },
    onSortingChange: (updater: Updater<SortingState>) => {
      const [next] = functionalUpdate(updater, sorting);
      if (next) onChange({ sort: `${next.desc ? '-' : ''}${next.id}` as MemberSort });
    },
    onPaginationChange: (updater: Updater<PaginationState>) => {
      const next = functionalUpdate(updater, pagination);
      onChange({ page: next.pageIndex + 1 });
    },
  });

  return (
    <div className="space-y-3">
      <Table>
        <TableHeader>
          {table.getHeaderGroups().map((group) => (
            <TableRow key={group.id}>
              {group.headers.map((header) => {
                const sorted = header.column.getIsSorted();
                return (
                  <TableHead
                    key={header.id}
                    aria-sort={
                      sorted ? (sorted === 'desc' ? 'descending' : 'ascending') : undefined
                    }
                  >
                    {header.column.getCanSort() ? (
                      <button
                        type="button"
                        className="flex items-center gap-1"
                        onClick={header.column.getToggleSortingHandler()}
                      >
                        <table.FlexRender header={header} />
                        {sorted === 'asc' && <ArrowUp aria-hidden="true" className="size-3" />}
                        {sorted === 'desc' && <ArrowDown aria-hidden="true" className="size-3" />}
                      </button>
                    ) : (
                      <table.FlexRender header={header} />
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.map((row) => (
            <TableRow key={row.id}>
              {row.getAllCells().map((cell) => (
                <TableCell key={cell.id}>
                  <table.FlexRender cell={cell} />
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <div className="flex items-center justify-between gap-3 text-sm">
        <p role="status">
          {total} {total === 1 ? 'member' : 'members'} · Page {query.page} of{' '}
          {Math.max(table.getPageCount(), 1)}
        </p>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={!table.getCanPreviousPage()}
            onClick={() => table.previousPage()}
          >
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={!table.getCanNextPage()}
            onClick={() => table.nextPage()}
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}
