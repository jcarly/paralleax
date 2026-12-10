import { useCallback, useEffect, useRef } from 'react';
import type { Story } from '@paralleax/shared';
import type { StoryPlayerRuntimeLoadResult } from '../loadStoryPlayerRuntime';
import { initializeStoryPlayerSession } from './initializeStoryPlayerSession';
import { useStoryPlayerLoading } from './useStoryPlayerLoading';
import { useStoryPlayerRuntimeSlice } from './useStoryPlayerRuntimeSlice';
import type { useStoryPlayerBaseState } from './useStoryPlayerBaseState';

type PlayerBaseState = ReturnType<typeof useStoryPlayerBaseState>;
type RuntimeSliceState = ReturnType<typeof useStoryPlayerRuntimeSlice>;

export function useStoryPlayerRuntimeState(base: PlayerBaseState, authenticated: boolean) {
  const markRuntimeSliceLoadedRef = useRef<RuntimeSliceState['markRuntimeSliceLoaded']>(() => {});
  const loadState = useStoryPlayerLoadState(base, authenticated, markRuntimeSliceLoadedRef);
  const runtimeSlice = useStoryPlayerRuntimeSlice({
    story: base.story,
    currentInteractionId: base.currentId,
    journeyInteractionIds: base.journey,
    routeLoaded: loadState.loadedKey === base.loadKey,
    setStory: base.setStory,
    recoverFromStoryAccessError: base.recoverFromStoryAccessError,
    t: base.t,
  });
  useEffect(() => {
    markRuntimeSliceLoadedRef.current = runtimeSlice.markRuntimeSliceLoaded;
  }, [runtimeSlice.markRuntimeSliceLoaded]);
  useDirectStartAutosave(base, loadState.loadedKey);
  return { ...loadState, ...runtimeSlice };
}

function useStoryPlayerLoadState(
  base: PlayerBaseState,
  authenticated: boolean,
  markRuntimeSliceLoadedRef: { current: RuntimeSliceState['markRuntimeSliceLoaded'] },
) {
  const handler = useStoryPlayerLoadResultHandler(base, markRuntimeSliceLoadedRef);
  return useStoryPlayerLoading({
    loadKey: base.loadKey,
    storyId: base.storyId,
    authenticated,
    simulationRequested: base.simulationRequested,
    requestedStartInteractionId: base.requestedStartInteractionId,
    onLoaded: handler.dispatch,
    recoverFromStoryAccessError: base.recoverFromStoryAccessError,
    t: base.t,
  });
}

function useStoryPlayerLoadResultHandler(
  base: PlayerBaseState,
  markRuntimeSliceLoadedRef: { current: RuntimeSliceState['markRuntimeSliceLoaded'] },
) {
  const resultHandler = useRef<
    (result: StoryPlayerRuntimeLoadResult, markLoaded: () => void, requestKey: string) => void
  >(() => {});
  const dispatch = useCallback(
    (result: StoryPlayerRuntimeLoadResult, markLoaded: () => void, requestKey: string) => {
      resultHandler.current(result, markLoaded, requestKey);
    },
    [],
  );
  const handleLoaded = useCallback(
    (result: StoryPlayerRuntimeLoadResult, markLoaded: () => void, requestKey: string) => {
      if (requestKey !== base.loadKey) {
        return;
      }
      initializeLoadedStory(base, markRuntimeSliceLoadedRef.current, result, markLoaded);
    },
    [base, markRuntimeSliceLoadedRef],
  );
  useEffect(() => {
    resultHandler.current = handleLoaded;
  }, [handleLoaded]);
  return { dispatch };
}

function initializeLoadedStory(
  base: PlayerBaseState,
  markRuntimeSliceLoaded: RuntimeSliceState['markRuntimeSliceLoaded'],
  result: StoryPlayerRuntimeLoadResult,
  markLoaded: () => void,
) {
  base.resetForNewStory();
  base.setTimerNow(Date.now());
  const { nextJourney, hasSavedProgress } = initializeStoryPlayerSession({
    result,
    replaySession: base.replaySession,
    saveProgress: base.save,
  });
  base.setStory(result.positioned);
  markRuntimeSliceLoaded(result.positioned, nextJourney.at(-1) ?? null, nextJourney);
  markLoaded();
  if (nextJourney.length > 0) {
    setPlayableCharacterFromStory(result.positioned, base.setPlayableCharacterId);
  }
  base.markLoaded(hasSavedProgress);
}

function setPlayableCharacterFromStory(
  story: Story,
  setPlayableCharacterId: PlayerBaseState['setPlayableCharacterId'],
) {
  setPlayableCharacterId(story.characters?.find(({ isPlayable }) => isPlayable === true)?.id);
}

function useDirectStartAutosave(base: PlayerBaseState, loadedKey: string) {
  const {
    isSimulationMode,
    startInteractionId,
    loadKey,
    session,
    directStartAutosavedKey: directStartAutosavedKeyRef,
    save,
  } = base;
  useEffect(() => {
    if (
      !isDirectStartAutosaveReady({
        isSimulationMode,
        startInteractionId,
        requestedLoadKey: loadKey,
        loadedKey,
        currentInteractionId: session.currentInteractionId,
        directStartAutosavedKey: directStartAutosavedKeyRef.current,
      })
    ) {
      return;
    }
    directStartAutosavedKeyRef.current = loadKey;
    save(session);
  }, [
    directStartAutosavedKeyRef,
    isSimulationMode,
    loadedKey,
    loadKey,
    save,
    session,
    startInteractionId,
  ]);
}

function isDirectStartAutosaveReady({
  isSimulationMode,
  startInteractionId,
  requestedLoadKey,
  loadedKey,
  currentInteractionId,
  directStartAutosavedKey,
}: {
  isSimulationMode: boolean;
  startInteractionId: string | null;
  requestedLoadKey: string;
  loadedKey: string;
  currentInteractionId: string | null;
  directStartAutosavedKey: string;
}) {
  return (
    isSimulationMode &&
    startInteractionId !== null &&
    startInteractionId !== '' &&
    loadedKey === requestedLoadKey &&
    currentInteractionId === startInteractionId &&
    directStartAutosavedKey !== requestedLoadKey
  );
}
