import { lazy, type ReactElement } from 'react';
import { Navigate, Route, Routes, type NavigateFunction } from 'react-router-dom';
import type { AuthUser } from '../api';
import { authenticationPath } from '../authNavigation';
import { useOnboarding } from '../features/onboarding/onboardingContext';
import type { AuthMode } from '../pages/AuthPage';
import { loadStoryEditor, loadStoryPlayer } from '../pages/storyRouteLoaders';

const StoryList = lazy(() =>
  import('../pages/StoryList').then(({ StoryList: component }) => ({ default: component })),
);
const StoryEditor = lazy(() =>
  loadStoryEditor().then(({ StoryEditor: component }) => ({ default: component })),
);
const StoryPlayer = lazy(() =>
  loadStoryPlayer().then(({ StoryPlayer: component }) => ({ default: component })),
);
const StoryAccessPage = lazy(() =>
  import('../pages/StoryAccessPage').then(({ StoryAccessPage: component }) => ({
    default: component,
  })),
);
const AdminUsersPage = lazy(() =>
  import('../pages/AdminUsersPage').then(({ AdminUsersPage: component }) => ({
    default: component,
  })),
);
const DesignSystemPage = lazy(() =>
  import('../pages/DesignSystemPage').then(({ DesignSystemPage: component }) => ({
    default: component,
  })),
);
const AuthPage = lazy(() =>
  import('../pages/AuthPage').then(({ AuthPage: component }) => ({ default: component })),
);

export type ApplicationRouteContext = {
  user: AuthUser | null;
  sessionExpiredNotice: string;
  returnTo: string;
  signInPath: string;
  navigate: NavigateFunction;
  onAuthenticated: (user: AuthUser) => Promise<void>;
};

export function ApplicationRoutes({ context }: { context: ApplicationRouteContext }) {
  return (
    <Routes>
      {[
        ...createAuthenticationRoutes(context),
        ...createStoryRoutes(context),
        ...createSystemRoutes(context),
      ]}
    </Routes>
  );
}

function createAuthenticationRoutes(context: ApplicationRouteContext): ReactElement[] {
  return [
    <Route
      key="story-list"
      path="/"
      element={
        <OnboardingStoryList
          key={context.user ? `${context.user.id}:${context.user.displayName}` : 'anonymous'}
          user={context.user}
        />
      }
    />,
    <Route
      key="login"
      path="/login"
      element={
        context.user ? <Navigate to={context.returnTo} replace /> : authPage('login', context)
      }
    />,
    <Route
      key="register"
      path="/register"
      element={
        context.user ? <Navigate to={context.returnTo} replace /> : authPage('register', context)
      }
    />,
    <Route
      key="stories"
      path="/stories"
      element={
        context.user ? <Navigate to="/" replace /> : <Navigate to={context.signInPath} replace />
      }
    />,
  ];
}

function authPage(mode: AuthMode, context: ApplicationRouteContext) {
  return (
    <AuthPage
      initialMode={mode}
      notice={context.sessionExpiredNotice}
      onModeChange={(nextMode) => navigateToAuthMode(nextMode, context)}
      onAuthenticated={context.onAuthenticated}
    />
  );
}

function navigateToAuthMode(mode: AuthMode, context: ApplicationRouteContext) {
  return context.navigate(authenticationPath(mode, context.returnTo), { replace: true });
}

function createStoryRoutes(context: ApplicationRouteContext): ReactElement[] {
  return [
    <Route
      key="story-editor"
      path="/stories/:storyId/edit"
      element={
        context.user ? (
          <StoryEditor currentUserId={context.user.id} />
        ) : (
          <Navigate to={context.signInPath} replace />
        )
      }
    />,
    <Route
      key="story-access"
      path="/stories/:storyId/access"
      element={context.user ? <StoryAccessPage /> : <Navigate to={context.signInPath} replace />}
    />,
    <Route
      key="story-player"
      path="/stories/:storyId/play"
      element={
        <StoryPlayer authenticated={Boolean(context.user)} currentUserId={context.user?.id} />
      }
    />,
  ];
}

function createSystemRoutes(context: ApplicationRouteContext): ReactElement[] {
  return [
    <Route
      key="admin-users"
      path="/admin/users"
      element={
        context.user?.role === 'admin' ? (
          <AdminUsersPage currentUserId={context.user.id} />
        ) : (
          <Navigate to={context.user ? '/' : context.signInPath} replace />
        )
      }
    />,
    <Route key="design-system" path="/design-system" element={<DesignSystemPage />} />,
    <Route key="not-found" path="*" element={<Navigate to="/" replace />} />,
  ];
}

function OnboardingStoryList({ user }: { user: AuthUser | null }) {
  const onboarding = useOnboarding();
  return (
    <StoryList
      user={user}
      onStoryCreated={onboarding.beginForStory}
      onStoryDeleted={onboarding.reportStoryDeleted}
    />
  );
}
