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
} from '@/types/restaurantRegister';

export type RegisterFieldErrors = Record<string, string>;

const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

export function validateRegisterStep1(form: PartnerRegisterForm): RegisterFieldErrors {
  const errors: RegisterFieldErrors = {};

  if (!form.restaurantName.trim()) {
    errors.restaurantName = 'Restaurant name is required';
  }
  if (!form.fullName.trim()) {
    errors.fullName = 'Full name is required';
  }
  if (!/^\d{10}$/.test(form.phone)) {
    errors.phone = 'Enter a valid 10-digit phone number';
  }
  if (!form.sameAsOwnerPhone && !/^\d{10}$/.test(form.contactPhone || '')) {
    errors.contactPhone = 'Enter a valid 10-digit contact phone number';
  }
  if (!form.locality.trim()) {
    errors.locality = 'Area / locality is required';
  }
  if (!buildPartnerAddressLine1(form)) {
    errors.address = 'Complete restaurant address (shop/building or area details)';
  }
  if (!/^\d{6}$/.test(form.pincode)) {
    errors.pincode = 'Enter a valid 6-digit pincode';
  }
  if (!form.city.trim()) {
    errors.city = 'City is required';
  }
  if (!form.numberOfOutlets || form.numberOfOutlets < 1) {
    errors.numberOfOutlets = 'Enter at least 1 outlet';
  }

  return errors;
}

export function validateRegisterStep2(
  form: PartnerRegisterForm,
  files: PartnerRegisterFiles,
  previewCounts?: { restaurant?: number; profileImage?: boolean },
): RegisterFieldErrors {
  const errors: RegisterFieldErrors = {};
  const hasDelivery = form.serviceTypes.includes('delivery');
  const hasDineIn = form.serviceTypes.includes('dine_in');

  if (!files.profileImage && !(previewCounts?.profileImage ?? false)) {
    errors.profileImage = 'Upload a cover / listing image';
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
    }
  }

  if (hasDineIn) {
    const diningHours = normalizeFlexibleOperatingHours(form.diningHours);
    if (!Object.values(diningHours).some(dayHasOpenFlexibleSlot)) {
      errors.diningHours = 'Set at least one open dine-in day with a time slot';
    }
  }

  return errors;
}

export function isRegisterStep2Ready(
  form: PartnerRegisterForm,
  files: PartnerRegisterFiles,
  previewCounts?: { restaurant?: number; profileImage?: boolean },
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
  }

  if (form.fssaiNumber && form.fssaiNumber.length !== 14) {
    errors.fssaiNumber = 'FSSAI number must be 14 digits when provided';
  }
  if (form.fssaiNumber && !form.fssaiExpiry) {
    errors.fssaiExpiry = 'FSSAI expiry date is required when FSSAI number is provided';
  }
  if ((form.fssaiNumber || form.fssaiExpiry) && !files.fssaiDocument) {
    errors.fssaiDocument = 'Upload your FSSAI license document when FSSAI details are provided';
  }
  if (files.fssaiDocument && form.fssaiNumber.length !== 14) {
    errors.fssaiNumber = 'Enter the 14-digit FSSAI number for the uploaded document';
  }

  if (!panRegex.test(form.panNumber)) {
    errors.panNumber = 'Enter a valid PAN number (e.g. ABCDE1234F)';
  }
  if (!form.ownerNameOnPan.trim()) {
    errors.ownerNameOnPan = 'Owner name as on PAN is required';
  }
  if (!files.panDocument) {
    errors.panDocument = 'Upload your PAN card';
  }
  if (!form.accountHolderName.trim()) {
    errors.accountHolderName = 'Account holder name is required';
  }
  if (!form.accountNumber) {
    errors.accountNumber = 'Account number is required';
  }
  if (!form.confirmAccountNumber) {
    errors.confirmAccountNumber = 'Confirm your account number';
  } else if (form.accountNumber !== form.confirmAccountNumber) {
    errors.confirmAccountNumber = 'Account numbers do not match';
  }
  if (form.ifscCode.length !== 11) {
    errors.ifscCode = 'IFSC code must be 11 characters';
  }
  if (!form.accountType) {
    errors.accountType = 'Select account type';
  }
  if (!files.cancelledCheque) {
    errors.cancelledCheque = 'Upload a cancelled cheque';
  }
  if (!form.businessType) {
    errors.businessType = 'Select your business type';
  }

  return errors;
}

export function scrollToFirstRegisterError(errors: RegisterFieldErrors) {
  const firstKey = Object.keys(errors)[0];
  if (!firstKey) return;
  const el = document.querySelector(`[data-field="${firstKey}"]`);
  el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}
