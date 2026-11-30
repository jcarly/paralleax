import { useEffect, useState } from 'react';
import { api, type AuthUser } from '../api';

export function useAppAuthentication(isPrototype: boolean) {
  const [user, setUser] = useState<AuthUser | null>();
  const [sessionExpired, setSessionExpired] = useState(false);
  useEffect(() => {
    if (isPrototype) {
      return;
    }
    api
      .me()
      .then(setUser)
      .catch(() => {
        setUser(null);
      });
  }, [isPrototype]);
  useEffect(() => {
    if (isPrototype) {
      return;
    }
    const expireSession = () => {
      setSessionExpired(true);
      setUser(null);
    };
    window.addEventListener('paralleax:session-expired', expireSession);
    return () => {
      window.removeEventListener('paralleax:session-expired', expireSession);
    };
  }, [isPrototype]);
  return { user, setUser, sessionExpired, setSessionExpired };
}
