import { cn } from '@/lib/utils';

type UnderlineInputProps = React.InputHTMLAttributes<HTMLInputElement> & {
  error?: string;
};

const UnderlineInput = ({ className, error, ...props }: UnderlineInputProps) => (
  <div className="w-full">
    <input className={cn('partner-underline-input', error && 'partner-underline-input-error', className)} {...props} />
    {error ? <p className="mt-1 text-xs text-red-500">{error}</p> : null}
  </div>
);

export default UnderlineInput;
