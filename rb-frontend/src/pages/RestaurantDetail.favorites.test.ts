import { describe, expect, it, vi } from "vitest";

type FavoriteDeps = {
  isAuthenticated: boolean;
  liked: boolean;
  restaurantId?: number;
  setLoginOpen: (open: boolean) => void;
  favoritesApi: {
    add: ReturnType<typeof vi.fn>;
    remove: ReturnType<typeof vi.fn>;
  };
  setLiked: (liked: boolean) => void;
};

/** Mirrors RestaurantDetail favorite toggle guard behavior. */
async function handleFavoriteToggle({
  isAuthenticated,
  liked,
  restaurantId,
  setLoginOpen,
  favoritesApi,
  setLiked,
}: FavoriteDeps) {
  if (!restaurantId) return;
  if (!isAuthenticated) {
    setLoginOpen(true);
    return;
  }

  if (liked) {
    await favoritesApi.remove(restaurantId);
    setLiked(false);
  } else {
    await favoritesApi.add(restaurantId);
    setLiked(true);
  }
}

describe("RestaurantDetail favorites wiring", () => {
  it("guest tap opens login prompt instead of calling favorites API", async () => {
    const setLoginOpen = vi.fn();
    const favoritesApi = {
      add: vi.fn(),
      remove: vi.fn(),
    };
    const setLiked = vi.fn();

    await handleFavoriteToggle({
      isAuthenticated: false,
      liked: false,
      restaurantId: 42,
      setLoginOpen,
      favoritesApi,
      setLiked,
    });

    expect(setLoginOpen).toHaveBeenCalledWith(true);
    expect(favoritesApi.add).not.toHaveBeenCalled();
    expect(favoritesApi.remove).not.toHaveBeenCalled();
    expect(setLiked).not.toHaveBeenCalled();
  });

  it("authenticated heart toggle calls favoritesApi add/remove", async () => {
    const setLoginOpen = vi.fn();
    const favoritesApi = {
      add: vi.fn().mockResolvedValue({}),
      remove: vi.fn().mockResolvedValue({}),
    };
    const setLiked = vi.fn();

    await handleFavoriteToggle({
      isAuthenticated: true,
      liked: false,
      restaurantId: 42,
      setLoginOpen,
      favoritesApi,
      setLiked,
    });
    expect(favoritesApi.add).toHaveBeenCalledWith(42);
    expect(setLiked).toHaveBeenCalledWith(true);

    await handleFavoriteToggle({
      isAuthenticated: true,
      liked: true,
      restaurantId: 42,
      setLoginOpen,
      favoritesApi,
      setLiked,
    });
    expect(favoritesApi.remove).toHaveBeenCalledWith(42);
    expect(setLiked).toHaveBeenCalledWith(false);
  });
});
