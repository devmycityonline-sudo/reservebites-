import api from '@/lib/axios';
import type { AuthUser } from '@/types/auth';

export type AdminLoginResponse = {
  access: string;
  refresh: string;
  user: AuthUser;
};

export const sendAdminOtp = (email: string) =>
  api.post<{ message: string }>('/api/auth/admin/send-otp/', {
    email: email.trim().toLowerCase(),
  });

export const loginAdminWithOtp = (email: string, otp: string) => {
  const otpString = String(otp).replace(/\D/g, '').slice(0, 6);
  return api.post<AdminLoginResponse>('/api/auth/login/admin/', {
    email: email.trim().toLowerCase(),
    otp: otpString,
  });
};
