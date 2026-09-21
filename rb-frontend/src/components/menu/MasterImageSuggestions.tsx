import { useEffect, useMemo, useState } from "react";
import { Check, Sparkles, Image as ImageIcon, Loader2 } from "lucide-react";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import { masterCatalogApi, type MasterFoodItem } from "@/services/masterCatalogService";
import type { FoodType } from "@/types/menu";
import { cn } from "@/lib/utils";

interface MasterImageSuggestionsProps {
  searchQuery: string;
  categoryId?: number | string;
  selectedImageUrl?: string | null;
  onSelectImage: (imageUrl: string, suggestedFoodType?: FoodType) => void;
  className?: string;
}

interface PhotoOption {
  key: string;
  item: MasterFoodItem;
  photoUrl: string;
  photoIndex: number;
  totalPhotos: number;
}

export function MasterImageSuggestions({
  searchQuery,
  categoryId,
  selectedImageUrl,
  onSelectImage,
  className,
}: MasterImageSuggestionsProps) {
  const [suggestions, setSuggestions] = useState<MasterFoodItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await masterCatalogApi.search({
          q: trimmed,
          category_id: categoryId ? String(categoryId) : undefined,
        });
        const itemsWithImages = (res.data || []).filter(
          (item) => Boolean(item.image || item.image_url || (item.photos && item.photos.length > 0)),
        );
        setSuggestions(itemsWithImages);
      } catch {
        setSuggestions([]);
      } finally {
        setLoading(false);
      }
    }, 220);

    return () => clearTimeout(timer);
  }, [searchQuery, categoryId]);

  const photoOptions = useMemo<PhotoOption[]>(() => {
    const options: PhotoOption[] = [];
    suggestions.forEach((item) => {
      const allItemPhotos =
        item.photos && item.photos.length > 0
          ? item.photos
          : ([item.image || item.image_url].filter(Boolean) as string[]);

      allItemPhotos.forEach((url, index) => {
        options.push({
          key: `${item.id}-${index}-${url}`,
          item,
          photoUrl: url,
          photoIndex: index + 1,
          totalPhotos: allItemPhotos.length,
        });
      });
    });
    return options;
  }, [suggestions]);

  if (searchQuery.trim().length < 2) {
    return null;
  }

  if (loading && photoOptions.length === 0) {
    return (
      <div className={cn("flex items-center gap-2 rounded-xl border border-orange-100 bg-orange-50/50 p-2.5 text-xs text-orange-700", className)}>
        <Loader2 className="h-4 w-4 animate-spin text-orange-500" />
        <span>Finding matching standard photos for "{searchQuery.trim()}"…</span>
      </div>
    );
  }

  if (photoOptions.length === 0) {
    return null;
  }

  return (
    <div
      className={cn(
        "rounded-xl border border-amber-200/80 bg-gradient-to-br from-amber-50/60 via-orange-50/40 to-white p-3 shadow-xs transition-all",
        className,
      )}
    >
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
          <Sparkles className="h-3.5 w-3.5 text-orange-500" />
          <span>Suggested Photos from Platform Library</span>
          <span className="rounded-full bg-orange-100 px-1.5 py-0.2 text-[10px] font-bold text-orange-800">
            {photoOptions.length} photo{photoOptions.length === 1 ? "" : "s"}
          </span>
        </div>
        <span className="text-[11px] text-slate-400">Click to select · Click again to deselect</span>
      </div>

      {/* Horizontal thumbnail scroll */}
      <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1 pt-0.5 scrollbar-thin">
        {photoOptions.map((opt) => {
          const rawUrl = opt.photoUrl;
          const displayUrl = resolveMediaUrl(rawUrl);
          const isSelected = selectedImageUrl === rawUrl || selectedImageUrl === displayUrl;

          return (
            <button
              key={opt.key}
              type="button"
              onClick={() => {
                if (isSelected) {
                  onSelectImage("", opt.item.food_type);
                } else {
                  onSelectImage(rawUrl, opt.item.food_type);
                }
              }}
              className={cn(
                "group relative flex shrink-0 flex-col overflow-hidden rounded-xl border bg-white text-left transition-all hover:shadow-md",
                isSelected
                  ? "border-orange-500 ring-2 ring-orange-500 ring-offset-1 shadow-sm"
                  : "border-slate-200 hover:border-orange-300",
              )}
              style={{ width: "130px" }}
            >
              {/* Image Preview */}
              <div className="relative h-20 w-full overflow-hidden bg-slate-100">
                <img
                  src={displayUrl}
                  alt={opt.item.name}
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  loading="lazy"
                />
                {isSelected ? (
                  <div className="absolute inset-0 flex items-center justify-center bg-orange-600/30 backdrop-blur-[1px]">
                    <div className="flex h-6 w-6 items-center justify-center rounded-full bg-orange-600 text-white shadow-md">
                      <Check className="h-3.5 w-3.5 stroke-[3]" />
                    </div>
                  </div>
                ) : null}

                {/* Dietary indicator dot */}
                <div className="absolute left-1.5 top-1.5">
                  <span
                    className={cn(
                      "inline-flex h-4 w-4 items-center justify-center rounded-sm border bg-white/95 text-[9px] shadow-xs font-bold",
                      opt.item.food_type === "veg"
                        ? "border-emerald-600 text-emerald-600"
                        : "border-red-600 text-red-600",
                    )}
                  >
                    ●
                  </span>
                </div>

                {/* Multi-photo variant indicator */}
                {opt.totalPhotos > 1 ? (
                  <div className="absolute right-1.5 top-1.5">
                    <span className="rounded-sm bg-slate-900/75 px-1 py-0.2 text-[9px] font-bold text-white shadow-xs">
                      #{opt.photoIndex}
                    </span>
                  </div>
                ) : null}
              </div>

              {/* Item Details */}
              <div className="flex flex-1 flex-col justify-between p-1.5">
                <p className="truncate text-xs font-semibold text-slate-800" title={opt.item.name}>
                  {opt.item.name}
                </p>
                <div className="mt-1 flex items-center justify-between">
                  <span className="truncate text-[10px] text-slate-400">
                    {opt.item.category_name || "Platform"}
                  </span>
                  {isSelected ? (
                    <span className="rounded-sm bg-orange-500 px-1 py-0.2 text-[9px] font-bold text-white">
                      Selected
                    </span>
                  ) : null}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
export default MasterImageSuggestions;
