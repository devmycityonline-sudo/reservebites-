import type { FlexibleOperatingHours } from '@/types/restaurantRegister';
import {
  collapseFlexibleToLegacyHours,
  DAYS,
  defaultFlexibleOperatingHours,
  defaultOperatingHours,
  hoursNeedFlexibleBackend,
  toBackendFlexibleOperatingHours,
  toBackendOperatingHours,
  type DayKey,
} from '@/types/restaurantRegister';
import type { BusinessType, RegisterFiles, RegisterFormState } from '@/types/restaurantRegisterForm';

export type PartnerRegisterFiles = RegisterFiles & {
  restaurantImages: File[];
  foodImages: File[];
  deliveryMenuImages: File[];
  diningMenuImages: File[];
  profileImage: File | null;
};

export type PartnerRegisterForm = RegisterFormState & {
  numberOfOutlets: number;
  latitude: number;
  longitude: number;
  areaName: string;
  areaSubtext: string;
  shopNo: string;
  floor: string;
  landmark: string;
  whatsappUpdates: boolean;
  sameAsOwnerPhone: boolean;
  contactPhone: string;
  menuUploadMethod: 'images' | 'spreadsheet';
  sameMenuDiningDelivery: boolean;
  deliveryHours: FlexibleOperatingHours;
  diningHours: FlexibleOperatingHours;
  diningSameAsDelivery: boolean;
  deliveryLinkedToDining: Partial<Record<DayKey, boolean>>;
  primaryCuisine: string;
  foodCoverImageIndex: number;
  referred: boolean | null;
  phoneVerified: boolean;
  wantsPremiumListing: boolean;
};

/** Delivery days follow dine-in only when explicitly linked. */
export const isDeliveryDayLinkedToDining = (
  linkedDays: Partial<Record<DayKey, boolean>> | undefined,
  day: DayKey,
): boolean => linkedDays?.[day] === true;

export const resolveEffectiveDeliveryHours = (
  delivery: FlexibleOperatingHours,
  dining: FlexibleOperatingHours,
  linkedDays: Partial<Record<DayKey, boolean>> | undefined,
): FlexibleOperatingHours => {
  const next = { ...delivery };
  DAYS.forEach(({ key }) => {
    if (isDeliveryDayLinkedToDining(linkedDays, key)) {
      next[key] = JSON.parse(JSON.stringify(dining[key])) as FlexibleOperatingHours[DayKey];
    }
  });
  return next;
};

export const emptyPartnerForm = (email = ''): PartnerRegisterForm => ({
  email,
  otpVerified: false,
  fullName: '',
  phone: '',
  restaurantName: '',
  outletType: 'both',
  numberOfOutlets: 1,
  cuisineTypes: [],
  description: '',
  priceRange: 'mid',
  addressLine1: '',
  addressLine2: '',
  locality: '',
  city: 'Ahmedabad',
  state: 'Gujarat',
  pincode: '',
  mapsLink: '',
  serviceTypes: [],
  seatingType: '',
  deliveryType: '',
  operatingHours: defaultOperatingHours(),
  sameHoursEveryDay: true,
  fssaiNumber: '',
  fssaiExpiry: '',
  aadharNumber: '',
  panNumber: '',
  ownerNameOnPan: '',
  gstNumber: '',
  showGst: false,
  businessType: '' as BusinessType,
  accountHolderName: '',
  accountNumber: '',
  confirmAccountNumber: '',
  ifscCode: '',
  bankName: '',
  accountType: '',
  confirmAccurate: false,
  agreeTerms: false,
  latitude: 23.0225,
  longitude: 72.5714,
  areaName: '',
  areaSubtext: '',
  shopNo: '',
  floor: '',
  landmark: '',
  whatsappUpdates: false,
  sameAsOwnerPhone: true,
  contactPhone: '',
  menuUploadMethod: 'images',
  sameMenuDiningDelivery: true,
  deliveryHours: defaultFlexibleOperatingHours(),
  diningHours: defaultFlexibleOperatingHours(),
  diningSameAsDelivery: false,
  deliveryLinkedToDining: {},
  primaryCuisine: '',
  foodCoverImageIndex: 0,
  referred: null,
  phoneVerified: false,
  wantsPremiumListing: false,
});

export const buildOperatingHours = (
  form: PartnerRegisterForm,
): Record<string, unknown> => {
  const hasDelivery = form.serviceTypes.includes('delivery');
  const hasDineIn = form.serviceTypes.includes('dine_in');

  let flexible: FlexibleOperatingHours;
  if (hasDelivery) {
    flexible = hasDineIn
      ? resolveEffectiveDeliveryHours(
          form.deliveryHours,
          form.diningHours,
          form.deliveryLinkedToDining,
        )
      : form.deliveryHours;
  } else if (hasDineIn) {
    flexible = form.diningHours;
  } else {
    flexible = form.deliveryHours;
  }

  // Overnight / 24h / multi-slot cannot be losslessly collapsed to legacy single windows.
  if (hoursNeedFlexibleBackend(flexible)) {
    return toBackendFlexibleOperatingHours(flexible);
  }
  return toBackendOperatingHours(collapseFlexibleToLegacyHours(flexible));
};

export const buildCuisineTypesForSubmit = (form: PartnerRegisterForm): string[] => {
  const cuisines = [...form.cuisineTypes];
  if (form.primaryCuisine && cuisines.includes(form.primaryCuisine)) {
    return [form.primaryCuisine, ...cuisines.filter((c) => c !== form.primaryCuisine)];
  }
  return cuisines;
};

export const buildPartnerAddressLine1 = (form: PartnerRegisterForm): string => {
  const structured = [form.shopNo, form.floor].filter(Boolean).join(', ').trim();
  if (structured) return structured;
  return (form.locality || form.areaName || form.addressLine1).trim();
};

export const partnerFormToRegister = (form: PartnerRegisterForm): RegisterFormState => {
  const serviceTypes = form.serviceTypes;
  const addressLine1 = buildPartnerAddressLine1(form);
  return {
    ...form,
    cuisineTypes: buildCuisineTypesForSubmit(form),
    mapsLink: `https://www.google.com/maps?q=${form.latitude},${form.longitude}`,
    addressLine1,
    addressLine2: form.landmark || form.addressLine2,
    locality: form.locality || form.areaName,
    pincode: form.pincode || '380001',
    state: form.state || 'Gujarat',
    city: form.city || 'Ahmedabad',
    operatingHours: buildOperatingHours(form) as RegisterFormState['operatingHours'],
    outletType: form.outletType || 'both',
    priceRange: form.priceRange || 'mid',
    serviceTypes,
  };
};
