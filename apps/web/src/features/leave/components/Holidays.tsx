import {
  createHolidayRequestSchema,
  ERROR_CODES,
  type CreateHolidayRequest,
} from '@workhub/shared';
import { useForm } from 'react-hook-form';
import { QueryError } from '@/components/QueryError';
import { Button } from '@/components/ui/button';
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
import { useAddHoliday, useHolidays, useRemoveHoliday } from '../hooks';

const formatDate = (date: string) =>
  new Intl.DateTimeFormat('en-IN', { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(date));

function AddHoliday({ orgId }: { orgId: string }) {
  const add = useAddHoliday(orgId);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<CreateHolidayRequest>({
    resolver: zodResolver(createHolidayRequestSchema),
    defaultValues: { date: '', name: '' },
  });

  const submit = handleSubmit((values) => {
    add.mutate(values, {
      onSuccess: () => reset(),
      onError: (error) => {
        const taken = error instanceof ApiError && error.code === ERROR_CODES.HOLIDAY_EXISTS;
        setError(taken ? 'date' : 'root', { message: error.message });
      },
    });
  });

  return (
    <form
      noValidate
      onSubmit={(event) => void submit(event)}
      className="flex flex-wrap items-end gap-3"
    >
      <div className="w-44">
        <FormField label="Date" type="date" error={errors.date?.message} {...register('date')} />
      </div>
      <div className="w-64">
        <FormField label="Holiday name" error={errors.name?.message} {...register('name')} />
      </div>
      <Button type="submit" disabled={add.isPending}>
        Add holiday
      </Button>
      {errors.root && (
        <p role="alert" className="text-destructive">
          {errors.root.message}
        </p>
      )}
    </form>
  );
}

export function Holidays({
  orgId,
  year,
  canConfigure,
}: {
  orgId: string;
  year: number;
  canConfigure: boolean;
}) {
  const { data, error, isPending, refetch } = useHolidays(orgId, year);
  const remove = useRemoveHoliday(orgId);

  return (
    <section className="space-y-3" aria-labelledby="holidays">
      <h2 id="holidays" className="text-lg font-semibold">
        Holidays
      </h2>
      {canConfigure && <AddHoliday orgId={orgId} />}
      {isPending && <p role="status">Loading holidays...</p>}
      {error && <QueryError error={error} onRetry={() => void refetch()} />}
      {data?.length === 0 && <p className="text-muted-foreground">No holidays in {year}.</p>}
      {data && data.length > 0 && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((holiday) => (
              <TableRow key={holiday.id}>
                <TableCell>{formatDate(holiday.date)}</TableCell>
                <TableCell>{holiday.name}</TableCell>
                <TableCell className="text-right">
                  {canConfigure && (
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Remove ${holiday.name}`}
                      disabled={remove.isPending}
                      onClick={() => remove.mutate(holiday.id)}
                    >
                      Remove
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </section>
  );
}
