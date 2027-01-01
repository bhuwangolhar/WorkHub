import { ERROR_CODES, registerOrgRequestSchema, type RegisterOrgRequest } from '@workhub/shared';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { ApiError } from '@/lib/api-client';
import { zodResolver } from '@/lib/zod-resolver';
import { FormField } from '../components/FormField';
import { useSessionStore } from '../session';

export function RegisterPage() {
  const store = useSessionStore();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterOrgRequest>({
    resolver: zodResolver(registerOrgRequestSchema),
    defaultValues: { organizationName: '', fullName: '', email: '', password: '' },
  });

  const submit = handleSubmit(async (values) => {
    try {
      await store.register(values);
    } catch (error) {
      const taken = error instanceof ApiError && error.code === ERROR_CODES.EMAIL_TAKEN;
      const message = error instanceof Error ? error.message : 'Registration failed';
      setError(taken ? 'email' : 'root', { message });
    }
  });

  return (
    <section className="max-w-sm space-y-4">
      <h1 className="text-2xl font-semibold">Create an organization</h1>
      <form noValidate onSubmit={(event) => void submit(event)}>
        <FieldGroup>
          <FormField
            label="Organization name"
            autoComplete="organization"
            error={errors.organizationName?.message}
            {...register('organizationName')}
          />
          <FormField
            label="Your name"
            autoComplete="name"
            error={errors.fullName?.message}
            {...register('fullName')}
          />
          <FormField
            label="Email"
            type="email"
            autoComplete="email"
            error={errors.email?.message}
            {...register('email')}
          />
          <FormField
            label="Password"
            type="password"
            autoComplete="new-password"
            error={errors.password?.message}
            {...register('password')}
          />
          {errors.root && (
            <p role="alert" className="text-destructive">
              {errors.root.message}
            </p>
          )}
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Creating...' : 'Create organization'}
          </Button>
        </FieldGroup>
      </form>
      <p className="text-sm text-muted-foreground">
        Already registered?{' '}
        <Link to="/login" className="underline">
          Sign in
        </Link>
      </p>
    </section>
  );
}
