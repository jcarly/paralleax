import { useCallback, type Dispatch, type SetStateAction } from 'react';
import type { ReaderSave, Story } from '@paralleax/shared';
import { restoreReaderSave } from './restoreReaderSave';
import { transitionPlayerInteraction } from './transitionPlayerInteraction';
import type { useReaderProgressPersistence } from '../useReaderProgressPersistence';
import { createReaderRandomSeed, type useReaderSessionState } from '../useReaderSessionState';

type ReplaySession = ReturnType<typeof useReaderSessionState>['replay'];
type SaveProgress = ReturnType<typeof useReaderProgressPersistence>['save'];
type ResetProgress = ReturnType<typeof useReaderProgressPersistence>['reset'];
type ReaderNavigationOptions = {
  story: Story | undefined;
  journey: string[];
  randomSeed: string;
  stepStartedAt: string[];
  startInteractionId: string | null;
  replaySession: ReplaySession;
  saveProgress: SaveProgress;
  resetProgress: ResetProgress;
  setStory: Dispatch<SetStateAction<Story | undefined>>;
  resetForNewStory: () => void;
  clearChoiceCommit: () => void;
  resetAutomaticTransitions: () => void;
  incrementNavigationVersion: () => void;
  cancelCommentDraft: () => void;
  selectCommentThread: (threadId: string | undefined) => void;
  directStartAutosavedKeyRef: { current: string };
  setTimerNow: Dispatch<SetStateAction<number>>;
  setPlayableCharacterId: Dispatch<SetStateAction<string | undefined>>;
  setForceUnavailableOptions: Dispatch<SetStateAction<boolean>>;
  markRuntimeSliceLoaded: (
    story: Pick<Story, 'revision'>,
    currentInteractionId: string | null,
    journeyInteractionIds: readonly string[],
    options?: { clearFailure?: boolean },
  ) => void;
};

export function useStoryPlayerNavigationActions(options: ReaderNavigationOptions) {
  const restart = useReaderRestartAction(options);
  const stepBack = useReaderStepBackAction(options);
  const loadSave = useReaderSaveLoadingAction(options);
  return { restart, stepBack, loadSave };
}

function useReaderRestartAction(options: ReaderNavigationOptions) {
  return useCallback(() => {
    restartReader(options);
  }, [options]);
}

function restartReader({
  story,
  startInteractionId,
  replaySession,
  resetProgress,
  cancelCommentDraft,
  selectCommentThread,
  directStartAutosavedKeyRef,
  clearChoiceCommit,
  resetAutomaticTransitions,
  incrementNavigationVersion,
  setTimerNow,
  setPlayableCharacterId,
  setForceUnavailableOptions,
}: ReaderNavigationOptions) {
  transitionPlayerInteraction(() => {
    cancelCommentDraft();
    selectCommentThread(undefined);
    directStartAutosavedKeyRef.current = '';
    clearChoiceCommit();
    resetAutomaticTransitions();
    incrementNavigationVersion();
    setTimerNow(Date.now());
    if (story) {
      replaySession(
        story,
        startInteractionId !== null && startInteractionId !== '' ? [startInteractionId] : [],
        [],
        createReaderRandomSeed(),
      );
    }
    setPlayableCharacterId(undefined);
    setForceUnavailableOptions(false);
    resetProgress();
  });
}

function useReaderStepBackAction({
  journey,
  story,
  randomSeed,
  stepStartedAt,
  replaySession,
  saveProgress,
  clearChoiceCommit,
  incrementNavigationVersion,
  setTimerNow,
}: ReaderNavigationOptions) {
  return useCallback(() => {
    if (journey.length <= 1) {
      return;
    }
    transitionPlayerInteraction(() => {
      clearChoiceCommit();
      incrementNavigationVersion();
      const nextJourney = journey.slice(0, -1);
      setTimerNow(Date.now());
      if (story) {
        saveProgress(
          replaySession(
            story,
            nextJourney,
            [],
            randomSeed,
            stepStartedAt.slice(0, nextJourney.length + 1),
          ),
        );
      }
    });
  }, [
    clearChoiceCommit,
    incrementNavigationVersion,
    journey,
    randomSeed,
    replaySession,
    saveProgress,
    setTimerNow,
    stepStartedAt,
    story,
  ]);
}

function useReaderSaveLoadingAction({
  story,
  replaySession,
  resetForNewStory,
  incrementNavigationVersion,
  setTimerNow,
  markRuntimeSliceLoaded,
  setPlayableCharacterId,
  setStory,
  saveProgress,
}: ReaderNavigationOptions) {
  return useCallback(
    async (save: ReaderSave) => {
      if (!story) {
        return;
      }
      resetForNewStory();
      incrementNavigationVersion();
      setTimerNow(Date.now());
      const { story: loadedStory, session: nextSession } = await restoreReaderSave({
        story,
        save,
        randomSeed: save.state.randomSeed ?? createReaderRandomSeed(),
        replaySession,
      });
      transitionPlayerInteraction(() => {
        setStoryAfterSave({
          loadedStory,
          nextSession,
          markRuntimeSliceLoaded,
          setPlayableCharacterId,
          setStory,
          saveProgress,
        });
      });
    },
    [
      incrementNavigationVersion,
      markRuntimeSliceLoaded,
      replaySession,
      resetForNewStory,
      saveProgress,
      setStory,
      setPlayableCharacterId,
      setTimerNow,
      story,
    ],
  );
}

function setStoryAfterSave({
  loadedStory,
  nextSession,
  markRuntimeSliceLoaded,
  setPlayableCharacterId,
  setStory,
  saveProgress,
}: {
  loadedStory: Story;
  nextSession: ReturnType<ReplaySession>;
  markRuntimeSliceLoaded: ReaderNavigationOptions['markRuntimeSliceLoaded'];
  setPlayableCharacterId: ReaderNavigationOptions['setPlayableCharacterId'];
  setStory: ReaderNavigationOptions['setStory'];
  saveProgress: SaveProgress;
}) {
  setStory(loadedStory);
  markRuntimeSliceLoaded(
    loadedStory,
    nextSession.currentInteractionId,
    nextSession.journeyInteractionIds,
    { clearFailure: false },
  );
  setPlayableCharacterId(
    nextSession.journeyInteractionIds.length > 0
      ? loadedStory.characters?.find(({ isPlayable }) => isPlayable === true)?.id
      : undefined,
  );
  saveProgress(nextSession);
}
