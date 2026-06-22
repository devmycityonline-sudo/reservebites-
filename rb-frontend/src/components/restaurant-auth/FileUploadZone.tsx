import { FileText, Upload, X } from 'lucide-react';
import { useRef, useState } from 'react';

import { cn } from '@/lib/utils';

const MAX_BYTES = 5 * 1024 * 1024;

type FileUploadZoneProps = {
  value: File | null;
  onChange: (file: File | null) => void;
  accept?: string;
  error?: string;
};

const formatSize = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const FileUploadZone = ({ value, onChange, accept = '.pdf,.jpg,.jpeg,.png', error }: FileUploadZoneProps) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [sizeError, setSizeError] = useState('');

  const handleFiles = (files: FileList | null) => {
    const file = files?.[0] ?? null;
    if (!file) return;
    if (file.size > MAX_BYTES) {
      setSizeError('File must be under 5MB');
      return;
    }
    setSizeError('');
    onChange(file);
  };

  const previewUrl = value && value.type.startsWith('image/') ? URL.createObjectURL(value) : null;

  if (value) {
    return (
      <div className="relative rounded-xl border border-border bg-muted/30 p-4">
        <button
          type="button"
          className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-background text-muted-foreground shadow-sm transition-colors hover:text-destructive"
          onClick={() => onChange(null)}
          aria-label="Remove file"
        >
          <X className="h-4 w-4" />
        </button>
        <div className="flex items-center gap-3 pr-8">
          {previewUrl ? (
            <img src={previewUrl} alt="" className="h-14 w-14 rounded-lg object-cover" />
          ) : (
            <FileText className="h-10 w-10 text-primary" />
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{value.name}</p>
            <p className="text-xs text-muted-foreground">{formatSize(value.size)}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          handleFiles(e.dataTransfer.files);
        }}
        className={cn(
          'flex h-[120px] cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed text-center transition-all duration-200 hover:border-primary hover:bg-primary/5',
          error || sizeError ? 'border-red-400' : 'border-border',
        )}
      >
        <Upload className="mb-2 h-6 w-6 text-primary" />
        <p className="text-sm font-medium text-foreground">Click to upload or drag & drop</p>
        <p className="text-xs text-muted-foreground">PDF, JPG or PNG — max 5MB</p>
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />
      </div>
      {error || sizeError ? <p className="text-xs text-red-500">{error || sizeError}</p> : null}
    </div>
  );
};

export default FileUploadZone;
