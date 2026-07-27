const PROFILE_PHOTO_MAX_BYTES = 5 * 1024 * 1024;
const PROFILE_PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp';
const PROFILE_PHOTO_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const PROFILE_PHOTO_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp']);

export function validateProfilePhotoFile(file: File): string {
  if (file.size > PROFILE_PHOTO_MAX_BYTES) {
    return 'Profile photo must be 5MB or smaller';
  }
  const name = file.name.toLowerCase();
  const ext = name.includes('.') ? `.${name.split('.').pop()}` : '';
  const mimeOk = PROFILE_PHOTO_MIME.has(file.type);
  const extOk = PROFILE_PHOTO_EXT.has(ext);
  // Accept if either MIME or extension looks right; backend still verifies real image bytes.
  if (!mimeOk && !extOk) {
    return 'Only JPEG, PNG, and WebP images are allowed';
  }
  return '';
}

export const PROFILE_PHOTO_INPUT_ACCEPT = PROFILE_PHOTO_ACCEPT;
