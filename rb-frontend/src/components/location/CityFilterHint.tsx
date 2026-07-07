import { CITY_FILTER_UNCONFIRMED_MESSAGE } from "@/hooks/useServiceRestaurants";

type CityFilterHintProps = {
  show: boolean;
  className?: string;
};

export function CityFilterHint({ show, className = "" }: CityFilterHintProps) {
  if (!show) return null;
  return (
    <p className={`text-xs text-amber-800 bg-amber-50 border border-amber-100 px-3 py-2 rounded-lg ${className}`}>
      {CITY_FILTER_UNCONFIRMED_MESSAGE}
    </p>
  );
}
