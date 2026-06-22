import { useEffect, useRef, useState } from 'react';

import { cn } from '@/lib/utils';

type OtpInputProps = {
  length?: number;
  onComplete?: (otp: string) => void;
  onChange?: (otp: string) => void;
  disabled?: boolean;
  error?: boolean;
  resetKey?: number;
  className?: string;
};

const OtpInput = ({
  length = 6,
  onComplete,
  onChange,
  disabled,
  error,
  resetKey = 0,
  className,
}: OtpInputProps) => {
  const [digits, setDigits] = useState<string[]>(() => Array(length).fill(''));
  const refs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    setDigits(Array(length).fill(''));
  }, [length, resetKey]);

  const notify = (next: string[]) => {
    const joined = next.join('');
    onChange?.(joined);
    if (joined.length === length && next.every((d) => d !== '')) {
      onComplete?.(joined);
    }
  };

  const handleChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return;
    const newDigits = [...digits];
    newDigits[index] = value.slice(-1);
    setDigits(newDigits);
    notify(newDigits);
    if (value && index < length - 1) refs.current[index + 1]?.focus();
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      refs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const paste = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length);
    const newDigits = paste.split('');
    while (newDigits.length < length) newDigits.push('');
    setDigits(newDigits);
    notify(newDigits);
    refs.current[Math.min(paste.length, length - 1)]?.focus();
    if (paste.length === length) onComplete?.(paste);
  };

  return (
    <div className={cn('flex justify-center gap-2', className)} onPaste={handlePaste}>
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          maxLength={1}
          value={d}
          disabled={disabled}
          onChange={(e) => handleChange(i, e.target.value)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          className={cn(
            'h-[52px] w-11 rounded-xl border-2 text-center text-[22px] font-semibold outline-none transition-all duration-200 sm:w-[44px]',
            'focus:border-primary focus:shadow-md focus:shadow-primary/15 focus:scale-105',
            error ? 'border-red-400 bg-red-50/50' : d ? 'border-primary/40 bg-orange-50/50' : 'border-[#e0e0e0] bg-white',
          )}
        />
      ))}
    </div>
  );
};

export default OtpInput;
