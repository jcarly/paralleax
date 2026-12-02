import type { AccountAction } from '../pages/AccountActionPage';

export function accountActionForPath(pathname: string): AccountAction | undefined {
  if (pathname === '/verify-email') {
    return 'verify-email';
  }
  if (pathname === '/reset-password') {
    return 'reset-password';
  }
  if (pathname === '/forgot-password') {
    return 'request-password-reset';
  }
  return undefined;
}
