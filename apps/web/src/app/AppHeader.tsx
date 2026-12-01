import { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink } from 'react-router-dom';
import type { AuthUser } from '../api';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { OnboardingHelpButton } from '../features/onboarding/OnboardingHelpButton';

const FeedbackButton = lazy(() =>
  import('../features/feedback/FeedbackButton').then(({ FeedbackButton: component }) => ({
    default: component,
  })),
);

export function AppHeader({
  user,
  isAuthenticationRoute,
  currentStoryId,
  signInPath,
  registerPath,
  onOpenAccount,
  onSignOut,
}: {
  user: AuthUser | null;
  isAuthenticationRoute: boolean;
  currentStoryId: string | undefined;
  signInPath: string;
  registerPath: string;
  onOpenAccount: () => void;
  onSignOut: () => void;
}) {
  return (
    <header
      className={`product-app-header${isAuthenticationRoute ? ' product-app-header-auth' : ''}`}
    >
      <AppBrandAndNavigation user={user} />
      <span className="product-app-spacer" />
      <AppHeaderTools user={user} currentStoryId={currentStoryId} />
      <AppAccountActions
        user={user}
        signInPath={signInPath}
        registerPath={registerPath}
        onOpenAccount={onOpenAccount}
        onSignOut={onSignOut}
      />
    </header>
  );
}

function AppBrandAndNavigation({ user }: { user: AuthUser | null }) {
  const { t } = useTranslation();
  return (
    <>
      <Link to="/" className="product-app-brand">
        <span aria-hidden="true">P</span>
        <b>Paralleax</b>
      </Link>
      <nav aria-label={t('shell.mainNavigation')}>
        <NavLink to="/" end>
          {t('shell.stories')}
        </NavLink>
        {user?.role === 'admin' ? (
          <NavLink to="/admin/users">{t('shell.administration')}</NavLink>
        ) : null}
      </nav>
    </>
  );
}

function AppHeaderTools({
  user,
  currentStoryId,
}: {
  user: AuthUser | null;
  currentStoryId: string | undefined;
}) {
  return (
    <>
      <Suspense fallback={null}>
        <FeedbackButton />
      </Suspense>
      {user ? <OnboardingHelpButton storyId={currentStoryId} /> : null}
      <LanguageSwitcher className="language-switcher-header" />
    </>
  );
}

function AppAccountActions({
  user,
  signInPath,
  registerPath,
  onOpenAccount,
  onSignOut,
}: {
  user: AuthUser | null;
  signInPath: string;
  registerPath: string;
  onOpenAccount: () => void;
  onSignOut: () => void;
}) {
  return user ? (
    <SignedInActions user={user} onOpenAccount={onOpenAccount} onSignOut={onSignOut} />
  ) : (
    <SignedOutActions signInPath={signInPath} registerPath={registerPath} />
  );
}

function SignedInActions({
  user,
  onOpenAccount,
  onSignOut,
}: {
  user: AuthUser;
  onOpenAccount: () => void;
  onSignOut: () => void;
}) {
  const { t } = useTranslation();
  const initials = user.displayName.slice(0, 2).toUpperCase();
  return (
    <>
      <button
        className="product-user"
        type="button"
        aria-label={`${initials} ${user.displayName}: ${t('shell.account')}`}
        onClick={onOpenAccount}
      >
        <span aria-hidden="true">{initials}</span> <span>{user.displayName}</span>
      </button>
      <button className="product-signout" type="button" onClick={onSignOut}>
        {t('shell.signOut')}
      </button>
    </>
  );
}

function SignedOutActions({
  signInPath,
  registerPath,
}: {
  signInPath: string;
  registerPath: string;
}) {
  const { t } = useTranslation();
  return (
    <div className="product-auth-actions" role="group" aria-label={t('shell.accountAccess')}>
      <Link className="product-secondary compact product-auth-signin" to={signInPath}>
        {t('shell.signIn')}
      </Link>
      <Link className="product-primary product-account-create" to={registerPath}>
        {t('shell.register')}
      </Link>
    </div>
  );
}
