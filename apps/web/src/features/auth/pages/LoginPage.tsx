import { loginRequestSchema, type LoginRequest } from '@workhub/shared';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { zodResolver } from '@/lib/zod-resolver';
import { FormField } from '../components/FormField';
import { useSessionStore } from '../session';

export function LoginPage() {
  const store = useSessionStore();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginRequest>({
    resolver: zodResolver(loginRequestSchema),
    defaultValues: { email: '', password: '' },
  });

  const submit = handleSubmit(async (values) => {
    try {
      // The surrounding layout redirects once the session starts.
      await store.login(values);
    } catch (error) {
      setError('root', { message: error instanceof Error ? error.message : 'Sign-in failed' });
    }
  });

  return (
    <section className="max-w-sm space-y-4">
      <h1 className="text-2xl font-semibold">Sign in</h1>
      <form noValidate onSubmit={(event) => void submit(event)}>
        <FieldGroup>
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
      <p className="text-sm text-muted-foreground">
        No account?{' '}
        <Link to="/register" className="underline">
          Create an organization
        </Link>
      </p>
    </section>
  );
}
