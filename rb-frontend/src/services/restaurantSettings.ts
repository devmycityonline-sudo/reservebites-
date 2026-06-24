import axios from '@/lib/axios';

export interface OperatingHoursDay {
  open: string;
  close: string;
  is_open: boolean;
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

export interface RestaurantSettings {
  id: number;
  name: string;
  cuisine_type: string;
  address: string;
  image: string;
  operating_hours: OperatingHours;
  service_modes: ServiceModes;
  max_party_size: number;
  advance_booking_days: number;
  delivery_radius_km: number | null;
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
