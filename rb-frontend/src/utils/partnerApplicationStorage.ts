import type { OwnerRegistrationDetail } from '@/services/ownerRegisterService';
import type { PartnerRegisterFiles, PartnerRegisterForm } from '@/types/partnerRegisterForm';
import { buildPartnerAddressLine1, buildOperatingHours, partnerFormToRegister } from '@/types/partnerRegisterForm';
import { fileToDataUrl, filesToDataUrls } from '@/utils/fileDataUrl';
import { saveVerifiedPartnerEmail } from '@/utils/partnerDraftStorage';

const STORAGE_KEY = 'rb_partner_application';
const DETAIL_KEY = 'rb_partner_application_detail';
const VIEW_TOKEN_KEY = 'rb_partner_application_view_token';

export type StoredPartnerApplication = {
  email: string;
  restaurantName: string;
  submittedAt: string;
  viewToken?: string;
};

export const partnerFormToApplicationDetail = (
  form: PartnerRegisterForm,
  files: PartnerRegisterFiles,
  submittedAt = new Date().toISOString(),
): OwnerRegistrationDetail => {
  const register = partnerFormToRegister(form);
  const phone = form.sameAsOwnerPhone ? form.phone : form.contactPhone || form.phone;
  return {
    approval_status: 'pending',
    rejection_reason: null,
    submitted_at: submittedAt,
    restaurant_name: form.restaurantName,
    full_name: form.fullName,
    email: form.email,
    phone,
    description: register.description,
    outlet_type: register.outletType,
    service_types: register.serviceTypes,
    cuisine_types: register.cuisineTypes,
    price_range: register.priceRange,
    avg_cost_for_two: register.avgCostForTwo ?? null,
    seating_capacity: register.seatingCapacity ?? null,
    seating_type: register.seatingType,
    delivery_radius_km: register.deliveryRadiusKm ?? null,
    delivery_type: register.deliveryType,
    operating_hours: buildOperatingHours(form),
    delivery_hours: form.deliveryHours,
    dining_hours: form.diningSameAsDelivery ? form.deliveryHours : form.diningHours,
    address_line1: buildPartnerAddressLine1(form),
    address_line2: register.addressLine2,
    locality: register.locality,
    city: register.city,
    state: register.state,
    pincode: register.pincode,
    google_maps_link: register.mapsLink,
    fssai_number: form.fssaiNumber,
    fssai_expiry: form.fssaiExpiry || null,
    aadhar_number: form.aadharNumber,
    pan_number: form.panNumber,
    owner_name_on_pan: form.ownerNameOnPan,
    gst_number: form.gstNumber,
    business_type: form.businessType,
    account_holder_name: form.accountHolderName,
    bank_account_number: form.accountNumber,
    ifsc_code: form.ifscCode,
    account_type: form.accountType,
    bank_name: form.bankName,
    branch_name: form.restaurantName,
    branch_city: form.city,
    documents: {
      fssai: Boolean(files.fssaiDocument),
      aadhar: Boolean(files.aadharDocument),
      pan: Boolean(files.panDocument),
      gst: Boolean(files.gstDocument),
      cancelled_cheque: Boolean(files.cancelledCheque),
    },
  };
};

export const partnerFormToApplicationDetailAsync = async (
  form: PartnerRegisterForm,
  files: PartnerRegisterFiles,
  submittedAt = new Date().toISOString(),
): Promise<OwnerRegistrationDetail> => {
  const base = partnerFormToApplicationDetail(form, files, submittedAt);
  const menuFiles = [
    ...files.deliveryMenuImages,
    ...files.diningMenuImages,
  ];
  base.media = {
    restaurant: await filesToDataUrls(files.restaurantImages),
    food: await filesToDataUrls(files.foodImages),
    menu: await filesToDataUrls(menuFiles),
    documents: {
      fssai: files.fssaiDocument ? await fileToDataUrl(files.fssaiDocument) : null,
      aadhar: files.aadharDocument ? await fileToDataUrl(files.aadharDocument) : null,
      pan: files.panDocument ? await fileToDataUrl(files.panDocument) : null,
      gst: files.gstDocument ? await fileToDataUrl(files.gstDocument) : null,
      cancelled_cheque: files.cancelledCheque ? await fileToDataUrl(files.cancelledCheque) : null,
    },
  };
  return base;
};

export const savePartnerApplication = (
  data: Omit<StoredPartnerApplication, 'submittedAt'> & { submittedAt?: string; viewToken?: string },
  detail?: OwnerRegistrationDetail,
) => {
  const payload: StoredPartnerApplication = {
    email: data.email.trim().toLowerCase(),
    restaurantName: data.restaurantName,
    submittedAt: data.submittedAt || new Date().toISOString(),
    viewToken: data.viewToken,
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  saveVerifiedPartnerEmail(data.email);
  if (detail) {
    localStorage.setItem(DETAIL_KEY, JSON.stringify(detail));
  }
  if (data.viewToken) {
    localStorage.setItem(VIEW_TOKEN_KEY, data.viewToken);
  }
};

export const getStoredViewToken = (): string | null => {
  const stored = getStoredPartnerApplication();
  if (stored?.viewToken) return stored.viewToken;
  return localStorage.getItem(VIEW_TOKEN_KEY);
};

export const saveStoredViewToken = (viewToken: string) => {
  localStorage.setItem(VIEW_TOKEN_KEY, viewToken);
  const stored = getStoredPartnerApplication();
  if (stored) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...stored, viewToken }));
  }
};

export const cacheApplicationDetail = (
  detail: OwnerRegistrationDetail,
  viewToken?: string,
) => {
  localStorage.setItem(DETAIL_KEY, JSON.stringify(detail));
  const stored = getStoredPartnerApplication();
  if (stored) {
    savePartnerApplication(
      {
        email: stored.email,
        restaurantName: stored.restaurantName,
        submittedAt: stored.submittedAt,
        viewToken: viewToken || getStoredViewToken() || undefined,
      },
      detail,
    );
  }
};

export const getStoredApplicationDetail = (): OwnerRegistrationDetail | null => {
  try {
    const raw = localStorage.getItem(DETAIL_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as OwnerRegistrationDetail;
  } catch {
    return null;
  }
};

export const getStoredPartnerApplication = (): StoredPartnerApplication | null => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredPartnerApplication;
    if (!parsed?.email || !parsed?.restaurantName) return null;
    return parsed;
  } catch {
    return null;
  }
};

export const clearStoredPartnerApplication = () => {
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem(DETAIL_KEY);
  localStorage.removeItem(VIEW_TOKEN_KEY);
};
