import { useCallback, type Dispatch, type SetStateAction } from 'react';
import type {
  Story,
  StoryGraphPositionPatch,
  StoryHistory,
  StoryHistoryMutationResult,
} from '@paralleax/shared';
import { api } from '../../../api';
import type { TrackStorySave } from '../persistence/storyPersistenceTypes';
import type { HistoryAction, OptimisticAction, StoryHistoryOperations } from './storyHistoryTypes';

interface StoryHistoryActionsDependencies {
  storyId: string;
  applyGraphPositions: (
    patch: StoryGraphPositionPatch,
    mutation?: { revision: number; updatedAt: string },
  ) => void;
  replaceStory: (story: Story) => void;
  trackSave: TrackStorySave;
  operations: StoryHistoryOperations;
  setHistory: Dispatch<SetStateAction<StoryHistory>>;
  setBusy: Dispatch<SetStateAction<boolean>>;
  busy: boolean;
}

export function useStoryHistoryActions({
  storyId,
  applyGraphPositions,
  replaceStory,
  trackSave,
  operations,
  setHistory,
  setBusy,
  busy,
}: StoryHistoryActionsDependencies) {
  const apply = useApplyHistoryAction({
    storyId,
    applyGraphPositions,
    replaceStory,
    trackSave,
    operations,
    setHistory,
    setBusy,
    busy,
  });

  return {
    undo: useCallback(() => apply('undo'), [apply]),
    redo: useCallback(() => apply('redo'), [apply]),
  };
}

function useApplyHistoryAction(dependencies: StoryHistoryActionsDependencies) {
  const { busy, setBusy } = dependencies;
  return useCallback(
    async (action: HistoryAction) => {
      if (busy) {
        return;
      }
      setBusy(true);
      try {
        await applyHistoryAction(action, dependencies);
      } finally {
        setBusy(false);
      }
    },
    [busy, dependencies, setBusy],
  );
}

async function applyHistoryAction(
  action: HistoryAction,
  dependencies: StoryHistoryActionsDependencies,
) {
  const optimistic = beginOptimisticAction(
    action,
    dependencies.operations,
    dependencies.applyGraphPositions,
  );
  const result = await requestHistoryAction(action, dependencies.storyId, dependencies.trackSave);
  if (!result) {
    await rollbackUnconfirmedAction({ ...dependencies, action, optimistic });
    return;
  }
  dependencies.operations.cancelLoads();
  applyHistoryResult(result, action, optimistic, dependencies);
}

function beginOptimisticAction(
  action: HistoryAction,
  operations: StoryHistoryOperations,
  applyGraphPositions: StoryHistoryActionsDependencies['applyGraphPositions'],
): OptimisticAction {
  const optimistic = operations.beginOptimisticAction(action);
  if (optimistic.patch) {
    applyGraphPositions(optimistic.patch);
  }
  return optimistic;
}

function requestHistoryAction(action: HistoryAction, storyId: string, trackSave: TrackStorySave) {
  return trackSave(() =>
    action === 'undo' ? api.undoStoryChange(storyId) : api.redoStoryChange(storyId),
  );
}

async function rollbackUnconfirmedAction({
  action,
  optimistic,
  storyId,
  operations,
  applyGraphPositions,
  replaceStory,
}: StoryHistoryActionsDependencies & { action: HistoryAction; optimistic: OptimisticAction }) {
  if (!optimistic.change) {
    return;
  }
  applyGraphPositions(inverseAction(optimistic.change, action));
  operations.clearOptimisticGraphHistory();
  try {
    replaceStory(await api.getStory(storyId));
  } catch {
    // The local rollback is still safer than leaving an unconfirmed inverse applied.
  }
}

function inverseAction(
  change: NonNullable<OptimisticAction['change']>,
  action: HistoryAction,
): StoryGraphPositionPatch {
  return change[action === 'undo' ? 'redo' : 'undo'];
}

function applyHistoryResult(
  result: StoryHistoryMutationResult,
  action: HistoryAction,
  optimistic: OptimisticAction,
  dependencies: Pick<
    StoryHistoryActionsDependencies,
    'operations' | 'setHistory' | 'applyGraphPositions' | 'replaceStory'
  >,
) {
  if ('story' in result) {
    applyStoryResult(result.story, dependencies);
  } else {
    applyGraphResult(result, action, optimistic, dependencies);
  }
  dependencies.setHistory(result.history);
}

function applyStoryResult(
  story: Story,
  {
    operations,
    replaceStory,
  }: Pick<StoryHistoryActionsDependencies, 'operations' | 'replaceStory'>,
) {
  operations.clearOptimisticGraphHistory();
  operations.setLoadedRevision(story.id, story.revision);
  replaceStory(story);
}

function applyGraphResult(
  result: Extract<StoryHistoryMutationResult, { graphPositions: StoryGraphPositionPatch }>,
  action: HistoryAction,
  optimistic: OptimisticAction,
  {
    operations,
    applyGraphPositions,
  }: Pick<StoryHistoryActionsDependencies, 'operations' | 'applyGraphPositions'>,
) {
  if (optimistic.change) {
    applyGraphPositions(inverseAction(optimistic.change, action));
  }
  operations.setLoadedRevision(result.storyId, result.revision);
  applyGraphPositions(result.graphPositions, result);
  operations.reconcileOptimisticAction(action, optimistic, result.graphPositions);
}
