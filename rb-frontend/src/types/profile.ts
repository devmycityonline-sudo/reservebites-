import type { AuthUser } from '@/types/auth';

export type LoyaltyInfo = {
  points: number;
  lifetime_points_earned?: number;
  tier: string;
  tier_label: string;
  tier_perks?: string[];
};

export type AddressLabel = 'home' | 'work' | 'other';

export type CustomerAddress = {
  id: number;
  label: AddressLabel;
  nickname: string;
  house_no: string;
  floor: string;
  building: string;
  landmark: string;
  area: string;
  city: string;
  state: string;
  pincode: string;
  latitude: number | string | null;
  longitude: number | string | null;
  is_default: boolean;
  full_address: string;
  created_at: string;
  updated_at: string;
};

export type ProfileResponse = {
  user: AuthUser;
  loyalty: LoyaltyInfo;
  addresses: CustomerAddress[];
  preferred_city: string;
  cuisine_preferences: string[];
  date_of_birth: string | null;
  profile_photo_url?: string | null;
};

export type ProfileUpdatePayload = {
  full_name?: string;
  phone?: string;
  preferred_city?: string;
  cuisine_preferences?: string[];
  date_of_birth?: string | null;
};

export type AddressPayload = {
  label: AddressLabel;
  nickname?: string;
  house_no: string;
  floor?: string;
  building: string;
  landmark?: string;
  area: string;
  city: string;
  state: string;
  pincode: string;
  latitude?: number | null;
  longitude?: number | null;
  is_default?: boolean;
};

export type CustomerVehicle = {
  id: number;
  vehicle_type: string;
  vehicle_number: string;
  color: string;
  nickname: string;
  is_default: boolean;
  created_at: string;
  updated_at: string;
};

export type VehiclePayload = {
  vehicle_type: string;
  vehicle_number: string;
  color?: string;
  nickname?: string;
  is_default?: boolean;
};
