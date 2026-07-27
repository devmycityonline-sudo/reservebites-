import type { AuthShowcaseSlide } from '@/components/auth/AuthSplitLayout';
import { RESTAURANT_IMAGES } from '@/constants/restaurantImages';

export const restaurantLoginSlides: AuthShowcaseSlide[] = [
  {
    image: RESTAURANT_IMAGES.diningPacked,
    title: 'Run every branch from one panel',
    subtitle: 'Orders, menu, tables, and billing — built for busy restaurant teams.',
  },
  {
    image: RESTAURANT_IMAGES.waiterServing,
    title: 'Serve faster on the floor',
    subtitle: 'Live orders and kitchen displays keep your staff in sync during peak hours.',
  },
  {
    image: RESTAURANT_IMAGES.fineDiningPlate,
    title: 'Grow with confidence',
    subtitle: 'Transparent plans, branch add-ons, and settlements you can trust.',
  },
];

export const adminLoginSlides: AuthShowcaseSlide[] = [
  {
    image: RESTAURANT_IMAGES.warmInterior,
    title: 'Operate the restaurant network',
    subtitle: 'Approvals, billing, and partner oversight across every dining room.',
  },
  {
    image: RESTAURANT_IMAGES.openKitchen,
    title: 'See kitchens go live',
    subtitle: 'Monitor restaurants, settlements, and SaaS health without noise.',
  },
  {
    image: RESTAURANT_IMAGES.barDining,
    title: 'Secure access, every time',
    subtitle: 'OTP-only admin sign-in keeps privileged accounts tightly controlled.',
  },
];

export const deliveryLoginSlides: AuthShowcaseSlide[] = [
  {
    image: RESTAURANT_IMAGES.grillPlatter,
    title: 'Food that customers crave',
    subtitle: 'Pick up from great kitchens and deliver meals people wait for.',
  },
  {
    image: RESTAURANT_IMAGES.pizza,
    title: 'Hot from the restaurant',
    subtitle: 'Clear assignments keep every order moving from kitchen to door.',
  },
  {
    image: RESTAURANT_IMAGES.tableSpread,
    title: 'Partner with top kitchens',
    subtitle: 'Join a network of restaurants counting on timely delivery.',
  },
];

export const customerAuthSlides: AuthShowcaseSlide[] = [
  {
    image: RESTAURANT_IMAGES.freshBowl,
    title: 'Discover places worth the trip',
    subtitle: 'Reserve tables, order ahead, and unlock offers at restaurants near you.',
  },
  {
    image: RESTAURANT_IMAGES.gourmetFlatlay,
    title: 'Book in seconds',
    subtitle: 'One profile for dine-in, takeaway, and delivery — no repeat forms.',
  },
  {
    image: RESTAURANT_IMAGES.chefPlating,
    title: 'Taste what the city is eating',
    subtitle: 'From weeknight favorites to weekend celebrations, start here.',
  },
];

export const ownerRegisterSlides: AuthShowcaseSlide[] = [
  {
    image: RESTAURANT_IMAGES.diningPacked,
    title: 'Fill more tables every night',
    subtitle: 'Get discovered by diners booking and ordering across your city.',
  },
  {
    image: RESTAURANT_IMAGES.kitchenPass,
    title: 'Run service from one dashboard',
    subtitle: 'Menu, live orders, staff, and settlements — ready in days, not months.',
  },
  {
    image: RESTAURANT_IMAGES.outdoorPatio,
    title: 'Grow every outlet together',
    subtitle: 'Multi-branch tools with clear payouts and dedicated partner support.',
  },
];
