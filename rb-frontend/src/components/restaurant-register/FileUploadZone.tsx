import { Upload } from 'lucide-react';
import { useRef } from 'react';
import { cn } from '@/lib/utils';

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

  const handleFiles = (files: FileList | null) => {
    const file = files?.[0] ?? null;
    onChange(file);
  };

  return (
    <div className="space-y-2">
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') inputRef.current?.click();
        }}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          handleFiles(event.dataTransfer.files);
        }}
        className={cn(
          'flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition-colors hover:border-[#FF4500] hover:bg-orange-50/40',
          error ? 'border-red-300' : 'border-gray-200',
        )}
      >
        <Upload className="mb-2 h-8 w-8 text-gray-400" />
        <p className="text-sm font-medium text-gray-700">Drag & drop or click to upload</p>
        <p className="text-xs text-gray-500">PDF, JPG, or PNG</p>
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          className="hidden"
          onChange={(event) => handleFiles(event.target.files)}
        />
      </div>
      {value ? (
        <div className="flex items-center justify-between rounded-lg border bg-gray-50 px-3 py-2 text-sm">
          <span>{value.name}</span>
          <span className="text-gray-500">{formatSize(value.size)}</span>
        </div>
      ) : null}
      {error ? <p className="text-sm text-red-500">{error}</p> : null}
    </div>
  );
};

export default FileUploadZone;
