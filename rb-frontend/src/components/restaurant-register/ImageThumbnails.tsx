import { X } from 'lucide-react';

type ImageThumbnailsProps = {
  files?: File[];
  urls?: string[];
  onRemove: (index: number) => void;
  onRemoveUrl?: (index: number) => void;
  size?: number;
};

const ImageThumbnails = ({ files = [], urls = [], onRemove, onRemoveUrl, size = 80 }: ImageThumbnailsProps) => {
  if (!files.length && !urls.length) return null;

  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {/* Show existing URL previews first */}
      {urls.map((url, i) => (
        <div key={`url-${i}`} className="relative" style={{ width: size, height: size }}>
          <img src={url} alt="" className="h-full w-full rounded-lg object-cover" />
          <button
            type="button"
            onClick={() => onRemoveUrl?.(i)}
            className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-white shadow"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      ))}
      {/* Show newly uploaded File objects */}
      {files.map((file, i) => (
        <div key={`${file.name}-${i}`} className="relative" style={{ width: size, height: size }}>
          <img src={URL.createObjectURL(file)} alt="" className="h-full w-full rounded-lg object-cover" />
          <button
            type="button"
            onClick={() => onRemove(i)}
            className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-white shadow"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      ))}
    </div>
  );
};

export default ImageThumbnails;
