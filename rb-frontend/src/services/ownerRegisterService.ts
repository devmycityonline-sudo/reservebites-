import api from '@/lib/axios';
import type { DocumentMediaValue } from '@/utils/documentMedia';
import {
  buildCuisineTypesForSubmit,
  buildOperatingHours,
  buildPartnerAddressLine1,
  type PartnerRegisterFiles,
  type PartnerRegisterForm,
} from '@/types/partnerRegisterForm';
import type { RegisterFormState } from '@/types/restaurantRegisterForm';
import type { OwnerVerifyResponse, PendingRestaurant } from '@/types/restaurantRegister';

export const sendOwnerOtp = (email: string) =>
  api.post<{ message: string }>('/api/auth/owner/send-otp/', {
    email: email.trim().toLowerCase(),
  });

export const sendOwnerLoginOtp = (email: string) =>
  api.post<{ message: string }>('/api/auth/owner/send-otp/', {
    email: email.trim().toLowerCase(),
    for_login: true,
  });

export const verifyOwnerOtp = (email: string, otp: string) => {
  const otpString = String(otp).replace(/\D/g, '').slice(0, 6);
  return api.post<OwnerVerifyResponse>('/api/auth/owner/verify-otp/', {
    email: email.trim().toLowerCase(),
    otp: otpString,
  });
};

export const loginRestaurantWithOtp = (email: string, otp: string) => {
  const otpString = String(otp).replace(/\D/g, '').slice(0, 6);
  return api.post<OwnerVerifyResponse>('/api/auth/login/restaurant/', {
    email: email.trim().toLowerCase(),
    otp: otpString,
  });
};

export const getRegistrationStatus = () =>
  api.get<{
    approval_status: 'pending' | 'approved' | 'rejected' | null;
    rejection_reason: string | null;
    restaurant_name: string | null;
    submitted_at: string | null;
  }>('/api/owner/registration-status/');

export type OwnerRegistrationDetail = {
  approval_status: 'pending' | 'approved' | 'rejected';
  rejection_reason: string | null;
  submitted_at: string | null;
  restaurant_name: string;
  full_name: string;
  email: string;
  phone: string;
  description: string;
  outlet_type: string;
  service_types: string[];
  cuisine_types: string[];
  price_range: string;
  avg_cost_for_two?: number | null;
  seating_capacity: number | null;
  seating_type: string;
  delivery_radius_km: number | null;
  delivery_type: string;
  operating_hours: Record<string, { is_open: boolean; open: string; close: string }>;
  address_line1: string;
  address_line2: string;
  locality: string;
  city: string;
  state: string;
  pincode: string;
  google_maps_link: string;
  fssai_number: string;
  fssai_expiry: string | null;
  aadhar_number: string;
  pan_number: string;
  owner_name_on_pan: string;
  gst_number: string;
  business_type: string;
  account_holder_name: string;
  bank_account_number: string;
  ifsc_code: string;
  account_type: string;
  bank_name: string;
  branch_name: string;
  branch_city: string;
  branch_address?: string;
  branch_pincode?: string;
  branch_phone?: string;
  delivery_hours?: Record<string, { is_open: boolean; open: string; close: string }>;
  dining_hours?: Record<string, { is_open: boolean; open: string; close: string }>;
  documents: {
    fssai: boolean;
    aadhar: boolean;
    pan: boolean;
    gst: boolean;
    cancelled_cheque: boolean;
  };
  media?: {
    restaurant: string[];
    food: string[];
    menu: string[];
    documents: {
      fssai: DocumentMediaValue;
      aadhar: DocumentMediaValue;
      pan: DocumentMediaValue;
      gst: DocumentMediaValue;
      cancelled_cheque: DocumentMediaValue;
    };
  };
  view_token?: string;
  cover_image_url?: string | null;
};

export const resumeOwnerRegistration = (email: string) =>
  api.post<OwnerVerifyResponse>('/api/auth/owner/resume-session/', {
    email: email.trim().toLowerCase(),
  });

export const getRegistrationDetail = () =>
  api.get<OwnerRegistrationDetail & { view_token?: string }>('/api/owner/registration-detail/');

export const recoverApplicationViewToken = (email: string, otp: string) =>
  api.post<{ view_token: string; expires_in_minutes?: number }>('/api/owner/application-view-token/', {
    email: email.trim().toLowerCase(),
    otp: String(otp).replace(/\D/g, '').slice(0, 6),
  });

export const getApplicationByViewToken = (token: string) =>
  api.get<OwnerRegistrationDetail & { view_token?: string }>(`/api/owner/application-view/${token}/`);

export const submitOwnerRegistration = (form: RegisterFormState, files: {
  fssaiDocument: File | null;
  aadharDocument: File | null;
  panDocument: File | null;
  gstDocument: File | null;
  cancelledCheque: File | null;
}) => {
  const fd = new FormData();
  fd.append('full_name', form.fullName);
  fd.append('phone', form.phone);
  fd.append('restaurant_name', form.restaurantName);
  fd.append('outlet_type', form.outletType || 'both');
  fd.append('number_of_outlets', String(form.numberOfOutlets ?? 1));
  fd.append('description', form.description);
  fd.append('cuisine_types', JSON.stringify(form.cuisineTypes));
  fd.append('service_types', JSON.stringify(form.serviceTypes.length ? form.serviceTypes : ['delivery', 'dine_in']));
  if (form.avgCostForTwo != null) fd.append('avg_cost_for_two', String(form.avgCostForTwo));
  if (form.priceRange) fd.append('price_range', form.priceRange);
  fd.append('address_line1', form.addressLine1);
  fd.append('address_line2', form.addressLine2);
  fd.append('locality', form.locality);
  fd.append('city', form.city);
  fd.append('state', form.state);
  fd.append('pincode', form.pincode);
  if (form.mapsLink) fd.append('maps_link', form.mapsLink);
  fd.append('operating_hours', JSON.stringify(form.operatingHours));
  if (form.seatingCapacity != null) fd.append('seating_capacity', String(form.seatingCapacity));
  if (form.seatingType) fd.append('seating_type', form.seatingType);
  if (form.deliveryRadiusKm != null) fd.append('delivery_radius_km', String(form.deliveryRadiusKm));
  if (form.deliveryType) fd.append('delivery_type', form.deliveryType);
  if (form.fssaiNumber) fd.append('fssai_number', form.fssaiNumber);
  if (form.fssaiExpiry) fd.append('fssai_expiry', form.fssaiExpiry);
  if (files.fssaiDocument) fd.append('fssai_document', files.fssaiDocument);
  fd.append('aadhar_number', form.aadharNumber);
  if (files.aadharDocument) fd.append('aadhar_document', files.aadharDocument);
  fd.append('pan_number', form.panNumber);
  fd.append('owner_name_on_pan', form.ownerNameOnPan);
  if (files.panDocument) fd.append('pan_document', files.panDocument);
  if (form.gstNumber) fd.append('gst_number', form.gstNumber);
  if (files.gstDocument) fd.append('gst_document', files.gstDocument);
  fd.append('business_type', form.businessType);
  fd.append('bank_account_number', form.accountNumber);
  fd.append('ifsc_code', form.ifscCode);
  fd.append('account_holder_name', form.accountHolderName);
  fd.append('account_type', form.accountType);
  if (form.bankName) fd.append('bank_name', form.bankName);
  if (files.cancelledCheque) fd.append('cancelled_cheque', files.cancelledCheque);

  return api.post<{ restaurant_id: number; approval_status: string; view_token?: string }>('/api/owner/register/', fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
};

export const submitPartnerRegistration = (form: PartnerRegisterForm, files: PartnerRegisterFiles) => {
  const fd = new FormData();
  fd.append('full_name', form.fullName);
  fd.append('phone', form.phone);
  fd.append('restaurant_name', form.restaurantName);
  fd.append('outlet_type', form.outletType || 'both');
  fd.append('number_of_outlets', String(form.numberOfOutlets ?? 1));
  fd.append('description', form.description);
  fd.append('cuisine_types', JSON.stringify(buildCuisineTypesForSubmit(form)));
  fd.append('service_types', JSON.stringify(form.serviceTypes.length ? form.serviceTypes : ['delivery', 'dine_in']));
  fd.append('price_range', form.priceRange || 'mid');
  fd.append('address_line1', buildPartnerAddressLine1(form) || form.addressLine1);
  fd.append('address_line2', form.addressLine2);
  fd.append('locality', form.locality);
  fd.append('city', form.city);
  fd.append('state', form.state);
  fd.append('pincode', form.pincode || '380001');
  fd.append('latitude', String(form.latitude));
  fd.append('longitude', String(form.longitude));
  if (form.mapsLink) fd.append('maps_link', form.mapsLink);
  fd.append('operating_hours', JSON.stringify(buildOperatingHours(form)));
  if (form.seatingCapacity != null) fd.append('seating_capacity', String(form.seatingCapacity));
  if (form.seatingType) fd.append('seating_type', form.seatingType);
  if (form.deliveryRadiusKm != null) fd.append('delivery_radius_km', String(form.deliveryRadiusKm));
  if (form.deliveryType) fd.append('delivery_type', form.deliveryType);
  if (form.fssaiNumber) fd.append('fssai_number', form.fssaiNumber);
  if (form.fssaiExpiry) fd.append('fssai_expiry', form.fssaiExpiry);
  if (files.fssaiDocument) fd.append('fssai_document', files.fssaiDocument);
  fd.append('aadhar_number', form.aadharNumber);
  if (files.aadharDocument) fd.append('aadhar_document', files.aadharDocument);
  fd.append('pan_number', form.panNumber);
  fd.append('owner_name_on_pan', form.ownerNameOnPan);
  if (files.panDocument) fd.append('pan_document', files.panDocument);
  if (form.gstNumber) fd.append('gst_number', form.gstNumber);
  if (files.gstDocument) fd.append('gst_document', files.gstDocument);
  fd.append('business_type', form.businessType);
  fd.append('bank_account_number', form.accountNumber);
  fd.append('ifsc_code', form.ifscCode);
  fd.append('account_holder_name', form.accountHolderName);
  fd.append('account_type', form.accountType);
  if (form.bankName) fd.append('bank_name', form.bankName);
  if (files.cancelledCheque) fd.append('cancelled_cheque', files.cancelledCheque);
  files.restaurantImages.forEach((f) => fd.append('restaurant_images', f));
  const foodImages = [...files.foodImages];
  if (foodImages.length > 1 && form.foodCoverImageIndex > 0 && form.foodCoverImageIndex < foodImages.length) {
    const [cover] = foodImages.splice(form.foodCoverImageIndex, 1);
    foodImages.unshift(cover);
  }
  foodImages.forEach((f) => fd.append('food_images', f));
  files.deliveryMenuImages.forEach((f) => fd.append('menu_images', f));
  files.diningMenuImages.forEach((f) => fd.append('dining_menu_images', f));
  if (files.profileImage) fd.append('profile_image', files.profileImage);
  fd.append('wants_premium_listing', form.wantsPremiumListing ? 'true' : 'false');

  return api.post<{ restaurant_id: number; approval_status: string; view_token?: string }>('/api/owner/register/', fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
};

export const fetchPendingRestaurants = () =>
  api.get<PendingRestaurant[]>('/api/admin/restaurants/pending/');

export const approveRestaurant = (id: number) =>
  api.post<{ status: string }>(`/api/admin/restaurants/${id}/approve/`);

export const rejectRestaurant = (id: number, reason: string) =>
  api.post<{ status: string }>(`/api/admin/restaurants/${id}/reject/`, { reason });

// Drafts APIs
export type OwnerDraft = {
  id: number;
  restaurant_name: string;
  current_step: number;
  completed_steps: number[];
  updated_at: string;
  data?: Record<string, unknown>;
};

export type AdminIncompleteDraft = {
  id: number;
  owner_name: string;
  owner_email: string;
  owner_phone: string;
  restaurant_name: string;
  current_step: number;
  total_steps: number;
  progress_percent: number;
  started_at: string;
  last_updated: string;
  data?: Record<string, unknown>;
};

export const getDrafts = () => api.get<OwnerDraft[]>('/api/restaurant/drafts/');
export const getOwnerDrafts = () => api.get<OwnerDraft[]>('/api/restaurant/drafts/');
export const getOwnerDraftById = (id: number) =>
  api.get<OwnerDraft>(`/api/restaurant/drafts/${id}/`);
export const saveDraft = (restaurantName: string, data: object) =>
  api.post('/api/restaurant/drafts/', { restaurant_name: restaurantName, data });
export const updateDraft = (id: number, restaurantName: string, data: object) =>
  api.patch(`/api/restaurant/drafts/${id}/`, { restaurant_name: restaurantName, data });
export const deleteDraft = (id: number) => api.delete(`/api/restaurant/drafts/${id}/`);
export const deleteOwnerDraft = (id: number) => api.delete(`/api/restaurant/drafts/${id}/`);

export const getAdminIncompleteDrafts = () =>
  api.get<{ success: boolean; data: AdminIncompleteDraft[]; message: string }>(
    '/api/admin/restaurants/incomplete-drafts/',
  );

export const getAdminIncompleteDraftDetail = (id: number) =>
  api.get<AdminIncompleteDraft & { data: Record<string, unknown> }>(
    `/api/admin/restaurants/incomplete-drafts/${id}/`,
  );

// Applications APIs
export const getOwnerApplications = () =>
  api.get<{
    applications: Array<{
      id: number;
      slug: string;
      name: string;
      approval_status: 'pending' | 'approved' | 'rejected';
      rejection_reason: string | null;
      submitted_at: string | null;
      approved_at: string | null;
      is_active: boolean;
    }>;
    drafts: Array<{
      id: number;
      restaurant_name: string;
      approval_status: 'draft';
      current_step?: number;
      updated_at: string;
    }>;
  }>('/api/restaurant/applications/');

export const getApplicationDetailById = (id: number) =>
  api.get<OwnerRegistrationDetail>(`/api/restaurant/applications/${id}/detail/`);

export const getAdminApplicationDetail = (id: number) =>
  api.get<OwnerRegistrationDetail>(`/api/admin/restaurants/${id}/detail/`);

// Notifications APIs
export const getNotifications = () => api.get<any>('/api/notifications/');
export const markNotificationRead = (id: number) => api.patch(`/api/notifications/${id}/read/`);
export const markAllNotificationsRead = () => api.patch('/api/notifications/read-all/');

// Owner Panel Switch Branch APIs
export const getOwnerRestaurants = () => api.get<any[]>('/api/restaurant/owner/restaurants/');

