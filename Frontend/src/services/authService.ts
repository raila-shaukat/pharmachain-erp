import { api } from './api';
import { normalizeRecord } from '../utils/formatters';
import type { AuthUser, LoginResponse, UserRole } from '../types/api';

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  branch_id: number | null;
}

export const authService = {
  async login(payload: LoginPayload): Promise<LoginResponse> {
    const { data } = await api.post<LoginResponse>('/api/auth/login', payload);
    const normalizedUser = normalizeRecord<AuthUser>(data.user);
    return {
      ...data,
      user: normalizedUser,
    };
  },

  async registerUser(payload: RegisterPayload): Promise<{ success: boolean; id: number }> {
    const { data } = await api.post<{ success: boolean; id: number }>(
      '/api/auth/register',
      payload
    );
    return data;
  },

  async changePassword(current_password: string, new_password: string): Promise<{ success: boolean; message: string }> {
    const { data } = await api.post('/api/auth/change-password', { current_password, new_password });
    return data;
  },

  async checkDatabaseHealth(): Promise<{ ok: boolean; message: string }> {
    const { data } = await api.get<{ success?: boolean; message?: string }>('/api/test-db');
    return {
      ok: Boolean(data?.success ?? true),
      message: data?.message || 'Database connected',
    };
  },
};
