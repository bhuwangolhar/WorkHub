import { correctAttendanceRequestSchema, type AttendanceRecord } from '@workhub/shared';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FieldGroup } from '@/components/ui/field';
import { FormField } from '@/features/auth/components/FormField';
import { zodResolver } from '@/lib/zod-resolver';
import { useCorrectRecord } from '../hooks';
import { formatDay, shiftDate, toClock, toInstant } from '../time';

const formSchema = z.object({
  checkIn: z.string().min(1, 'Enter a check-in time'),
  checkOut: z.string(),
  nextDay: z.boolean(),
  reason: correctAttendanceRequestSchema.shape.reason,
});
type FormValues = z.infer<typeof formSchema>;

function CorrectionForm({
  orgId,
  timeZone,
  record,
  onSaved,
}: {
  orgId: string;
  timeZone: string;
  record: AttendanceRecord;
  onSaved: () => void;
}) {
  const save = useCorrectRecord(orgId);
  const start = toClock(record.checkInAt, timeZone);
  const end = record.checkOutAt ? toClock(record.checkOutAt, timeZone) : null;
  const defaults: FormValues = {
    checkIn: start.time,
    checkOut: end?.time ?? '',
    nextDay: end !== null && end.date !== record.workDate,
    reason: '',
  };
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(formSchema), defaultValues: defaults });

  const submit = handleSubmit((values) => {
    // Only changed times are sent: a time input has no seconds, so resending would drop them.
    const checkInChanged = values.checkIn !== defaults.checkIn;
    const checkOutChanged =
      values.checkOut !== '' &&
      (values.checkOut !== defaults.checkOut || values.nextDay !== defaults.nextDay);
    if (!checkInChanged && !checkOutChanged) {
      setError('root', { message: 'Change a time before saving' });
      return;
    }
    const checkOutDate = values.nextDay ? shiftDate(record.workDate, 1) : record.workDate;
    const body = {
      reason: values.reason,
      ...(checkInChanged && {
        checkInAt: toInstant(record.workDate, values.checkIn, timeZone),
      }),
      ...(checkOutChanged && { checkOutAt: toInstant(checkOutDate, values.checkOut, timeZone) }),
    };
    save.mutate(
      { recordId: record.id, body },
      { onSuccess: onSaved, onError: (error) => setError('root', { message: error.message }) },
    );
  });

  return (
    <form noValidate onSubmit={(event) => void submit(event)}>
      <FieldGroup>
        <FormField
          label="Check-in time"
          type="time"
          error={errors.checkIn?.message}
          {...register('checkIn')}
        />
        <FormField label="Check-out time" type="time" {...register('checkOut')} />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4" {...register('nextDay')} />
          Check-out was on the next day
        </label>
        <FormField
          label="Reason"
          maxLength={200}
          error={errors.reason?.message}
          {...register('reason')}
        />
        {errors.root && (
          <p role="alert" className="text-destructive">
            {errors.root.message}
          </p>
        )}
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? 'Saving...' : 'Save correction'}
        </Button>
      </FieldGroup>
    </form>
  );
}

export function CorrectionDialog({
  orgId,
  timeZone,
  record,
  onClose,
}: {
  orgId: string;
  timeZone: string;
  record: AttendanceRecord | null;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={record !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      {record && (
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              Correct {record.memberName}, {formatDay(record.workDate)}
            </DialogTitle>
            <DialogDescription>
              Times are in {timeZone}. The change and your reason are recorded.
            </DialogDescription>
          </DialogHeader>
          <CorrectionForm orgId={orgId} timeZone={timeZone} record={record} onSaved={onClose} />
        </DialogContent>
      )}
    </Dialog>
  );
}
