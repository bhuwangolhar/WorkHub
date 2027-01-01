import { PERMISSIONS, type Permission, type Role } from '@workhub/shared';
import { useState } from 'react';
import { QueryError } from '@/components/QueryError';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useHasPermission, useOrgId } from '@/features/organizations/hooks';
import { useRoles, useUpdateRole } from '../hooks';
import { PERMISSION_LABELS } from '../permission-labels';

function Matrix({ orgId, roles }: { orgId: string; roles: Role[] }) {
  const update = useUpdateRole(orgId);
  // Only the columns with unsaved edits. Everything else shows what the server holds.
  const [drafts, setDrafts] = useState<Partial<Record<string, Permission[]>>>({});

  const selected = (role: Role) => drafts[role.id] ?? role.permissions;
  const discard = (roleId: string) => {
    setDrafts((current) => ({ ...current, [roleId]: undefined }));
  };

  function toggle(role: Role, permission: Permission, on: boolean) {
    const next = PERMISSIONS.filter((item) =>
      item === permission ? on : selected(role).includes(item),
    );
    const unchanged =
      next.length === role.permissions.length &&
      next.every((item) => role.permissions.includes(item));
    setDrafts((current) => ({ ...current, [role.id]: unchanged ? undefined : next }));
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Permission</TableHead>
          {roles.map((role) => (
            <TableHead key={role.id} className="text-center capitalize">
              {role.name}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {PERMISSIONS.map((permission) => (
          <TableRow key={permission}>
            <TableHead scope="row" className="font-normal">
              {PERMISSION_LABELS[permission]}
            </TableHead>
            {roles.map((role) => (
              <TableCell key={role.id} className="text-center">
                <input
                  type="checkbox"
                  className="size-4"
                  aria-label={`${role.name}: ${PERMISSION_LABELS[permission]}`}
                  checked={selected(role).includes(permission)}
                  disabled={!role.changeable.includes(permission) || update.isPending}
                  onChange={(event) => toggle(role, permission, event.target.checked)}
                />
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
      <TableFooter>
        <TableRow>
          <TableHead scope="row">Unsaved changes</TableHead>
          {roles.map((role) => {
            const draft = drafts[role.id];
            return (
              <TableCell key={role.id} className="text-center">
                {role.changeable.length === 0 ? (
                  <span className="text-muted-foreground">Read-only</span>
                ) : (
                  <div className="flex justify-center gap-1">
                    <Button
                      size="sm"
                      aria-label={`Save ${role.name}`}
                      disabled={!draft || update.isPending}
                      onClick={() => {
                        if (!draft) return;
                        update.mutate(
                          { roleId: role.id, permissions: draft },
                          { onSuccess: () => discard(role.id) },
                        );
                      }}
                    >
                      Save
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Reset ${role.name}`}
                      disabled={!draft}
                      onClick={() => discard(role.id)}
                    >
                      Reset
                    </Button>
                  </div>
                )}
              </TableCell>
            );
          })}
        </TableRow>
      </TableFooter>
    </Table>
  );
}

function Roles({ orgId }: { orgId: string }) {
  const { data, error, isPending, refetch } = useRoles(orgId);

  return (
    <>
      <p className="text-muted-foreground">
        The owner role can’t be changed, and you can’t change your own role or one that can do more
        than yours.
      </p>
      {isPending && <p role="status">Loading roles...</p>}
      {error && <QueryError error={error} onRetry={() => void refetch()} />}
      {data && <Matrix orgId={orgId} roles={data} />}
    </>
  );
}

export function RolesPage() {
  const orgId = useOrgId();
  const canManage = useHasPermission('roles:manage');

  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">Roles and permissions</h1>
      {canManage ? (
        // Keyed, so unsaved edits never carry over to another organization.
        <Roles key={orgId} orgId={orgId} />
      ) : (
        <p>You don’t have permission to manage roles.</p>
      )}
    </section>
  );
}
