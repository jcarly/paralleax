import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from 'react';

import type { TFunction } from 'i18next';
import type { Story } from '@paralleax/shared';
import { apiErrorMessage } from '../../../apiErrorMessages';
import { loadStoryRuntimeSlice } from '../storyRuntimeLoader';

interface RuntimeOptionsFailure {
  key: string;
  message: string;
}

type RuntimeSliceOptions = {
  story: Story | undefined;
  currentInteractionId: string | null;
  journeyInteractionIds: string[];
  routeLoaded: boolean;
  setStory: Dispatch<SetStateAction<Story | undefined>>;
  recoverFromStoryAccessError: (caught: unknown) => boolean;
  t: TFunction;
};

type RuntimeSliceRequest = RuntimeSliceOptions & {
  requestedRuntimeSliceKey: string;
  runtimeSliceMatchesRequest: boolean;
  markRuntimeSliceLoaded: (
    loadedStory: Pick<Story, 'revision'>,
    loadedCurrentInteractionId: string | null,
    loadedJourneyInteractionIds: readonly string[],
  ) => void;
  setRuntimeOptionsFailure: Dispatch<SetStateAction<RuntimeOptionsFailure | undefined>>;
};

type ReadyRuntimeSliceRequest = Omit<
  RuntimeSliceRequest,
  'routeLoaded' | 'runtimeSliceMatchesRequest'
> & { story: Story };

function startRuntimeSliceRequest({
  story,
  currentInteractionId,
  journeyInteractionIds,
  requestedRuntimeSliceKey,
  setStory,
  setRuntimeOptionsFailure,
  markRuntimeSliceLoaded,
  recoverFromStoryAccessError,
  t,
}: ReadyRuntimeSliceRequest) {
  let cancelled = false;
  void loadStoryRuntimeSlice(story, currentInteractionId, journeyInteractionIds)
    .then((nextStory) => {
      if (cancelled) {
        return;
      }
      setStory(nextStory);
      markRuntimeSliceLoaded(nextStory, currentInteractionId, journeyInteractionIds);
    })
    .catch((caught: unknown) => {
      if (cancelled || recoverFromStoryAccessError(caught)) {
        return;
      }
      setRuntimeOptionsFailure({
        key: requestedRuntimeSliceKey,
        message: apiErrorMessage(caught, t, t('player.loadFailed')),
      });
    });
  return () => {
    cancelled = true;
  };
}

function useRuntimeSliceRequest(options: RuntimeSliceRequest) {
  const {
    story,
    currentInteractionId,
    journeyInteractionIds,
    routeLoaded,
    runtimeSliceMatchesRequest,
    requestedRuntimeSliceKey,
    markRuntimeSliceLoaded,
    recoverFromStoryAccessError,
    setRuntimeOptionsFailure,
    setStory,
    t,
  } = options;

  useEffect(() => {
    if (!story || !routeLoaded || runtimeSliceMatchesRequest) {
      return;
    }
    return startRuntimeSliceRequest({
      story,
      currentInteractionId,
      journeyInteractionIds,
      requestedRuntimeSliceKey,
      markRuntimeSliceLoaded,
      recoverFromStoryAccessError,
      setRuntimeOptionsFailure,
      setStory,
      t,
    });
  }, [
    currentInteractionId,
    journeyInteractionIds,
    markRuntimeSliceLoaded,
    recoverFromStoryAccessError,
    requestedRuntimeSliceKey,
    routeLoaded,
    runtimeSliceMatchesRequest,
    setRuntimeOptionsFailure,
    setStory,
    story,
    t,
  ]);
}

export function useStoryPlayerRuntimeSlice({
  story,
  currentInteractionId,
  journeyInteractionIds,
  routeLoaded,
  setStory,
  recoverFromStoryAccessError,
  t,
}: RuntimeSliceOptions) {
  const [runtimeSliceKey, setRuntimeSliceKey] = useState('');
  const [runtimeOptionsFailure, setRuntimeOptionsFailure] = useState<RuntimeOptionsFailure>();
  const requestedRuntimeSliceKey = story
    ? runtimeStateKey(story, currentInteractionId, journeyInteractionIds)
    : '';
  const runtimeOptionsError =
    runtimeOptionsFailure?.key === requestedRuntimeSliceKey ? runtimeOptionsFailure.message : '';
  const runtimeSliceMatchesRequest = Boolean(story && runtimeSliceKey === requestedRuntimeSliceKey);
  const runtimeSliceReady = runtimeSliceMatchesRequest && !runtimeOptionsError;
  const markRuntimeSliceLoaded = useRuntimeSliceLoadedMarker(
    setRuntimeSliceKey,
    setRuntimeOptionsFailure,
  );

  useRuntimeSliceRequest({
    story,
    currentInteractionId,
    journeyInteractionIds,
    routeLoaded,
    setStory,
    recoverFromStoryAccessError,
    t,
    requestedRuntimeSliceKey,
    runtimeSliceMatchesRequest,
    markRuntimeSliceLoaded,
    setRuntimeOptionsFailure,
  });

  return {
    markRuntimeSliceLoaded,
    runtimeOptionsError,
    runtimeSliceMatchesRequest,
    runtimeSliceReady,
  };
}

function useRuntimeSliceLoadedMarker(
  setRuntimeSliceKey: Dispatch<SetStateAction<string>>,
  setRuntimeOptionsFailure: Dispatch<SetStateAction<RuntimeOptionsFailure | undefined>>,
) {
  return useCallback(
    (
      loadedStory: Pick<Story, 'revision'>,
      loadedCurrentInteractionId: string | null,
      loadedJourneyInteractionIds: readonly string[],
      { clearFailure = true }: { clearFailure?: boolean } = {},
    ) => {
      setRuntimeSliceKey(
        runtimeStateKey(loadedStory, loadedCurrentInteractionId, loadedJourneyInteractionIds),
      );
      if (clearFailure) {
        setRuntimeOptionsFailure(undefined);
      }
    },
    [setRuntimeOptionsFailure, setRuntimeSliceKey],
  );
}

function runtimeStateKey(
  story: Pick<Story, 'revision'>,
  currentInteractionId: string | null,
  journeyInteractionIds: readonly string[],
) {
  return `${story.revision ?? 1}:${currentInteractionId ?? 'start'}:${journeyInteractionIds.join(',')}`;
}
