import { isValidWalkInIndianMobile } from '@/lib/validatePhone';
import {
  FILE_TOO_LARGE_MESSAGE,
  MAX_TOTAL_UPLOAD_BYTES,
  MAX_UPLOAD_FILE_BYTES,
  PAYLOAD_TOO_LARGE_MESSAGE,
  sumFileBytes,
  validateUploadFile,
} from '@/lib/uploadLimits';
import {
  buildPartnerAddressLine1,
  resolveEffectiveDeliveryHours,
  type PartnerRegisterFiles,
  type PartnerRegisterForm,
} from '@/types/partnerRegisterForm';
import {
  dayHasOpenFlexibleSlot,
  MAX_CUISINE_SELECTIONS,
  normalizeFlexibleOperatingHours,
  validateFlexibleOperatingHours,
} from '@/types/restaurantRegister';

export type RegisterFieldErrors = Record<string, string>;

const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const BANK_ACCOUNT_RE = /^\d{9,18}$/;
const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;

const SHOP_FLOOR_RE = /^[a-zA-Z0-9\s\-,/]+$/;
const LOCALITY_LANDMARK_RE = /^[a-zA-Z0-9\s\-,\.]+$/;
const CITY_RE = /^[a-zA-Z\s]+$/;

export function validateRegisterStep1(form: PartnerRegisterForm): RegisterFieldErrors {
  const errors: RegisterFieldErrors = {};

  if (!form.restaurantName.trim()) {
    errors.restaurantName = 'Restaurant name is required';
  }
  if (!form.fullName.trim()) {
    errors.fullName = 'Full name is required';
  }
  if (!isValidWalkInIndianMobile(form.phone)) {
    errors.phone = 'Enter a valid Indian mobile number starting with 6, 7, 8, or 9.';
  }
  if (!form.sameAsOwnerPhone && !isValidWalkInIndianMobile(form.contactPhone || '')) {
    errors.contactPhone = 'Enter a valid Indian mobile number starting with 6, 7, 8, or 9.';
  }

  const shopNo = form.shopNo.trim();
  if (shopNo && !SHOP_FLOOR_RE.test(shopNo)) {
    errors.shopNo =
      'Shop / building number can only include letters, numbers, spaces, hyphens, commas, and /';
  }

  const floor = form.floor.trim();
  if (floor && !SHOP_FLOOR_RE.test(floor)) {
    errors.floor =
      'Floor / tower can only include letters, numbers, spaces, hyphens, commas, and /';
  }

  const locality = form.locality.trim();
  if (!locality) {
    errors.locality = 'Area / locality is required';
  } else if (!LOCALITY_LANDMARK_RE.test(locality) || !/[a-zA-Z]/.test(locality)) {
    errors.locality =
      'Area / locality must include letters and can only use letters, numbers, spaces, hyphens, commas, and periods';
  }

  if (!buildPartnerAddressLine1(form)) {
    errors.address = 'Complete restaurant address (shop/building or area details)';
  }

  if (!/^\d{6}$/.test(form.pincode)) {
    errors.pincode = 'Enter a valid 6-digit pincode';
  }

  const city = form.city.trim();
  if (!city) {
    errors.city = 'City is required';
  } else if (!CITY_RE.test(city)) {
    errors.city = 'City can only include letters and spaces';
  }

  const landmark = form.landmark.trim();
  if (landmark && !LOCALITY_LANDMARK_RE.test(landmark)) {
    errors.landmark =
      'Landmark can only include letters, numbers, spaces, hyphens, commas, and periods';
  }

  if (!form.numberOfOutlets || form.numberOfOutlets < 1) {
    errors.numberOfOutlets = 'Enter at least 1 outlet';
  }

  return errors;
}

const MAX_MENU_IMAGES = 15;

export function validateRegisterStep2(
  form: PartnerRegisterForm,
  files: PartnerRegisterFiles,
  previewCounts?: { restaurant?: number; profileImage?: boolean; menu?: number },
): RegisterFieldErrors {
  const errors: RegisterFieldErrors = {};
  const hasDelivery = form.serviceTypes.includes('delivery');
  const hasDineIn = form.serviceTypes.includes('dine_in');

  if (!files.profileImage && !(previewCounts?.profileImage ?? false)) {
    errors.profileImage = 'Upload a cover / listing image';
  }

  const menuCount =
    files.deliveryMenuImages.length || (previewCounts?.menu ?? 0);
  if (menuCount === 0) {
    errors.menuImages = 'Please upload at least 1 menu image';
  } else if (files.deliveryMenuImages.length > MAX_MENU_IMAGES) {
    errors.menuImages = 'Maximum 15 menu images allowed';
  }

  if (!form.cuisineTypes.length) {
    errors.cuisineTypes = 'Select at least one cuisine';
  } else if (form.cuisineTypes.length > MAX_CUISINE_SELECTIONS) {
    errors.cuisineTypes = `You can select up to ${MAX_CUISINE_SELECTIONS} cuisines`;
  }

  if (form.cuisineTypes.length && !form.primaryCuisine) {
    errors.primaryCuisine = 'Select a primary cuisine';
  }

  if (hasDelivery) {
    const hasDineIn = form.serviceTypes.includes('dine_in');
    const rawDelivery = normalizeFlexibleOperatingHours(form.deliveryHours);
    const deliveryHours = hasDineIn
      ? normalizeFlexibleOperatingHours(
          resolveEffectiveDeliveryHours(
            rawDelivery,
            normalizeFlexibleOperatingHours(form.diningHours),
            form.deliveryLinkedToDining,
          ),
        )
      : rawDelivery;
    if (!Object.values(deliveryHours).some(dayHasOpenFlexibleSlot)) {
      errors.deliveryHours = 'Set at least one open delivery day with a time slot';
    } else {
      const scheduleError = validateFlexibleOperatingHours(deliveryHours, 'delivery');
      if (scheduleError) {
        // Cross-day / slot errors are shown inline on DayWiseSlotHoursGrid.
        errors.deliveryHours = 'Please fix the highlighted schedule errors';
      }
    }
  }

  if (hasDineIn) {
    const diningHours = normalizeFlexibleOperatingHours(form.diningHours);
    if (!Object.values(diningHours).some(dayHasOpenFlexibleSlot)) {
      errors.diningHours = 'Set at least one open dine-in day with a time slot';
    } else {
      const scheduleError = validateFlexibleOperatingHours(diningHours, 'dine-in');
      if (scheduleError) {
        errors.diningHours = 'Please fix the highlighted schedule errors';
      }
    }
  }

  return errors;
}

export function isRegisterStep2Ready(
  form: PartnerRegisterForm,
  files: PartnerRegisterFiles,
  previewCounts?: { restaurant?: number; profileImage?: boolean; menu?: number },
): boolean {
  return Object.keys(validateRegisterStep2(form, files, previewCounts)).length === 0;
}

export function validateRegisterStep3(
  form: PartnerRegisterForm,
  files: PartnerRegisterFiles,
): RegisterFieldErrors {
  const errors: RegisterFieldErrors = {};

  if (!/^\d{12}$/.test(form.aadharNumber)) {
    errors.aadharNumber = 'Aadhaar number must be 12 digits';
  }
  if (!files.aadharDocument) {
    errors.aadharDocument = 'Upload your Aadhaar card';
  } else if (files.aadharDocument.size > MAX_UPLOAD_FILE_BYTES) {
    errors.aadharDocument = FILE_TOO_LARGE_MESSAGE;
  }

  if (form.fssaiNumber && form.fssaiNumber.length !== 14) {
    errors.fssaiNumber = 'FSSAI number must be 14 digits when provided';
  }
  if (form.fssaiNumber && !form.fssaiExpiry) {
    errors.fssaiExpiry = 'FSSAI expiry date is required when FSSAI number is provided';
  }
  if (form.fssaiNumber && form.fssaiExpiry) {
    const today = new Date().toISOString().split('T')[0];
    if (form.fssaiExpiry < today) {
      errors.fssaiExpiry = 'FSSAI license must not be expired.';
    }
  }
  if ((form.fssaiNumber || form.fssaiExpiry) && !files.fssaiDocument) {
    errors.fssaiDocument = 'Upload your FSSAI license document when FSSAI details are provided';
  }
  if (files.fssaiDocument && files.fssaiDocument.size > MAX_UPLOAD_FILE_BYTES) {
    errors.fssaiDocument = FILE_TOO_LARGE_MESSAGE;
  }
  if (files.fssaiDocument && form.fssaiNumber.length !== 14) {
    errors.fssaiNumber = 'Enter the 14-digit FSSAI number for the uploaded document';
  }

  const gstNumber = form.gstNumber.trim().toUpperCase();
  if (form.showGst || gstNumber) {
    if (!gstNumber) {
      errors.gstNumber = 'Enter your GST number';
    } else if (!GSTIN_RE.test(gstNumber)) {
      errors.gstNumber = 'Enter a valid 15-character GST number';
    }
  }

  if (!panRegex.test(form.panNumber)) {
    errors.panNumber = 'Enter a valid PAN number (e.g. ABCDE1234F)';
  }
  if (!form.ownerNameOnPan.trim()) {
    errors.ownerNameOnPan = 'Owner name as on PAN is required';
  }
  if (!files.panDocument) {
    errors.panDocument = 'Upload your PAN card';
  } else if (files.panDocument.size > MAX_UPLOAD_FILE_BYTES) {
    errors.panDocument = FILE_TOO_LARGE_MESSAGE;
  }
  if (!form.accountHolderName.trim()) {
    errors.accountHolderName = 'Account holder name is required';
  }
  if (!form.accountNumber) {
    errors.accountNumber = 'Account number is required';
  } else if (!BANK_ACCOUNT_RE.test(form.accountNumber)) {
    errors.accountNumber = 'Account number must be 9–18 digits';
  }
  if (!form.confirmAccountNumber) {
    errors.confirmAccountNumber = 'Confirm your account number';
  } else if (form.accountNumber !== form.confirmAccountNumber) {
    errors.confirmAccountNumber = 'Account numbers do not match';
  }
  if (!form.ifscCode) {
    errors.ifscCode = 'IFSC code is required';
  } else if (!IFSC_RE.test(form.ifscCode.toUpperCase())) {
    errors.ifscCode = 'Enter a valid 11-character IFSC code';
  }
  if (!form.accountType) {
    errors.accountType = 'Select account type';
  }
  if (!files.cancelledCheque) {
    errors.cancelledCheque = 'Upload a cancelled cheque';
  } else if (files.cancelledCheque.size > MAX_UPLOAD_FILE_BYTES) {
    errors.cancelledCheque = FILE_TOO_LARGE_MESSAGE;
  }
  if (!form.businessType) {
    errors.businessType = 'Select your business type';
  }

  const docImageTotal = sumFileBytes([
    files.aadharDocument,
    files.fssaiDocument,
    files.panDocument,
    files.gstDocument,
    files.cancelledCheque,
    files.profileImage,
    files.restaurantImages,
    files.foodImages,
    files.deliveryMenuImages,
    files.diningMenuImages,
  ]);
  if (docImageTotal > MAX_TOTAL_UPLOAD_BYTES) {
    errors.submit = PAYLOAD_TOO_LARGE_MESSAGE;
  }

  // Catch any oversized gallery/menu image that slipped past the picker.
  for (const [field, list] of [
    ['restaurantImages', files.restaurantImages],
    ['deliveryMenuImages', files.deliveryMenuImages],
    ['foodImages', files.foodImages],
  ] as const) {
    for (const image of list) {
      const msg = validateUploadFile(image, { kind: 'image' });
      if (msg) {
        errors[field] = msg;
        break;
      }
    }
  }

  return errors;
}

export function scrollToFirstRegisterError(errors: RegisterFieldErrors) {
  const firstKey = Object.keys(errors)[0];
  if (!firstKey) return;
  const el = document.querySelector(`[data-field="${firstKey}"]`);
  el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}
