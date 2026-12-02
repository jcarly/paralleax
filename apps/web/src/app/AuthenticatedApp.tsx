import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, type Location } from 'react-router-dom';
import { api, type AuthUser } from '../api';
import { authenticationPath, safeReturnTo } from '../authNavigation';
import { OnboardingProvider } from '../features/onboarding/OnboardingProvider';
import { loadParalleaxPrototype } from '../pages/storyRouteLoaders';
import { accountActionForPath } from './accountActionPath';
import { ApplicationRoutes, type ApplicationRouteContext } from './ApplicationRoutes';
import { AppHeader } from './AppHeader';

const OnboardingGuide = lazy(() => import('../features/onboarding/OnboardingGuide'));
const AccountDialog = lazy(() =>
  import('../components/AccountDialog').then(({ AccountDialog: component }) => ({
    default: component,
  })),
);
const AccountActionPage = lazy(() =>
  import('../pages/AccountActionPage').then(({ AccountActionPage: component }) => ({
    default: component,
  })),
);
const ParalleaxPrototype = lazy(() =>
  loadParalleaxPrototype().then(({ ParalleaxPrototype: component }) => ({ default: component })),
);

export function AuthenticatedApp({
  user,
  sessionExpired,
  setUser,
  setSessionExpired,
}: AuthenticatedAppProps) {
  const location = useLocation();
  const action = accountActionForPath(location.pathname);
  return action ? (
    <AccountActionRoute action={action} setUser={setUser} setSessionExpired={setSessionExpired} />
  ) : (
    <AuthenticatedWorkspace
      user={user}
      sessionExpired={sessionExpired}
      setUser={setUser}
      setSessionExpired={setSessionExpired}
    />
  );
}

type AuthenticatedAppProps = {
  user: AuthUser | null;
  sessionExpired: boolean;
  setUser: (user: AuthUser | null) => void;
  setSessionExpired: (expired: boolean) => void;
};

function AccountActionRoute({
  action,
  setUser,
  setSessionExpired,
}: {
  action: NonNullable<ReturnType<typeof accountActionForPath>>;
  setUser: AuthenticatedAppProps['setUser'];
  setSessionExpired: AuthenticatedAppProps['setSessionExpired'];
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const onAuthenticated = async (authenticatedUser: AuthUser) => {
    setSessionExpired(false);
    setUser(authenticatedUser);
    await navigate('/', { replace: true });
  };
  return (
    <Suspense fallback={<main className="page">{t('shell.loadingWorkspace')}</main>}>
      <AccountActionPage
        action={action}
        onBackToSignIn={() => navigate('/login', { replace: true })}
        onAuthenticated={onAuthenticated}
      />
    </Suspense>
  );
}

function AuthenticatedWorkspace({
  user,
  sessionExpired,
  setUser,
  setSessionExpired,
}: AuthenticatedAppProps) {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const [accountOpen, setAccountOpen] = useState(false);
  const onAuthenticated = async (authenticatedUser: AuthUser) => {
    setSessionExpired(false);
    setUser(authenticatedUser);
    await navigate('/', { replace: true });
  };
  const routeContext = createApplicationRouteContext({
    location,
    navigate,
    user,
    sessionExpired,
    onAuthenticated,
    t,
  });
  const currentStoryId = location.pathname.match(/^\/stories\/([^/]+)\/(edit|play)\/?$/)?.[1];
  return (
    <OnboardingProvider key={user?.id ?? 'anonymous'} userId={user?.id ?? null}>
      <ApplicationShellContent
        user={user}
        accountOpen={accountOpen}
        currentStoryId={currentStoryId}
        routeContext={routeContext}
        onUserUpdated={setUser}
        onOpenAccount={() => {
          setAccountOpen(true);
        }}
        onCloseAccount={() => {
          setAccountOpen(false);
        }}
        onSignOut={() => {
          void api.logout().finally(() => {
            setUser(null);
          });
        }}
      />
    </OnboardingProvider>
  );
}

function ApplicationShellContent({
  user,
  accountOpen,
  currentStoryId,
  routeContext,
  onUserUpdated,
  onOpenAccount,
  onCloseAccount,
  onSignOut,
}: {
  user: AuthUser | null;
  accountOpen: boolean;
  currentStoryId: string | undefined;
  routeContext: CompleteApplicationRouteContext;
  onUserUpdated: (user: AuthUser) => void;
  onOpenAccount: () => void;
  onCloseAccount: () => void;
  onSignOut: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="app">
      <AppHeader
        user={user}
        isAuthenticationRoute={routeContext.isAuthenticationRoute}
        currentStoryId={currentStoryId}
        signInPath={routeContext.signInPath}
        registerPath={routeContext.registerPath}
        onOpenAccount={onOpenAccount}
        onSignOut={onSignOut}
      />
      <Suspense fallback={null}>{user ? <OnboardingGuide /> : null}</Suspense>
      <Suspense fallback={<main className="page">{t('shell.loadingWorkspace')}</main>}>
        <ApplicationRoutes context={routeContext} />
      </Suspense>
      {user && accountOpen ? (
        <Suspense fallback={null}>
          <AccountDialog user={user} onClose={onCloseAccount} onUpdated={onUserUpdated} />
        </Suspense>
      ) : null}
    </div>
  );
}

type CompleteApplicationRouteContext = ApplicationRouteContext & {
  isAuthenticationRoute: boolean;
  registerPath: string;
};

function createApplicationRouteContext({
  location,
  navigate,
  user,
  sessionExpired,
  onAuthenticated,
  t,
}: {
  location: Location;
  navigate: ReturnType<typeof useNavigate>;
  user: AuthUser | null;
  sessionExpired: boolean;
  onAuthenticated: (user: AuthUser) => Promise<void>;
  t: ReturnType<typeof useTranslation>['t'];
}): CompleteApplicationRouteContext {
  const currentDestination = `${location.pathname}${location.search}${location.hash}`;
  const returnTo = safeReturnTo(new URLSearchParams(location.search).get('returnTo'));
  const isAuthenticationRoute = location.pathname === '/login' || location.pathname === '/register';
  const authenticationReturnTo = isAuthenticationRoute ? returnTo : currentDestination;
  const signInPath = authenticationPath('login', authenticationReturnTo);
  return {
    user,
    returnTo,
    isAuthenticationRoute,
    signInPath,
    registerPath: authenticationPath('register', authenticationReturnTo),
    sessionExpiredNotice: sessionExpired ? t('shell.sessionExpired') : '',
    navigate,
    onAuthenticated,
  };
}

export { ParalleaxPrototype };
