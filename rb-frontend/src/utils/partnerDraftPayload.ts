import { MAX_DRAFT_JSON_CHARS } from '@/lib/uploadLimits';
import type { PartnerRegisterFiles, PartnerRegisterForm } from '@/types/partnerRegisterForm';
import { filesToDraftImages } from '@/utils/partnerDraftFiles';

export type ServerDraftMeta = {
  form: PartnerRegisterForm;
  step: number;
  completed: number[];
  serviceTypes: string[];
};

/** Approximate JSON size of a data-URL field from raw file bytes (before FileReader). */
export function estimateDataUrlJsonChars(fileSize: number, mimeHint = 'application/octet-stream'): number {
  const prefix = `data:${mimeHint};base64,`.length + 2; // quotes in JSON
  const base64Len = Math.ceil(fileSize / 3) * 4;
  return prefix + base64Len;
}

export function collectDraftFiles(files: PartnerRegisterFiles): File[] {
  const list: File[] = [];
  const singles = [
    files.fssaiDocument,
    files.aadharDocument,
    files.panDocument,
    files.gstDocument,
    files.cancelledCheque,
    files.profileImage,
  ];
  for (const f of singles) {
    if (f) list.push(f);
  }
  for (const arr of [
    files.restaurantImages,
    files.foodImages,
    files.deliveryMenuImages,
    files.diningMenuImages,
  ]) {
    for (const f of arr) list.push(f);
  }
  return list;
}

/**
 * Estimate the `savedImages` JSON footprint BEFORE base64 encoding.
 * Inflates ~33% for base64 + small key/structure overhead.
 */
export function estimateSavedImagesJsonChars(files: PartnerRegisterFiles): number {
  const collected = collectDraftFiles(files);
  if (collected.length === 0) return 0;
  let total = 64; // object braces + keys padding
  for (const file of collected) {
    total += estimateDataUrlJsonChars(file.size, file.type || 'application/octet-stream');
    total += (file.name?.length ?? 0) + 24; // optional { data, name } wrapper
  }
  return total;
}

export function estimateServerDraftJsonChars(meta: ServerDraftMeta, files: PartnerRegisterFiles): number {
  const metaChars = JSON.stringify({
    form: meta.form,
    step: meta.step,
    completed: meta.completed,
    serviceTypes: meta.serviceTypes,
  }).length;
  // Outer PATCH envelope: { restaurant_name, data: ... }
  const envelopePad = 64 + (meta.form.restaurantName?.length ?? 0);
  return metaChars + estimateSavedImagesJsonChars(files) + envelopePad;
}

/** True when embedding base64 images would stay under the draft JSON budget. */
export function canEmbedDraftImages(meta: ServerDraftMeta, files: PartnerRegisterFiles): boolean {
  return estimateServerDraftJsonChars(meta, files) <= MAX_DRAFT_JSON_CHARS;
}

/**
 * Build the server draft `data` object.
 * - Form-only saves omit `savedImages` (backend merges / keeps previous).
 * - File saves only encode when under the size budget — checked BEFORE encoding.
 */
export async function buildServerDraftData(options: {
  meta: ServerDraftMeta;
  files: PartnerRegisterFiles;
  /** When false, never encode or attach savedImages (text-only autosave). */
  includeImages: boolean;
}): Promise<{ data: ServerDraftMeta & { savedImages?: Awaited<ReturnType<typeof filesToDraftImages>> }; embeddedImages: boolean }> {
  const { meta, files, includeImages } = options;
  const base: ServerDraftMeta = {
    form: meta.form,
    step: meta.step,
    completed: meta.completed,
    serviceTypes: meta.serviceTypes,
  };

  if (!includeImages) {
    return { data: base, embeddedImages: false };
  }

  if (!canEmbedDraftImages(meta, files)) {
    return { data: base, embeddedImages: false };
  }

  const savedImages = await filesToDraftImages(files);
  return { data: { ...base, savedImages }, embeddedImages: true };
}

/** Stable fingerprint so we only re-embed when File objects actually change. */
export function filesFingerprint(files: PartnerRegisterFiles): string {
  const parts = collectDraftFiles(files).map(
    (f) => `${f.name}:${f.size}:${f.lastModified}:${f.type}`,
  );
  return parts.join('|');
}
