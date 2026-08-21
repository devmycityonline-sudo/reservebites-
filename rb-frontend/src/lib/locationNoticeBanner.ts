import { cn } from "@/lib/utils";

/** Shared layout/styling for customer location hints (fallback + confirm banners). */
export const locationNoticeBannerClassName = (className?: string) =>
  cn(
    "flex items-start gap-2.5 rounded-lg border border-orange-100/80 border-l-4 border-l-brand-orange",
    "bg-brand-soft/45 px-3 py-2.5 text-sm text-foreground",
    className,
  );

export const locationNoticeIconClassName = "mt-0.5 h-4 w-4 shrink-0 text-brand-orange";

export const locationNoticeTitleClassName = "text-sm font-medium leading-snug text-foreground";

export const locationNoticeBodyClassName = "mt-0.5 text-sm leading-snug text-muted-foreground";

export const locationNoticeMetaClassName = "mt-0.5 text-xs font-medium text-muted-foreground";

export const locationNoticeActionClassName =
  "mt-2 h-7 rounded-full border border-brand-orange/25 bg-white/90 px-3 text-xs font-semibold text-brand-deep shadow-none hover:bg-brand-soft/80";

export const locationNoticeLinkClassName =
  "mt-1 h-auto p-0 text-brand-deep underline decoration-brand-orange/40 underline-offset-2 hover:text-brand-orange";

export const locationNoticeDismissClassName =
  "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-brand-soft/80 hover:text-foreground";
