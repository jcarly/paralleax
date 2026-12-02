import { getTriggerTimerSeconds } from '@paralleax/shared';
import type { StoryPlayerRuntimeLoadResult } from '../loadStoryPlayerRuntime';
import type { useReaderProgressPersistence } from '../useReaderProgressPersistence';
import { createReaderRandomSeed, type useReaderSessionState } from '../useReaderSessionState';

type ReplaySession = ReturnType<typeof useReaderSessionState>['replay'];
type SaveProgress = ReturnType<typeof useReaderProgressPersistence>['save'];

export function initializeStoryPlayerSession({
  result,
  replaySession,
  saveProgress,
}: {
  result: StoryPlayerRuntimeLoadResult;
  replaySession: ReplaySession;
  saveProgress: SaveProgress;
}) {
  const { positioned, progress, effectiveStartInteractionId, loadedProgressMode } = result;
  const restoredSession = progress
    ? replaySession(
        positioned,
        progress.state.journeyInteractionIds,
        progress.state.ownedItemIds,
        progress.state.randomSeed ?? createReaderRandomSeed(),
        progress.state.stepStartedAt,
      )
    : undefined;
  const nextJourney =
    restoredSession?.journeyInteractionIds ?? getInitialJourney(effectiveStartInteractionId);

  saveInitialProgress({
    positioned,
    progress,
    journey: nextJourney,
    loadedProgressMode,
    restoredSession,
    replaySession,
    saveProgress,
  });

  return { nextJourney, hasSavedProgress: Boolean(progress) };
}

function getInitialJourney(startInteractionId: string | null) {
  return startInteractionId !== null && startInteractionId !== '' ? [startInteractionId] : [];
}

function saveInitialProgress({
  positioned,
  progress,
  journey,
  loadedProgressMode,
  restoredSession,
  replaySession,
  saveProgress,
}: {
  positioned: StoryPlayerRuntimeLoadResult['positioned'];
  progress: StoryPlayerRuntimeLoadResult['progress'];
  journey: string[];
  loadedProgressMode: StoryPlayerRuntimeLoadResult['loadedProgressMode'];
  restoredSession: ReturnType<ReplaySession> | undefined;
  replaySession: ReplaySession;
  saveProgress: SaveProgress;
}) {
  if (restoredSession) {
    if (needsStepStartRepair(progress)) {
      saveProgress(restoredSession, loadedProgressMode);
    }
    return;
  }

  const newSession = replaySession(positioned, journey, [], createReaderRandomSeed());
  if (shouldSaveNewSession(positioned, journey)) {
    saveProgress(newSession, loadedProgressMode);
  }
}

function needsStepStartRepair(progress: StoryPlayerRuntimeLoadResult['progress']) {
  return (
    (progress?.state.stepStartedAt?.length ?? 0) !==
    (progress?.state.journeyInteractionIds.length ?? 0) + 1
  );
}

function shouldSaveNewSession(
  story: StoryPlayerRuntimeLoadResult['positioned'],
  journey: string[],
) {
  return (
    journey.length === 0 &&
    story.interactions.some((interaction) =>
      interaction.triggers.some((trigger) => getTriggerTimerSeconds(trigger) !== null),
    )
  );
}
