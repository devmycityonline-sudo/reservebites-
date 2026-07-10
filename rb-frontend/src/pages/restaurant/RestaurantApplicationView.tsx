import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Loader2, Sparkles } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';

import ApplicationReadOnlyPanel from '@/components/restaurant-register/ApplicationReadOnlyPanel';
import ApplicationViewTokenRecovery from '@/components/restaurant-register/ApplicationViewTokenRecovery';
import { useAuth } from '@/context/AuthContext';
import { isApplicationViewTokenExpiredError } from '@/lib/applicationDetailErrors';
import { getApiErrorMessage } from '@/lib/apiErrors';
import type { OwnerRegistrationDetail } from '@/services/ownerRegisterService';
import { getApplicationDetailById, getRegistrationDetail } from '@/services/ownerRegisterService';
import {
  cacheApplicationDetail,
  getStoredPartnerApplication,
} from '@/utils/partnerApplicationStorage';
import {
  loadApplicationDetail,
  loadApplicationDetailByViewToken,
} from '@/utils/loadApplicationDetail';

type ViewState = 'loading' | 'detail' | 'token_recovery' | 'error';

const RestaurantApplicationView = () => {
  const [searchParams] = useSearchParams();
  const appId = searchParams.get('app_id');
  const stored = getStoredPartnerApplication();
  const { user, isAuthenticated } = useAuth();
  const isOwnerSession = isAuthenticated && user?.role === 'restaurant_owner';

  const [detail, setDetail] = useState<OwnerRegistrationDetail | null>(null);
  const [viewState, setViewState] = useState<ViewState>('loading');
  const [error, setError] = useState('');
  const [recoveryEmail, setRecoveryEmail] = useState(stored?.email || '');

  const loadDetail = useCallback(async () => {
    setViewState('loading');
    setError('');

    try {
      if (isOwnerSession) {
        if (appId) {
          const { data } = await getApplicationDetailById(Number(appId));
          cacheApplicationDetail(data, data.view_token);
          setDetail(data);
          setViewState('detail');
          return;
        }

        const { data } = await getRegistrationDetail();
        cacheApplicationDetail(data, data.view_token);
        setDetail(data);
        setViewState('detail');
        return;
      }

      const data = await loadApplicationDetail(true);
      setDetail(data);
      setViewState('detail');
    } catch (err) {
      if (!isOwnerSession && isApplicationViewTokenExpiredError(err)) {
        setRecoveryEmail(stored?.email || '');
        setViewState('token_recovery');
        return;
      }
      setError(getApiErrorMessage(err, 'Could not load your application. Please try again from the status page.'));
      setViewState('error');
    }
  }, [appId, isOwnerSession, stored?.email]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const handleRecovered = async (viewToken: string) => {
    setViewState('loading');
    setError('');
    try {
      const data = await loadApplicationDetailByViewToken(viewToken);
      setDetail(data);
      setViewState('detail');
    } catch (err) {
      if (isApplicationViewTokenExpiredError(err)) {
        setViewState('token_recovery');
        setError('Your new link could not be opened. Please verify again.');
        return;
      }
      setError(getApiErrorMessage(err, 'Could not open your application after verification.'));
      setViewState('error');
    }
  };

  return (
    <div className="min-h-screen bg-[#f8f6f4]">
      <header className="sticky top-0 z-30 border-b border-orange-100 bg-white/95 shadow-sm backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
          <Link
            to="/restaurant/application"
            className="inline-flex items-center gap-1.5 rounded-xl border border-orange-100 bg-white px-3 py-2 text-sm font-medium text-muted-foreground shadow-sm transition hover:border-primary/30 hover:text-primary"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </Link>
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className="hidden h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary sm:flex">
              <Sparkles className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate font-heading text-lg font-bold sm:text-xl">Your application</h1>
              <p className="truncate text-xs text-muted-foreground sm:text-sm">
                {detail?.restaurant_name || stored?.restaurantName} · {detail?.email || stored?.email}
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        {viewState === 'loading' ? (
          <div className="flex flex-col items-center justify-center gap-3 py-24">
            <Loader2 className="h-10 w-10 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">Loading application details…</p>
          </div>
        ) : null}

        {viewState === 'token_recovery' ? (
          <ApplicationViewTokenRecovery
            initialEmail={recoveryEmail}
            restaurantName={stored?.restaurantName}
            onRecovered={(viewToken) => void handleRecovered(viewToken)}
          />
        ) : null}

        {viewState === 'error' ? (
          <div className="mx-auto max-w-md rounded-2xl border border-red-200 bg-white p-8 text-center shadow-sm">
            <p className="text-sm text-red-600">{error}</p>
            <Link
              to="/restaurant/application"
              className="mt-4 inline-block text-sm font-semibold text-primary hover:underline"
            >
              Back to application status
            </Link>
          </div>
        ) : null}

        {viewState === 'detail' && detail ? (
          <ApplicationReadOnlyPanel data={detail} showNotice showHero />
        ) : null}
      </main>
    </div>
  );
};

export default RestaurantApplicationView;
