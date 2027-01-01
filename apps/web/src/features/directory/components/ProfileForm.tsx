import {
  EMPLOYMENT_TYPES,
  updateProfileRequestSchema,
  type Department,
  type Profile,
  type UpdateProfileRequest,
} from '@workhub/shared';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { SelectField } from '@/components/SelectField';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { FormField } from '@/features/auth/components/FormField';
import { zodResolver } from '@/lib/zod-resolver';
import { useUpdateProfile } from '../hooks';
import { MemberPicker, type PickedMember } from './MemberPicker';

const formShape = z.object({
  jobTitle: z.string(),
  departmentId: z.string(),
  managerMemberId: z.string(),
  phone: z.string(),
  dateOfJoining: z.string(),
  employmentType: z.string(),
});
type FormValues = z.infer<typeof formShape>;

// Inputs hold strings; the API takes null to clear a field. The shared schema then validates.
const formSchema = formShape
  .transform((values) =>
    Object.fromEntries(
      Object.entries(values).map(([key, value]) => [key, value.trim() === '' ? null : value]),
    ),
  )
  .pipe(updateProfileRequestSchema);

const toForm = (profile: Profile): FormValues => ({
  jobTitle: profile.jobTitle ?? '',
  departmentId: profile.departmentId ?? '',
  managerMemberId: profile.managerMemberId ?? '',
  phone: profile.phone ?? '',
  dateOfJoining: profile.dateOfJoining ?? '',
  employmentType: profile.employmentType ?? '',
});

export function ProfileForm({
  orgId,
  profile,
  departments,
}: {
  orgId: string;
  profile: Profile;
  departments: Department[];
}) {
  const save = useUpdateProfile(orgId, profile.memberId);
  const [manager, setManager] = useState<PickedMember | null>(
    profile.managerMemberId
      ? { id: profile.managerMemberId, name: profile.managerName ?? 'Current manager' }
      : null,
  );
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    setError,
    formState: { errors, dirtyFields, isDirty },
  } = useForm<FormValues, unknown, UpdateProfileRequest>({
    resolver: zodResolver(formSchema),
    defaultValues: toForm(profile),
  });
  const all = profile.editable === 'all';

  const submit = handleSubmit((values) => {
    // Only what was edited, so an untouched field is never re-checked or overwritten.
    const changes = Object.fromEntries(
      Object.entries(values).filter(([key]) => key in dirtyFields),
    );
    save.mutate(changes, {
      onSuccess: (saved) => reset(toForm(saved)),
      onError: (error) => setError('root', { message: error.message }),
    });
  });

  return (
    <form noValidate onSubmit={(event) => void submit(event)} className="max-w-sm">
      <FieldGroup>
        {all && (
          <>
            <FormField
              label="Job title"
              error={errors.jobTitle?.message}
              {...register('jobTitle')}
            />
            <SelectField label="Department" {...register('departmentId')}>
              <option value="">None</option>
              {departments.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </SelectField>
            <MemberPicker
              label="Manager"
              orgId={orgId}
              excludeId={profile.memberId}
              value={manager}
              onChange={(member) => {
                setManager(member);
                setValue('managerMemberId', member?.id ?? '', { shouldDirty: true });
              }}
            />
            <FormField
              label="Date of joining"
              type="date"
              error={errors.dateOfJoining?.message}
              {...register('dateOfJoining')}
            />
            <SelectField label="Employment type" {...register('employmentType')}>
              <option value="">Not set</option>
              {EMPLOYMENT_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type.replace('_', ' ')}
                </option>
              ))}
            </SelectField>
          </>
        )}
        <FormField
          label="Phone"
          type="tel"
          autoComplete="off"
          error={errors.phone?.message}
          {...register('phone')}
        />
        {errors.root && (
          <p role="alert" className="text-destructive">
            {errors.root.message}
          </p>
        )}
        <Button type="submit" disabled={!isDirty || save.isPending}>
          {save.isPending ? 'Saving...' : 'Save profile'}
        </Button>
      </FieldGroup>
    </form>
  );
}
