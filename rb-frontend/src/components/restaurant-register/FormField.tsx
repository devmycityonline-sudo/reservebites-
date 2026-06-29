import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

type FormFieldProps = {
  label: string;
  htmlFor?: string;
  error?: string;
  hint?: string;
  required?: boolean;
  className?: string;
  children: ReactNode;
};

const FormField = ({
  label,
  htmlFor,
  error,
  hint,
  required,
  className,
  children,
}: FormFieldProps) => (
  <div className={cn('space-y-1.5', className)} data-field={htmlFor}>
    <label htmlFor={htmlFor} className="block text-sm font-medium text-foreground">
      {label}
      {required ? <span className="text-red-500"> *</span> : null}
    </label>
    {children}
    {hint && !error ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    {error ? <p className="text-sm text-red-500">{error}</p> : null}
  </div>
);

export default FormField;
