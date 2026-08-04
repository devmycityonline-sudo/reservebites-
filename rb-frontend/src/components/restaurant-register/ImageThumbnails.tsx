import { Star, X } from 'lucide-react';

import { cn } from '@/lib/utils';
import type { RejectedUpload } from '@/lib/uploadLimits';

type ImageThumbnailsProps = {
  files?: File[];
  urls?: string[];
  onRemove: (index: number) => void;
  onRemoveUrl?: (index: number) => void;
  size?: number;
  coverIndex?: number | null;
  onSetCover?: (index: number) => void;
  coverUrlIndex?: number | null;
  onSetCoverUrl?: (index: number) => void;
  /** Rejected uploads shown as error cards (not added to the valid gallery). */
  rejected?: RejectedUpload[];
  onDismissRejected?: (id: string) => void;
};

const ImageThumbnails = ({
  files = [],
  urls = [],
  onRemove,
  onRemoveUrl,
  size = 80,
  coverIndex = null,
  onSetCover,
  coverUrlIndex = null,
  onSetCoverUrl,
  rejected = [],
  onDismissRejected,
}: ImageThumbnailsProps) => {
  if (!files.length && !urls.length && !rejected.length) return null;

  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {urls.map((url, i) => {
        const isCover = coverUrlIndex === i;
        return (
          <div key={`url-${i}`} className="relative" style={{ width: size, height: size }}>
            <img
              src={url}
              alt=""
              className={cn('h-full w-full rounded-lg object-cover', isCover && 'ring-2 ring-primary ring-offset-1')}
            />
            {onSetCoverUrl ? (
              <button
                type="button"
                onClick={() => onSetCoverUrl(i)}
                className={cn(
                  'absolute bottom-1 left-1 flex h-6 w-6 items-center justify-center rounded-full shadow',
                  isCover ? 'bg-primary text-white' : 'bg-white/90 text-muted-foreground hover:text-primary',
                )}
                aria-label={isCover ? 'Cover photo' : 'Set as cover photo'}
              >
                <Star className={cn('h-3.5 w-3.5', isCover && 'fill-current')} />
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => onRemoveUrl?.(i)}
              className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-white shadow"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        );
      })}
      {files.map((file, i) => {
        const isCover = coverIndex === i;
        return (
          <div key={`${file.name}-${i}`} className="relative" style={{ width: size, height: size }}>
            <img
              src={URL.createObjectURL(file)}
              alt=""
              className={cn('h-full w-full rounded-lg object-cover', isCover && 'ring-2 ring-primary ring-offset-1')}
            />
            {onSetCover ? (
              <button
                type="button"
                onClick={() => onSetCover(i)}
                className={cn(
                  'absolute bottom-1 left-1 flex h-6 w-6 items-center justify-center rounded-full shadow',
                  isCover ? 'bg-primary text-white' : 'bg-white/90 text-muted-foreground hover:text-primary',
                )}
                aria-label={isCover ? 'Cover photo' : 'Set as cover photo'}
              >
                <Star className={cn('h-3.5 w-3.5', isCover && 'fill-current')} />
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => onRemove(i)}
              className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-white shadow"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        );
      })}
      {rejected.map((item) => (
        <div
          key={item.id}
          data-testid="rejected-image-card"
          data-rejected-name={item.name}
          role="alert"
          className="relative flex flex-col overflow-hidden rounded-lg border-2 border-red-500 bg-red-50"
          style={{ width: Math.max(size, 140), minHeight: Math.max(size, 88) }}
        >
          <div className="flex flex-1 flex-col justify-end gap-0.5 p-2">
            <p className="truncate text-[11px] font-semibold text-red-800" title={item.name}>
              {item.name}
            </p>
            <p className="text-[10px] leading-snug text-red-700">{item.message}</p>
          </div>
          {onDismissRejected ? (
            <button
              type="button"
              onClick={() => onDismissRejected(item.id)}
              className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-white shadow"
              aria-label={`Dismiss ${item.name}`}
            >
              <X className="h-3 w-3" />
            </button>
          ) : null}
        </div>
      ))}
    </div>
  );
};

export default ImageThumbnails;
