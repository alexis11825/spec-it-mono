export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  roleId: string;
  isActive: boolean;
  emailNotifications?: boolean;
  rememberSession?: boolean;
  themePreference?: string;
  createdAt: string;
  lastLogin?: string | null;
}

export interface UserApiResponse {
  data: User[];
  meta: {
    total: number;
    totalPages: number;
    currentPage: number;
    perPage: number;
  };
}

export interface CreateUserRequest {
  email: string;
  firstName: string;
  lastName: string;
  roleId: string;
  password: string;
  isActive?: boolean;
}

export interface UpdateUserRequest {
  firstName?: string;
  lastName?: string;
  roleId?: string;
  isActive?: boolean;
  emailNotifications?: boolean;
  rememberSession?: boolean;
}