export type AuthBranch = {
  id: number;
  name: string;
  branch_code: string;
};

export type AuthRestaurant = {
  id: number;
  name: string;
  slug: string;
};

export type AuthUser = {
  id: number;
  username: string;
  email: string;
  full_name: string;
  phone: string;
  role: string;
  panel: string | null;
  auth_provider: string;
  restaurant?: AuthRestaurant | null;
  branch?: AuthBranch | null;
  branches?: AuthBranch[];
  redirect_to: string;
  permissions?: string[];
  is_super_admin?: boolean;
};

export type LoginResponse = {
  access: string;
  refresh: string;
  user: AuthUser;
  is_new_user?: boolean;
};
