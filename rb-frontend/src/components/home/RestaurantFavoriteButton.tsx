import { useState } from "react";
import { Heart, Loader2 } from "lucide-react";

import { useAuthModal } from "@/context/AuthModalContext";
import { useFavoriteRestaurantIds } from "@/hooks/useFavoriteRestaurantIds";
import { cn } from "@/lib/utils";

type RestaurantFavoriteButtonProps = {
  restaurantId: number;
  className?: string;
};

const RestaurantFavoriteButton = ({ restaurantId, className }: RestaurantFavoriteButtonProps) => {
  const { openLogin } = useAuthModal();
  const { isAuthenticated, authLoading, isFavorite, toggleFavorite, togglingId } =
    useFavoriteRestaurantIds();
  const liked = isFavorite(restaurantId);
  const busy = togglingId === restaurantId;
  const [bursting, setBursting] = useState(false);

  return (
    <button
      type="button"
      aria-label={liked ? "Remove from saved restaurants" : "Save restaurant"}
      disabled={busy || authLoading}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (!isAuthenticated) {
          openLogin();
          return;
        }
        if (!liked) {
          setBursting(true);
          window.setTimeout(() => setBursting(false), 260);
        }
        toggleFavorite(restaurantId);
      }}
      className={cn(
        "absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-slate-500 shadow-md ring-1 ring-black/5",
        "home-ease transition-[transform,color,background-color] duration-200",
        "hover:text-brand-orange motion-safe:hover:scale-105",
        liked && "text-brand-orange",
        bursting && "fav-bursting",
        className,
      )}
    >
      <span className="fav-particle" aria-hidden />
      <span className="fav-particle" aria-hidden />
      <span className="fav-particle" aria-hidden />
      <span className="fav-particle" aria-hidden />
      {busy ? (
        <Loader2 className="relative z-[1] h-4 w-4 animate-spin" />
      ) : (
        <Heart className={cn("relative z-[1] h-4 w-4", liked && "fill-current")} />
      )}
    </button>
  );
};

export default RestaurantFavoriteButton;
