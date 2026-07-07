import api from '@/lib/axios';

export interface FoodCategory {
  id: number;
  name: string;
  image: string | null;
  is_disabled?: boolean;
}

export interface CatalogRestaurant {
  id: number;
  name: string;
  location: string;
  rating: number;
  image: string | null;
  categories: string[];
}

export const categoryApi = {
  list: () => api.get<FoodCategory[]>('/api/categories/'),

  create: (formData: FormData) =>
    api.post<FoodCategory>('/api/categories/', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  update: (id: number, formData: FormData) =>
    api.put<FoodCategory>(`/api/categories/${id}/`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  delete: (id: number) => api.delete(`/api/categories/${id}/`),
};

export const catalogRestaurantApi = {
  list: (params?: { category?: string }) =>
    api.get<CatalogRestaurant[]>('/api/restaurants/', { params }),

  listAll: () => api.get<CatalogRestaurant[]>('/api/restaurants/manage/'),

  create: (formData: FormData) =>
    api.post<CatalogRestaurant>('/api/restaurants/', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  update: (id: number, formData: FormData) =>
    api.put<CatalogRestaurant>(`/api/restaurants/${id}/`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  delete: (id: number) => api.delete(`/api/restaurants/${id}/`),
};

export interface FoodItem {
  id: number;
  name: string;
  price: string | number;
  image: string | null;
  restaurantId: number;
  restaurantName: string;
  category: string;
  source?: 'catalog' | 'menu';
  branchId?: number;
  restaurantSlug?: string;
  menuItemId?: number;
}

export const foodItemApi = {
  list: (params?: { category?: string }) =>
    api.get<FoodItem[]>('/api/food-items/', { params }),

  listAll: () => api.get<FoodItem[]>('/api/food-items/manage/'),

  create: (formData: FormData) =>
    api.post<FoodItem>('/api/food-items/', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  update: (id: number, formData: FormData) =>
    api.put<FoodItem>(`/api/food-items/${id}/`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  delete: (id: number) => api.delete(`/api/food-items/${id}/`),
};
