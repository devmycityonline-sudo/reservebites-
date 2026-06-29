import { Star, X } from 'lucide-react';

import { cn } from '@/lib/utils';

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
}: ImageThumbnailsProps) => {
  if (!files.length && !urls.length) return null;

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
    </div>
  );
};

export default ImageThumbnails;
