import { Gift } from "lucide-react";
import { Link } from "react-router-dom";

import { cn } from "@/lib/utils";

type RestaurantDetailReferBannerProps = {
  className?: string;
};

/** Visual refer banner matching UI #5 — links to support/profile when available. */
export function RestaurantDetailReferBanner({ className }: RestaurantDetailReferBannerProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-start gap-4 overflow-hidden rounded-[20px] bg-[#FFF3EB] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6",
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white shadow-sm">
          <Gift className="h-6 w-6 text-[#FF6B00]" />
        </span>
        <div className="min-w-0">
          <p className="font-heading text-base font-bold text-[#1C1917]">
            Refer a friend & earn rewards!
          </p>
          <p className="mt-0.5 text-sm text-[#8A817A]">
            Invite friends and both get exciting benefits.
          </p>
        </div>
      </div>
      <Link
        to="/profile"
        className="inline-flex h-10 shrink-0 items-center justify-center rounded-full bg-[#E11D48] px-5 text-sm font-bold text-white shadow-sm transition hover:bg-[#BE123C]"
      >
        Refer Now
      </Link>
    </div>
  );
}
