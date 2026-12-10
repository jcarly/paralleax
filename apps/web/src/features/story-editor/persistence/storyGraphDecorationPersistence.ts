import { useCallback } from 'react';
import {
  deleteGraphDecorationFromStory,
  updateGraphDecorationInStory,
  type Position,
  type UpdateGraphDecorationInput,
} from '@paralleax/shared';
import { api } from '../../../api';
import {
  applyGraphDecorationResult,
  applyStoryMutationMetadata,
} from '../../story/storyMutationResults';
import type { StoryStateSetter, TrackStorySave } from './storyPersistenceTypes';
import type { StoryGraphPersistenceContext } from './storyGraphPersistenceTypes';

export function useGraphDecorationActions({
  storyId,
  setStory,
  trackSave,
}: StoryGraphPersistenceContext) {
  return {
    createGraphDecoration: useCreateGraphDecoration(storyId, setStory, trackSave),
    updateGraphDecoration: useUpdateGraphDecoration(storyId, setStory, trackSave),
    deleteGraphDecoration: useDeleteGraphDecoration(storyId, setStory, trackSave),
  };
}

function useCreateGraphDecoration(
  storyId: string,
  setStory: StoryStateSetter,
  trackSave: TrackStorySave,
) {
  return useCallback(
    async (kind: 'frame' | 'text', position: Position) => {
      const result = await trackSave(() => api.createGraphDecoration(storyId, { kind, position }));
      if (!result) {
        return undefined;
      }
      setStory((current) => (current ? applyGraphDecorationResult(current, result) : current));
      return result.decoration.id;
    },
    [setStory, storyId, trackSave],
  );
}

function useUpdateGraphDecoration(
  storyId: string,
  setStory: StoryStateSetter,
  trackSave: TrackStorySave,
) {
  return useCallback(
    async (decorationId: string, patch: UpdateGraphDecorationInput) => {
      setStory((current) =>
        current ? updateGraphDecorationInStory(current, decorationId, patch) : current,
      );
      const result = await trackSave(() => api.updateGraphDecoration(storyId, decorationId, patch));
      if (!result) {
        return;
      }
      setStory((current) => (current ? applyStoryMutationMetadata(current, result) : current));
    },
    [setStory, storyId, trackSave],
  );
}

function useDeleteGraphDecoration(
  storyId: string,
  setStory: StoryStateSetter,
  trackSave: TrackStorySave,
) {
  return useCallback(
    async (decorationId: string) => {
      setStory((current) =>
        current ? deleteGraphDecorationFromStory(current, decorationId) : current,
      );
      const result = await trackSave(() => api.deleteGraphDecoration(storyId, decorationId));
      if (!result) {
        return;
      }
      setStory((current) => (current ? applyStoryMutationMetadata(current, result) : current));
    },
    [setStory, storyId, trackSave],
  );
}
