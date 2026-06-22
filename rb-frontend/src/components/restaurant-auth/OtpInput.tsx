import { useEffect, useRef, useState } from 'react';

import { cn } from '@/lib/utils';

type OtpInputProps = {
  onChange?: (otpString: string) => void;
  /** Called once when all 6 digits entered — parent should verify manually if avoiding auto-submit */
  onComplete?: (otpString: string) => void;
  disabled?: boolean;
  className?: string;
  error?: boolean;
  resetKey?: number;
  autoSubmit?: boolean;
};

const EMPTY: string[] = ['', '', '', '', '', ''];

const OtpInput = ({
  onChange,
  onComplete,
  disabled,
  className,
  error,
  resetKey = 0,
  autoSubmit = false,
}: OtpInputProps) => {
  const [digits, setDigits] = useState<string[]>([...EMPTY]);
  const digitsRef = useRef<string[]>([...EMPTY]);
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);
  const completedRef = useRef('');
  const [shake, setShake] = useState(false);

  useEffect(() => {
    const cleared = [...EMPTY];
    digitsRef.current = cleared;
    setDigits(cleared);
    completedRef.current = '';
  }, [resetKey]);

  useEffect(() => {
    if (error) {
      completedRef.current = '';
      setShake(true);
      const t = window.setTimeout(() => setShake(false), 400);
      return () => window.clearTimeout(t);
    }
  }, [error]);

  const notify = (newDigits: string[]) => {
    const otpString = newDigits.join('');
    onChange?.(otpString);

    const allFilled = newDigits.every((d) => d !== '');
    if (allFilled && otpString.length === 6 && otpString !== completedRef.current) {
      completedRef.current = otpString;
      if (autoSubmit) {
        onComplete?.(otpString);
      }
    }
    if (!allFilled) {
      completedRef.current = '';
    }
  };

  const handleChange = (index: number, value: string) => {
    const digit = value.replace(/\D/g, '').slice(-1);
    const newDigits = [...digitsRef.current];
    newDigits[index] = digit;
    digitsRef.current = newDigits;
    setDigits(newDigits);
    notify(newDigits);
    if (digit && index < 5) {
      inputsRef.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    const newDigits = [...EMPTY];
    pasted.split('').forEach((ch, i) => {
      newDigits[i] = ch;
    });
    digitsRef.current = newDigits;
    setDigits(newDigits);
    notify(newDigits);
    inputsRef.current[Math.min(pasted.length, 5)]?.focus();
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputsRef.current[index - 1]?.focus();
    }
  };

  return (
    <div className={cn('flex justify-center gap-2.5', shake && 'otp-shake', className)}>
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(el) => {
            inputsRef.current[index] = el;
          }}
          inputMode="numeric"
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          maxLength={1}
          value={digit}
          disabled={disabled}
          className={cn(
            'h-12 w-11 rounded-lg border-2 bg-white text-center text-lg font-semibold outline-none transition-colors focus:border-primary',
            error ? 'border-red-400' : 'border-gray-200',
          )}
          onChange={(e) => handleChange(index, e.target.value)}
          onKeyDown={(e) => handleKeyDown(index, e)}
          onPaste={handlePaste}
        />
      ))}
    </div>
  );
};

export default OtpInput;
