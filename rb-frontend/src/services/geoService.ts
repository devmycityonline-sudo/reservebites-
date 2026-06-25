import api from '@/lib/axios';

export const geoApi = {
  cities: (params: { states?: string[]; q?: string }) => {
    const search = new URLSearchParams();
    params.states?.forEach((state) => search.append('state', state));
    if (params.q) search.set('q', params.q);
    const query = search.toString();
    return api.get<string[]>(`/api/admin/geo/cities/${query ? `?${query}` : ''}`);
  },
  areas: (params: { states?: string[]; cities?: string[]; q?: string }) => {
    const search = new URLSearchParams();
    params.states?.forEach((state) => search.append('state', state));
    params.cities?.forEach((city) => search.append('city', city));
    if (params.q) search.set('q', params.q);
    const query = search.toString();
    return api.get<string[]>(`/api/admin/geo/areas/${query ? `?${query}` : ''}`);
  },
};
