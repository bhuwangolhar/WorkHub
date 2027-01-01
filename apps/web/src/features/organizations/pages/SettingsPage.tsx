import {
  updateOrganizationRequestSchema,
  type Organization,
  type UpdateOrganizationRequest,
} from '@workhub/shared';
import { useController, useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { FieldError, FieldGroup, FieldLegend, FieldSet } from '@/components/ui/field';
import { toast } from '@/components/ui/toast';
import { FormField } from '@/features/auth/components/FormField';
import { zodResolver } from '@/lib/zod-resolver';
import { useOrganization, useOrgId, useUpdateOrganization } from '../hooks';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function SettingsForm({ organization }: { organization: Organization }) {
  const update = useUpdateOrganization(organization.id);
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<UpdateOrganizationRequest>({
    resolver: zodResolver(updateOrganizationRequestSchema),
    values: {
      name: organization.name,
      timezone: organization.timezone,
      workingDays: organization.workingDays,
    },
  });
  const { field: workingDays } = useController({ control, name: 'workingDays' });
  const selected = workingDays.value ?? [];

  const submit = handleSubmit((values) => {
    update.mutate(values, {
      onSuccess: () => toast.add({ title: 'Settings saved', type: 'success' }),
      onError: (error) => toast.add({ title: error.message, type: 'error' }),
    });
  });

  return (
    <form noValidate onSubmit={(event) => void submit(event)}>
      <FieldGroup>
        <FormField label="Organization name" error={errors.name?.message} {...register('name')} />
        <FormField
          label="Time zone"
          list="time-zones"
          error={errors.timezone?.message}
          {...register('timezone')}
        />
        <datalist id="time-zones">
          {Intl.supportedValuesOf('timeZone').map((zone) => (
            <option key={zone} value={zone} />
          ))}
        </datalist>
        <FieldSet>
          <FieldLegend variant="label">Working days</FieldLegend>
          <div className="flex flex-wrap gap-4">
            {DAYS.map((label, index) => {
              const day = index + 1; // ISO weekday: Monday is 1.
              return (
                <label key={label} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={selected.includes(day)}
                    onChange={(event) => {
                      workingDays.onChange(
                        event.target.checked
                          ? [...selected, day]
                          : selected.filter((value) => value !== day),
                      );
                    }}
                  />
                  {label}
                </label>
              );
            })}
          </div>
          {errors.workingDays && <FieldError>{errors.workingDays.message}</FieldError>}
        </FieldSet>
        <Button type="submit" disabled={update.isPending}>
          {update.isPending ? 'Saving...' : 'Save changes'}
        </Button>
      </FieldGroup>
    </form>
  );
}

export function SettingsPage() {
  const { data: organization } = useOrganization(useOrgId());
  // The shell shows loading and errors for the organization itself.
  if (!organization) return null;

  return (
    <section className="max-w-xl space-y-4">
      <h1 className="text-2xl font-semibold">Settings</h1>
      {organization.permissions.includes('org:update') ? (
        <SettingsForm key={organization.id} organization={organization} />
      ) : (
        <p>You don’t have permission to change these settings.</p>
      )}
    </section>
  );
}
