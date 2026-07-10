import { UtensilsCrossed } from 'lucide-react';
import { useState } from 'react';

import { resolveMediaUrl } from '@/lib/mediaUrl';

type KioskImageProps = {
  src: string;
  alt: string;
  className?: string;
};

export function KioskImage({ src, alt, className }: KioskImageProps) {
  const [error, setError] = useState(false);

  if (error || !src) {
    return (
      <div
        className={`${className ?? ''} flex flex-col items-center justify-center gap-2 bg-orange-50/70 p-4 text-orange-400`}
      >
        <UtensilsCrossed className="h-10 w-10 stroke-[1.5]" />
        <span className="text-[10px] font-black uppercase tracking-widest text-orange-500/60">
          ReserveBites
        </span>
      </div>
    );
  }

  return (
    <img
      src={resolveMediaUrl(src)}
      alt={alt}
      className={className}
      onError={() => setError(true)}
      loading="lazy"
    />
  );
}
