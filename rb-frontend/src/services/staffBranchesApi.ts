import api from '@/lib/axios';

export type StaffBranch = {
  id: number;
  name: string;
  branch_code: string;
  city: string;
  is_primary: boolean;
  is_active: boolean;
};

type BranchesResponse = {
  success: boolean;
  data: StaffBranch[];
};

export const listStaffBranches = async (): Promise<StaffBranch[]> => {
  const { data } = await api.get<BranchesResponse>('/api/staff/branches/');
  if (!data.success) {
    throw new Error('Failed to load branches');
  }
  return data.data;
};
