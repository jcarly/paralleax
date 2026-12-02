import { useCallback } from 'react';
import { ensureStoryInteractionPositions, type Story } from '@paralleax/shared';
import { useStoryRealtime } from '../../../hooks/useStoryRealtime';
import type { StoryRealtimeInvalidation } from '../../realtime/storyRealtime';
import type { useStoryPlayerBaseState } from './useStoryPlayerBaseState';
import type { useStoryPlayerRuntimeState } from './useStoryPlayerRuntimeState';
import { useStoryPlayerRealtimeRefresh } from './useStoryPlayerRealtimeRefresh';

type PlayerBaseState = ReturnType<typeof useStoryPlayerBaseState>;
type PlayerRuntimeState = ReturnType<typeof useStoryPlayerRuntimeState>;

export function useStoryPlayerRealtimeState(base: PlayerBaseState, runtime: PlayerRuntimeState) {
  const applyReloadedStory = useApplyReloadedSimulationStory(base, runtime);
  const onRefreshFailure = useRealtimeRefreshFailure(base);
  const refresh = useStoryPlayerRealtimeRefresh({
    storyId: base.storyId,
    getCurrentSession: base.getCurrentReaderSession,
    getNavigationVersion: base.getNavigationVersion,
    hasActiveMutations: base.hasActiveSimulationMutations,
    mutationStatus: base.simulationMutations.status,
    applyReloadedStory,
    onRefreshFailure,
  });
  const status = useStoryRealtime(
    base.storyId,
    base.isSimulationMode,
    refresh.refreshFromRealtime,
    base.story?.revision,
  );
  return { ...refresh, status, applyReloadedStory };
}

function useApplyReloadedSimulationStory(base: PlayerBaseState, runtime: PlayerRuntimeState) {
  const {
    setTimerNow,
    setStory,
    sessionRef,
    replaySession,
    setEditingChoiceId,
    setPlayableCharacterId,
  } = base;
  const { retry, markRuntimeSliceLoaded } = runtime;
  return useCallback(
    (nextStory: Story) => {
      applyReloadedSimulationStory(
        {
          setTimerNow,
          setStory,
          retry,
          sessionRef,
          replaySession,
          markRuntimeSliceLoaded,
          setEditingChoiceId,
          setPlayableCharacterId,
        },
        nextStory,
      );
    },
    [
      markRuntimeSliceLoaded,
      replaySession,
      retry,
      sessionRef,
      setEditingChoiceId,
      setPlayableCharacterId,
      setStory,
      setTimerNow,
    ],
  );
}

function applyReloadedSimulationStory(
  actions: {
    setTimerNow: PlayerBaseState['setTimerNow'];
    setStory: PlayerBaseState['setStory'];
    retry: PlayerRuntimeState['retry'];
    sessionRef: PlayerBaseState['sessionRef'];
    replaySession: PlayerBaseState['replaySession'];
    markRuntimeSliceLoaded: PlayerRuntimeState['markRuntimeSliceLoaded'];
    setEditingChoiceId: PlayerBaseState['setEditingChoiceId'];
    setPlayableCharacterId: PlayerBaseState['setPlayableCharacterId'];
  },
  nextStory: Story,
) {
  const positioned = ensureStoryInteractionPositions(nextStory);
  actions.setTimerNow(Date.now());
  if (positioned.capabilities?.canEdit !== true) {
    actions.setStory(undefined);
    actions.retry();
    return;
  }
  const currentSession = actions.sessionRef.current;
  actions.replaySession(
    positioned,
    currentSession.journeyInteractionIds,
    currentSession.ownedItemIds,
    currentSession.randomSeed,
    currentSession.stepStartedAt,
  );
  actions.setStory(positioned);
  actions.markRuntimeSliceLoaded(
    positioned,
    currentSession.currentInteractionId,
    currentSession.journeyInteractionIds,
  );
  actions.setEditingChoiceId((choiceId) => keepExistingChoice(positioned, choiceId));
  actions.setPlayableCharacterId((characterId) => keepExistingCharacter(positioned, characterId));
}

function keepExistingChoice(story: Story, choiceId: string | undefined) {
  return choiceId !== undefined &&
    choiceId !== '' &&
    story.interactions.some(({ id }) => id === choiceId)
    ? choiceId
    : undefined;
}

function keepExistingCharacter(story: Story, characterId: string | undefined) {
  return characterId !== undefined &&
    characterId !== '' &&
    story.characters?.some(({ id }) => id === characterId) === true
    ? characterId
    : undefined;
}

function useRealtimeRefreshFailure(base: PlayerBaseState) {
  const { setStory, markStoryInaccessible, recoverFromStoryAccessError } = base;
  return useCallback(
    (caught: unknown, invalidation: StoryRealtimeInvalidation) => {
      if (invalidation === 'deleted') {
        setStory(undefined);
        markStoryInaccessible();
        return;
      }
      if (recoverFromStoryAccessError(caught)) {
        setStory(undefined);
      }
    },
    [markStoryInaccessible, recoverFromStoryAccessError, setStory],
  );
}
