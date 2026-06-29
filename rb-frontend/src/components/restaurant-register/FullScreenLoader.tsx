import { Loader2 } from 'lucide-react';

type FullScreenLoaderProps = {
  message?: string;
};

const FullScreenLoader = ({ message = 'Submitting your application…' }: FullScreenLoaderProps) => (
  <div
    className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-white/90 backdrop-blur-sm"
    role="status"
    aria-live="polite"
    aria-busy="true"
  >
    <Loader2 className="h-12 w-12 animate-spin text-primary" />
    <p className="mt-4 text-sm font-medium text-foreground">{message}</p>
    <p className="mt-1 text-xs text-muted-foreground">Please do not close this page</p>
  </div>
);

export default FullScreenLoader;
