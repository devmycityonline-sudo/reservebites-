import { Check, Upload } from 'lucide-react';
import { useRef } from 'react';

const MAX_BYTES = 5 * 1024 * 1024;

type DocumentUploadRowProps = {
  label: string;
  file: File | null;
  onChange: (file: File | null) => void;
};

const formatSize = (bytes: number) =>
  bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(0)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

const DocumentUploadRow = ({ label, file, onChange }: DocumentUploadRowProps) => {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const pick = (f: File | null) => {
    if (f && f.size > MAX_BYTES) {
      alert('File must be under 5MB');
      return;
    }
    onChange(f);
  };

  return (
    <div className="rounded-lg border border-gray-200 px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {file ? <Check className="h-4 w-4 shrink-0 text-green-600" /> : null}
            <p className="text-sm font-medium">{label}</p>
          </div>
          {file ? (
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
              {file.name} · {formatSize(file.size)}
            </p>
          ) : (
            <p className="mt-0.5 text-xs text-muted-foreground">PDF, JPG or PNG · max 5MB</p>
          )}
        </div>
        {file ? (
          <button type="button" className="text-xs font-medium text-red-500 hover:underline" onClick={() => onChange(null)}>
            Remove
          </button>
        ) : (
          <button
            type="button"
            className="flex items-center gap-1 text-sm font-semibold text-primary"
            onClick={() => inputRef.current?.click()}
          >
            <Upload className="h-4 w-4" />
            Upload
          </button>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.jpg,.jpeg,.png"
        className="hidden"
        onChange={(e) => pick(e.target.files?.[0] ?? null)}
      />
    </div>
  );
};

export default DocumentUploadRow;
