import {
  createDepartmentRequestSchema,
  ERROR_CODES,
  type CreateDepartmentRequest,
  type Department,
} from '@workhub/shared';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FieldGroup } from '@/components/ui/field';
import { FormField } from '@/features/auth/components/FormField';
import { MemberPicker, type PickedMember } from '@/features/directory/components/MemberPicker';
import { ApiError } from '@/lib/api-client';
import { zodResolver } from '@/lib/zod-resolver';
import { useSaveDepartment } from '../hooks';

function DepartmentForm({
  orgId,
  department,
  onSaved,
}: {
  orgId: string;
  department: Department | null;
  onSaved: () => void;
}) {
  const save = useSaveDepartment(orgId, department?.id);
  const [head, setHead] = useState<PickedMember | null>(
    department?.headMemberId
      ? { id: department.headMemberId, name: department.headName ?? 'Current head' }
      : null,
  );
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<z.input<typeof createDepartmentRequestSchema>, unknown, CreateDepartmentRequest>({
    resolver: zodResolver(createDepartmentRequestSchema),
    defaultValues: { name: department?.name ?? '' },
  });

  const submit = handleSubmit(({ name }) => {
    save.mutate(
      { name, headMemberId: head?.id ?? null },
      {
        onSuccess: onSaved,
        onError: (error) => {
          const taken = error instanceof ApiError && error.code === ERROR_CODES.DEPARTMENT_EXISTS;
          setError(taken ? 'name' : 'root', { message: error.message });
        },
      },
    );
  });

  return (
    <form noValidate onSubmit={(event) => void submit(event)}>
      <FieldGroup>
        <FormField
          label="Name"
          autoComplete="off"
          error={errors.name?.message}
          {...register('name')}
        />
        <MemberPicker label="Head" orgId={orgId} value={head} onChange={setHead} />
        {errors.root && (
          <p role="alert" className="text-destructive">
            {errors.root.message}
          </p>
        )}
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? 'Saving...' : 'Save department'}
        </Button>
      </FieldGroup>
    </form>
  );
}

/** `editing` is null when closed, "new" when creating. */
export function DepartmentDialog({
  orgId,
  editing,
  onClose,
}: {
  orgId: string;
  editing: Department | 'new' | null;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={editing !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      {editing !== null && (
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing === 'new' ? 'New department' : 'Edit department'}</DialogTitle>
          </DialogHeader>
          <DepartmentForm
            orgId={orgId}
            department={editing === 'new' ? null : editing}
            onSaved={onClose}
          />
        </DialogContent>
      )}
    </Dialog>
  );
}
