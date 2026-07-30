import { useEffect } from 'react';

import { getStaffAccessToken, isStaffAuthenticated } from '@/lib/staffAuth';
import { refreshStaffAccessToken } from '@/lib/staffHttp';

/** Keep staff access tokens fresh. Session ends only when staff clicks Logout. */
const STAFF_ACCESS_REFRESH_INTERVAL_MS = 10 * 60 * 1000;

export function useStaffSessionKeepAlive(enabled = true) {
  useEffect(() => {
    if (!enabled || !isStaffAuthenticated()) return;

    const keepAlive = () => {
      if (getStaffAccessToken()) {
        void refreshStaffAccessToken();
      }
    };

    keepAlive();
    const interval = window.setInterval(keepAlive, STAFF_ACCESS_REFRESH_INTERVAL_MS);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') keepAlive();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [enabled]);
}
