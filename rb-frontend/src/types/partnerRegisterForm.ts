import type { OperatingHours } from '@/types/restaurantRegister';
import { defaultOperatingHours } from '@/types/restaurantRegister';
import type { BusinessType, RegisterFiles, RegisterFormState } from '@/types/restaurantRegisterForm';

export type PartnerRegisterFiles = RegisterFiles & {
  restaurantImages: File[];
  foodImages: File[];
  deliveryMenuImages: File[];
  diningMenuImages: File[];
  profileImage: File | null;
};

export type PartnerRegisterForm = RegisterFormState & {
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
  deliveryHours: OperatingHours;
  diningHours: OperatingHours;
  diningSameAsDelivery: boolean;
  referred: boolean | null;
  phoneVerified: boolean;
};

export const emptyPartnerForm = (email = ''): PartnerRegisterForm => ({
  email,
  otpVerified: false,
  fullName: '',
  phone: '',
  restaurantName: '',
  outletType: 'both',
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
  deliveryHours: defaultOperatingHours(),
  diningHours: defaultOperatingHours(),
  diningSameAsDelivery: true,
  referred: null,
  phoneVerified: false,
});

export const buildOperatingHours = (form: PartnerRegisterForm): OperatingHours => ({ ...form.deliveryHours });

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
    mapsLink: `https://www.google.com/maps?q=${form.latitude},${form.longitude}`,
    addressLine1,
    addressLine2: form.landmark || form.addressLine2,
    locality: form.locality || form.areaName,
    pincode: form.pincode || '380001',
    state: form.state || 'Gujarat',
    city: form.city || 'Ahmedabad',
    operatingHours: buildOperatingHours(form),
    outletType: form.outletType || 'both',
    priceRange: form.priceRange || 'mid',
    serviceTypes,
  };
};
