import {
  loginRequestSchema,
  registerOrgRequestSchema,
  type InvitationPreview,
} from '@workhub/shared';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { FormField } from '@/features/auth/components/FormField';
import { useSessionStore } from '@/features/auth/session';
import { zodResolver } from '@/lib/zod-resolver';

const newAccountSchema = registerOrgRequestSchema.pick({ fullName: true, password: true });
const passwordSchema = loginRequestSchema.pick({ password: true });

export function CreateAccountForm({
  token,
  email,
  pending,
  onAccept,
}: {
  token: string;
  email: string;
  pending: boolean;
  onAccept: (body: { token: string; fullName: string; password: string }) => void;
}) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.input<typeof newAccountSchema>>({
    resolver: zodResolver(newAccountSchema),
    defaultValues: { fullName: '', password: '' },
  });

  const submit = handleSubmit((values) => onAccept({ token, ...values }));

  return (
    <form noValidate onSubmit={(event) => void submit(event)}>
      <FieldGroup>
        <FormField label="Email" type="email" autoComplete="username" value={email} readOnly />
        <FormField
          label="Your name"
          autoComplete="name"
          error={errors.fullName?.message}
          {...register('fullName')}
        />
        <FormField
          label="Choose a password"
          type="password"
          autoComplete="new-password"
          error={errors.password?.message}
          {...register('password')}
        />
        <Button type="submit" disabled={pending}>
          {pending ? 'Joining...' : 'Create account and join'}
        </Button>
      </FieldGroup>
    </form>
  );
}

/** Signing in here keeps the person on the invitation instead of sending them elsewhere. */
export function SignInForm({ invitation }: { invitation: InvitationPreview }) {
  const store = useSessionStore();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof passwordSchema>>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { password: '' },
  });

  const submit = handleSubmit(async ({ password }) => {
    try {
      await store.login({ email: invitation.email, password });
    } catch (error) {
      setError('root', { message: error instanceof Error ? error.message : 'Sign-in failed' });
    }
  });

  return (
    <form noValidate onSubmit={(event) => void submit(event)}>
      <FieldGroup>
        <p>You already have an account. Sign in to join.</p>
        <FormField
          label="Email"
          type="email"
          autoComplete="username"
          value={invitation.email}
          readOnly
        />
        <FormField
          label="Password"
          type="password"
          autoComplete="current-password"
          error={errors.password?.message}
          {...register('password')}
        />
        {errors.root && (
          <p role="alert" className="text-destructive">
            {errors.root.message}
          </p>
        )}
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Signing in...' : 'Sign in'}
        </Button>
      </FieldGroup>
    </form>
  );
}
