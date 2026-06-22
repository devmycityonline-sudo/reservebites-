import api from '@/lib/axios';
import type { PartnerRegisterState } from '@/types/partnerRegister';
import { defaultOperatingHours } from '@/types/restaurantRegister';

const defaultFssaiExpiry = () => {
  const d = new Date();
  d.setFullYear(d.getFullYear() + 1);
  return d.toISOString().slice(0, 10);
};

export const submitPartnerRegistration = (state: PartnerRegisterState) => {
  const fd = new FormData();
  const hours = defaultOperatingHours();

  fd.append('full_name', state.ownerName);
  fd.append('phone', state.phone);
  fd.append('restaurant_name', state.restaurantName);
  fd.append('outlet_type', state.outletType);
  fd.append('description', '');
  fd.append('cuisine_types', JSON.stringify(state.cuisines));
  fd.append('service_types', JSON.stringify(state.services));
  fd.append('address_line1', state.streetAddress);
  fd.append('address_line2', '');
  fd.append('locality', state.locality);
  fd.append('city', state.city);
  fd.append('state', state.state);
  fd.append('pincode', state.pincode);
  fd.append('operating_hours', JSON.stringify(hours));
  fd.append('business_type', 'sole_proprietorship');

  if (state.services.includes('dine_in')) {
    fd.append('seating_capacity', '20');
    fd.append('seating_type', 'indoor');
  }
  if (state.services.includes('delivery')) {
    fd.append('delivery_radius_km', '5');
    fd.append('delivery_type', 'own');
  }

  fd.append('fssai_number', state.fssaiNumber);
  fd.append('fssai_expiry', defaultFssaiExpiry());
  if (state.files.fssai) fd.append('fssai_document', state.files.fssai);

  fd.append('pan_number', state.panNumber.toUpperCase());
  fd.append('owner_name_on_pan', state.accountHolderName);
  if (state.files.pan) fd.append('pan_document', state.files.pan);

  fd.append('bank_account_number', state.accountNumber);
  fd.append('ifsc_code', state.ifscCode.toUpperCase());
  fd.append('account_holder_name', state.accountHolderName);
  fd.append('account_type', state.accountType);
  if (state.bankName) fd.append('bank_name', state.bankName);
  if (state.files.cheque) fd.append('cancelled_cheque', state.files.cheque);

  return api.post<{ restaurant_id: number; approval_status: string }>('/api/owner/register/', fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
};
