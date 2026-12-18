import { useEffect, useMemo } from 'react';
import { getAvailableInteractions } from '@paralleax/shared';
import { getVisibleChoices } from '../simulation/getVisibleChoices';
import { interactionLabelForAuthoring } from '../../story/interactionTitlePresentation';
import {
  useCurrentStoryInteraction,
  useStoryPlayerCommentContext,
  useStoryPlayerSceneContext,
  useStoryPlayerTriggerContext,
} from './useStoryPlayerContext';
import type { useStoryPlayerBaseState } from './useStoryPlayerBaseState';
import type { useStoryPlayerRuntimeState } from './useStoryPlayerRuntimeState';
import { useStoryPlayerConditionalTextState } from './useStoryPlayerConditionalTextState';

type PlayerBaseState = ReturnType<typeof useStoryPlayerBaseState>;
type PlayerRuntimeState = ReturnType<typeof useStoryPlayerRuntimeState>;

export function useStoryPlayerPresentationState(
  base: PlayerBaseState,
  runtime: PlayerRuntimeState,
) {
  const contexts = useStoryPlayerContexts(base, runtime);
  const { current, sceneContext, triggerContext } = contexts;
  const choices = useStoryPlayerChoiceState({
    base,
    runtime,
    current,
    sceneContext,
    triggerContext,
  });
  const conditionalText = useStoryPlayerConditionalTextState({
    story: base.story,
    current,
    base,
    availableChoiceIds: choices.availableChoiceIds,
    ownedItemDefinitionIds: sceneContext.ownedItemDefinitionIds,
    triggerEvaluationContext: triggerContext.triggerEvaluationContext,
  });
  const interactionLinkTargets = useMemo(
    () =>
      base.story && current
        ? base.story.interactions
            .filter(({ id }) => id !== current.id)
            .map((interaction) => ({
              ...interaction,
              title: interactionLabelForAuthoring(interaction),
            }))
        : [],
    [base.story, current],
  );
  useChoiceEditingFocus(base.editingChoiceId, base.editingChoiceInputRef);
  return {
    ...contexts,
    ...choices,
    ...conditionalText,
    interactionLinkTargets,
  };
}

function useStoryPlayerContexts(base: PlayerBaseState, runtime: PlayerRuntimeState) {
  const current = useCurrentStoryInteraction(base.story, base.currentId);
  const commentContext = useStoryPlayerCommentContext({
    storyId: base.storyId,
    story: base.story,
    current,
    authenticated: base.authenticated,
    isSimulationMode: base.isSimulationMode,
    currentUserId: base.currentUserId,
  });
  const sceneContext = useStoryPlayerSceneContext({
    story: base.story,
    current,
    ownedItemIds: base.ownedItemIds,
    runtimeSliceMatchesRequest: runtime.runtimeSliceMatchesRequest,
    playableCharacterId: base.playableCharacterId,
    currentLocationId: base.currentLocationId,
  });
  const triggerContext = useStoryPlayerTriggerContext({
    stepStartedAt: base.stepStartedAt,
    journeyLength: base.journey.length,
    randomSeed: base.randomSeed,
    timerNow: base.timerNow,
  });
  return {
    current,
    ...commentContext,
    ...sceneContext,
    sceneContext,
    ...triggerContext,
    triggerContext,
  };
}

function useStoryPlayerChoiceState({
  base,
  runtime,
  current,
  sceneContext,
  triggerContext,
}: {
  base: PlayerBaseState;
  runtime: PlayerRuntimeState;
  current: ReturnType<typeof useCurrentStoryInteraction>;
  sceneContext: ReturnType<typeof useStoryPlayerSceneContext>;
  triggerContext: ReturnType<typeof useStoryPlayerTriggerContext>;
}) {
  const choices = useAvailableChoices({ base, runtime, current, sceneContext, triggerContext });
  const availableChoiceIds = useMemo(() => new Set(choices.map(({ id }) => id)), [choices]);
  const visibleChoices = useVisibleChoices({
    story: base.story,
    choices,
    isSimulationMode: base.isSimulationMode,
    runtimeSliceReady: runtime.runtimeSliceReady,
    availableChoiceIds,
    currentInteraction: current,
    visited: base.visited,
    currentLocationId: base.currentLocationId,
    currentDateTime: base.currentDateTime,
    currentCharacterIds: current?.characterIds ?? [],
    statValues: base.statValues,
    ownedItemDefinitionIds: sceneContext.ownedItemDefinitionIds,
    itemStatValues: base.itemStatValues,
    evaluationContext: triggerContext.triggerEvaluationContext,
    t: base.t,
  });
  useChoiceTimerEffects(visibleChoices, base.setTimerNow);
  return { choices, availableChoiceIds, visibleChoices };
}

function useAvailableChoices({
  base,
  runtime,
  current,
  sceneContext,
  triggerContext,
}: {
  base: PlayerBaseState;
  runtime: PlayerRuntimeState;
  current: ReturnType<typeof useCurrentStoryInteraction>;
  sceneContext: ReturnType<typeof useStoryPlayerSceneContext>;
  triggerContext: ReturnType<typeof useStoryPlayerTriggerContext>;
}) {
  const options = useAvailableChoiceOptions({
    base,
    runtime,
    current,
    sceneContext,
    triggerContext,
  });
  return useMemo(
    () =>
      options.story && options.runtimeSliceReady
        ? getAvailableInteractions(
            options.story,
            options.currentId,
            options.visited,
            options.currentLocationId,
            options.currentCharacterIds,
            options.statValues,
            options.currentDateTime,
            options.ownedItemDefinitionIds,
            options.itemStatValues,
            options.evaluationContext,
          )
        : [],
    [options],
  );
}

function useAvailableChoiceOptions({
  base,
  runtime,
  current,
  sceneContext,
  triggerContext,
}: {
  base: PlayerBaseState;
  runtime: PlayerRuntimeState;
  current: ReturnType<typeof useCurrentStoryInteraction>;
  sceneContext: ReturnType<typeof useStoryPlayerSceneContext>;
  triggerContext: ReturnType<typeof useStoryPlayerTriggerContext>;
}) {
  const currentCharacterIds = useMemo(() => current?.characterIds ?? [], [current?.characterIds]);
  return useMemo(
    () => ({
      story: base.story,
      runtimeSliceReady: runtime.runtimeSliceReady,
      currentId: current?.id ?? null,
      currentCharacterIds,
      visited: base.visited,
      currentLocationId: base.currentLocationId,
      statValues: base.statValues,
      currentDateTime: base.currentDateTime,
      ownedItemDefinitionIds: sceneContext.ownedItemDefinitionIds,
      itemStatValues: base.itemStatValues,
      evaluationContext: triggerContext.triggerEvaluationContext,
    }),
    [
      base.currentDateTime,
      base.currentLocationId,
      base.itemStatValues,
      base.statValues,
      base.story,
      base.visited,
      current?.id,
      currentCharacterIds,
      runtime.runtimeSliceReady,
      sceneContext.ownedItemDefinitionIds,
      triggerContext.triggerEvaluationContext,
    ],
  );
}

function useVisibleChoices(options: Parameters<typeof getVisibleChoices>[0]) {
  const stableOptions = useStableVisibleChoiceOptions(options);
  return useMemo(() => getVisibleChoices(stableOptions), [stableOptions]);
}

function useStableVisibleChoiceOptions(options: Parameters<typeof getVisibleChoices>[0]) {
  const choiceState = useStableVisibleChoiceCore(options);
  const readerState = useStableVisibleChoiceReaderState(options);
  return { ...choiceState, ...readerState };
}

function useStableVisibleChoiceCore(options: Parameters<typeof getVisibleChoices>[0]) {
  const {
    story,
    choices,
    isSimulationMode,
    runtimeSliceReady,
    availableChoiceIds,
    currentInteraction,
  } = options;
  return useMemo(
    () => ({
      story,
      choices,
      isSimulationMode,
      runtimeSliceReady,
      availableChoiceIds,
      currentInteraction,
    }),
    [story, choices, isSimulationMode, runtimeSliceReady, availableChoiceIds, currentInteraction],
  );
}

function useStableVisibleChoiceReaderState(options: Parameters<typeof getVisibleChoices>[0]) {
  const {
    visited,
    currentLocationId,
    currentDateTime,
    currentCharacterIds,
    statValues,
    ownedItemDefinitionIds,
    itemStatValues,
    evaluationContext,
    t,
  } = options;
  return useMemo(
    () => ({
      visited,
      currentLocationId,
      currentDateTime,
      currentCharacterIds,
      statValues,
      ownedItemDefinitionIds,
      itemStatValues,
      evaluationContext,
      t,
    }),
    [
      visited,
      currentLocationId,
      currentDateTime,
      currentCharacterIds,
      statValues,
      ownedItemDefinitionIds,
      itemStatValues,
      evaluationContext,
      t,
    ],
  );
}

function useChoiceTimerEffects(
  visibleChoices: ReturnType<typeof useStoryPlayerChoiceState>['visibleChoices'],
  setTimerNow: PlayerBaseState['setTimerNow'],
) {
  useEffect(() => {
    const nextExpiration = findNextChoiceExpiration(visibleChoices);
    if (nextExpiration === undefined) {
      return;
    }
    const timeout = window.setTimeout(
      () => {
        setTimerNow(Date.now());
      },
      Math.max(1, Math.ceil(nextExpiration) + 20),
    );
    return () => {
      window.clearTimeout(timeout);
    };
  }, [setTimerNow, visibleChoices]);
  useEffect(() => {
    const synchronizeTimer = () => {
      setTimerNow(Date.now());
    };
    window.addEventListener('focus', synchronizeTimer);
    document.addEventListener('visibilitychange', synchronizeTimer);
    return () => {
      window.removeEventListener('focus', synchronizeTimer);
      document.removeEventListener('visibilitychange', synchronizeTimer);
    };
  }, [setTimerNow]);
}

function findNextChoiceExpiration(
  choices: ReturnType<typeof useStoryPlayerChoiceState>['visibleChoices'],
) {
  return choices.reduce<number | undefined>((next, { timerState }) => {
    if (!timerState || timerState.expired || timerState.remainingTimeMs <= 0) {
      return next;
    }
    return next === undefined
      ? timerState.remainingTimeMs
      : Math.min(next, timerState.remainingTimeMs);
  }, undefined);
}

function useChoiceEditingFocus(
  editingChoiceId: string | undefined,
  editingChoiceInputRef: PlayerBaseState['editingChoiceInputRef'],
) {
  useEffect(() => {
    editingChoiceInputRef.current?.focus();
    editingChoiceInputRef.current?.select();
  }, [editingChoiceId, editingChoiceInputRef]);
}
