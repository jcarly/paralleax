import { useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { isValidUserDisplayName, normalizeUserDisplayName } from '@paralleax/shared';
import { api, type AuthUser } from '../api';
import { apiErrorMessage } from '../apiErrorMessages';
import { FieldHelpTooltip } from './FieldHelpTooltip';
import { handleModalDialogKeyDown } from './modalDialogKeyboard';
import { ModalPortal } from './ModalPortal';

type Translate = ReturnType<typeof useTranslation>['t'];
type ProfileActions = ReturnType<typeof useAccountProfileActions>;
type SecurityActions = ReturnType<typeof useAccountSecurityActions>;
type AccountSecurityState = {
  currentPassword: string;
  newPassword: string;
  setCurrentPassword: (value: string) => void;
  setNewPassword: (value: string) => void;
  securityPending: boolean;
  setSecurityPending: (value: boolean) => void;
  setSecurityError: (value: string) => void;
  setSecurityNotice: (value: string) => void;
  onUpdated: (user: AuthUser) => void;
  t: Translate;
};

export function AccountDialog({
  user,
  onClose,
  onUpdated,
}: {
  user: AuthUser;
  onClose: () => void;
  onUpdated: (user: AuthUser) => void;
}) {
  const profile = useAccountProfileActions(user, onClose, onUpdated);
  const security = useAccountSecurityActions(onUpdated);
  return (
    <AccountDialogShell onClose={onClose}>
      <AccountProfileForm user={user} onClose={onClose} profile={profile} />
      <AccountSecuritySection security={security} />
    </AccountDialogShell>
  );
}

function useAccountProfileActions(
  user: AuthUser,
  onClose: () => void,
  onUpdated: (user: AuthUser) => void,
) {
  const { t } = useTranslation();
  const [displayName, setDisplayName] = useState(user.displayName);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const normalized = normalizeUserDisplayName(displayName);
  const valid = isValidUserDisplayName(normalized);
  const submit = (event: FormEvent) =>
    submitAccountProfile(event, {
      normalized,
      valid,
      pending,
      setPending,
      setError,
      onClose,
      onUpdated,
      t,
    });
  return { displayName, setDisplayName, pending, error, valid, submit };
}

function submitAccountProfile(
  event: FormEvent,
  {
    normalized,
    valid,
    pending,
    setPending,
    setError,
    onClose,
    onUpdated,
    t,
  }: {
    normalized: string;
    valid: boolean;
    pending: boolean;
    setPending: (value: boolean) => void;
    setError: (value: string) => void;
    onClose: () => void;
    onUpdated: (user: AuthUser) => void;
    t: Translate;
  },
) {
  event.preventDefault();
  if (!valid || pending) {
    return;
  }
  return saveAccountProfile({ normalized, setPending, setError, onClose, onUpdated, t });
}

async function saveAccountProfile({
  normalized,
  setPending,
  setError,
  onClose,
  onUpdated,
  t,
}: {
  normalized: string;
  setPending: (value: boolean) => void;
  setError: (value: string) => void;
  onClose: () => void;
  onUpdated: (user: AuthUser) => void;
  t: Translate;
}) {
  try {
    setPending(true);
    setError('');
    onUpdated(await api.updateCurrentUser(normalized));
    onClose();
  } catch (caught) {
    setError(apiErrorMessage(caught, t, t('account.updateFailed')));
  } finally {
    setPending(false);
  }
}

function useAccountSecurityActions(onUpdated: (user: AuthUser) => void) {
  const { t } = useTranslation();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [securityPending, setSecurityPending] = useState(false);
  const [securityError, setSecurityError] = useState('');
  const [securityNotice, setSecurityNotice] = useState('');
  const state = {
    currentPassword,
    newPassword,
    setCurrentPassword,
    setNewPassword,
    securityPending,
    setSecurityPending,
    setSecurityError,
    setSecurityNotice,
    onUpdated,
    t,
  };
  return {
    ...state,
    securityError,
    securityNotice,
    changePassword: (event: FormEvent) => changeAccountPassword(event, state),
    revokeOtherSessions: () => revokeAccountSessions(state),
  };
}

async function changeAccountPassword(event: FormEvent, state: AccountSecurityState) {
  event.preventDefault();
  if (state.currentPassword.length < 1 || state.newPassword.length < 8 || state.securityPending) {
    return;
  }
  await saveAccountPassword(state);
}

async function saveAccountPassword(state: AccountSecurityState) {
  try {
    state.setSecurityPending(true);
    state.setSecurityError('');
    state.setSecurityNotice('');
    state.onUpdated(await api.changePassword(state.currentPassword, state.newPassword));
    state.setCurrentPassword('');
    state.setNewPassword('');
    state.setSecurityNotice(state.t('account.passwordChanged'));
  } catch (caught) {
    state.setSecurityError(
      apiErrorMessage(caught, state.t, state.t('account.securityUpdateFailed')),
    );
  } finally {
    state.setSecurityPending(false);
  }
}

async function revokeAccountSessions(state: AccountSecurityState) {
  if (state.securityPending) {
    return;
  }
  try {
    state.setSecurityPending(true);
    state.setSecurityError('');
    state.setSecurityNotice('');
    await api.revokeOtherSessions();
    state.setSecurityNotice(state.t('account.otherSessionsRevoked'));
  } catch (caught) {
    state.setSecurityError(
      apiErrorMessage(caught, state.t, state.t('account.securityUpdateFailed')),
    );
  } finally {
    state.setSecurityPending(false);
  }
}

function AccountDialogShell({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <ModalPortal
      onDialogKeyDown={(event) => {
        handleModalDialogKeyDown(event, onClose);
      }}
    >
      <div className="modal-backdrop product-page" role="presentation">
        <section
          className="new-story-dialog account-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="account-dialog-title"
        >
          <div className="dialog-icon" aria-hidden="true">
            â—‡
          </div>
          <span className="product-eyebrow">{t('account.eyebrow')}</span>
          <h2 id="account-dialog-title">{t('account.title')}</h2>
          <p>{t('account.description')}</p>
          {children}
        </section>
      </div>
    </ModalPortal>
  );
}

function AccountProfileForm({
  user,
  onClose,
  profile,
}: {
  user: AuthUser;
  onClose: () => void;
  profile: ProfileActions;
}) {
  const { t } = useTranslation();
  return (
    <form onSubmit={(event) => void profile.submit(event)}>
      <AccountDisplayNameField profile={profile} />
      <div className="account-email">
        <span>{t('account.email')}</span>
        <b>{user.email}</b>
      </div>
      {profile.error ? (
        <p className="form-error" role="alert">
          {profile.error}
        </p>
      ) : null}
      <div className="dialog-actions">
        <button
          className="product-secondary"
          type="button"
          onClick={onClose}
          disabled={profile.pending}
        >
          {t('account.cancel')}
        </button>
        <button
          className="product-primary"
          type="submit"
          disabled={!profile.valid || profile.pending}
        >
          {profile.pending ? t('account.saving') : t('account.save')}
        </button>
      </div>
    </form>
  );
}

function AccountDisplayNameField({ profile }: { profile: ProfileActions }) {
  const { t } = useTranslation();
  return (
    <div className="form-field form-field--standard">
      <div className="field-label-with-help">
        <label htmlFor="account-display-name">{t('account.displayName')}</label>
        <FieldHelpTooltip label={t('account.displayName')} help={t('account.displayNameHelp')} />
      </div>
      <input
        className="form-control form-control--standard"
        id="account-display-name"
        data-modal-autofocus
        aria-label={t('account.displayName')}
        autoComplete="nickname"
        value={profile.displayName}
        onChange={(event) => {
          profile.setDisplayName(event.target.value);
        }}
        minLength={2}
        maxLength={50}
        required
      />
    </div>
  );
}

function AccountSecuritySection({ security }: { security: SecurityActions }) {
  const { t } = useTranslation();
  return (
    <section className="account-security" aria-labelledby="account-security-title">
      <h3 id="account-security-title">{t('account.securityTitle')}</h3>
      <p>{t('account.securityDescription')}</p>
      <AccountPasswordForm security={security} />
      <AccountSecurityStatus error={security.securityError} notice={security.securityNotice} />
    </section>
  );
}

function AccountPasswordForm({ security }: { security: SecurityActions }) {
  const { t } = useTranslation();
  const canSubmit = security.currentPassword.length > 0 && security.newPassword.length >= 8;
  return (
    <form onSubmit={(event) => void security.changePassword(event)}>
      <PasswordField
        label={t('account.currentPassword')}
        value={security.currentPassword}
        onChange={security.setCurrentPassword}
        autoComplete="current-password"
      />
      <PasswordField
        label={t('account.newPassword')}
        value={security.newPassword}
        onChange={security.setNewPassword}
        autoComplete="new-password"
        minLength={8}
      />
      <AccountSecurityActions security={security} canSubmit={canSubmit} />
    </form>
  );
}

function PasswordField({
  label,
  value,
  onChange,
  autoComplete,
  minLength,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: 'current-password' | 'new-password';
  minLength?: number;
}) {
  return (
    <label className="form-field form-field--standard">
      <span>{label}</span>
      <input
        className="form-control form-control--standard"
        autoComplete={autoComplete}
        type="password"
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        minLength={minLength}
        required
      />
    </label>
  );
}

function AccountSecurityActions({
  security,
  canSubmit,
}: {
  security: SecurityActions;
  canSubmit: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className="account-security-actions">
      <button
        className="product-secondary"
        type="submit"
        disabled={security.securityPending || !canSubmit}
      >
        {security.securityPending ? t('account.changingPassword') : t('account.changePassword')}
      </button>
      <button
        className="product-secondary"
        type="button"
        disabled={security.securityPending}
        onClick={() => void security.revokeOtherSessions()}
      >
        {security.securityPending
          ? t('account.revokingOtherSessions')
          : t('account.revokeOtherSessions')}
      </button>
    </div>
  );
}

function AccountSecurityStatus({ error, notice }: { error: string; notice: string }) {
  return (
    <>
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="auth-notice" role="status">
          {notice}
        </p>
      ) : null}
    </>
  );
}
