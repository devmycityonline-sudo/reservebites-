import api from '@/lib/axios';

export interface PlatformBannerPublic {
  id: number;
  title: string;
  image: string | null;
  link_url: string;
  position: number;
}

export interface PlatformOfferPublic {
  id: number;
  title: string;
  description: string;
  discount_percent: string;
  min_order: string;
  valid_until: string | null;
  applicable_to: string;
}

export const platformApi = {
  banners: () => api.get<{ results: PlatformBannerPublic[] }>('/api/platform/banners/'),
  offers: () => api.get<{ results: PlatformOfferPublic[] }>('/api/platform/offers/'),
};
