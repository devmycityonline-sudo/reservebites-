import { ArrowLeft, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';

type ScreenShellProps = {
  progress: number;
  onBack?: () => void;
  showBack?: boolean;
  screenKey: string | number;
  children: React.ReactNode;
};

const ScreenShell = ({ progress, onBack, showBack = true, screenKey, children }: ScreenShellProps) => (
  <div className="partner-register min-h-screen bg-white">
    <div className="partner-progress-track">
      <div className="partner-progress-fill" style={{ width: `${Math.min(100, progress)}%` }} />
    </div>

    <div className="relative px-5 pt-4">
      {showBack && onBack ? (
        <button
          type="button"
          onClick={onBack}
          className="absolute left-5 top-4 flex h-10 w-10 items-center justify-center rounded-full text-foreground transition-colors hover:bg-gray-100"
          aria-label="Go back"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
      ) : null}

      <Link
        to="/"
        className={`inline-flex items-center gap-2 ${showBack && onBack ? 'ml-12' : ''}`}
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary">
          <Sparkles className="h-3 w-3 text-white" />
        </span>
        <span className="font-heading text-sm font-bold text-foreground">ReserveBites</span>
      </Link>
    </div>

    <main className="flex min-h-[calc(100vh-88px)] flex-col justify-center px-5 pb-10">
      <div key={screenKey} className="partner-screen-enter mx-auto w-full max-w-[480px]">
        {children}
      </div>
    </main>
  </div>
);

export default ScreenShell;
