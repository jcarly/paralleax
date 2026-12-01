import type { Dispatch, SetStateAction } from 'react';
import type { Story, StoryEditorLoadingProjection } from '@paralleax/shared';
import type { StoryRealtimeInvalidation } from '../../realtime/storyRealtime';
import type { StoryStateSetter } from './storyPersistenceTypes';

export type StorySaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export interface StoryPersistenceFeedback {
  storyId: string;
  error: string;
  saveStatus: StorySaveStatus;
}

export interface StoryPersistenceRefs {
  saveBatchErrorRef: { current: string };
  loadAttemptRef: { current: number };
  activeSaveCountRef: { current: number };
  localEditDepthRef: { current: number };
  lifecycleVersionRef: { current: number };
  pendingRealtimeInvalidationRef: { current: StoryRealtimeInvalidation | undefined };
  realtimeRefreshRef: { current: (invalidation: StoryRealtimeInvalidation) => void };
}

export interface StoryLoadProgress {
  storyId: string;
  phase: StoryEditorLoadingProjection['phase'] | 'bootstrap';
}

export interface StoryLoadControllerDependencies {
  storyId: string;
  refs: StoryPersistenceRefs;
  setStory: StoryStateSetter;
  replaceStory: (story: Story) => void;
  updateFeedback: (patch: Partial<Omit<StoryPersistenceFeedback, 'storyId'>>) => void;
  recoverFromStoryAccessError: (caught: unknown) => boolean;
  setLoadProgress: Dispatch<SetStateAction<StoryLoadProgress>>;
}
