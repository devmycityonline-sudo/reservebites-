import { z } from 'zod';

import type { OperatingHours } from '@/types/restaurantRegister';
import { defaultOperatingHours, defaultSlotOperatingHours, normalizeSlotOperatingHours } from '@/types/restaurantRegister';

export type OutletType = 'pure_veg' | 'non_veg' | 'both' | '';
export type PriceRange = 'budget' | 'mid' | 'premium' | '';
export type BusinessType = 'sole_proprietorship' | 'partnership' | 'private_limited' | 'llp' | '';
export type AccountType = 'current' | 'savings' | '';

export type RegisterFiles = {
  fssaiDocument: File | null;
  aadharDocument: File | null;
  panDocument: File | null;
  gstDocument: File | null;
  cancelledCheque: File | null;
};

export type RegisterFormState = {
  email: string;
  otpVerified: boolean;
  fullName: string;
  phone: string;
  restaurantName: string;
  outletType: OutletType;
  cuisineTypes: string[];
  description: string;
  avgCostForTwo?: number;
  priceRange: PriceRange;
  addressLine1: string;
  addressLine2: string;
  locality: string;
  city: string;
  state: string;
  pincode: string;
  mapsLink: string;
  serviceTypes: string[];
  seatingCapacity?: number;
  seatingType: 'indoor' | 'outdoor' | 'both' | '';
  deliveryRadiusKm?: number;
  deliveryType: 'own' | 'platform' | '';
  operatingHours: OperatingHours;
  sameHoursEveryDay: boolean;
  fssaiNumber: string;
  fssaiExpiry: string;
  aadharNumber: string;
  panNumber: string;
  ownerNameOnPan: string;
  gstNumber: string;
  showGst: boolean;
  businessType: BusinessType;
  accountHolderName: string;
  accountNumber: string;
  confirmAccountNumber: string;
  ifscCode: string;
  bankName: string;
  accountType: AccountType;
  confirmAccurate: boolean;
  agreeTerms: boolean;
};

export const emptyRegisterForm = (): RegisterFormState => ({
  email: '',
  otpVerified: false,
  fullName: '',
  phone: '',
  restaurantName: '',
  outletType: '',
  cuisineTypes: [],
  description: '',
  priceRange: '',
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
  businessType: '',
  accountHolderName: '',
  accountNumber: '',
  confirmAccountNumber: '',
  ifscCode: '',
  bankName: '',
  accountType: '',
  confirmAccurate: false,
  agreeTerms: false,
});

const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

export const step1Schema = z.object({
  email: z.string().email(),
  otpVerified: z.literal(true, { errorMap: () => ({ message: 'Verify your email with OTP' }) }),
  fullName: z.string().min(2),
  phone: z.string().regex(/^\d{10}$/),
});

export const step2Schema = z.object({
  restaurantName: z.string().min(2),
  outletType: z.enum(['pure_veg', 'non_veg', 'both']),
  cuisineTypes: z.array(z.string()).min(1),
  description: z.string().max(500).optional(),
  avgCostForTwo: z.number().positive().optional(),
  priceRange: z.enum(['budget', 'mid', 'premium']),
});

export const step3Schema = z.object({
  addressLine1: z.string().min(3),
  locality: z.string().min(2),
  city: z.string().min(2),
  state: z.string().min(2),
  pincode: z.string().regex(/^\d{6}$/),
});

export const step4Schema = z
  .object({
    serviceTypes: z.array(z.string()).min(1),
    seatingCapacity: z.number().optional(),
    seatingType: z.string().optional(),
    deliveryRadiusKm: z.number().optional(),
    deliveryType: z.string().optional(),
    operatingHours: z.record(z.object({ is_open: z.boolean(), open: z.string(), close: z.string() })),
  })
  .superRefine((d, ctx) => {
    const open = Object.values(d.operatingHours).some((h) => h.is_open);
    if (!open) ctx.addIssue({ code: 'custom', message: 'At least one day must be open', path: ['operatingHours'] });
    if (d.serviceTypes.includes('dine_in') && !d.seatingCapacity) {
      ctx.addIssue({ code: 'custom', message: 'Required', path: ['seatingCapacity'] });
    }
    if (d.serviceTypes.includes('delivery') && !d.deliveryRadiusKm) {
      ctx.addIssue({ code: 'custom', message: 'Required', path: ['deliveryRadiusKm'] });
    }
  });

export const step5Schema = z.object({
  aadharNumber: z.string().regex(/^\d{12}$/, 'Aadhar must be 12 digits'),
  fssaiNumber: z.string().max(14).optional(),
  fssaiExpiry: z.string().optional(),
  panNumber: z.string().regex(panRegex, 'Invalid PAN format'),
  ownerNameOnPan: z.string().min(2),
  businessType: z.enum(['sole_proprietorship', 'partnership', 'private_limited', 'llp']),
});

export const step6Schema = z
  .object({
    accountHolderName: z.string().min(2),
    accountNumber: z.string().min(9),
    confirmAccountNumber: z.string().min(9),
    ifscCode: z.string().length(11),
    accountType: z.enum(['current', 'savings']),
  })
  .refine((d) => d.accountNumber === d.confirmAccountNumber, {
    message: 'Account numbers must match',
    path: ['confirmAccountNumber'],
  });

export const step7Schema = z.object({
  confirmAccurate: z.literal(true),
  agreeTerms: z.literal(true),
});
