import type { Department } from '@workhub/shared';
import { useState } from 'react';
import { QueryError } from '@/components/QueryError';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useOrgId, useHasPermission } from '@/features/organizations/hooks';
import { DepartmentDialog } from '../components/DepartmentDialog';
import { useDeleteDepartment, useDepartments } from '../hooks';

function Departments({ orgId, canManage }: { orgId: string; canManage: boolean }) {
  const { data, error, isPending, refetch } = useDepartments(orgId);
  const { mutate: deleteDepartment } = useDeleteDepartment(orgId);
  const [editing, setEditing] = useState<Department | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Department | null>(null);

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Departments</h1>
        {canManage && <Button onClick={() => setEditing('new')}>New department</Button>}
      </div>
      {isPending && <p role="status">Loading departments...</p>}
      {error && <QueryError error={error} onRetry={() => void refetch()} />}
      {data?.length === 0 && <p className="text-muted-foreground">No departments yet.</p>}
      {data && data.length > 0 && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Head</TableHead>
              <TableHead>Members</TableHead>
              <TableHead>
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((department) => (
              <TableRow key={department.id}>
                <TableCell>{department.name}</TableCell>
                <TableCell>{department.headName ?? 'None'}</TableCell>
                <TableCell>{department.memberCount}</TableCell>
                <TableCell className="text-right">
                  {canManage && (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        aria-label={`Edit ${department.name}`}
                        onClick={() => setEditing(department)}
                      >
                        Edit
                      </Button>{' '}
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Delete ${department.name}`}
                        onClick={() => setDeleting(department)}
                      >
                        Delete
                      </Button>
                    </>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <DepartmentDialog orgId={orgId} editing={editing} onClose={() => setEditing(null)} />
      <Dialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
      >
        {deleting && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Delete {deleting.name}?</DialogTitle>
              <DialogDescription>
                Its members stay in the organization without a department.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDeleting(null)}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={() => {
                  deleteDepartment(deleting.id);
                  setDeleting(null);
                }}
              >
                Delete department
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </section>
  );
}

export function DepartmentsPage() {
  const orgId = useOrgId();
  const canManage = useHasPermission('departments:manage');
  // Keyed, so switching organization closes any open dialog.
  return <Departments key={orgId} orgId={orgId} canManage={canManage} />;
}
