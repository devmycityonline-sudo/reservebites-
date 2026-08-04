/** Shared upload limits for restaurant onboarding (docs + gallery images). */

export const MAX_UPLOAD_FILE_BYTES = 5 * 1024 * 1024; // 5MB per file
export const MAX_UPLOAD_FILE_MB = 5;
/** Keep under nginx client_max_body_size (50M) with multipart/base64 overhead. */
export const MAX_TOTAL_UPLOAD_BYTES = 40 * 1024 * 1024;
export const MAX_DRAFT_JSON_CHARS = 18 * 1024 * 1024;

export const DOC_ACCEPT = '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png';
export const IMAGE_ACCEPT = 'image/jpeg,image/png,image/jpg';

const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/jpg']);
const DOC_TYPES = new Set([
  ...IMAGE_TYPES,
  'application/pdf',
  'application/x-pdf',
]);

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function isAllowedImageType(file: File): boolean {
  return IMAGE_TYPES.has(file.type) || /\.(jpe?g|png)$/i.test(file.name);
}

export function isAllowedDocType(file: File): boolean {
  if (DOC_TYPES.has(file.type)) return true;
  return /\.(pdf|jpe?g|png)$/i.test(file.name);
}

export function validateUploadFile(
  file: File,
  options: { kind?: 'image' | 'document' } = {},
): string | null {
  const kind = options.kind ?? 'document';
  if (kind === 'image' && !isAllowedImageType(file)) {
    return 'Only JPG and PNG images are accepted';
  }
  if (kind === 'document' && !isAllowedDocType(file)) {
    return 'Only PDF, JPG, or PNG files are accepted';
  }
  if (file.size > MAX_UPLOAD_FILE_BYTES) {
    return `This file is too large (${formatBytes(file.size)}). Max ${MAX_UPLOAD_FILE_MB}MB — please upload a smaller file or compress it.`;
  }
  return null;
}

/** Shrink phone photos before upload / draft base64. PDFs and small files pass through. */
export async function compressImageFile(
  file: File,
  options?: { maxDimension?: number; quality?: number },
): Promise<File> {
  if (!file.type.startsWith('image/')) return file;
  if (file.size <= 900 * 1024) return file;

  const maxDimension = options?.maxDimension ?? 1600;
  const quality = options?.quality ?? 0.72;

  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((b) => resolve(b), 'image/jpeg', quality);
    });
    if (!blob || blob.size >= file.size) return file;

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'upload';
    return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg', lastModified: Date.now() });
  } finally {
    bitmap.close();
  }
}

export async function prepareUploadFile(
  file: File,
  options: { kind?: 'image' | 'document' } = {},
): Promise<{ file: File | null; error: string | null }> {
  const kind = options.kind ?? 'document';
  const error = validateUploadFile(file, { kind });
  if (error) return { file: null, error };
  if (kind === 'image' || file.type.startsWith('image/')) {
    return { file: await compressImageFile(file), error: null };
  }
  return { file, error: null };
}

export type RejectedUpload = {
  id: string;
  name: string;
  size: number;
  message: string;
  /** Optional preview URL for image rejects (object URL or empty). */
  previewUrl?: string;
};

/** Short, thumbnail-friendly size error (actual size + limit). */
export function imageTooLargeMessage(bytes: number): string {
  return `Too large (${formatBytes(bytes)}) — max ${MAX_UPLOAD_FILE_MB}MB`;
}

/** Per-file image partition: keep valid files, collect named rejects (never fail whole batch). */
export async function partitionImageUploads(
  files: File[],
  options: { currentCount?: number; maxFiles?: number } = {},
): Promise<{ accepted: File[]; rejected: RejectedUpload[]; hitMax: boolean }> {
  const currentCount = options.currentCount ?? 0;
  const maxFiles = options.maxFiles ?? 15;
  const accepted: File[] = [];
  const rejected: RejectedUpload[] = [];
  let hitMax = false;

  for (const file of files) {
    if (currentCount + accepted.length >= maxFiles) {
      hitMax = true;
      continue;
    }
    try {
      const { file: prepared, error } = await prepareUploadFile(file, { kind: 'image' });
      if (error || !prepared) {
        const isSize = file.size > MAX_UPLOAD_FILE_BYTES || /too large/i.test(error ?? '');
        rejected.push({
          id: `${file.name}-${file.size}-${file.lastModified}-${rejected.length}`,
          name: file.name,
          size: file.size,
          message: isSize ? imageTooLargeMessage(file.size) : (error ?? imageTooLargeMessage(file.size)),
        });
        continue;
      }
      if (prepared.size > MAX_UPLOAD_FILE_BYTES) {
        rejected.push({
          id: `${file.name}-${prepared.size}-${file.lastModified}-${rejected.length}`,
          name: file.name,
          size: prepared.size,
          message: imageTooLargeMessage(prepared.size),
        });
        continue;
      }
      accepted.push(prepared);
    } catch {
      rejected.push({
        id: `${file.name}-${file.size}-${file.lastModified}-${rejected.length}`,
        name: file.name,
        size: file.size,
        message:
          file.size > MAX_UPLOAD_FILE_BYTES
            ? imageTooLargeMessage(file.size)
            : 'Could not process this image — try JPG/PNG under 5MB',
      });
    }
  }

  return { accepted, rejected, hitMax };
}

/** Pull already-selected gallery files that exceed the per-file limit into reject cards. */
export function extractOversizedImageRejects(files: File[]): {
  kept: File[];
  rejected: RejectedUpload[];
} {
  const kept: File[] = [];
  const rejected: RejectedUpload[] = [];
  for (const file of files) {
    if (file.size > MAX_UPLOAD_FILE_BYTES) {
      rejected.push({
        id: `oversized-${file.name}-${file.size}-${file.lastModified}-${rejected.length}`,
        name: file.name,
        size: file.size,
        message: imageTooLargeMessage(file.size),
      });
    } else {
      kept.push(file);
    }
  }
  return { kept, rejected };
}

export type SizedFileField = { field: string; label: string; file: File | null | undefined };

export function sumFileBytes(files: Array<File | null | undefined | File[]>): number {
  let total = 0;
  for (const entry of files) {
    if (!entry) continue;
    if (Array.isArray(entry)) {
      for (const f of entry) total += f.size;
    } else {
      total += entry.size;
    }
  }
  return total;
}

export function largestFileFields(fields: SizedFileField[], limit = 3): SizedFileField[] {
  return fields
    .filter((f) => f.file && f.file.size > 0)
    .sort((a, b) => (b.file?.size ?? 0) - (a.file?.size ?? 0))
    .slice(0, limit);
}

export const FILE_TOO_LARGE_MESSAGE =
  `This file is too large (max ${MAX_UPLOAD_FILE_MB}MB) — please upload a smaller file or compress it.`;

export const PAYLOAD_TOO_LARGE_MESSAGE =
  'Your uploads are too large combined. Please compress images or remove some gallery/menu photos (max ~40MB total), then try again.';
