import type { UserRole } from '@paralleax/shared';
import type { AuthUser, ManagedUser, RegistrationResult } from './api.types.js';
import * as apiResponseSchemas from './apiResponseSchemas.js';
import { request } from './apiTransport';

export const authApi = {
  me: () => request<AuthUser>('/auth/me', undefined, apiResponseSchemas.authUserSchema),
  register: (email: string, password: string, displayName: string) =>
    request<RegistrationResult>(
      '/auth/register',
      {
        method: 'POST',
        body: JSON.stringify({ email, password, displayName }),
      },
      apiResponseSchemas.registrationResultSchema,
    ),
  login: (email: string, password: string) =>
    request<AuthUser>(
      '/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      },
      apiResponseSchemas.authUserSchema,
    ),
  verifyEmail: (token: string) =>
    request<AuthUser>(
      '/auth/verify-email',
      {
        method: 'POST',
        body: JSON.stringify({ token }),
      },
      apiResponseSchemas.authUserSchema,
    ),
  resendVerification: (email: string) =>
    request<void>(
      '/auth/resend-verification',
      {
        method: 'POST',
        body: JSON.stringify({ email }),
      },
      apiResponseSchemas.emptyResponseSchema,
    ),
  requestPasswordReset: (email: string) =>
    request<void>(
      '/auth/password-reset',
      {
        method: 'POST',
        body: JSON.stringify({ email }),
      },
      apiResponseSchemas.emptyResponseSchema,
    ),
  resetPassword: (token: string, password: string) =>
    request<AuthUser>(
      '/auth/password-reset/confirm',
      {
        method: 'POST',
        body: JSON.stringify({ token, password }),
      },
      apiResponseSchemas.authUserSchema,
    ),
  logout: () =>
    request<void>('/auth/logout', { method: 'POST' }, apiResponseSchemas.emptyResponseSchema),
  updateCurrentUser: (displayName: string) =>
    request<AuthUser>(
      '/auth/me',
      {
        method: 'PATCH',
        body: JSON.stringify({ displayName }),
      },
      apiResponseSchemas.authUserSchema,
    ),
  changePassword: (currentPassword: string, password: string) =>
    request<AuthUser>(
      '/auth/me/password',
      {
        method: 'PATCH',
        body: JSON.stringify({ currentPassword, password }),
      },
      apiResponseSchemas.authUserSchema,
    ),
  revokeOtherSessions: () =>
    request<void>(
      '/auth/sessions/revoke-others',
      { method: 'POST' },
      apiResponseSchemas.emptyResponseSchema,
    ),
  listUsers: () =>
    request<ManagedUser[]>('/admin/users', undefined, apiResponseSchemas.managedUserArraySchema),
  updateUserRole: (id: string, role: UserRole) =>
    request<ManagedUser>(
      `/admin/users/${id}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      },
      apiResponseSchemas.managedUserSchema,
    ),
};
