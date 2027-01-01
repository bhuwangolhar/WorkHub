import { useId, type ComponentProps } from 'react';

type SelectFieldProps = ComponentProps<'select'> & { label: string };

/** A labelled native select: keyboard and screen-reader support come with the element. */
export function SelectField({ label, children, ...select }: SelectFieldProps) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <select id={id} className="h-8 rounded-md border bg-background px-2 text-sm" {...select}>
        {children}
      </select>
    </div>
  );
}
