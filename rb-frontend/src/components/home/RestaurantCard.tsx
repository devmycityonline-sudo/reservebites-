import { Star, Clock, MapPin } from "lucide-react";
import { Link } from "react-router-dom";
import type { Restaurant } from "@/data/mockData";
import { Badge } from "@/components/ui/badge";

const RestaurantCard = ({ restaurant }: { restaurant: Restaurant }) => {
  const { id, name, cuisine, rating, reviewCount, priceRange, deliveryTime, distance, image, offer } = restaurant;

  return (
    <Link to={`/restaurant/${id}`} className="group block">
      <div className="relative overflow-hidden rounded-xl bg-card border transition-shadow hover:shadow-lg hover:shadow-primary/5">
        <div className="relative h-44 overflow-hidden">
          <img
            src={image}
            alt={name}
            loading="lazy"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
          {offer && (
            <div className="absolute bottom-2 left-2">
              <Badge className="gradient-primary text-primary-foreground border-0 font-bold text-xs">{offer}</Badge>
            </div>
          )}
        </div>
        <div className="p-3">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-heading font-semibold text-foreground truncate">{name}</h3>
            <div className="flex items-center gap-1 bg-green-600 text-primary-foreground px-1.5 py-0.5 rounded-md text-xs font-bold shrink-0">
              <Star className="h-3 w-3 fill-current" />
              {rating}
            </div>
          </div>
          <p className="text-xs text-muted-foreground mt-1 truncate">{cuisine.join(", ")}</p>
          <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
            <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{deliveryTime}</span>
            <span className="flex items-center gap-1"><MapPin className="h-3 w-3" />{distance}</span>
            <span>{priceRange}</span>
          </div>
        </div>
      </div>
    </Link>
  );
};

export default RestaurantCard;
