import { useRef } from 'react';
import { ImagePlus } from 'lucide-react';
import { toast } from 'sonner';

import { cn } from '@/lib/utils';
import {
  IMAGE_ACCEPT,
  MAX_UPLOAD_FILE_BYTES,
  MAX_UPLOAD_FILE_MB,
  prepareUploadFile,
} from '@/lib/uploadLimits';

type UploadZoneProps = {
  label: string;
  hint?: string;
  accept?: string;
  multiple?: boolean;
  height?: number;
  onFiles: (files: File[]) => void;
  className?: string;
  linkStyle?: boolean;
  /** Existing files already selected — used to enforce maxFiles. */
  currentCount?: number;
  maxFiles?: number;
  onReject?: (message: string) => void;
};

const UploadZone = ({
  label,
  hint = `jpeg, png or jpg · max ${MAX_UPLOAD_FILE_MB}MB each · up to 15`,
  accept = IMAGE_ACCEPT,
  multiple = false,
  height = 140,
  onFiles,
  className,
  linkStyle = false,
  currentCount = 0,
  maxFiles = 15,
  onReject,
}: UploadZoneProps) => {
  const inputRef = useRef<HTMLInputElement>(null);

  const pick = async (list: FileList | null) => {
    if (!list?.length) return;

    const incoming = Array.from(list);
    const accepted: File[] = [];
    let hitMax = false;

    for (const file of incoming) {
      if (currentCount + accepted.length >= maxFiles) {
        hitMax = true;
        continue;
      }
      const { file: prepared, error } = await prepareUploadFile(file, { kind: 'image' });
      if (error || !prepared) {
        const message = error || `Each image must be under ${MAX_UPLOAD_FILE_MB}MB`;
        onReject?.(message);
        toast.error(message);
        continue;
      }
      if (prepared.size > MAX_UPLOAD_FILE_BYTES) {
        const message = `Each image must be under ${MAX_UPLOAD_FILE_MB}MB`;
        onReject?.(message);
        toast.error(message);
        continue;
      }
      accepted.push(prepared);
    }

    if (hitMax) {
      toast.error(`Maximum ${maxFiles} images allowed`);
    }

    if (accepted.length) {
      onFiles(accepted);
    }

    if (inputRef.current) {
      inputRef.current.value = '';
    }
  };

  return (
    <div className={className}>
      <input
        ref={inputRef}
        type="file"
        className="hidden"
        accept={accept}
        multiple={multiple}
        onChange={(e) => void pick(e.target.files)}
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
