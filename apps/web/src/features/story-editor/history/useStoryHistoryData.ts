import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import type { StoryHistory } from '@paralleax/shared';
import { api } from '../../../api';
import type { OptimisticGraphHistoryChange } from '../persistence/storyPersistenceTypes';
import {
  emptyHistory,
  maximumOptimisticGraphHistory,
  type OptimisticGraphHistoryEntry,
  type OptimisticAction,
  type HistoryAction,
  type StoryHistoryOperations,
} from './storyHistoryTypes';

interface StoryHistoryDataDependencies {
  storyId: string;
  story: { id: string; revision?: number; capabilities?: { canEdit?: boolean } } | undefined;
}

export function useStoryHistoryData({ storyId, story }: StoryHistoryDataDependencies) {
  const [history, setHistory] = useState<StoryHistory>(emptyHistory);
  const operations = useStoryHistoryOperations();

  useLoadStoryHistory({ storyId, story, operations, setHistory });
  const markLocalChange = useMarkLocalChange({ operations, setHistory });
  const refreshHistory = useRefreshStoryHistory({ storyId, story, operations, setHistory });

  return { history, setHistory, operations, markLocalChange, refreshHistory };
}

function useStoryHistoryOperations(): StoryHistoryOperations {
  const loading = useHistoryLoadingOperations();
  const optimistic = useOptimisticHistoryOperations();
  return useMemo(() => ({ ...loading, ...optimistic }), [loading, optimistic]);
}

function useHistoryLoadingOperations(): Pick<
  StoryHistoryOperations,
  | 'resetUnavailableStory'
  | 'startLoad'
  | 'cancelLoads'
  | 'isCurrentLoad'
  | 'isLoadedRevision'
  | 'getLocalChangeVersion'
  | 'markLocalChangeVersion'
  | 'consumeLocalRevision'
  | 'recordLocalRevision'
  | 'setLoadedRevision'
  | 'setLoadedRevisionKey'
> {
  const state = useRef({
    loadAttempt: 0,
    loadedRevision: undefined as string | undefined,
    localRevisions: new Set<number>(),
    localChangeVersion: 0,
  });

  return useMemo(
    () => ({
      resetUnavailableStory() {
        state.current.loadedRevision = undefined;
        state.current.localRevisions.clear();
      },
      startLoad: () => ++state.current.loadAttempt,
      cancelLoads() {
        state.current.loadAttempt += 1;
      },
      isCurrentLoad: (attempt: number) => attempt === state.current.loadAttempt,
      isLoadedRevision: (revisionKey: string) => state.current.loadedRevision === revisionKey,
      getLocalChangeVersion: () => state.current.localChangeVersion,
      markLocalChangeVersion() {
        state.current.localChangeVersion += 1;
      },
      consumeLocalRevision: (revision: number) => state.current.localRevisions.delete(revision),
      recordLocalRevision(revision: number) {
        state.current.localRevisions.add(revision);
      },
      setLoadedRevision(id: string, revision: number | undefined) {
        state.current.loadedRevision = storyRevisionKey(id, revision);
      },
      setLoadedRevisionKey(revisionKey: string) {
        state.current.loadedRevision = revisionKey;
      },
    }),
    [],
  );
}

function useOptimisticHistoryOperations(): Pick<
  StoryHistoryOperations,
  | 'clearOptimisticGraphHistory'
  | 'recordOptimisticChange'
  | 'beginOptimisticAction'
  | 'reconcileOptimisticAction'
> {
  const state = useRef({
    undo: [] as OptimisticGraphHistoryEntry[],
    redo: [] as OptimisticGraphHistoryEntry[],
  });

  return useMemo(() => {
    const clearOptimisticGraphHistory = () => {
      state.current.undo = [];
      state.current.redo = [];
    };
    return {
      clearOptimisticGraphHistory,
      recordOptimisticChange(revision: number | undefined, change?: OptimisticGraphHistoryChange) {
        if (revision === undefined || !change) {
          clearOptimisticGraphHistory();
          return;
        }
        state.current.undo = appendOptimisticChange(state.current.undo, change, revision);
        state.current.redo = [];
      },
      beginOptimisticAction(action: HistoryAction) {
        const stack = action === 'undo' ? state.current.undo : state.current.redo;
        const change = stack.at(-1);
        return { change, patch: change?.[action] };
      },
      reconcileOptimisticAction(
        action: HistoryAction,
        optimistic: OptimisticAction,
        result: OptimisticAction['patch'],
      ) {
        const { change, patch } = optimistic;
        if (!change || !patch || !result || !graphPositionPatchesEqual(patch, result)) {
          clearOptimisticGraphHistory();
          return;
        }
        const sourceStack = action === 'undo' ? state.current.undo : state.current.redo;
        sourceStack.pop();
        const destinationStack = action === 'undo' ? state.current.redo : state.current.undo;
        destinationStack.push(change);
      },
    };
  }, []);
}

function appendOptimisticChange(
  current: OptimisticGraphHistoryEntry[],
  change: OptimisticGraphHistoryChange,
  revision: number,
) {
  return [...current.filter((entry) => entry.revision !== revision), { ...change, revision }]
    .sort((left, right) => left.revision - right.revision)
    .slice(-maximumOptimisticGraphHistory);
}

function useLoadStoryHistory({
  storyId,
  story,
  operations,
  setHistory,
}: StoryHistoryDataDependencies & {
  operations: StoryHistoryOperations;
  setHistory: Dispatch<SetStateAction<StoryHistory>>;
}) {
  useEffect(() => {
    if (story?.capabilities?.canEdit !== true || story.id !== storyId) {
      operations.resetUnavailableStory();
      return;
    }

    const revisionKey = storyRevisionKey(story.id, story.revision);
    if (shouldSkipHistoryLoad(operations, story.revision, revisionKey)) {
      return;
    }

    operations.clearOptimisticGraphHistory();
    const attempt = operations.startLoad();
    const localChangeVersion = operations.getLocalChangeVersion();
    void loadHistory({ storyId, revisionKey, attempt, localChangeVersion, operations, setHistory });
    return operations.cancelLoads;
  }, [operations, setHistory, story?.capabilities?.canEdit, story?.id, story?.revision, storyId]);
}

function shouldSkipHistoryLoad(
  operations: StoryHistoryOperations,
  revision: number | undefined,
  revisionKey: string,
) {
  if (operations.isLoadedRevision(revisionKey)) {
    return true;
  }
  if (revision === undefined || !operations.consumeLocalRevision(revision)) {
    return false;
  }
  operations.setLoadedRevisionKey(revisionKey);
  return true;
}

async function loadHistory({
  storyId,
  revisionKey,
  attempt,
  localChangeVersion,
  operations,
  setHistory,
}: {
  storyId: string;
  revisionKey: string;
  attempt: number;
  localChangeVersion: number;
  operations: StoryHistoryOperations;
  setHistory: Dispatch<SetStateAction<StoryHistory>>;
}) {
  try {
    const next = await api.getStoryHistory(storyId);
    if (!operations.isCurrentLoad(attempt)) {
      return;
    }
    operations.setLoadedRevisionKey(revisionKey);
    setHistory(
      operations.getLocalChangeVersion() === localChangeVersion ? next : { ...next, canUndo: true },
    );
  } catch {
    if (operations.isCurrentLoad(attempt)) {
      setHistory(emptyHistory);
    }
  }
}

function useMarkLocalChange({
  operations,
  setHistory,
}: {
  operations: StoryHistoryOperations;
  setHistory: Dispatch<SetStateAction<StoryHistory>>;
}) {
  return useCallback(
    (revision?: number, graphHistoryChange?: OptimisticGraphHistoryChange) => {
      operations.markLocalChangeVersion();
      if (revision !== undefined) {
        operations.recordLocalRevision(revision);
      }
      operations.recordOptimisticChange(revision, graphHistoryChange);
      setHistory((current) => (current.canUndo ? current : { ...current, canUndo: true }));
    },
    [operations, setHistory],
  );
}

function useRefreshStoryHistory({
  storyId,
  story,
  operations,
  setHistory,
}: StoryHistoryDataDependencies & {
  operations: StoryHistoryOperations;
  setHistory: Dispatch<SetStateAction<StoryHistory>>;
}) {
  return useCallback(async () => {
    if (story?.capabilities?.canEdit !== true || story.id !== storyId) {
      return;
    }
    const attempt = operations.startLoad();
    await fetchRefreshedHistory({ story, storyId, operations, setHistory, attempt });
  }, [operations, setHistory, story, storyId]);
}

async function fetchRefreshedHistory({
  story,
  storyId,
  operations,
  setHistory,
  attempt,
}: {
  story: NonNullable<StoryHistoryDataDependencies['story']>;
  storyId: string;
  operations: StoryHistoryOperations;
  setHistory: Dispatch<SetStateAction<StoryHistory>>;
  attempt: number;
}) {
  try {
    const next = await api.getStoryHistory(storyId);
    if (!operations.isCurrentLoad(attempt)) {
      return;
    }
    operations.setLoadedRevision(story.id, story.revision);
    setHistory(next);
  } catch {
    if (operations.isCurrentLoad(attempt)) {
      setHistory(emptyHistory);
    }
  }
}

function storyRevisionKey(storyId: string, revision: number | undefined) {
  return `${storyId}:${revision ?? 'legacy'}`;
}

function graphPositionPatchesEqual(
  left: OptimisticGraphHistoryChange['undo'],
  right: OptimisticGraphHistoryChange['undo'],
): boolean {
  const leftEntries = graphPositionPatchEntries(left);
  const rightEntries = graphPositionPatchEntries(right);
  return (
    leftEntries.length === rightEntries.length &&
    leftEntries.every((entry, index) => entry === rightEntries[index])
  );
}

function graphPositionPatchEntries(patch: OptimisticGraphHistoryChange['undo']): string[] {
  return [
    ...patch.interactionUpdates.map(({ interactionId, position }) =>
      JSON.stringify(['interaction', interactionId, position.x, position.y]),
    ),
    ...patch.triggerUpdates.flatMap(({ interactionId, triggerIds, position }) =>
      triggerIds.map((triggerId) =>
        JSON.stringify([
          'trigger',
          interactionId,
          triggerId,
          position?.x ?? null,
          position?.y ?? null,
        ]),
      ),
    ),
  ].sort();
}
