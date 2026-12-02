import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { isValidUserDisplayName, normalizeUserDisplayName } from '@paralleax/shared';
import { api, type AuthUser } from '../api';
import { apiErrorMessage } from '../apiErrorMessages';
import type { AuthMode } from './AuthPage.types';
export type { AuthMode } from './AuthPage.types';
import { AuthPageView } from './AuthPageView';
import './ProductPages.css';

type AuthPageProps = {
  onAuthenticated: (user: AuthUser) => void | Promise<void>;
  notice?: string;
  initialMode?: AuthMode;
  onModeChange?: (mode: AuthMode) => void | Promise<void>;
};

type AuthPageModel = {
  mode: AuthMode;
  email: string;
  displayName: string;
  password: string;
  confirmation: string;
  showPassword: boolean;
  pending: boolean;
  error: string;
  verificationEmail: string;
  passwordsMatch: boolean;
  canSubmit: boolean;
  onEmailChange: (value: string) => void;
  onDisplayNameChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onConfirmationChange: (value: string) => void;
  onTogglePassword: () => void;
  onSubmit: (event: FormEvent) => void;
  onSwitchMode: () => void;
  onResendVerification: () => void;
};

export function AuthPage(props: AuthPageProps) {
  return <AuthPageView {...useAuthPageModel(props)} notice={props.notice ?? ''} />;
}

function useAuthPageModel({
  onAuthenticated,
  initialMode = 'login',
  onModeChange,
}: AuthPageProps): AuthPageModel {
  const { t } = useTranslation();
  const state = useAuthPageState(initialMode);
  const derived = deriveAuthState({ initialMode, onModeChange, ...state });
  const actions = useAuthPageActions({
    onAuthenticated,
    onModeChange,
    state,
    derived,
    t,
  });

  return {
    mode: derived.mode,
    email: state.email,
    displayName: state.displayName,
    password: state.password,
    confirmation: state.confirmation,
    showPassword: state.showPassword,
    pending: state.pending,
    error: state.error,
    verificationEmail: state.verificationEmail,
    passwordsMatch: derived.passwordsMatch,
    canSubmit: derived.canSubmit,
    onEmailChange: state.setEmail,
    onDisplayNameChange: state.setDisplayName,
    onPasswordChange: state.setPassword,
    onConfirmationChange: state.setConfirmation,
    onTogglePassword: state.togglePassword,
    ...actions,
  };
}

function useAuthPageState(initialMode: AuthMode) {
  const [localMode, setLocalMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [verificationEmail, setVerificationEmail] = useState('');
  return {
    localMode,
    setLocalMode,
    email,
    setEmail,
    displayName,
    setDisplayName,
    password,
    setPassword,
    confirmation,
    setConfirmation,
    showPassword,
    pending,
    setPending,
    error,
    setError,
    verificationEmail,
    setVerificationEmail,
    togglePassword: () => {
      setShowPassword((current) => !current);
    },
  };
}

function deriveAuthState({
  initialMode,
  onModeChange,
  localMode,
  email,
  displayName,
  password,
  confirmation,
  pending,
}: ReturnType<typeof useAuthPageState> & {
  initialMode: AuthMode;
  onModeChange: AuthPageProps['onModeChange'];
}) {
  const mode = onModeChange ? initialMode : localMode;
  const passwordsMatch = mode !== 'register' || password === confirmation;
  const normalizedDisplayName = normalizeUserDisplayName(displayName);
  const canSubmit = isAuthFormSubmittable({
    mode,
    email,
    displayName: normalizedDisplayName,
    password,
    passwordsMatch,
    pending,
  });
  return { mode, passwordsMatch, normalizedDisplayName, canSubmit };
}

function useAuthPageActions({
  onAuthenticated,
  onModeChange,
  state,
  derived,
  t,
}: {
  onAuthenticated: AuthPageProps['onAuthenticated'];
  onModeChange: AuthPageProps['onModeChange'];
  state: ReturnType<typeof useAuthPageState>;
  derived: ReturnType<typeof deriveAuthState>;
  t: ReturnType<typeof useTranslation>['t'];
}) {
  const onSwitchMode = () => {
    void switchAuthMode({
      mode: derived.mode,
      onModeChange,
      setLocalMode: state.setLocalMode,
      setConfirmation: state.setConfirmation,
      setError: state.setError,
      setVerificationEmail: state.setVerificationEmail,
      t,
    });
  };
  const onSubmit = (event: FormEvent) => {
    void submitAuthForm({
      event,
      canSubmit: derived.canSubmit,
      mode: derived.mode,
      email: state.email,
      password: state.password,
      displayName: derived.normalizedDisplayName,
      onAuthenticated,
      setPending: state.setPending,
      setError: state.setError,
      setVerificationEmail: state.setVerificationEmail,
      t,
    });
  };
  const onResendVerification = () => {
    void resendVerificationEmail({
      verificationEmail: state.verificationEmail,
      setPending: state.setPending,
      setError: state.setError,
      t,
    });
  };
  return { onSwitchMode, onSubmit, onResendVerification };
}

/*
  const [localMode, setLocalMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [verificationEmail, setVerificationEmail] = useState('');
  const mode = onModeChange ? initialMode : localMode;
  const passwordsMatch = mode !== 'register' || password === confirmation;
  const normalizedDisplayName = normalizeUserDisplayName(displayName);
  const canSubmit = isAuthFormSubmittable({
    mode,
    email,
    displayName: normalizedDisplayName,
    password,
    passwordsMatch,
    pending,
  });
  const switchMode = () =>
    switchAuthMode({
      mode,
      onModeChange,
      setLocalMode,
      setConfirmation,
      setError,
      setVerificationEmail,
      t,
    });
  const submit = (event: FormEvent) => {
    void submitAuthForm({
      event,
      canSubmit,
      mode,
      email,
      password,
      displayName: normalizedDisplayName,
      onAuthenticated,
      setPending,
      setError,
      setVerificationEmail,
      t,
    });
  };
  const resendVerification = () => {
    void resendVerificationEmail({ verificationEmail, setPending, setError, t });
  };

  return {
    mode,
    email,
    displayName,
    password,
    confirmation,
    showPassword,
    pending,
    error,
    verificationEmail,
    passwordsMatch,
    canSubmit,
    onEmailChange: setEmail,
    onDisplayNameChange: setDisplayName,
    onPasswordChange: setPassword,
    onConfirmationChange: setConfirmation,
    onTogglePassword: () => setShowPassword((current) => !current),
    onSubmit: submit,
    onSwitchMode: () => void switchMode(),
    onResendVerification: resendVerification,
  };
}
*/

function isAuthFormSubmittable({
  mode,
  email,
  displayName,
  password,
  passwordsMatch,
  pending,
}: {
  mode: AuthMode;
  email: string;
  displayName: string;
  password: string;
  passwordsMatch: boolean;
  pending: boolean;
}) {
  return (
    email.includes('@') &&
    password.length >= 8 &&
    passwordsMatch &&
    (mode !== 'register' || isValidUserDisplayName(displayName)) &&
    !pending
  );
}

async function submitAuthForm({
  event,
  canSubmit,
  mode,
  email,
  password,
  displayName,
  onAuthenticated,
  setPending,
  setError,
  setVerificationEmail,
  t,
}: {
  event: FormEvent;
  canSubmit: boolean;
  mode: AuthMode;
  email: string;
  password: string;
  displayName: string;
  onAuthenticated: AuthPageProps['onAuthenticated'];
  setPending: (pending: boolean) => void;
  setError: (error: string) => void;
  setVerificationEmail: (email: string) => void;
  t: ReturnType<typeof useTranslation>['t'];
}) {
  event.preventDefault();
  if (!canSubmit) {
    return;
  }
  try {
    setError('');
    setPending(true);
    if (mode === 'register') {
      const result = await api.register(email, password, displayName);
      if (result.verificationRequired) {
        setVerificationEmail(result.email);
      } else {
        await onAuthenticated(result.user);
      }
    } else {
      await onAuthenticated(await api.login(email, password));
    }
  } catch (caught) {
    setError(apiErrorMessage(caught, t, t('auth.failed')));
  } finally {
    setPending(false);
  }
}

async function switchAuthMode({
  mode,
  onModeChange,
  setLocalMode,
  setConfirmation,
  setError,
  setVerificationEmail,
  t,
}: {
  mode: AuthMode;
  onModeChange: AuthPageProps['onModeChange'];
  setLocalMode: (mode: AuthMode) => void;
  setConfirmation: (value: string) => void;
  setError: (value: string) => void;
  setVerificationEmail: (value: string) => void;
  t: ReturnType<typeof useTranslation>['t'];
}) {
  const nextMode = mode === 'register' ? 'login' : 'register';
  if (!onModeChange) {
    setLocalMode(nextMode);
  }
  setConfirmation('');
  setError('');
  setVerificationEmail('');
  try {
    await onModeChange?.(nextMode);
  } catch (caught) {
    setError(apiErrorMessage(caught, t, t('auth.failed')));
  }
}

async function resendVerificationEmail({
  verificationEmail,
  setPending,
  setError,
  t,
}: {
  verificationEmail: string;
  setPending: (pending: boolean) => void;
  setError: (error: string) => void;
  t: ReturnType<typeof useTranslation>['t'];
}) {
  try {
    setPending(true);
    setError('');
    await api.resendVerification(verificationEmail);
  } catch (caught) {
    setError(apiErrorMessage(caught, t, t('auth.failed')));
  } finally {
    setPending(false);
  }
}
