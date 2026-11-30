import { useCallback, useRef } from 'react';
import {
  deleteInteractionFromStory,
  getNextChildPosition,
  getNextParentPosition,
  getNextRootPosition,
  mergeServerStory,
  updateInteractionInStory,
  type Interaction,
  type InteractionContentPatch,
  type InteractionMutationResult,
  type Position,
  type Story,
  type TriggerMutationResult,
} from '@paralleax/shared';
import { api } from '../../../api';
import {
  applyInteractionMutationResult,
  applyStoryMutationMetadata,
  applyTriggerMutationResult,
  findSavedInteraction,
} from '../../story/storyMutationResults';
import type {
  CreateConnectionTrigger,
  StoryGraphPersistenceContext,
} from './storyGraphPersistenceTypes';

export function useStoryInteractionActions(
  dependencies: StoryGraphPersistenceContext,
  createConnectionTrigger: CreateConnectionTrigger,
) {
  return {
    createRoot: useCreateRoot(dependencies),
    createChild: useCreateChild(dependencies),
    createChildFromInteraction: useCreateChildFromInteraction(dependencies),
    createParentForInteraction: useCreateParentForInteraction(
      dependencies,
      createConnectionTrigger,
    ),
    patchInteraction: usePatchInteraction(dependencies),
    deleteInteraction: useDeleteInteraction(dependencies),
  };
}

function useCreateRoot({ storyId, story, setStory, trackSave }: StoryGraphPersistenceContext) {
  return useCallback(
    async (position?: Position) => {
      const next = await trackSave(() =>
        api.createInteraction(storyId, {
          position:
            position ??
            (story ? getNextRootPosition(story) : getNextRootPosition(emptyStory(storyId))),
        }),
      );
      if (!next) {
        return;
      }
      setStory((current) => (current ? applyInteractionResult(current, next) : current));
      return findSavedInteraction(next, story ?? emptyStory(storyId))?.id;
    },
    [setStory, story, storyId, trackSave],
  );
}

function useCreateChild({ storyId, story, setStory, trackSave }: StoryGraphPersistenceContext) {
  return useCallback(
    async (parent: Interaction) => {
      if (!story) {
        return;
      }
      const next = await trackSave(() =>
        api.createInteraction(storyId, {
          parentId: parent.id,
          position: getNextChildPosition(story, parent),
        }),
      );
      if (!next) {
        return;
      }
      setStory((current) => (current ? applyInteractionResult(current, next) : current));
      return findSavedInteraction(next, story)?.id;
    },
    [setStory, story, storyId, trackSave],
  );
}

function useCreateChildFromInteraction({
  storyId,
  story,
  setStory,
  trackSave,
}: StoryGraphPersistenceContext) {
  return useCallback(
    async (sourceId: string, position?: Position) => {
      if (!story) {
        return;
      }
      const source = story.interactions.find((interaction) => interaction.id === sourceId);
      if (!source) {
        return;
      }
      const next = await trackSave(() =>
        api.createInteraction(storyId, {
          parentId: source.id,
          position: position ?? getNextChildPosition(story, source),
        }),
      );
      if (!next) {
        return;
      }
      setStory((current) => (current ? applyInteractionResult(current, next) : current));
      return findSavedInteraction(next, story)?.id;
    },
    [setStory, story, storyId, trackSave],
  );
}

function useCreateParentForInteraction(
  { storyId, story, setStory, trackSave }: StoryGraphPersistenceContext,
  createConnectionTrigger: CreateConnectionTrigger,
) {
  return useCallback(
    async (targetId: string, position?: Position) => {
      if (!story) {
        return;
      }
      const target = story.interactions.find((interaction) => interaction.id === targetId);
      if (!target) {
        return;
      }
      const withParent = await trackSave(() =>
        api.createInteraction(storyId, {
          position: position ?? getNextParentPosition(story, target),
        }),
      );
      if (!withParent) {
        return;
      }
      const parent = findSavedInteraction(withParent, story);
      if (!parent) {
        return;
      }
      const linkedTrigger = await createConnectionTrigger(parent.id, target.id);
      if (!linkedTrigger) {
        return;
      }
      setStory((current) => {
        if (!current) {
          return current;
        }
        const withCreatedParent = applyInteractionResult(current, withParent);
        return applyTriggerResult(withCreatedParent, linkedTrigger);
      });
      return parent.id;
    },
    [createConnectionTrigger, setStory, story, storyId, trackSave],
  );
}

function usePatchInteraction({ storyId, setStory, trackSave }: StoryGraphPersistenceContext) {
  const interactionSaveQueueRef = useRef<Promise<void>>(Promise.resolve());
  return function patchInteraction(id: string, patch: InteractionContentPatch): Promise<boolean> {
    let saved = false;
    setStory((current) => (current ? updateInteractionInStory(current, id, patch) : current));
    interactionSaveQueueRef.current = interactionSaveQueueRef.current.then(async () => {
      const updated = await trackSave(() => api.updateInteraction(storyId, id, patch));
      if (!updated) {
        return;
      }
      saved = true;
      setStory((current) => {
        if (!current) {
          return current;
        }
        return applyInteractionPatchResult(current, updated, id, patch);
      });
    });
    return interactionSaveQueueRef.current.then(() => saved);
  };
}

function useDeleteInteraction({ storyId, setStory, trackSave }: StoryGraphPersistenceContext) {
  return async function deleteInteraction(interactionId: string) {
    const result = await trackSave(() => api.deleteInteraction(storyId, interactionId));
    if (!result) {
      return;
    }
    setStory((current) =>
      current
        ? applyStoryMutationMetadata(
            deleteInteractionFromStory(current, result.interactionId),
            result,
          )
        : current,
    );
  };
}

function emptyStory(storyId: string): Story {
  return {
    id: storyId,
    title: '',
    interactions: [],
    createdAt: '',
    updatedAt: '',
  };
}

function applyInteractionResult(story: Story, result: InteractionMutationResult | Story): Story {
  if ('interactions' in result) {
    return mergeServerStory(story, result);
  }
  return applyInteractionMutationResult(story, result);
}

function applyTriggerResult(story: Story, result: TriggerMutationResult | Story): Story {
  if ('interactions' in result) {
    return mergeServerStory(story, result);
  }
  return applyTriggerMutationResult(story, result);
}

function applyInteractionPatchResult(
  story: Story,
  result: InteractionMutationResult | Story,
  interactionId: string,
  patch: InteractionContentPatch,
) {
  if ('interactions' in result) {
    return mergeServerStory(
      story,
      result,
      { interactionId, patch },
      { preserveCurrentTriggers: true },
    );
  }
  return applyStoryMutationMetadata(updateInteractionInStory(story, interactionId, patch), result);
}
