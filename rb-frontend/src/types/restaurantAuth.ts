import type { OperatingHours } from '@/types/restaurantRegister';
import { defaultOperatingHours } from '@/types/restaurantRegister';

export type AuthMode = 'register' | 'login';

export type AccountStepData = {
  email: string;
  full_name: string;
  phone: string;
  otpVerified: boolean;
};

export type RestaurantInfoStepData = {
  name: string;
  cuisine_types: string[];
  description: string;
  avg_cost_for_two?: number;
  price_range: 'budget' | 'mid' | 'premium' | '';
};

export type ServicesStepData = {
  service_types: string[];
  seating_capacity?: number;
  seating_type: 'indoor' | 'outdoor' | 'both' | '';
  delivery_radius_km?: number;
  delivery_type: 'own' | 'platform' | '';
  address_line1: string;
  city: string;
  state: string;
  pincode: string;
  fssai_number: string;
  fssai_document: File | null;
  pan_number: string;
  pan_document: File | null;
};

export const emptyAccountStep = (): AccountStepData => ({
  email: '',
  full_name: '',
  phone: '',
  otpVerified: false,
});

export const emptyRestaurantInfo = (): RestaurantInfoStepData => ({
  name: '',
  cuisine_types: [],
  description: '',
  price_range: '',
});

export const emptyServicesStep = (): ServicesStepData => ({
  service_types: [],
  seating_type: '',
  delivery_type: '',
  address_line1: '',
  city: '',
  state: '',
  pincode: '',
  fssai_number: '',
  fssai_document: null,
  pan_number: '',
  pan_document: null,
});

export const buildRegistrationPayload = (
  account: AccountStepData,
  info: RestaurantInfoStepData,
  services: ServicesStepData,
) => {
  const operating_hours: OperatingHours = defaultOperatingHours();
  return {
    step1: {
      email: account.email,
      full_name: account.full_name,
      phone: account.phone,
      otpVerified: account.otpVerified,
    },
    step2: {
      name: info.name,
      cuisine_types: info.cuisine_types,
      description: info.description,
      avg_cost_for_two: info.avg_cost_for_two,
      price_range: info.price_range,
      service_types: services.service_types,
      seating_capacity: services.seating_capacity,
      seating_type: services.seating_type,
      delivery_radius_km: services.delivery_radius_km,
      delivery_type: services.delivery_type,
      operating_hours,
      fssai_number: services.fssai_number,
      fssai_document: services.fssai_document,
      gst_number: '',
      pan_number: services.pan_number,
      pan_document: services.pan_document,
      bank_account_number: '',
      ifsc_code: '',
      account_holder_name: '',
    },
    branches: [
      {
        name: `${info.name} — Main Branch`,
        address_line1: services.address_line1,
        address_line2: '',
        city: services.city,
        state: services.state,
        pincode: services.pincode,
        phone: account.phone,
        email: account.email,
        google_maps_link: '',
        same_as_restaurant_hours: true,
        operating_hours,
      },
    ],
  };
};
