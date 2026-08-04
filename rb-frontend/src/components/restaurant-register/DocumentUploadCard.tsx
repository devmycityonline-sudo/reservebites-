import { CheckCircle2, FileText, ImagePlus, X } from 'lucide-react';
import { useRef, useState } from 'react';

import { cn } from '@/lib/utils';
import {
  DOC_ACCEPT,
  FILE_TOO_LARGE_MESSAGE,
  MAX_UPLOAD_FILE_MB,
  prepareUploadFile,
} from '@/lib/uploadLimits';

type DocumentUploadCardProps = {
  title: string;
  file: File | null;
  onFile: (file: File | null) => void;
  accept?: string;
  hint?: string;
  previewUrl?: string | null;
  onClearPreview?: () => void;
  /** Called when a picked file fails validation (size/type). */
  onReject?: (message: string) => void;
  error?: string;
};

const DocumentUploadCard = ({
  title,
  file,
  onFile,
  accept = DOC_ACCEPT,
  hint = `PDF, JPG or PNG · max ${MAX_UPLOAD_FILE_MB}MB`,
  previewUrl,
  onClearPreview,
  onReject,
  error,
}: DocumentUploadCardProps) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [localError, setLocalError] = useState('');

  const isImageSource = (src: string, current?: File | null) => {
    if (current?.type.startsWith('image/')) return true;
    if (src.startsWith('data:image')) return true;
    return /\.(jpg|jpeg|png|webp|gif)(\?|$)/i.test(src);
  };

  const pick = async (list: FileList | null) => {
    const picked = list?.[0];
    if (!picked) return;
    const { file: prepared, error: validationError } = await prepareUploadFile(picked, {
      kind: 'document',
    });
    if (validationError || !prepared) {
      const message = validationError || FILE_TOO_LARGE_MESSAGE;
      // Prefer parent FormField error when onReject is wired (avoids duplicate text).
      if (onReject) onReject(message);
      else setLocalError(message);
      if (inputRef.current) inputRef.current.value = '';
      return;
    }
    setLocalError('');
    onReject?.('');
    onClearPreview?.();
    onFile(prepared);
    if (inputRef.current) inputRef.current.value = '';
  };

  const clear = () => {
    setLocalError('');
    onFile(null);
  };

  const shownError = error || localError;

  return (
    <div>
      {previewUrl && !file ? (
        <div className="mb-3">
          {isImageSource(previewUrl, file) ? (
            <div className="relative inline-block">
              <img
                src={previewUrl}
                alt="Uploaded"
                className="h-28 w-28 rounded-lg border border-orange-100 object-cover"
              />
              <button
                type="button"
                onClick={onClearPreview}
                className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-white shadow"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-sm">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-orange-600" />
                <span className="truncate text-foreground">
                  {previewUrl.split('/').pop()?.split('?')[0] || 'Uploaded document'}
                </span>
                <CheckCircle2 className="h-4 w-4 text-green-600" />
              </div>
              <button type="button" onClick={onClearPreview} className="text-red-500">
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
          <p className="mt-1 text-xs text-muted-foreground">
            Previously uploaded — upload a new file below to replace
          </p>
        </div>
      ) : null}

      {file ? (
        <div className="mb-3 flex items-center justify-between rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm">
          <div className="flex min-w-0 items-center gap-2">
            {file.type.startsWith('image/') ? (
              <img
                src={URL.createObjectURL(file)}
                alt=""
                className="h-10 w-10 shrink-0 rounded object-cover"
              />
            ) : (
              <FileText className="h-4 w-4 shrink-0 text-green-700" />
            )}
            <span className="truncate font-medium text-foreground">{file.name}</span>
            <span className="text-muted-foreground">({(file.size / 1024).toFixed(0)} KB)</span>
            <CheckCircle2 className="h-4 w-4 text-green-600" />
          </div>
          <button type="button" onClick={clear} className="text-red-500">
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      <input
        ref={inputRef}
        type="file"
        className="hidden"
        accept={accept}
        onChange={(e) => void pick(e.target.files)}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className={cn(
          'flex min-h-[120px] w-full flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 transition-all duration-200 hover:scale-[1.01] hover:border-primary hover:bg-orange-50/60 hover:shadow-md hover:shadow-primary/10',
          shownError
            ? 'border-red-300 bg-red-50/40'
            : 'border-orange-200 bg-orange-50/30',
        )}
      >
        <ImagePlus className="mb-2 h-8 w-8 text-primary" />
        <span className="text-sm font-medium text-foreground">
          {file ? 'Replace file' : previewUrl ? 'Upload new file to replace' : title}
        </span>
        {hint ? <span className="mt-1 text-xs text-muted-foreground">{hint}</span> : null}
      </button>
      {shownError ? <p className="mt-2 text-sm text-red-500">{shownError}</p> : null}
    </div>
  );
};

export default DocumentUploadCard;
