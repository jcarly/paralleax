import { useEffect, useState } from 'react';
import type { TFunction } from 'i18next';
import type { StoryAccessConfiguration } from '@paralleax/shared';
import { api } from '../../api';
import { apiErrorMessage } from '../../apiErrorMessages';

export function useStoryAccessState(
  storyId: string,
  onInaccessible: ((error: unknown) => boolean) | undefined,
  t: TFunction,
) {
  const [access, setAccess] = useState<StoryAccessConfiguration>();
  const [error, setError] = useState('');
  useEffect(() => {
    let cancelled = false;
    api
      .getStoryAccess(storyId)
      .then((loadedAccess) => {
        if (!cancelled) {
          setAccess(loadedAccess);
        }
      })
      .catch((caught: unknown) => {
        if (cancelled || onInaccessible?.(caught) === true) {
          return;
        }
        setError(apiErrorMessage(caught, t, t('access.loadFailed')));
      });
    return () => {
      cancelled = true;
    };
  }, [onInaccessible, storyId, t]);
  return { access, setAccess, error, setError };
}
