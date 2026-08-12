import { useEffect, useMemo, useState } from "react";
import { Heart, Loader2 } from "lucide-react";

import AppLayout from "@/components/layout/AppLayout";
import PageContainer from "@/components/layout/PageContainer";
import RestaurantCard, { RESTAURANT_CARD_GRID_CLASS } from "@/components/home/RestaurantCard";
import ProceedToPayLoginSheet from "@/components/flows/ProceedToPayLoginSheet";
import { useAuth } from "@/context/AuthContext";
import { favoritesApi } from "@/services/customerApi";
import type { RestaurantCard as RestaurantCardType } from "@/types/customer";
import { getApiErrorMessage } from "@/lib/apiErrors";
import { toast } from "sonner";

const SavedRestaurants = ({ embedded = false }: { embedded?: boolean }) => {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [saved, setSaved] = useState<RestaurantCardType[]>([]);
  const [loading, setLoading] = useState(true);
  const [loginOpen, setLoginOpen] = useState(false);

  useEffect(() => {
    if (authLoading) return;

    if (!isAuthenticated) {
      setSaved([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    favoritesApi
      .list()
      .then((res) => {
        if (!cancelled) setSaved(res.data);
      })
      .catch((err) => {
        if (!cancelled) {
          setSaved([]);
          toast.error(getApiErrorMessage(err, "Failed to load saved restaurants"));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authLoading, isAuthenticated]);

  const showGuestPrompt = !authLoading && !isAuthenticated;

  const body = (
    <>
      <PageContainer className={embedded ? 'px-0 py-0' : 'py-4'}>
        <h1 className="text-2xl font-heading font-bold mb-6 flex items-center gap-2">
          <Heart className="h-6 w-6 text-primary" /> Saved Restaurants
        </h1>

        {authLoading || loading ? (
          <div className="flex items-center justify-center py-20 text-muted-foreground">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" />
            Loading saved restaurants…
          </div>
        ) : showGuestPrompt ? (
          <div className="rounded-xl border bg-card p-8 text-center">
            <p className="text-5xl mb-4">❤️</p>
            <h2 className="font-heading font-semibold text-xl mb-2">Sign in to see saved restaurants</h2>
            <p className="text-muted-foreground mb-4">Log in to save restaurants and view them here.</p>
            <button
              type="button"
              className="text-primary font-medium hover:underline"
              onClick={() => setLoginOpen(true)}
            >
              Sign in with email OTP
            </button>
          </div>
        ) : saved.length > 0 ? (
          <div className={RESTAURANT_CARD_GRID_CLASS}>
            {saved.map((restaurant) => (
              <RestaurantCard key={`${restaurant.id}-${restaurant.branch_id}`} restaurant={restaurant} />
            ))}
          </div>
        ) : (
          <div className="text-center py-20">
            <p className="text-5xl mb-4">❤️</p>
            <h2 className="font-heading font-semibold text-xl mb-2">No saved restaurants yet</h2>
            <p className="text-muted-foreground">Tap the heart icon on any restaurant to save it</p>
          </div>
        )}
      </PageContainer>

      <ProceedToPayLoginSheet
        open={loginOpen}
        onOpenChange={setLoginOpen}
        title="Log in to save restaurants"
        description="Sign in with email OTP to save restaurants and view them here."
      />
    </>
  );

  if (embedded) return body;
  return <AppLayout>{body}</AppLayout>;
};

export default SavedRestaurants;
