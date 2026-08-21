import dineOutImage from "@/assets/dine_out.png";

import { filterRestaurantsForDineCollection, type DineCollectionId } from "@/lib/dineInCollectionFilters";
import { getRestaurantCoverImage } from "@/lib/restaurantImage";
import type { RestaurantCard } from "@/types/customer";

export type DineCollectionCard = {
  id: DineCollectionId;
  title: string;
  subtitle: string;
  image: string;
  count: number;
};

const COLLECTION_SPECS: Array<{
  id: DineCollectionId;
  title: string;
  subtitle: (count: number) => string;
}> = [
  {
    id: "premium-evenings",
    title: "Premium Evenings",
    subtitle: (count) => `${count} curated fine-dine spot${count === 1 ? "" : "s"}`,
  },
  {
    id: "family-favorites",
    title: "Family Favorites",
    subtitle: (count) => `${count} trusted family restaurant${count === 1 ? "" : "s"}`,
  },
  {
    id: "rooftop-vibes",
    title: "Rooftop Vibes",
    subtitle: (count) => `${count} scenic rooftop experience${count === 1 ? "" : "s"}`,
  },
  {
    id: "luxury-table",
    title: "Luxury Table Bookings",
    subtitle: (count) => `${count} premium dining destination${count === 1 ? "" : "s"}`,
  },
  {
    id: "open-now",
    title: "Open Right Now",
    subtitle: (count) => `${count} spot${count === 1 ? "" : "s"} currently serving`,
  },
  {
    id: "best-deals",
    title: "Best Dining Deals",
    subtitle: (count) => `${count} spot${count === 1 ? "" : "s"} with offers`,
  },
];

/** Build collection cards with counts derived from the current restaurant list (city-scoped). */
export function buildDineCollectionCards(restaurants: RestaurantCard[]): DineCollectionCard[] {
  const coverFor = (index: number) =>
    getRestaurantCoverImage(restaurants[index] ?? restaurants[0]) ?? dineOutImage;

  return COLLECTION_SPECS.map((spec, index) => {
    const count = filterRestaurantsForDineCollection(restaurants, spec.id).length;
    return {
      id: spec.id,
      title: spec.title,
      subtitle: spec.subtitle(count),
      image: restaurants.length ? coverFor(index % restaurants.length) : dineOutImage,
      count,
    };
  });
}

/** Hide collections with zero matches in the current city — avoids empty click-through pages. */
export function populatedDineCollectionCards(cards: DineCollectionCard[]): DineCollectionCard[] {
  return cards.filter((card) => card.count > 0);
}
