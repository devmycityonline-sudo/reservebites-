import { cn } from '@/lib/utils';
import type { AuthMode } from '@/types/restaurantAuth';

type AuthToggleProps = {
  mode: AuthMode;
  onChange: (mode: AuthMode) => void;
};

const AuthToggle = ({ mode, onChange }: AuthToggleProps) => (
  <div className="mb-6 flex rounded-full border border-orange-100 bg-orange-50 p-1">

    {(['register', 'login'] as const).map((item) => (
      <button
        key={item}
        type="button"
        onClick={() => onChange(item)}
        className={cn(
          'flex-1 rounded-full py-2.5 text-sm font-semibold transition-all duration-200',
          mode === item
            ? 'bg-white text-foreground shadow-sm'
            : 'text-muted-foreground hover:text-foreground',
        )}
      >
        {item === 'register' ? 'Register' : 'Login'}
      </button>
    ))}
  </div>
);

export default AuthToggle;
