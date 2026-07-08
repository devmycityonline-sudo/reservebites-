import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useAuth } from "@/context/AuthContext";
import { getApiErrorMessage } from "@/lib/apiErrors";
import { favoritesApi } from "@/services/customerApi";

const FAVORITE_IDS_KEY = ["favorite-restaurant-ids"] as const;

export function useFavoriteRestaurantIds() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: FAVORITE_IDS_KEY,
    enabled: !authLoading && isAuthenticated,
    staleTime: 60_000,
    queryFn: async () => {
      const res = await favoritesApi.list();
      return new Set(res.data.map((restaurant) => restaurant.id));
    },
  });

  const toggleMutation = useMutation({
    mutationFn: async ({ restaurantId, liked }: { restaurantId: number; liked: boolean }) => {
      if (liked) {
        await favoritesApi.remove(restaurantId);
        return { restaurantId, liked: false };
      }
      await favoritesApi.add(restaurantId);
      return { restaurantId, liked: true };
    },
    onSuccess: ({ restaurantId, liked }) => {
      queryClient.setQueryData<Set<number>>(FAVORITE_IDS_KEY, (prev) => {
        const next = new Set(prev ?? []);
        if (liked) next.add(restaurantId);
        else next.delete(restaurantId);
        return next;
      });
      toast.success(liked ? "Saved to your restaurants" : "Removed from saved restaurants");
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, "Failed to update saved restaurant"));
    },
  });

  return {
    isAuthenticated,
    authLoading,
    ids: query.data ?? new Set<number>(),
    isLoading: query.isLoading,
    isFavorite: (restaurantId: number) => Boolean(query.data?.has(restaurantId)),
    toggleFavorite: (restaurantId: number) => {
      const liked = Boolean(query.data?.has(restaurantId));
      toggleMutation.mutate({ restaurantId, liked });
    },
    isToggling: toggleMutation.isPending,
    togglingId: toggleMutation.isPending ? toggleMutation.variables?.restaurantId ?? null : null,
  };
}
