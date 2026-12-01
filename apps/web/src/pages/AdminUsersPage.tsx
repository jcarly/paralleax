import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import { useTranslation } from 'react-i18next';
import type { UserRole } from '@paralleax/shared';
import { api, type ManagedUser } from '../api';
import { apiErrorMessage } from '../apiErrorMessages';
import { AdminUserRow } from './AdminUserRow';
import './ProductPages.css';

type RoleFilter = 'all' | UserRole;
type TranslationFunction = ReturnType<typeof useTranslation>['t'];

function getRoleFilter(value: string): RoleFilter | undefined {
  return value === 'all' || value === 'user' || value === 'admin' ? value : undefined;
}

function createRoleChanger({
  t,
  setUsers,
  setError,
  setNotice,
  setPendingId,
}: {
  t: TranslationFunction;
  setUsers: Dispatch<SetStateAction<ManagedUser[]>>;
  setError: Dispatch<SetStateAction<string>>;
  setNotice: Dispatch<SetStateAction<string>>;
  setPendingId: Dispatch<SetStateAction<string>>;
}) {
  return async (user: ManagedUser, role: UserRole): Promise<void> => {
    if (role === user.role) {
      return;
    }
    try {
      setPendingId(user.id);
      setError('');
      setNotice('');
      const updated = await api.updateUserRole(user.id, role);
      setUsers((items) => items.map((item) => (item.id === updated.id ? updated : item)));
      setNotice(
        t('admin.updated', {
          email: updated.email,
          role: t(updated.role === 'admin' ? 'admin.admin' : 'admin.user'),
        }),
      );
    } catch (caught) {
      setError(apiErrorMessage(caught, t, t('admin.updateFailed')));
    } finally {
      setPendingId('');
    }
  };
}

function useAdminUsersState() {
  const { t } = useTranslation();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [error, setError] = useState('');
  const [pendingId, setPendingId] = useState('');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    api
      .listUsers()
      .then(setUsers)
      .catch((caught: unknown) => {
        setError(apiErrorMessage(caught, t, t('admin.loadFailed')));
      })
      .finally(() => {
        setLoading(false);
      });
  }, [t]);
  const changeRole = createRoleChanger({ t, setUsers, setError, setNotice, setPendingId });
  return { users, error, pendingId, loading, notice, changeRole };
}

export function AdminUsersPage({ currentUserId }: { currentUserId?: string }) {
  const state = useAdminUsersState();
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const administratorCount = state.users.filter(({ role }) => role === 'admin').length;
  const visibleUsers = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return state.users.filter(
      (user) =>
        (roleFilter === 'all' || user.role === roleFilter) &&
        (user.email.toLocaleLowerCase().includes(normalizedQuery) ||
          user.displayName.toLocaleLowerCase().includes(normalizedQuery)),
    );
  }, [query, roleFilter, state.users]);
  return (
    <AdminUsersPageView
      currentUserId={currentUserId}
      administratorCount={administratorCount}
      visibleUsers={visibleUsers}
      roleFilter={roleFilter}
      query={query}
      onQueryChange={setQuery}
      onRoleFilterChange={setRoleFilter}
      {...state}
    />
  );
}

type AdminUsersPageViewProps = {
  currentUserId?: string;
  administratorCount: number;
  visibleUsers: ManagedUser[];
  users: ManagedUser[];
  error: string;
  pendingId: string;
  loading: boolean;
  notice: string;
  query: string;
  roleFilter: RoleFilter;
  onQueryChange: (query: string) => void;
  onRoleFilterChange: (role: RoleFilter) => void;
  changeRole: (user: ManagedUser, role: UserRole) => Promise<void>;
};

function AdminUsersPageView(props: AdminUsersPageViewProps) {
  return (
    <main className="product-page settings-page">
      <AdminPageHeading />
      <AdminOverview users={props.users} administratorCount={props.administratorCount} />
      <AdminRightsReference />
      <AdminUserManagement {...props} />
    </main>
  );
}

function AdminPageHeading() {
  const { t } = useTranslation();
  return (
    <header className="settings-heading">
      <div>
        <span className="product-eyebrow">{t('admin.eyebrow')}</span>
        <h1>{t('admin.title')}</h1>
        <p>{t('admin.description')}</p>
      </div>
    </header>
  );
}

function AdminOverview({
  users,
  administratorCount,
}: {
  users: ManagedUser[];
  administratorCount: number;
}) {
  const { t } = useTranslation();
  return (
    <section className="admin-overview" aria-label={t('admin.overview')}>
      <article>
        <strong>{users.length}</strong>
        <span>{t('admin.totalUsers', { count: users.length })}</span>
      </article>
      <article>
        <strong>{administratorCount}</strong>
        <span>{t('admin.totalAdmins', { count: administratorCount })}</span>
      </article>
      <article>
        <strong>{users.length - administratorCount}</strong>
        <span>{t('admin.totalMembers', { count: users.length - administratorCount })}</span>
      </article>
    </section>
  );
}

function AdminRightsReference() {
  const { t } = useTranslation();
  return (
    <section className="settings-card admin-rights-reference">
      <div>
        <span className="product-badge neutral">{t('admin.user')}</span>
        <p>{t('admin.userDescription')}</p>
      </div>
      <div>
        <span className="product-badge accent">{t('admin.admin')}</span>
        <p>{t('admin.adminDescription')}</p>
      </div>
    </section>
  );
}

function AdminUserManagement(props: AdminUsersPageViewProps) {
  return (
    <section className="admin-user-management" aria-labelledby="admin-user-list-title">
      <AdminUserToolbar
        query={props.query}
        roleFilter={props.roleFilter}
        onQueryChange={props.onQueryChange}
        onRoleFilterChange={props.onRoleFilterChange}
      />
      <AdminUserFeedback error={props.error} notice={props.notice} />
      <AdminUserList
        users={props.users}
        visibleUsers={props.visibleUsers}
        loading={props.loading}
        administratorCount={props.administratorCount}
        pendingId={props.pendingId}
        currentUserId={props.currentUserId}
        onRoleChange={props.changeRole}
      />
    </section>
  );
}

function AdminUserToolbar({
  query,
  roleFilter,
  onQueryChange,
  onRoleFilterChange,
}: Pick<AdminUsersPageViewProps, 'query' | 'roleFilter' | 'onQueryChange' | 'onRoleFilterChange'>) {
  const { t } = useTranslation();
  return (
    <div className="admin-management-heading">
      <div>
        <h2 id="admin-user-list-title">{t('admin.accounts')}</h2>
        <p>{t('admin.accountsDescription')}</p>
      </div>
      <div className="admin-user-toolbar">
        <label className="library-search">
          <span aria-hidden="true">⌕</span>
          <span className="sr-only">{t('admin.search')}</span>
          <input
            aria-label={t('admin.search')}
            type="search"
            placeholder={t('admin.searchPlaceholder')}
            value={query}
            onChange={(event) => {
              onQueryChange(event.target.value);
            }}
          />
        </label>
        <RoleFilterField value={roleFilter} onChange={onRoleFilterChange} />
      </div>
    </div>
  );
}

function RoleFilterField({
  value,
  onChange,
}: {
  value: RoleFilter;
  onChange: (role: RoleFilter) => void;
}) {
  const { t } = useTranslation();
  return (
    <label className="admin-role-filter form-field form-field--standard">
      <span className="sr-only">{t('admin.filterRole')}</span>
      <select
        className="form-control form-control--standard"
        aria-label={t('admin.filterRole')}
        value={value}
        onChange={(event) => {
          const nextRole = getRoleFilter(event.target.value);
          if (nextRole !== undefined) {
            onChange(nextRole);
          }
        }}
      >
        <option value="all">{t('admin.allRoles')}</option>
        <option value="user">{t('admin.usersOnly')}</option>
        <option value="admin">{t('admin.adminsOnly')}</option>
      </select>
    </label>
  );
}

function AdminUserFeedback({ error, notice }: { error: string; notice: string }) {
  return (
    <>
      {notice ? (
        <p className="admin-notice" role="status">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p className="library-error" role="alert">
          {error}
        </p>
      ) : null}
    </>
  );
}

type AdminUserListProps = Pick<
  AdminUsersPageViewProps,
  'users' | 'visibleUsers' | 'loading' | 'administratorCount' | 'pendingId' | 'currentUserId'
> & {
  onRoleChange: AdminUsersPageViewProps['changeRole'];
};

function AdminUserList(props: AdminUserListProps) {
  const { t } = useTranslation();
  if (props.loading) {
    return (
      <div className="settings-card admin-user-state" role="status">
        <span className="loading-ring" aria-hidden="true" />
        <p>{t('admin.loading')}</p>
      </div>
    );
  }
  if (props.visibleUsers.length === 0) {
    return <EmptyAdminUserList hasUsers={props.users.length > 0} />;
  }
  return (
    <div className="settings-card admin-user-list">
      {props.visibleUsers.map((user) => (
        <AdminUserRow
          key={user.id}
          user={user}
          isLastAdministrator={user.role === 'admin' && props.administratorCount === 1}
          pending={props.pendingId === user.id}
          isCurrentUser={props.currentUserId === user.id}
          onRoleChange={props.onRoleChange}
        />
      ))}
    </div>
  );
}

function EmptyAdminUserList({ hasUsers }: { hasUsers: boolean }) {
  const { t } = useTranslation();
  return (
    <div className="settings-card admin-user-state">
      <p>{t(hasUsers ? 'admin.noResults' : 'admin.noUsers')}</p>
    </div>
  );
}
