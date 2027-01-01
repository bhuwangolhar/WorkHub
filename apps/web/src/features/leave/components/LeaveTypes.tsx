import {
  createLeaveTypeRequestSchema,
  ERROR_CODES,
  type CreateLeaveTypeRequest,
  type LeaveType,
} from '@workhub/shared';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { QueryError } from '@/components/QueryError';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FieldGroup } from '@/components/ui/field';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { FormField } from '@/features/auth/components/FormField';
import { ApiError } from '@/lib/api-client';
import { zodResolver } from '@/lib/zod-resolver';
import { useLeaveTypes, useSaveLeaveType } from '../hooks';

function TypeForm({
  orgId,
  type,
  onSaved,
}: {
  orgId: string;
  type: LeaveType | null;
  onSaved: () => void;
}) {
  const save = useSaveLeaveType(orgId, type?.id);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<CreateLeaveTypeRequest>({
    resolver: zodResolver(createLeaveTypeRequestSchema),
    defaultValues: {
      name: type?.name ?? '',
      annualQuotaDays: type?.annualQuotaDays ?? 0,
      isPaid: type?.isPaid ?? true,
    },
  });

  const submit = handleSubmit((values) => {
    save.mutate(values, {
      onSuccess: onSaved,
      onError: (error) => {
        const taken = error instanceof ApiError && error.code === ERROR_CODES.LEAVE_TYPE_EXISTS;
        setError(taken ? 'name' : 'root', { message: error.message });
      },
    });
  });

  return (
    <form noValidate onSubmit={(event) => void submit(event)}>
      <FieldGroup>
        <FormField label="Type name" error={errors.name?.message} {...register('name')} />
        <FormField
          label="Days per year"
          type="number"
          min={0}
          step={0.5}
          error={errors.annualQuotaDays?.message}
          {...register('annualQuotaDays', { valueAsNumber: true })}
        />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4" {...register('isPaid')} />
          Paid leave
        </label>
        {type && (
          <p className="text-sm text-muted-foreground">
            A new number applies to balances allocated from now on.
          </p>
        )}
        {errors.root && (
          <p role="alert" className="text-destructive">
            {errors.root.message}
          </p>
        )}
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? 'Saving...' : 'Save leave type'}
        </Button>
      </FieldGroup>
    </form>
  );
}

export function LeaveTypes({ orgId, canConfigure }: { orgId: string; canConfigure: boolean }) {
  const { data, error, isPending, refetch } = useLeaveTypes(orgId);
  const [editing, setEditing] = useState<LeaveType | 'new' | null>(null);

  return (
    <section className="space-y-3" aria-labelledby="leave-types">
      <div className="flex items-center justify-between gap-3">
        <h2 id="leave-types" className="text-lg font-semibold">
          Leave types
        </h2>
        {canConfigure && <Button onClick={() => setEditing('new')}>New leave type</Button>}
      </div>
      {isPending && <p role="status">Loading leave types...</p>}
      {error && <QueryError error={error} onRetry={() => void refetch()} />}
      {data?.length === 0 && <p className="text-muted-foreground">No leave types yet.</p>}
      {data && data.length > 0 && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Days per year</TableHead>
              <TableHead>Paid</TableHead>
              <TableHead>
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((type) => (
              <TableRow key={type.id}>
                <TableCell>{type.name}</TableCell>
                <TableCell>{type.annualQuotaDays}</TableCell>
                <TableCell>{type.isPaid ? 'Yes' : 'No'}</TableCell>
                <TableCell className="text-right">
                  {canConfigure && (
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label={`Edit ${type.name}`}
                      onClick={() => setEditing(type)}
                    >
                      Edit
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <Dialog
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
      >
        {editing !== null && (
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>{editing === 'new' ? 'New leave type' : 'Edit leave type'}</DialogTitle>
            </DialogHeader>
            <TypeForm
              orgId={orgId}
              type={editing === 'new' ? null : editing}
              onSaved={() => setEditing(null)}
            />
          </DialogContent>
        )}
      </Dialog>
    </section>
  );
}
