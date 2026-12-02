import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { AuthMode } from './AuthPage.types';
import { FieldHelpTooltip } from '../components/FieldHelpTooltip';

type AuthViewProps = {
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
  notice: string;
  onEmailChange: (value: string) => void;
  onDisplayNameChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onConfirmationChange: (value: string) => void;
  onTogglePassword: () => void;
  onSubmit: (event: FormEvent) => void;
  onSwitchMode: () => void;
  onResendVerification: () => void;
};

export function AuthPageView(props: AuthViewProps) {
  return (
    <main className="product-page auth-route">
      <section className="auth-panel">
        <div className="auth-card" aria-labelledby="auth-title">
          <AuthHeading mode={props.mode} verificationEmail={props.verificationEmail} />
          <AuthDescription mode={props.mode} verificationEmail={props.verificationEmail} />
          <AuthNotice notice={props.notice} />
          {props.verificationEmail ? <VerificationActions {...props} /> : <AuthForm {...props} />}
          <RecoveryLink mode={props.mode} verificationEmail={props.verificationEmail} />
          <ModeSwitch mode={props.mode} onSwitchMode={props.onSwitchMode} />
        </div>
      </section>
    </main>
  );
}

function AuthHeading({
  mode,
  verificationEmail,
}: Pick<AuthViewProps, 'mode' | 'verificationEmail'>) {
  const { t } = useTranslation();
  const title = verificationEmail
    ? t('auth.verification.title')
    : t(mode === 'register' ? 'auth.register.title' : 'auth.login.title');
  return <h1 id="auth-title">{title}</h1>;
}

function AuthDescription({
  mode,
  verificationEmail,
}: Pick<AuthViewProps, 'mode' | 'verificationEmail'>) {
  const { t } = useTranslation();
  if (!verificationEmail && mode !== 'register') {
    return null;
  }
  const text = verificationEmail
    ? t('auth.verification.description', { email: verificationEmail })
    : t('auth.register.description');
  return <p>{text}</p>;
}

function AuthNotice({ notice }: { notice: string }) {
  return notice ? (
    <p className="auth-notice" role="status">
      {notice}
    </p>
  ) : null;
}

function VerificationActions(props: AuthViewProps) {
  const { t } = useTranslation();
  return (
    <div className="auth-verification-actions">
      <button
        className="product-primary auth-submit"
        type="button"
        disabled={props.pending}
        onClick={props.onResendVerification}
      >
        {props.pending ? t('auth.pending') : t('auth.verification.resend')}
      </button>
      <button className="product-secondary" type="button" onClick={props.onSwitchMode}>
        {t('auth.verification.backToSignIn')}
      </button>
    </div>
  );
}

function AuthForm(props: AuthViewProps) {
  return (
    <form onSubmit={props.onSubmit}>
      {props.mode === 'register' ? <DisplayNameField {...props} /> : null}
      <EmailField {...props} />
      <PasswordField {...props} />
      {props.mode === 'register' ? <ConfirmationField {...props} /> : null}
      <AuthError message={props.error} />
      <AuthSubmitButton {...props} />
    </form>
  );
}

function DisplayNameField(props: AuthViewProps) {
  const { t } = useTranslation();
  return (
    <div className="form-field form-field--standard">
      <div className="field-label-with-help">
        <label htmlFor="auth-display-name">{t('auth.displayName')}</label>
        <FieldHelpTooltip label={t('auth.displayName')} help={t('auth.displayNameHelp')} />
      </div>
      <input
        className="form-control form-control--standard"
        id="auth-display-name"
        aria-label={t('auth.displayName')}
        autoComplete="nickname"
        placeholder={t('auth.displayNamePlaceholder')}
        value={props.displayName}
        onChange={(event) => {
          props.onDisplayNameChange(event.target.value);
        }}
        minLength={2}
        maxLength={50}
        required
      />
    </div>
  );
}

function EmailField(props: AuthViewProps) {
  const { t } = useTranslation();
  return (
    <label className="form-field form-field--standard">
      <span>{t('auth.email')}</span>
      <input
        className="form-control form-control--standard"
        autoComplete="email"
        type="email"
        placeholder={t('auth.emailPlaceholder')}
        value={props.email}
        onChange={(event) => {
          props.onEmailChange(event.target.value);
        }}
        required
      />
    </label>
  );
}

function PasswordField(props: AuthViewProps) {
  const { t } = useTranslation();
  const key = props.showPassword ? 'auth.hidePassword' : 'auth.showPassword';
  return (
    <label className="form-field form-field--standard">
      <span>{t('auth.password')}</span>
      <span className="form-control-group password-field">
        <input
          className="form-control form-control--standard"
          aria-label={t('auth.password')}
          autoComplete={props.mode === 'register' ? 'new-password' : 'current-password'}
          type={props.showPassword ? 'text' : 'password'}
          placeholder={props.mode === 'register' ? t('auth.newPasswordPlaceholder') : undefined}
          value={props.password}
          onChange={(event) => {
            props.onPasswordChange(event.target.value);
          }}
          minLength={8}
          required
        />
        <button type="button" onClick={props.onTogglePassword}>
          {t(key)}
        </button>
      </span>
    </label>
  );
}

function ConfirmationField(props: AuthViewProps) {
  const { t } = useTranslation();
  return (
    <div className="form-field form-field--standard">
      <label htmlFor="auth-confirm-password">{t('auth.confirmPassword')}</label>
      <input
        className="form-control form-control--standard"
        id="auth-confirm-password"
        autoComplete="new-password"
        type={props.showPassword ? 'text' : 'password'}
        value={props.confirmation}
        onChange={(event) => {
          props.onConfirmationChange(event.target.value);
        }}
        required
      />
      {props.confirmation && !props.passwordsMatch ? (
        <small className="field-error">{t('auth.passwordsDoNotMatch')}</small>
      ) : null}
    </div>
  );
}

function AuthError({ message }: { message: string }) {
  return message ? (
    <p className="form-error" role="alert">
      {message}
    </p>
  ) : null;
}

function AuthSubmitButton(props: AuthViewProps) {
  const { t } = useTranslation();
  const submitLabel = props.mode === 'register' ? 'auth.register.submit' : 'auth.login.submit';
  return (
    <button className="product-primary auth-submit" type="submit" disabled={!props.canSubmit}>
      {props.pending ? t('auth.pending') : t(submitLabel)}
      {!props.pending ? <span aria-hidden="true">→</span> : null}
    </button>
  );
}

function RecoveryLink({
  mode,
  verificationEmail,
}: Pick<AuthViewProps, 'mode' | 'verificationEmail'>) {
  const { t } = useTranslation();
  return !verificationEmail && mode !== 'register' ? (
    <a className="auth-recovery-link" href="/forgot-password">
      {t('auth.login.forgotPassword')}
    </a>
  ) : null;
}

function ModeSwitch({ mode, onSwitchMode }: Pick<AuthViewProps, 'mode' | 'onSwitchMode'>) {
  const { t } = useTranslation();
  const register = mode === 'register';
  return (
    <div className="auth-switch">
      <span>{t(register ? 'auth.register.switchPrompt' : 'auth.login.switchPrompt')}</span>
      <button type="button" onClick={onSwitchMode}>
        {t(register ? 'auth.register.switchAction' : 'auth.login.switchAction')}
      </button>
    </div>
  );
}
