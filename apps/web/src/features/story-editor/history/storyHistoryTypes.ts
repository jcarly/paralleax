import type {
  Story,
  StoryGraphPositionPatch,
  StoryHistory,
} from '@paralleax/shared';
import type {
  OptimisticGraphHistoryChange,
  TrackStorySave,
} from '../persistence/storyPersistenceTypes';

export interface StoryHistoryDependencies {
  storyId: string;
  story: Story | undefined;
  replaceStory: (story: Story) => void;
  applyGraphPositions: (
    patch: StoryGraphPositionPatch,
    mutation?: { revision: number; updatedAt: string },
  ) => void;
  trackSave: TrackStorySave;
}

export interface OptimisticGraphHistoryEntry extends OptimisticGraphHistoryChange {
  revision: number;
}

export type HistoryAction = 'undo' | 'redo';

export interface OptimisticAction {
  change: OptimisticGraphHistoryEntry | undefined;
  patch: StoryGraphPositionPatch | undefined;
}

export interface StoryHistoryOperations {
  clearOptimisticGraphHistory: () => void;
  resetUnavailableStory: () => void;
  startLoad: () => number;
  cancelLoads: () => void;
  isCurrentLoad: (attempt: number) => boolean;
  isLoadedRevision: (revisionKey: string) => boolean;
  getLocalChangeVersion: () => number;
  markLocalChangeVersion: () => void;
  consumeLocalRevision: (revision: number) => boolean;
  recordLocalRevision: (revision: number) => void;
  setLoadedRevision: (storyId: string, revision: number | undefined) => void;
  setLoadedRevisionKey: (revisionKey: string) => void;
  recordOptimisticChange: (
    revision: number | undefined,
    change: OptimisticGraphHistoryChange | undefined,
  ) => void;
  beginOptimisticAction: (action: HistoryAction) => OptimisticAction;
  reconcileOptimisticAction: (
    action: HistoryAction,
    optimistic: OptimisticAction,
    result: StoryGraphPositionPatch,
  ) => void;
}

export const emptyHistory: StoryHistory = { entries: [], canUndo: false, canRedo: false };
export const maximumOptimisticGraphHistory = 20;
