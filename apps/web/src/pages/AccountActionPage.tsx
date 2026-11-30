import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, type AuthUser } from '../api';
import { apiErrorMessage } from '../apiErrorMessages';
import { AccountActionPageView } from './AccountActionPageView';
import { useTranslation } from 'react-i18next';
import type { AccountAction } from './AccountActionPage.types';
export type { AccountAction } from './AccountActionPage.types';
import './ProductPages.css';

type AccountActionPageProps = {
  action: AccountAction;
  onAuthenticated: (user: AuthUser) => void | Promise<void>;
  onBackToSignIn: () => void | Promise<void>;
};

export function AccountActionPage(props: AccountActionPageProps) {
  return <AccountActionPageView {...useAccountActionPage(props)} />;
}

function useAccountActionPage({ action, onAuthenticated, onBackToSignIn }: AccountActionPageProps) {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [pending, setPending] = useState(false);
  const [complete, setComplete] = useState(false);
  const [error, setError] = useState('');
  const token = searchParams.get('token') ?? '';
  const passwordsMatch = password === confirmation;
  const canSubmitInput = { token, email, password, passwordsMatch, pending };
  const canSubmit = isSubmittable(action, canSubmitInput);

  const backToSignIn = () => runBackToSignIn(onBackToSignIn, setError, t);
  const submit = (event: FormEvent) =>
    submitAccountAction({
      event,
      action,
      token,
      email,
      password,
      canSubmit,
      onAuthenticated,
      setPending,
      setComplete,
      setError,
      t,
    });

  return {
    action,
    complete,
    pending,
    error,
    canSubmit,
    email,
    password,
    confirmation,
    passwordsMatch,
    onEmailChange: setEmail,
    onPasswordChange: setPassword,
    onConfirmationChange: setConfirmation,
    onSubmit: (event: FormEvent) => {
      void submit(event);
    },
    onBackToSignIn: () => {
      void backToSignIn();
    },
  };
}

function isSubmittable(
  action: AccountAction,
  {
    token,
    email,
    password,
    passwordsMatch,
    pending,
  }: {
    token: string;
    email: string;
    password: string;
    passwordsMatch: boolean;
    pending: boolean;
  },
) {
  if (pending) {
    return false;
  }
  if (action === 'request-password-reset') {
    return email.includes('@');
  }
  if (action === 'reset-password') {
    return token.length >= 32 && password.length >= 8 && passwordsMatch;
  }
  return token.length >= 32;
}

async function runBackToSignIn(
  onBackToSignIn: () => void | Promise<void>,
  setError: (message: string) => void,
  t: ReturnType<typeof useTranslation>['t'],
) {
  try {
    await onBackToSignIn();
  } catch (caught) {
    setError(apiErrorMessage(caught, t, t('auth.failed')));
  }
}

async function submitAccountAction({
  event,
  action,
  token,
  email,
  password,
  canSubmit,
  onAuthenticated,
  setPending,
  setComplete,
  setError,
  t,
}: {
  event: FormEvent;
  action: AccountAction;
  token: string;
  email: string;
  password: string;
  canSubmit: boolean;
  onAuthenticated: (user: AuthUser) => void | Promise<void>;
  setPending: (pending: boolean) => void;
  setComplete: (complete: boolean) => void;
  setError: (message: string) => void;
  t: ReturnType<typeof useTranslation>['t'];
}) {
  event.preventDefault();
  if (!canSubmit) {
    return;
  }
  try {
    setPending(true);
    setError('');
    if (action === 'verify-email') {
      await onAuthenticated(await api.verifyEmail(token));
    } else if (action === 'reset-password') {
      await onAuthenticated(await api.resetPassword(token, password));
    } else {
      await api.requestPasswordReset(email);
      setComplete(true);
    }
  } catch (caught) {
    setError(apiErrorMessage(caught, t, t('auth.failed')));
  } finally {
    setPending(false);
  }
}
