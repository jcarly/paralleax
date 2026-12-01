import type { UserRole } from '@paralleax/shared';
import type { AuthUser, ManagedUser, RegistrationResult } from './api.types.js';
import { request, loadResponseSchema } from './apiTransport';

export const authApi = {
  me: () => request<AuthUser>('/auth/me', undefined, loadResponseSchema('authUserSchema')),
  register: (email: string, password: string, displayName: string) =>
    request<RegistrationResult>(
      '/auth/register',
      {
        method: 'POST',
        body: JSON.stringify({ email, password, displayName }),
      },
      loadResponseSchema('registrationResultSchema'),
    ),
  login: (email: string, password: string) =>
    request<AuthUser>(
      '/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      },
      loadResponseSchema('authUserSchema'),
    ),
  verifyEmail: (token: string) =>
    request<AuthUser>(
      '/auth/verify-email',
      {
        method: 'POST',
        body: JSON.stringify({ token }),
      },
      loadResponseSchema('authUserSchema'),
    ),
  resendVerification: (email: string) =>
    request<void>(
      '/auth/resend-verification',
      {
        method: 'POST',
        body: JSON.stringify({ email }),
      },
      loadResponseSchema('emptyResponseSchema'),
    ),
  requestPasswordReset: (email: string) =>
    request<void>(
      '/auth/password-reset',
      {
        method: 'POST',
        body: JSON.stringify({ email }),
      },
      loadResponseSchema('emptyResponseSchema'),
    ),
  resetPassword: (token: string, password: string) =>
    request<AuthUser>(
      '/auth/password-reset/confirm',
      {
        method: 'POST',
        body: JSON.stringify({ token, password }),
      },
      loadResponseSchema('authUserSchema'),
    ),
  logout: () =>
    request<void>('/auth/logout', { method: 'POST' }, loadResponseSchema('emptyResponseSchema')),
  updateCurrentUser: (displayName: string) =>
    request<AuthUser>(
      '/auth/me',
      {
        method: 'PATCH',
        body: JSON.stringify({ displayName }),
      },
      loadResponseSchema('authUserSchema'),
    ),
  changePassword: (currentPassword: string, password: string) =>
    request<AuthUser>(
      '/auth/me/password',
      {
        method: 'PATCH',
        body: JSON.stringify({ currentPassword, password }),
      },
      loadResponseSchema('authUserSchema'),
    ),
  revokeOtherSessions: () =>
    request<void>(
      '/auth/sessions/revoke-others',
      { method: 'POST' },
      loadResponseSchema('emptyResponseSchema'),
    ),
  listUsers: () =>
    request<ManagedUser[]>('/admin/users', undefined, loadResponseSchema('managedUserArraySchema')),
  updateUserRole: (id: string, role: UserRole) =>
    request<ManagedUser>(
      `/admin/users/${id}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      },
      loadResponseSchema('managedUserSchema'),
    ),
};
