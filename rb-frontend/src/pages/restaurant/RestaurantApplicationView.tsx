import { useEffect, useState } from 'react';
import { ArrowLeft, Loader2, Sparkles } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';

import ApplicationReadOnlyPanel from '@/components/restaurant-register/ApplicationReadOnlyPanel';
import type { OwnerRegistrationDetail } from '@/services/ownerRegisterService';
import { getApplicationDetailById } from '@/services/ownerRegisterService';
import { getStoredPartnerApplication } from '@/utils/partnerApplicationStorage';
import { loadApplicationDetail } from '@/utils/loadApplicationDetail';

const RestaurantApplicationView = () => {
  const [searchParams] = useSearchParams();
  const appId = searchParams.get('app_id');
  const stored = getStoredPartnerApplication();
  const [detail, setDetail] = useState<OwnerRegistrationDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const load = async () => {
      try {
        if (appId) {
          // Always fetch by specific app ID — gets the exact application with fresh docs
          const { data } = await getApplicationDetailById(Number(appId));
          setDetail(data);
        } else {
          // Fallback to generic loader
          const data = await loadApplicationDetail(true);
          setDetail(data);
        }
      } catch {
        setError('Could not load your application. Please try again from the status page.');
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [appId]);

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
        {loading ? (
          <div className="flex flex-col items-center justify-center gap-3 py-24">
            <Loader2 className="h-10 w-10 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">Loading application details…</p>
          </div>
        ) : error ? (
          <div className="mx-auto max-w-md rounded-2xl border border-red-200 bg-white p-8 text-center shadow-sm">
            <p className="text-sm text-red-600">{error}</p>
            <Link to="/restaurant/application" className="mt-4 inline-block text-sm font-semibold text-primary hover:underline">
              Back to application status
            </Link>
          </div>
        ) : detail ? (
          <ApplicationReadOnlyPanel data={detail} showNotice showHero />
        ) : null}
      </main>
    </div>
  );
};

export default RestaurantApplicationView;
