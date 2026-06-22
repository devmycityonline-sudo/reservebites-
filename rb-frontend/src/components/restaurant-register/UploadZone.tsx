import { useRef } from 'react';
import { ImagePlus } from 'lucide-react';

import { cn } from '@/lib/utils';

type UploadZoneProps = {
  label: string;
  hint?: string;
  accept?: string;
  multiple?: boolean;
  height?: number;
  onFiles: (files: File[]) => void;
  className?: string;
  linkStyle?: boolean;
};

const UploadZone = ({
  label,
  hint = 'jpeg, png or jpg · max 5MB each',
  accept = 'image/jpeg,image/png,image/jpg',
  multiple = false,
  height = 140,
  onFiles,
  className,
  linkStyle = false,
}: UploadZoneProps) => {
  const inputRef = useRef<HTMLInputElement>(null);

  const pick = (list: FileList | null) => {
    if (!list?.length) return;
    onFiles(Array.from(list));
  };

  return (
    <div className={className}>
      <input
        ref={inputRef}
        type="file"
        className="hidden"
        accept={accept}
        multiple={multiple}
        onChange={(e) => pick(e.target.files)}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        style={{ minHeight: height }}
        className={cn(
          'flex w-full flex-col items-center justify-center rounded-xl border-2 border-dashed border-orange-200 bg-orange-50/30 px-4 py-6 transition-all duration-200 hover:scale-[1.01] hover:border-primary hover:bg-orange-50/60 hover:shadow-md hover:shadow-primary/10',
          linkStyle && 'border-orange-100 bg-white',
        )}
      >
        <ImagePlus className="mb-2 h-8 w-8 text-primary" />
        <span className={cn('text-sm font-medium', linkStyle ? 'text-primary' : 'text-foreground')}>{label}</span>
        {hint ? <span className="mt-1 text-xs text-muted-foreground">{hint}</span> : null}
      </button>
    </div>
  );
};

export default UploadZone;
