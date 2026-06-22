import { Loader2 } from 'lucide-react';

import { cn } from '@/lib/utils';

type ContinueButtonProps = {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  loading?: boolean;
  type?: 'button' | 'submit';
  className?: string;
};

const ContinueButton = ({
  children,
  onClick,
  disabled,
  loading,
  type = 'button',
  className,
}: ContinueButtonProps) => (
  <button
    type={type}
    disabled={disabled || loading}
    onClick={onClick}
    className={cn(
      'partner-continue-btn mt-10 w-full disabled:cursor-not-allowed disabled:opacity-50',
      className,
    )}
  >
    {loading ? <Loader2 className="mx-auto h-5 w-5 animate-spin" /> : children}
  </button>
);

export default ContinueButton;
