import { CheckCircle2, FileText, X } from 'lucide-react';
import UploadZone from './UploadZone';

type DocumentUploadCardProps = {
  title: string;
  file: File | null;
  onFile: (file: File | null) => void;
  accept?: string;
  hint?: string;
  previewUrl?: string | null;
  onClearPreview?: () => void;
};

const DocumentUploadCard = ({
  title,
  file,
  onFile,
  accept = '.pdf,.jpg,.jpeg,.png',
  hint = 'PDF, JPG or PNG · max 5MB',
  previewUrl,
  onClearPreview,
}: DocumentUploadCardProps) => {
  const isImageSource = (src: string, file?: File | null) => {
    if (file?.type.startsWith('image/')) return true;
    if (src.startsWith('data:image')) return true;
    return /\.(jpg|jpeg|png|webp|gif)(\?|$)/i.test(src);
  };

  return (
    <div>
      {/* Show existing preview URL when present AND no new file picked yet */}
      {previewUrl && !file ? (
        <div className="mb-3">
          {isImageSource(previewUrl, file) ? (
            <div className="relative inline-block">
              <img
                src={previewUrl}
                alt="Uploaded"
                className="h-28 w-28 rounded-lg object-cover border border-orange-100"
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

      {/* Show new file confirmation if user picked one */}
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
          <button type="button" onClick={() => { onFile(null); }} className="text-red-500">
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {/* Always show upload zone so user can replace at any time */}
      <UploadZone
        label={file ? 'Replace file' : previewUrl ? 'Upload new file to replace' : title}
        hint={hint}
        accept={accept}
        height={120}
        onFiles={(files) => {
          onClearPreview?.(); // clear old previewUrl when new file picked
          onFile(files[0] ?? null);
        }}
      />
    </div>
  );
};

export default DocumentUploadCard;
