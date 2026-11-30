import type { Story, TriggerMutationResult } from '@paralleax/shared';
import type { MergeIncomingStory, StoryStateSetter, TrackStorySave } from './storyPersistenceTypes';

export interface StoryGraphPersistenceDependencies {
  storyId: string;
  story: Story | undefined;
  setStory: StoryStateSetter;
  trackSave: TrackStorySave;
  mergeIncomingStory: MergeIncomingStory;
  deletedTriggerIdsRef: { current: Set<string> };
  deletedTriggerInputKeysRef: { current: Set<string> };
  onConnectionConflict?: (conflict: boolean) => void;
}

export type StoryGraphPersistenceContext = StoryGraphPersistenceDependencies & {
  onConnectionConflict: (conflict: boolean) => void;
};

export type CreateConnectionTrigger = (
  sourceId: string,
  targetId: string,
) => Promise<TriggerMutationResult | Story | undefined>;
