import { Check, FileText, Upload } from 'lucide-react';
import { useRef, useState } from 'react';

import { cn } from '@/lib/utils';
import { FILE_TOO_LARGE_MESSAGE, MAX_UPLOAD_FILE_MB, prepareUploadFile } from '@/lib/uploadLimits';

type DocumentUploadRowProps = {
  icon?: string;
  label: string;
  file: File | null;
  onChange: (file: File | null) => void;
};

const formatSize = (bytes: number) => {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const DocumentUploadRow = ({ icon = '📄', label, file, onChange }: DocumentUploadRowProps) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [error, setError] = useState('');

  const handleFile = async (f: File | null) => {
    if (!f) {
      setError('');
      onChange(null);
      return;
    }
    const { file: prepared, error: validationError } = await prepareUploadFile(f, { kind: 'document' });
    if (validationError || !prepared) {
      setError(validationError || FILE_TOO_LARGE_MESSAGE);
      return;
    }
    setError('');
    onChange(prepared);
  };

  return (
    <div className={cn('rounded-lg border border-gray-200 px-4 py-3', file && 'border-green-200 bg-green-50/30')}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          {file ? (
            <Check className="h-5 w-5 shrink-0 text-green-600" />
          ) : (
            <span className="text-xl">{icon}</span>
          )}
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground">{label}</p>
            {file ? (
              <p className="truncate text-xs text-muted-foreground">
                {file.name} · {formatSize(file.size)}
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">PDF, JPG or PNG · max {MAX_UPLOAD_FILE_MB}MB</p>
            )}
          </div>
        </div>
        {file ? (
          <button
            type="button"
            className="shrink-0 text-xs font-medium text-red-500 hover:underline"
            onClick={() => void handleFile(null)}
          >
            Remove
          </button>
        ) : (
          <button
            type="button"
            className="flex shrink-0 items-center gap-1 text-sm font-semibold text-primary"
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
        onChange={(e) => void handleFile(e.target.files?.[0] ?? null)}
      />
      {error ? <p className="mt-2 text-sm text-red-500">{error}</p> : null}
      {file && file.type.startsWith('image/') ? (
        <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
          <FileText className="h-3.5 w-3.5" />
          Image uploaded
        </div>
      ) : null}
    </div>
  );
};

export default DocumentUploadRow;
