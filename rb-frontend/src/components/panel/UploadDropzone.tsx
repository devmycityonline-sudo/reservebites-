import { useMemo, useRef, useState } from "react";
import { ImagePlus } from "lucide-react";

import { cn } from "@/lib/utils";

type UploadDropzoneProps = {
  label: string;
  value?: File | null;
  existingUrl?: string | null;
  onChange: (file: File | null) => void;
  className?: string;
};

const UploadDropzone = ({ label, value, existingUrl, onChange, className }: UploadDropzoneProps) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const previewUrl = useMemo(() => {
    if (value) return URL.createObjectURL(value);
    return existingUrl ?? "";
  }, [value, existingUrl]);

  const onFile = (file?: File | null) => {
    if (!file) {
      onChange(null);
      return;
    }
    if (!file.type.startsWith("image/")) return;
    onChange(file);
  };

  return (
    <div className={cn("space-y-2", className)}>
      <p className="text-sm font-semibold text-gray-800">{label}</p>
      <button
        type="button"
        className={cn(
          "group relative grid w-full place-items-center rounded-2xl border-2 border-dashed p-6 text-center transition-all duration-200",
          dragging ? "border-orange-400 bg-orange-50" : "border-gray-200 bg-white hover:border-orange-300 hover:bg-orange-50/50",
        )}
        onClick={() => inputRef.current?.click()}
        onDragEnter={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(event) => {
          event.preventDefault();
          setDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          onFile(event.dataTransfer.files?.[0]);
        }}
      >
        {previewUrl ? (
          <img src={previewUrl} alt="Preview" className="h-36 w-full rounded-xl object-cover" />
        ) : (
          <div className="space-y-2">
            <ImagePlus className="mx-auto h-6 w-6 text-orange-500" />
            <p className="text-sm font-medium text-gray-700">Drag and drop image</p>
            <p className="text-xs text-gray-500">or click to browse</p>
          </div>
        )}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => onFile(event.target.files?.[0])}
      />
    </div>
  );
};

export default UploadDropzone;
