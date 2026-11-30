import { useCallback } from 'react';
import type { Connection } from '@xyflow/react';
import {
  deleteTriggerInStory,
  diffStoryGraphPositions,
  findNewTriggerInputConflict,
  findTriggerConnectionConflict,
  getTriggerAppearanceProbability,
  getTriggerConditionGroups,
  mergeServerStory,
  updateStoryGraphPositions,
  updateTriggerInStory,
  type Position,
  type Story,
  type StoryGraphPositionUpdates,
  type TriggerMutationResult,
  type UpdateTriggerInput,
} from '@paralleax/shared';
import { api } from '../../../api';
import {
  getPendingConnection,
  getPendingConnectionConflict,
  getPendingTriggerInputConnection,
} from '../../../storyConnection';
import { planTriggerInputDeletion } from '../../../storyTriggerInput';
import {
  applyStoryMutationMetadata,
  applyTriggerMutationResult,
  findSavedTrigger,
} from '../../story/storyMutationResults';
import type { StoryGraphPersistenceContext } from '../persistence/storyGraphPersistenceTypes';

export function useStoryTriggerActions(dependencies: StoryGraphPersistenceContext) {
  const saveTrigger = useSaveTrigger(dependencies);
  const moveTrigger = useMoveTrigger(dependencies);
  const saveGraphPositions = useSaveGraphPositions(dependencies);
  const deleteTrigger = useDeleteTrigger(dependencies);
  const deleteTriggerInput = useDeleteTriggerInput(dependencies, saveTrigger);
  const connectInteractions = useConnectInteractions(dependencies);
  const connectExistingTriggerAction = useConnectToExistingTrigger(dependencies);
  const createConnectionTrigger = useCreateConnectionTrigger(dependencies);

  return {
    saveTrigger,
    moveTrigger,
    saveGraphPositions,
    deleteTrigger,
    deleteTriggerInput,
    connectInteractions,
    connectToExistingTrigger: connectExistingTriggerAction,
    createConnectionTrigger,
  };
}

function useSaveTrigger({
  storyId,
  story,
  setStory,
  trackSave,
  deletedTriggerInputKeysRef,
  onConnectionConflict,
}: StoryGraphPersistenceContext) {
  return useCallback(
    async (interactionId: string, triggerId: string, input: UpdateTriggerInput) => {
      const patch = input.inputInteractionIds
        ? { ...input, inputInteractionIds: [...new Set(input.inputInteractionIds)] }
        : input;
      if (patch.inputInteractionIds !== undefined && story) {
        const interaction = story.interactions.find(({ id }) => id === interactionId);
        const trigger = interaction?.triggers.find(({ id }) => id === triggerId);
        if (trigger) {
          const conflict = findNewTriggerInputConflict(
            story,
            interactionId,
            patch.inputInteractionIds,
            { triggerId, existingInputInteractionIds: trigger.inputInteractionIds },
          );
          if (conflict) {
            onConnectionConflict(true);
            return;
          }
        }
      }
      onConnectionConflict(false);
      patch.inputInteractionIds?.forEach((inputId) =>
        deletedTriggerInputKeysRef.current.delete(`${triggerId}:${inputId}`),
      );
      setStory((current) =>
        current ? updateTriggerInStory(current, interactionId, triggerId, patch) : current,
      );
      const next = await trackSave(() =>
        api.updateTrigger(storyId, interactionId, triggerId, patch),
      );
      if (!next) {
        return;
      }
      setStory((current) => (current ? applyTriggerResult(current, next) : current));
    },
    [deletedTriggerInputKeysRef, onConnectionConflict, setStory, story, storyId, trackSave],
  );
}

function useMoveTrigger({ story, storyId, setStory, trackSave }: StoryGraphPersistenceContext) {
  return async function moveTrigger(
    interactionId: string,
    triggerIds: string[],
    position: Position,
  ) {
    if (!story || triggerIds.length === 0) {
      return;
    }
    const interaction = story.interactions.find((item) => item.id === interactionId);
    const triggers = triggerIds.flatMap((triggerId) => {
      const trigger = interaction?.triggers.find((item) => item.id === triggerId);
      return trigger ? [trigger] : [];
    });
    if (triggers.length === 0) {
      return;
    }

    setStory((current) =>
      triggers.reduce(
        (nextStory, trigger) =>
          updateTriggerInStory(nextStory, interactionId, trigger.id, { position }),
        current ?? story,
      ),
    );

    for (const trigger of triggers) {
      const next = await trackSave(() =>
        api.updateTrigger(storyId, interactionId, trigger.id, { position }),
      );
      if (!next) {
        return;
      }
      setStory((current) => (current ? applyTriggerResult(current, next) : current));
    }
  };
}

function useSaveGraphPositions({
  story,
  storyId,
  setStory,
  trackSave,
}: StoryGraphPersistenceContext) {
  return async function saveGraphPositions(updates: StoryGraphPositionUpdates) {
    if (
      !story ||
      (updates.interactionUpdates.length === 0 && updates.triggerUpdates.length === 0)
    ) {
      return;
    }
    const positionedStory = updateStoryGraphPositions(story, updates);
    const redo = diffStoryGraphPositions(story, positionedStory);
    if (redo.interactionUpdates.length === 0 && redo.triggerUpdates.length === 0) {
      return;
    }
    const undo = diffStoryGraphPositions(positionedStory, story);

    setStory((current) => (current ? updateStoryGraphPositions(current, updates) : current));
    const result = await trackSave(() => api.updateStoryGraphPositions(storyId, updates), {
      graphHistoryChange: { undo, redo },
    });
    if (!result) {
      return;
    }
    setStory((current) => (current ? applyStoryMutationMetadata(current, result) : current));
  };
}

function useDeleteTrigger({
  story,
  storyId,
  setStory,
  trackSave,
  deletedTriggerIdsRef,
}: StoryGraphPersistenceContext) {
  return async function deleteTrigger(interactionId: string, triggerId: string) {
    const interaction = story?.interactions.find((item) => item.id === interactionId);
    const removesTrigger = (interaction?.triggers.length ?? 0) > 1;
    if (removesTrigger) {
      deletedTriggerIdsRef.current.add(triggerId);
    }
    setStory((current) =>
      current ? deleteTriggerInStory(current, interactionId, triggerId) : current,
    );
    const next = await trackSave(() => api.deleteTrigger(storyId, interactionId, triggerId));
    if (!next) {
      return;
    }
    setStory((current) => (current ? applyStoryMutationMetadata(current, next) : current));
  };
}

function useDeleteTriggerInput(
  { story, deletedTriggerInputKeysRef }: StoryGraphPersistenceContext,
  saveTrigger: ReturnType<typeof useSaveTrigger>,
) {
  return useCallback(
    async (interactionId: string, triggerId: string, inputInteractionId: string) => {
      const plan = planTriggerInputDeletion(story, interactionId, triggerId, inputInteractionId);
      if (!plan) {
        return;
      }

      deletedTriggerInputKeysRef.current.add(`${triggerId}:${inputInteractionId}`);
      await saveTrigger(interactionId, triggerId, {
        inputInteractionIds: plan.inputInteractionIds,
      });
    },
    [deletedTriggerInputKeysRef, saveTrigger, story],
  );
}

function useConnectInteractions({
  story,
  storyId,
  setStory,
  trackSave,
  deletedTriggerInputKeysRef,
  onConnectionConflict,
}: StoryGraphPersistenceContext) {
  return useCallback(
    async (connection: Connection) => {
      if (!story) {
        return;
      }
      const conflict = getPendingConnectionConflict(story, connection);
      if (conflict) {
        onConnectionConflict(true);
        return;
      }
      const pending = getPendingConnection(story, connection);
      if (!pending) {
        return;
      }
      onConnectionConflict(false);

      const created = await trackSave(() =>
        api.addTrigger(storyId, pending.target.id, {
          inputInteractionIds: [pending.sourceId],
        }),
      );
      if (!created) {
        return;
      }
      const nextTrigger = findSavedTrigger(created, story, pending.target.id);
      if (!nextTrigger) {
        return;
      }
      deletedTriggerInputKeysRef.current.delete(`${nextTrigger.id}:${pending.sourceId}`);
      setStory((current) => (current ? applyTriggerResult(current, created) : current));
    },
    [deletedTriggerInputKeysRef, onConnectionConflict, setStory, story, storyId, trackSave],
  );
}

function useConnectToExistingTrigger({
  story,
  storyId,
  setStory,
  trackSave,
  deletedTriggerInputKeysRef,
  onConnectionConflict,
}: StoryGraphPersistenceContext) {
  return useCallback(
    (sourceId: string, targetId: string, triggerId: string) =>
      connectToExistingTrigger(
        { story, storyId, setStory, trackSave, deletedTriggerInputKeysRef, onConnectionConflict },
        sourceId,
        targetId,
        triggerId,
      ),
    [deletedTriggerInputKeysRef, onConnectionConflict, setStory, story, storyId, trackSave],
  );
}

async function connectToExistingTrigger(
  {
    story,
    storyId,
    setStory,
    trackSave,
    deletedTriggerInputKeysRef,
    onConnectionConflict,
  }: Pick<
    StoryGraphPersistenceContext,
    | 'story'
    | 'storyId'
    | 'setStory'
    | 'trackSave'
    | 'deletedTriggerInputKeysRef'
    | 'onConnectionConflict'
  >,
  sourceId: string,
  targetId: string,
  triggerId: string,
) {
  onConnectionConflict(false);
  if (story && findTriggerConnectionConflict(story, sourceId, targetId, triggerId)) {
    onConnectionConflict(true);
    return;
  }
  const pending = getPendingTriggerInputConnection(story, sourceId, targetId, triggerId);
  if (!pending) {
    return;
  }

  const inputInteractionIds = [...pending.trigger.inputInteractionIds, pending.sourceId];
  deletedTriggerInputKeysRef.current.delete(`${pending.trigger.id}:${pending.sourceId}`);
  const patch = {
    inputInteractionIds,
    conditionGroups: getTriggerConditionGroups(pending.trigger),
    appearanceProbability: getTriggerAppearanceProbability(pending.trigger),
  };
  setStory((current) =>
    current ? updateTriggerInStory(current, pending.targetId, pending.trigger.id, patch) : current,
  );
  const updated = await trackSave(() =>
    api.updateTrigger(storyId, pending.targetId, pending.trigger.id, patch),
  );
  if (!updated) {
    return;
  }
  setStory((current) => (current ? applyTriggerResult(current, updated) : current));
}

function useCreateConnectionTrigger({
  story,
  storyId,
  trackSave,
  deletedTriggerInputKeysRef,
  onConnectionConflict,
}: StoryGraphPersistenceContext) {
  return useCallback(
    async (sourceId: string, targetId: string) => {
      if (!story) {
        throw new Error('Story is not loaded');
      }
      if (findTriggerConnectionConflict(story, sourceId, targetId)) {
        onConnectionConflict(true);
        return undefined;
      }
      onConnectionConflict(false);
      const created = await trackSave(() =>
        api.addTrigger(storyId, targetId, {
          inputInteractionIds: [sourceId],
        }),
      );
      if (!created) {
        return undefined;
      }
      const trigger = findSavedTrigger(created, story, targetId);
      if (trigger) {
        deletedTriggerInputKeysRef.current.delete(`${trigger.id}:${sourceId}`);
      }
      return created;
    },
    [deletedTriggerInputKeysRef, onConnectionConflict, story, storyId, trackSave],
  );
}

function applyTriggerResult(story: Story, result: TriggerMutationResult | Story): Story {
  if ('interactions' in result) {
    return mergeServerStory(story, result);
  }
  return applyTriggerMutationResult(story, result);
}
