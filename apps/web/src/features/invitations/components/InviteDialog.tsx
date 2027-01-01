import {
  createInvitationRequestSchema,
  ERROR_CODES,
  SYSTEM_ROLES,
  type CreatedInvitation,
  type CreateInvitationRequest,
  type Organization,
} from '@workhub/shared';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { SelectField } from '@/components/SelectField';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { FieldGroup } from '@/components/ui/field';
import { toast } from '@/components/ui/toast';
import { FormField } from '@/features/auth/components/FormField';
import { ApiError } from '@/lib/api-client';
import { zodResolver } from '@/lib/zod-resolver';
import { useCreateInvitation } from '../hooks';

function InviteForm({
  organization,
  onCreated,
}: {
  organization: Organization;
  onCreated: (invitation: CreatedInvitation) => void;
}) {
  const create = useCreateInvitation(organization.id);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<CreateInvitationRequest>({
    resolver: zodResolver(createInvitationRequestSchema),
    defaultValues: { email: '', role: 'employee' },
  });

  const submit = handleSubmit((values) => {
    create.mutate(values, {
      onSuccess: onCreated,
      onError: (error) => {
        const member = error instanceof ApiError && error.code === ERROR_CODES.ALREADY_MEMBER;
        setError(member ? 'email' : 'root', { message: error.message });
      },
    });
  });

  return (
    <form noValidate onSubmit={(event) => void submit(event)}>
      <FieldGroup>
        <FormField
          label="Email"
          type="email"
          autoComplete="off"
          error={errors.email?.message}
          {...register('email')}
        />
        <SelectField label="Role" {...register('role')}>
          {SYSTEM_ROLES.filter((role) => organization.role === 'owner' || role !== 'owner').map(
            (role) => (
              <option key={role} value={role}>
                {role}
              </option>
            ),
          )}
        </SelectField>
        {errors.root && (
          <p role="alert" className="text-destructive">
            {errors.root.message}
          </p>
        )}
        <Button type="submit" disabled={create.isPending}>
          {create.isPending ? 'Creating...' : 'Create invitation'}
        </Button>
      </FieldGroup>
    </form>
  );
}

/** Shown once: the server keeps only a hash of the token, so the link can't be shown again. */
function InviteLink({ invitation }: { invitation: CreatedInvitation }) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(invitation.inviteUrl);
      toast.add({ title: 'Link copied', type: 'success' });
    } catch {
      toast.add({ title: 'Could not copy. Select the link and copy it.', type: 'error' });
    }
  }

  return (
    <div className="space-y-3">
      <p role="status">
        {invitation.emailSent
          ? `An email was sent to ${invitation.email}.`
          : `No email was sent. Copy this link and send it to ${invitation.email}.`}
      </p>
      <FormField
        label="Invitation link"
        readOnly
        value={invitation.inviteUrl}
        onFocus={(event) => event.target.select()}
      />
      {/* The form that had focus is gone: keep keyboard users inside the dialog. */}
      <Button autoFocus onClick={() => void copy()}>
        Copy link
      </Button>
    </div>
  );
}

export function InviteDialog({ organization }: { organization: Organization }) {
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState<CreatedInvitation | null>(null);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setCreated(null);
      }}
    >
      <DialogTrigger render={<Button />}>Invite member</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Invite a member</DialogTitle>
          <DialogDescription>The link works once and expires in 7 days.</DialogDescription>
        </DialogHeader>
        {created ? (
          <InviteLink invitation={created} />
        ) : (
          <InviteForm organization={organization} onCreated={setCreated} />
        )}
      </DialogContent>
    </Dialog>
  );
}
