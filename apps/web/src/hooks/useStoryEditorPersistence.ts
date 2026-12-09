import { useCallback, useState, type Dispatch, type SetStateAction } from 'react';
import {
  applyStoryGraphPositionPatch,
  type Story,
  type StoryGraphPositionPatch,
} from '@paralleax/shared';
import { api } from '../api';
import { useStoryContextPersistence } from '../features/story-editor/persistence/storyContextPersistence';
import { useStoryGraphPersistence } from '../features/story-editor/persistence/storyGraphPersistence';
import { useStoryGroupPersistence } from '../features/story-editor/persistence/storyGroupPersistence';
import { useStoryPersistenceLifecycle } from '../features/story-editor/persistence/useStoryPersistenceLifecycle';
import type {
  OptimisticGraphHistoryChange,
  TrackStorySave,
  TrackStorySaveOptions,
} from '../features/story-editor/persistence/storyPersistenceTypes';
import { useStoryHistory } from '../features/story-editor/history/useStoryHistory';
import {
  applyStoryMutationMetadata,
  getStoryMutationRevision,
} from '../features/story/storyMutationResults';

export function useStoryEditorPersistence(
  storyId: string,
  onConnectionConflict: (conflict: boolean) => void = () => {},
) {
  const [story, setStory] = useState<Story>();
  const lifecycle = useStoryPersistenceLifecycle({ storyId, story, setStory });
  const history = useEditorHistory(storyId, story, setStory, lifecycle);
  const trackSave = useTrackAuthoredSave(lifecycle.trackSave, history.markLocalChange);
  const actions = useStoryEditorActions({
    storyId,
    story,
    setStory,
    lifecycle,
    trackSave,
    history,
    onConnectionConflict,
  });
  return {
    story,
    setStory,
    ...storyLifecycleView(lifecycle),
    ...historyView(history),
    ...actions,
  };
}

type StoryEditorActionsContext = {
  storyId: string;
  story: Story | undefined;
  setStory: Dispatch<SetStateAction<Story | undefined>>;
  lifecycle: ReturnType<typeof useStoryPersistenceLifecycle>;
  trackSave: TrackStorySave;
  history: ReturnType<typeof useStoryHistory>;
  onConnectionConflict: (conflict: boolean) => void;
};

function useStoryEditorActions(context: StoryEditorActionsContext) {
  const graphPersistence = useStoryGraphPersistence({
    storyId: context.storyId,
    story: context.story,
    setStory: context.setStory,
    trackSave: context.trackSave,
    mergeIncomingStory: context.lifecycle.mergeIncomingStory,
    deletedTriggerIdsRef: context.lifecycle.deletedTriggerIdsRef,
    deletedTriggerInputKeysRef: context.lifecycle.deletedTriggerInputKeysRef,
    onConnectionConflict: context.onConnectionConflict,
  });
  const contextPersistence = useStoryContextPersistence({
    storyId: context.storyId,
    story: context.story,
    setStory: context.setStory,
    trackSave: context.trackSave,
  });
  const groupPersistence = useStoryGroupPersistence({
    storyId: context.storyId,
    setStory: context.setStory,
    trackSave: context.trackSave,
  });
  const metadata = useStoryMetadataActions(
    context.storyId,
    context.setStory,
    context.lifecycle.mergeIncomingStory,
    context.trackSave,
  );
  return { ...graphPersistence, ...groupPersistence, ...contextPersistence, ...metadata };
}

function useStoryMetadataActions(
  storyId: string,
  setStory: Dispatch<SetStateAction<Story | undefined>>,
  mergeIncomingStory: ReturnType<typeof useStoryPersistenceLifecycle>['mergeIncomingStory'],
  trackSave: TrackStorySave,
) {
  const renameStory = useCallback(
    async (title: string) => {
      const next = await trackSave(() => api.renameStory(storyId, title));
      if (!next) {
        return;
      }
      setStory((current) => (current ? mergeIncomingStory(current, next) : next));
    },
    [mergeIncomingStory, setStory, storyId, trackSave],
  );
  const updateStoryStartDateTime = useCallback(
    async (startDateTime: string) => {
      const next = await trackSave(() => api.updateStory(storyId, { startDateTime }));
      if (!next) {
        return false;
      }
      setStory((current) => (current ? mergeIncomingStory(current, next) : next));
      return true;
    },
    [mergeIncomingStory, setStory, storyId, trackSave],
  );
  return { renameStory, updateStoryStartDateTime };
}

function useEditorHistory(
  storyId: string,
  story: Story | undefined,
  setStory: Dispatch<SetStateAction<Story | undefined>>,
  lifecycle: ReturnType<typeof useStoryPersistenceLifecycle>,
) {
  const applyHistoryGraphPositions = useCallback(
    (patch: StoryGraphPositionPatch, mutation?: { revision: number; updatedAt: string }) => {
      setStory((current) => {
        if (current?.id !== storyId) {
          return current;
        }
        const updated = applyStoryGraphPositionPatch(current, patch);
        return mutation ? applyStoryMutationMetadata(updated, mutation) : updated;
      });
    },
    [setStory, storyId],
  );
  return useStoryHistory({
    storyId,
    story,
    replaceStory: lifecycle.replaceStory,
    applyGraphPositions: applyHistoryGraphPositions,
    trackSave: lifecycle.trackSave,
  });
}

function useTrackAuthoredSave(
  trackPersistenceSave: TrackStorySave,
  markLocalHistoryChange: (
    revision?: number,
    graphHistoryChange?: OptimisticGraphHistoryChange,
  ) => void,
): TrackStorySave {
  return useCallback(
    async <T>(operation: () => Promise<T>, options?: TrackStorySaveOptions) => {
      const result = await trackPersistenceSave(operation);
      if (result !== undefined) {
        markLocalHistoryChange(getStoryMutationRevision(result), options?.graphHistoryChange);
      }
      return result;
    },
    [markLocalHistoryChange, trackPersistenceSave],
  );
}

function historyView(history: ReturnType<typeof useStoryHistory>) {
  return {
    history: history.history,
    historyBusy: history.historyBusy,
    refreshHistory: history.refreshHistory,
    undo: history.undo,
    redo: history.redo,
  };
}

function storyLifecycleView(lifecycle: ReturnType<typeof useStoryPersistenceLifecycle>) {
  return {
    storyRouteInaccessible: lifecycle.storyRouteInaccessible,
    error: lifecycle.error,
    loadPhase: lifecycle.loadPhase,
    saveStatus: lifecycle.saveStatus,
    reportSaveError: lifecycle.reportSaveError,
    realtimeStatus: lifecycle.realtimeStatus,
    beginLocalEdit: lifecycle.beginLocalEdit,
    endLocalEdit: lifecycle.endLocalEdit,
    retry: lifecycle.retry,
  };
}
