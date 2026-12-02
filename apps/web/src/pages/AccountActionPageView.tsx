import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import type { AccountAction } from './AccountActionPage.types';

type ViewProps = {
  action: AccountAction;
  complete: boolean;
  pending: boolean;
  error: string;
  canSubmit: boolean;
  email: string;
  password: string;
  confirmation: string;
  passwordsMatch: boolean;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onConfirmationChange: (value: string) => void;
  onSubmit: (event: FormEvent) => void;
  onBackToSignIn: () => void;
};

export function AccountActionPageView(props: ViewProps) {
  const key = actionKey(props.action);
  return (
    <main className="product-page auth-layout">
      <ActionShowcase actionKey={key} />
      <section className="auth-panel">
        <div className="auth-card">
          <LanguageSwitcher className="language-switcher-auth" />
          <ActionHeading actionKey={key} complete={props.complete} />
          <ActionError message={props.error} />
          <ActionContent {...props} actionKey={key} />
        </div>
      </section>
    </main>
  );
}

function actionKey(action: AccountAction) {
  if (action === 'verify-email') {
    return 'verify';
  }
  return action === 'reset-password' ? 'reset' : 'requestReset';
}

function ActionShowcase({ actionKey: key }: { actionKey: string }) {
  const { t } = useTranslation();
  return (
    <section className="auth-showcase">
      <div className="product-brand" aria-label="Paralleax">
        <span aria-hidden="true">P</span>
        <b>Paralleax</b>
      </div>
      <div className="auth-message">
        <span className="product-eyebrow">{t('auth.action.eyebrow')}</span>
        <h1>{t(`auth.action.${key}.showcaseTitle`)}</h1>
        <p>{t(`auth.action.${key}.showcaseDescription`)}</p>
      </div>
    </section>
  );
}

function ActionHeading({ actionKey: key, complete }: { actionKey: string; complete: boolean }) {
  const { t } = useTranslation();
  return (
    <>
      <span className="product-eyebrow">{t(`auth.action.${key}.eyebrow`)}</span>
      <h2>{t(`auth.action.${key}.title`)}</h2>
      <p>
        {complete ? t('auth.action.requestReset.complete') : t(`auth.action.${key}.description`)}
      </p>
    </>
  );
}

function ActionError({ message }: { message: string }) {
  return message ? (
    <p className="form-error" role="alert">
      {message}
    </p>
  ) : null;
}

function ActionContent(props: ViewProps & { actionKey: string }) {
  const { t } = useTranslation();
  if (props.complete) {
    return (
      <button className="product-primary auth-submit" type="button" onClick={props.onBackToSignIn}>
        {t('auth.action.backToSignIn')}
      </button>
    );
  }
  return (
    <form onSubmit={props.onSubmit}>
      <RequestResetEmail {...props} />
      <ResetPasswordFields {...props} />
      <div className="auth-verification-actions">
        <button className="product-primary auth-submit" type="submit" disabled={!props.canSubmit}>
          {props.pending ? t('auth.pending') : t(`auth.action.${props.actionKey}.submit`)}
        </button>
        <button className="product-secondary" type="button" onClick={props.onBackToSignIn}>
          {t('auth.action.backToSignIn')}
        </button>
      </div>
    </form>
  );
}

function RequestResetEmail(props: ViewProps) {
  const { t } = useTranslation();
  if (props.action !== 'request-password-reset') {
    return null;
  }
  return (
    <label className="form-field form-field--standard">
      <span>{t('auth.email')}</span>
      <input
        className="form-control form-control--standard"
        autoComplete="email"
        type="email"
        value={props.email}
        onChange={(event) => {
          props.onEmailChange(event.target.value);
        }}
        placeholder={t('auth.emailPlaceholder')}
        required
      />
    </label>
  );
}

function ResetPasswordFields(props: ViewProps) {
  if (props.action !== 'reset-password') {
    return null;
  }
  return (
    <>
      <PasswordField {...props} />
      <ConfirmationField {...props} />
    </>
  );
}

function PasswordField(props: ViewProps) {
  const { t } = useTranslation();
  return (
    <label className="form-field form-field--standard">
      <span>{t('auth.password')}</span>
      <input
        className="form-control form-control--standard"
        autoComplete="new-password"
        type="password"
        value={props.password}
        onChange={(event) => {
          props.onPasswordChange(event.target.value);
        }}
        placeholder={t('auth.newPasswordPlaceholder')}
        minLength={8}
        required
      />
    </label>
  );
}

function ConfirmationField(props: ViewProps) {
  const { t } = useTranslation();
  return (
    <label className="form-field form-field--standard">
      <span>{t('auth.confirmPassword')}</span>
      <input
        className="form-control form-control--standard"
        autoComplete="new-password"
        type="password"
        value={props.confirmation}
        onChange={(event) => {
          props.onConfirmationChange(event.target.value);
        }}
        placeholder={t('auth.confirmPasswordPlaceholder')}
        required
      />
      {props.confirmation && !props.passwordsMatch ? (
        <small className="field-error">{t('auth.passwordsDoNotMatch')}</small>
      ) : null}
    </label>
  );
}
