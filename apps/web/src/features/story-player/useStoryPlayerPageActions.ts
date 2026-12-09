import { useCallback } from 'react';
import type { useStoryPlayerBaseState } from './runtime/useStoryPlayerBaseState';
import type { useStoryPlayerRuntimeState } from './runtime/useStoryPlayerRuntimeState';
import type { useStoryPlayerPresentationState } from './runtime/useStoryPlayerPresentationState';
import type { useStoryPlayerRealtimeState } from './runtime/useStoryPlayerRealtimeState';
import { useReaderChoiceNavigation } from './navigation/useReaderChoiceNavigation';
import { useStoryPlayerNavigationActions } from './navigation/useStoryPlayerNavigationActions';
import { useAutomaticReaderTransitions } from './navigation/useAutomaticReaderTransitions';
import { useSimulationAuthoringCommands } from './simulation/useSimulationAuthoringCommands';
import { useStoryPlayerBodyEditing } from './runtime/useStoryPlayerBodyEditing';
import { useSimulationArrivals } from './simulation/useSimulationArrivals';

type PlayerBaseState = ReturnType<typeof useStoryPlayerBaseState>;
type PlayerRuntimeState = ReturnType<typeof useStoryPlayerRuntimeState>;
type PlayerPresentationState = ReturnType<typeof useStoryPlayerPresentationState>;
type PlayerRealtimeState = ReturnType<typeof useStoryPlayerRealtimeState>;

export function useStoryPlayerPageActions(
  base: PlayerBaseState,
  runtime: PlayerRuntimeState,
  presentation: PlayerPresentationState,
  realtime: PlayerRealtimeState,
) {
  const simulationArrivals = useSimulationArrivals();
  const choiceActions = useStoryPlayerChoiceActions(base, runtime, presentation);
  const authoringActions = useStoryPlayerAuthoringActions(base, presentation, realtime);
  const navigationActions = useStoryPlayerNavigationActions(
    getNavigationOptions(base, presentation, runtime),
  );
  const commentsActions = useReaderCommentActions(base, presentation);
  return {
    simulationArrivals,
    ...choiceActions,
    ...authoringActions,
    ...navigationActions,
    ...commentsActions,
  };
}

function useStoryPlayerChoiceActions(
  base: PlayerBaseState,
  runtime: PlayerRuntimeState,
  presentation: PlayerPresentationState,
) {
  const choose = useReaderChoiceNavigation({
    story: base.story,
    current: presentation.current,
    visited: base.visited,
    currentLocationId: base.currentLocationId,
    currentDateTime: base.currentDateTime,
    statValues: base.statValues,
    ownedItemDefinitionIds: presentation.ownedItemDefinitionIds,
    itemStatValues: base.itemStatValues,
    randomSeed: base.randomSeed,
    journeyLength: base.journey.length,
    currentStepStartedAt: presentation.currentStepStartedAt,
    isSimulationMode: base.isSimulationMode,
    forceUnavailableOptions: base.forceUnavailableOptions,
    resetAutomaticTransitions: base.resetAutomaticTransitions,
    commitChoiceStep: base.commitChoiceStep,
    cancelCommentDraft: presentation.comments.cancelDraft,
    selectCommentThread: presentation.comments.selectThread,
    setTimerNow: base.setTimerNow,
    advanceSession: base.advanceSession,
    saveProgress: base.save,
  });
  const isCurrentInteractionPassingThrough = useStoryPlayerAutomaticTransitions(
    base,
    runtime,
    presentation,
    choose,
  );
  return { choose, isCurrentInteractionPassingThrough };
}

function useStoryPlayerAutomaticTransitions(
  base: PlayerBaseState,
  runtime: PlayerRuntimeState,
  presentation: PlayerPresentationState,
  choose: ReturnType<typeof useReaderChoiceNavigation>,
) {
  return useAutomaticReaderTransitions({
    isSimulationMode: base.isSimulationMode,
    loadedKey: runtime.loadedKey,
    loadKey: base.loadKey,
    runtimeSliceReady: runtime.runtimeSliceReady,
    hasRuntimeSliceError: Boolean(runtime.runtimeOptionsError),
    journeyLength: base.journey.length,
    playableCharacterCount: presentation.playableCharacters.length,
    playedCharacterId: presentation.playedCharacter?.id,
    choices: presentation.choices,
    choose,
    current: presentation.current,
    currentStepStartedAt: presentation.currentStepStartedAt,
    story: base.story,
    conditionalTextState: presentation.conditionalTextState,
    conditionalTextBlockState: presentation.conditionalTextBlockState,
    statValues: base.statValues,
    itemStatValues: base.itemStatValues,
    isAutomaticStepBlocked: base.isAutomaticStepBlocked,
    canContinueAutomaticPath: base.canContinueAutomaticPath,
    clearAutomaticPath: base.clearAutomaticPath,
    continueAutomaticPath: base.continueAutomaticPath,
  });
}

function useStoryPlayerAuthoringActions(
  base: PlayerBaseState,
  presentation: PlayerPresentationState,
  realtime: PlayerRealtimeState,
) {
  const commands = useSimulationAuthoringCommands({
    storyId: base.storyId,
    story: base.story,
    current: presentation.current,
    setStory: base.setStory,
    setEditingChoiceId: base.setEditingChoiceId,
    runMutation: base.simulationMutations.run,
    getCurrentSession: base.getCurrentReaderSession,
    applyReloadedStory: realtime.applyReloadedStory,
  });
  const bodyEditing = useStoryPlayerBodyEditing({
    current: presentation.current,
    patchCurrentInteraction: commands.patchCurrentInteraction,
    saveCurrentInteraction: commands.saveCurrentInteraction,
  });
  return { ...commands, ...bodyEditing };
}

function getNavigationOptions(
  base: PlayerBaseState,
  presentation: PlayerPresentationState,
  runtime: PlayerRuntimeState,
) {
  return {
    story: base.story,
    journey: base.journey,
    randomSeed: base.randomSeed,
    stepStartedAt: base.stepStartedAt,
    startInteractionId: base.startInteractionId,
    replaySession: base.replaySession,
    saveProgress: base.save,
    resetProgress: base.reset,
    setStory: base.setStory,
    resetForNewStory: base.resetForNewStory,
    clearChoiceCommit: base.clearChoiceCommit,
    resetAutomaticTransitions: base.resetAutomaticTransitions,
    incrementNavigationVersion: base.incrementNavigationVersion,
    cancelCommentDraft: presentation.comments.cancelDraft,
    selectCommentThread: presentation.comments.selectThread,
    directStartAutosavedKeyRef: base.directStartAutosavedKey,
    setTimerNow: base.setTimerNow,
    setPlayableCharacterId: base.setPlayableCharacterId,
    setForceUnavailableOptions: base.setForceUnavailableOptions,
    markRuntimeSliceLoaded: runtime.markRuntimeSliceLoaded,
  };
}

function useReaderCommentActions(base: PlayerBaseState, presentation: PlayerPresentationState) {
  const { setCommentsOpen, t } = base;
  const { canUseReaderComments, comments, current } = presentation;
  const startReaderComment = useCallback(() => {
    if (!canUseReaderComments || !current) {
      return;
    }
    comments.selectThread(undefined);
    comments.startThread({
      kind: 'entity',
      targetType: 'interaction',
      targetId: current.id,
    });
    setCommentsOpen(true);
  }, [canUseReaderComments, comments, current, setCommentsOpen]);
  const deleteReaderComment = useCallback(
    async (threadId: string) => {
      if (!window.confirm(t('comments.confirmDelete'))) {
        return;
      }
      return comments.deleteThread(threadId);
    },
    [comments, t],
  );
  return { startReaderComment, deleteReaderComment };
}
