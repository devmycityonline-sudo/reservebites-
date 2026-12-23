import { useEffect, useState, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';

type SiteAccessGateProps = {
  children: ReactNode;
};

type SiteAccessStatus = {
  enabled: boolean;
  granted: boolean;
};

const SiteAccessGate = ({ children }: SiteAccessGateProps) => {
  const location = useLocation();
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let active = true;

    if (location.pathname === '/pin') {
      setReady(true);
      setUnavailable(false);
      return () => {
        active = false;
      };
    }

    setReady(false);
    setUnavailable(false);

    fetch('/api/site-access/status/', { credentials: 'same-origin', cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error('Unable to check site access.');
        }
        return response.json() as Promise<SiteAccessStatus>;
      })
      .then((status) => {
        if (!active) return;
        if (status.enabled === true && status.granted === true) {
          setReady(true);
          return;
        }
        if (status.enabled === false && status.granted === true) {
          setReady(true);
          return;
        }
        if (status.enabled === true && status.granted === false) {
          const next = `${location.pathname}${location.search}${location.hash}`;
          navigate(`/pin?next=${encodeURIComponent(next)}`, { replace: true });
          return;
        }
        throw new Error('Invalid site access response.');
      })
      .catch(() => {
        if (active) setUnavailable(true);
      });

    return () => {
      active = false;
    };
  }, [location.hash, location.pathname, location.search, navigate]);

  if (location.pathname === '/pin') {
    return <>{children}</>;
  }

  if (unavailable) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#0f0a08] px-4 text-center text-white">
        <p role="alert" className="max-w-sm text-sm text-white/75">
          Site access could not be checked. Please refresh and try again.
        </p>
      </main>
    );
  }

  if (!ready) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#0f0a08]" role="status">
        <Loader2 className="h-6 w-6 animate-spin text-orange-400" aria-label="Checking site access" />
      </main>
    );
  }

  return <>{children}</>;
};

export default SiteAccessGate;
