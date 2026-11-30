import { Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { AuthenticatedApp, ParalleaxPrototype } from './app/AuthenticatedApp';
import { useAppAuthentication } from './app/useAppAuthentication';
import './pages/ProductPages.css';

export function App() {
  const { t } = useTranslation();
  const location = useLocation();
  const isPrototype = isPrototypePath(location.pathname);
  const authentication = useAppAuthentication(isPrototype);
  if (isPrototype) {
    return (
      <Suspense fallback={<main className="page">{t('shell.loadingWorkspace')}</main>}>
        <ParalleaxPrototype />
      </Suspense>
    );
  }
  if (authentication.user === undefined) {
    return <main className="page">{t('shell.loading')}</main>;
  }
  return (
    <AuthenticatedApp
      user={authentication.user}
      sessionExpired={authentication.sessionExpired}
      setUser={authentication.setUser}
      setSessionExpired={authentication.setSessionExpired}
    />
  );
}

function isPrototypePath(pathname: string) {
  return pathname === '/prototype/paralleax' || pathname.startsWith('/prototype/paralleax/');
}
