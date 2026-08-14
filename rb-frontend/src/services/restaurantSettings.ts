import axios from '@/lib/axios';

export interface OperatingHoursSlot {
  open: string;
  close: string;
  closes_next_day?: boolean;
}

export interface OperatingHoursDay {
  open?: string;
  close?: string;
  is_open: boolean;
  is_24_hours?: boolean;
  slots?: OperatingHoursSlot[];
}

export interface OperatingHours {
  [day: string]: OperatingHoursDay;
}

export interface ServiceModes {
  delivery: boolean;
  dine_in: boolean;
  takeaway: boolean;
  drive_through: boolean;
}

export interface PayoutDetails {
  bank_account_number_masked: string;
  bank_account_number: string;
  ifsc_code: string;
  account_holder_name: string;
  pan_number: string;
  bank_name: string;
}

export interface NotificationPreferences {
  new_order_push: boolean;
  kitchen_delay_alerts: boolean;
  reservation_reminders: boolean;
  daily_summary_email: boolean;
}

export interface RestaurantSettings {
  id: number;
  name: string;
  cuisine_type: string;
  address: string;
  image: string;
  operating_hours: OperatingHours;
  service_modes: ServiceModes;
  is_temporarily_closed: boolean;
  temporarily_closed_until: string | null;
  max_party_size: number;
  advance_booking_days: number;
  max_seats_per_table: number;
  /** Active tables whose capacity exceeds the current max_seats_per_table (not auto-truncated). */
  tables_over_max_seats_count: number;
  delivery_radius_km: number | null;
  restaurant_radius_m: number | null;
  minimum_order_amount: string | number;
  payout_details: PayoutDetails;
  notification_preferences: NotificationPreferences;
}

type SettingsResponse = {
  success: boolean;
  data: RestaurantSettings;
  message: string;
};

export const getRestaurantSettings = (restaurantId: number) =>
  axios.get<SettingsResponse>(`/api/restaurants/my/${restaurantId}/settings/`);

export const updateRestaurantSettings = (restaurantId: number, payload: Partial<RestaurantSettings>) =>
  axios.patch<SettingsResponse>(`/api/restaurants/my/${restaurantId}/settings/`, payload);

export const uploadRestaurantSettingsImage = (restaurantId: number, file: File) => {
  const formData = new FormData();
  formData.append('image', file);
  return axios
    .post<SettingsResponse>(`/api/restaurants/my/${restaurantId}/settings/upload-image/`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    .then((res) => {
      if (!res.data.success) throw new Error('Failed to upload image');
      return res.data.data as unknown as { url: string };
    });
};
