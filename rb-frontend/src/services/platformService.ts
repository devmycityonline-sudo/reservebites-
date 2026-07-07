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

export type MarketingExperimentAssignment = {
  experiment: { id: number; name: string } | null;
  variant: {
    id: number;
    label: string;
    title: string;
    image: string | null;
    link_url: string;
  } | null;
};

export const platformApi = {
  banners: () => api.get<{ results: PlatformBannerPublic[] }>('/api/platform/banners/'),
  offers: () => api.get<{ results: PlatformOfferPublic[] }>('/api/platform/offers/'),
  bannerExperiment: (sessionId: string) =>
    api.get<MarketingExperimentAssignment>('/api/platform/banners/experiment/', {
      params: { session_id: sessionId },
      headers: { 'X-RB-Marketing-Session': sessionId },
    }),
  trackBannerEvent: (payload: {
    session_id: string;
    experiment_id: number;
    variant_id: number;
    event_type: 'impression' | 'click';
  }) => api.post<{ success: boolean }>('/api/platform/banners/events/', payload),
};
