import { useTranslation } from 'react-i18next';
import type { UserRole } from '@paralleax/shared';
import type { ManagedUser } from '../api';

function getUserRole(value: string): UserRole | undefined {
  return value === 'user' || value === 'admin' ? value : undefined;
}

export function AdminUserRow({
  user,
  isLastAdministrator,
  pending,
  isCurrentUser,
  onRoleChange,
}: {
  user: ManagedUser;
  isLastAdministrator: boolean;
  pending: boolean;
  isCurrentUser: boolean;
  onRoleChange: (user: ManagedUser, role: UserRole) => Promise<void>;
}) {
  return (
    <div>
      <AdminUserIdentity
        user={user}
        isCurrentUser={isCurrentUser}
        isLastAdministrator={isLastAdministrator}
      />
      <AdminUserRoleField
        user={user}
        pending={pending}
        isLastAdministrator={isLastAdministrator}
        onRoleChange={onRoleChange}
      />
    </div>
  );
}

function AdminUserIdentity({
  user,
  isCurrentUser,
  isLastAdministrator,
}: {
  user: ManagedUser;
  isCurrentUser: boolean;
  isLastAdministrator: boolean;
}) {
  const { t, i18n } = useTranslation();
  return (
    <>
      <span className="admin-user-avatar" aria-hidden="true">
        {user.displayName.slice(0, 2).toUpperCase()}
      </span>
      <span className="admin-user-identity">
        <span className="admin-user-name">
          <b>{user.displayName}</b>
          {isCurrentUser ? <small className="product-badge neutral">{t('admin.you')}</small> : null}
        </span>
        <small>{user.email}</small>
        <small>
          {t('admin.joined', {
            date: new Intl.DateTimeFormat(i18n.resolvedLanguage ?? i18n.language).format(
              new Date(user.createdAt),
            ),
          })}
        </small>
        {isLastAdministrator ? (
          <small className="admin-protected-role">{t('admin.lastAdmin')}</small>
        ) : null}
      </span>
    </>
  );
}

function AdminUserRoleField({
  user,
  pending,
  isLastAdministrator,
  onRoleChange,
}: {
  user: ManagedUser;
  pending: boolean;
  isLastAdministrator: boolean;
  onRoleChange: (user: ManagedUser, role: UserRole) => Promise<void>;
}) {
  const { t } = useTranslation();
  return (
    <label className="admin-role-control form-field form-field--standard">
      <span>{t('admin.role')}</span>
      <select
        className="form-control form-control--standard"
        aria-label={t('admin.roleFor', { email: user.email })}
        value={user.role}
        disabled={pending}
        onChange={(event) => {
          const nextRole = getUserRole(event.target.value);
          if (nextRole !== undefined) {
            void onRoleChange(user, nextRole);
          }
        }}
      >
        <option value="user" disabled={isLastAdministrator}>
          {t('admin.user')}
        </option>
        <option value="admin">{t('admin.admin')}</option>
      </select>
      {pending ? <small>{t('admin.saving')}</small> : null}
    </label>
  );
}
