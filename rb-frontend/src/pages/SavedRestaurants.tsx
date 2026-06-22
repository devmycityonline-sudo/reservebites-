import AppLayout from "@/components/layout/AppLayout";
import PageContainer from "@/components/layout/PageContainer";
import { restaurants } from "@/data/mockData";
import RestaurantCard from "@/components/home/RestaurantCard";
import { Heart } from "lucide-react";

const SavedRestaurants = () => {
  const saved = restaurants.slice(0, 4);

  return (
    <AppLayout>
      <PageContainer className="py-4">
        <h1 className="text-2xl font-heading font-bold mb-6 flex items-center gap-2">
          <Heart className="h-6 w-6 text-primary" /> Saved Restaurants
        </h1>

        {saved.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {saved.map((r) => <RestaurantCard key={r.id} restaurant={r} />)}
          </div>
        ) : (
          <div className="text-center py-20">
            <p className="text-5xl mb-4">❤️</p>
            <h2 className="font-heading font-semibold text-xl mb-2">No saved restaurants yet</h2>
            <p className="text-muted-foreground">Tap the heart icon on any restaurant to save it</p>
          </div>
        )}
      </PageContainer>
    </AppLayout>
  );
};

export default SavedRestaurants;
