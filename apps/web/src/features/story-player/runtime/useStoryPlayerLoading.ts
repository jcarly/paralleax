import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import type { TFunction } from 'i18next';
import { apiErrorMessage } from '../../../apiErrorMessages';
import {
  loadStoryPlayerRuntime,
  type StoryPlayerRuntimeLoadResult,
} from '../loadStoryPlayerRuntime';

type LoadError = { key: string; message: string };
type LoadStateSetter<Value> = Dispatch<SetStateAction<Value>>;

type StoryPlayerLoadingOptions = {
  loadKey: string;
  storyId: string;
  authenticated: boolean;
  simulationRequested: boolean;
  requestedStartInteractionId: string | null;
  onLoaded: (
    result: StoryPlayerRuntimeLoadResult,
    markLoaded: () => void,
    requestKey: string,
  ) => void;
  recoverFromStoryAccessError: (caught: unknown) => boolean;
  t: TFunction;
};

type LoadAttempt = StoryPlayerLoadingOptions & {
  setLoadedKey: LoadStateSetter<string>;
  setLoadError: LoadStateSetter<LoadError | undefined>;
};

function startStoryPlayerLoad({
  loadKey,
  storyId,
  authenticated,
  simulationRequested,
  requestedStartInteractionId,
  onLoaded,
  recoverFromStoryAccessError,
  setLoadedKey,
  setLoadError,
  t,
}: LoadAttempt) {
  let cancelled = false;
  const markLoaded = () => {
    setLoadedKey(loadKey);
  };

  void loadStoryPlayerRuntime({
    storyId,
    authenticated,
    simulationRequested,
    requestedStartInteractionId,
  })
    .then((result) => {
      if (!cancelled) {
        onLoaded(result, markLoaded, loadKey);
      }
    })
    .catch((caught: unknown) => {
      if (!cancelled && !recoverFromStoryAccessError(caught)) {
        setLoadError({
          key: loadKey,
          message: apiErrorMessage(caught, t, t('player.loadFailed')),
        });
      }
    });

  return () => {
    cancelled = true;
  };
}

function useStoryPlayerLoadAttempt(
  options: StoryPlayerLoadingOptions & {
    loadAttempt: number;
    setLoadedKey: LoadStateSetter<string>;
    setLoadError: LoadStateSetter<LoadError | undefined>;
  },
) {
  const {
    authenticated,
    loadAttempt,
    loadKey,
    onLoaded,
    recoverFromStoryAccessError,
    requestedStartInteractionId,
    setLoadError,
    setLoadedKey,
    simulationRequested,
    storyId,
    t,
  } = options;

  useEffect(
    () =>
      startStoryPlayerLoad({
        authenticated,
        loadKey,
        onLoaded,
        recoverFromStoryAccessError,
        requestedStartInteractionId,
        setLoadError,
        setLoadedKey,
        simulationRequested,
        storyId,
        t,
      }),
    [
      authenticated,
      loadAttempt,
      loadKey,
      onLoaded,
      recoverFromStoryAccessError,
      requestedStartInteractionId,
      setLoadError,
      setLoadedKey,
      simulationRequested,
      storyId,
      t,
    ],
  );
}

function useLoadStatusActions(
  setLoadAttempt: LoadStateSetter<number>,
  setLoadError: LoadStateSetter<LoadError | undefined>,
) {
  const retry = useCallback(() => {
    setLoadAttempt((attempt) => attempt + 1);
  }, [setLoadAttempt]);
  const clearError = useCallback(() => {
    setLoadError(undefined);
  }, [setLoadError]);
  return { retry, clearError };
}

export function useStoryPlayerLoading(options: StoryPlayerLoadingOptions) {
  const [loadedKey, setLoadedKey] = useState('');
  const [loadError, setLoadError] = useState<LoadError>();
  const [loadAttempt, setLoadAttempt] = useState(0);
  const { retry, clearError } = useLoadStatusActions(setLoadAttempt, setLoadError);

  useStoryPlayerLoadAttempt({ ...options, loadAttempt, setLoadedKey, setLoadError });

  return { loadedKey, loadError, retry, clearError };
}
