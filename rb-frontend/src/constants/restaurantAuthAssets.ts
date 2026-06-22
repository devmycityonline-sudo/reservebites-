import {
  BarChart3,
  ChefHat,
  Rocket,
  Store,
  UtensilsCrossed,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

export const PARTNER_BENEFITS: {
  Icon: LucideIcon;
  gradient: string;
  title: string;
  description: string;
}[] = [
  {
    Icon: UtensilsCrossed,
    gradient: 'from-orange-500 to-amber-500',
    title: 'Reach more customers',
    description: 'Get discovered by thousands of food lovers ordering across your city every day.',
  },
  {
    Icon: BarChart3,
    gradient: 'from-blue-500 to-indigo-500',
    title: 'All-in-one dashboard',
    description: 'Manage live orders, menu, tables, reservations, and analytics from one place.',
  },
  {
    Icon: Rocket,
    gradient: 'from-emerald-500 to-teal-500',
    title: 'Go live in 48 hours',
    description: 'Simple onboarding with dedicated support to get your restaurant online fast.',
  },
  {
    Icon: Wallet,
    gradient: 'from-violet-500 to-purple-500',
    title: 'Transparent payouts',
    description: 'Clear settlement cycles, zero hidden fees, and weekly payouts to your bank.',
  },
];

export const PARTNER_STATS = [
  { value: '10,000+', label: 'Partner restaurants' },
  { value: '2M+', label: 'Orders / month' },
  { value: '48 hrs', label: 'Average go-live' },
  { value: '4.8★', label: 'Partner rating' },
] as const;

export const HOW_IT_WORKS = [
  { step: '01', title: 'Create your account', desc: 'Verify email with OTP and tell us about yourself.' },
  { step: '02', title: 'Add restaurant details', desc: 'Cuisine, pricing, services, and compliance docs.' },
  { step: '03', title: 'Get approved & go live', desc: "Our team reviews within 24–48 hours. Then you're live!" },
] as const;

export const TRUST_BADGES = ['FSSAI verified partners', 'Secure payouts', '24/7 partner support', 'Zero setup fee'] as const;

export const PARTNER_HERO_ICONS = [Store, ChefHat, UtensilsCrossed] as const;
