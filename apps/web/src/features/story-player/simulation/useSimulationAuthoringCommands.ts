import { useCallback, type Dispatch, type SetStateAction } from 'react';

import {
  type Interaction,
  type InteractionMutationResult,
  type ReaderProgressState,
  type Story,
  ensureStoryInteractionPositions,
} from '@paralleax/shared';

import { api } from '../../../api';
import { getStoryGraphClickCreationPosition } from '../../../storyGraphCreationLayout';
import {
  applyInteractionMutationResult,
  findSavedInteraction,
} from '../../story/storyMutationResults';
import { loadStoryRuntimeContext, loadStoryRuntimeSlice } from '../storyRuntimeLoader';

type MutationOptions = { retryable?: boolean };
type RunMutation = <T>(
  operation: () => Promise<T>,
  applyResult: (result: T) => void,
  options?: MutationOptions,
) => Promise<void>;
type InteractionContentPatch = Partial<
  Pick<Interaction, 'title' | 'body' | 'conditionalTextBlocks'>
>;

type SimulationAuthoringOptions = {
  storyId: string;
  story: Story | undefined;
  current: Interaction | undefined;
  setStory: Dispatch<SetStateAction<Story | undefined>>;
  setEditingChoiceId: Dispatch<SetStateAction<string | undefined>>;
  runMutation: RunMutation;
  getCurrentSession: () => ReaderProgressState;
  applyReloadedStory: (story: Story) => void;
};

export function useSimulationAuthoringCommands(options: SimulationAuthoringOptions) {
  const saveCurrentInteraction = useSaveCurrentInteraction(options);
  const { patchInteraction, patchCurrentInteraction } = useInteractionPatching(options);
  const addOption = useAddOption(options);
  const saveChoiceTitle = useSaveChoiceTitle(options);
  const reloadAfterSimulationMutationFailure = useReloadSimulationStory(options);

  return {
    saveCurrentInteraction,
    patchInteraction,
    patchCurrentInteraction,
    addOption,
    saveChoiceTitle,
    reloadAfterSimulationMutationFailure,
  };
}

function useSaveCurrentInteraction({
  current,
  runMutation,
  setStory,
  storyId,
}: Pick<SimulationAuthoringOptions, 'current' | 'runMutation' | 'setStory' | 'storyId'>) {
  return useCallback(
    async (patch: InteractionContentPatch) => {
      if (!current) {
        return;
      }
      await runMutation(
        () => api.updateInteraction(storyId, current.id, patch),
        (result) => {
          setStory((currentStory) =>
            currentStory ? applyInteractionResponse(currentStory, result) : currentStory,
          );
        },
      );
    },
    [current, runMutation, setStory, storyId],
  );
}

function useInteractionPatching({
  current,
  setStory,
  story,
}: Pick<SimulationAuthoringOptions, 'current' | 'setStory' | 'story'>) {
  const patchInteraction = useCallback(
    (interactionId: string, patch: InteractionContentPatch) => {
      if (!story) {
        return;
      }
      setStory({
        ...story,
        interactions: story.interactions.map((interaction) =>
          interaction.id === interactionId ? { ...interaction, ...patch } : interaction,
        ),
      });
    },
    [setStory, story],
  );

  const patchCurrentInteraction = useCallback(
    (patch: InteractionContentPatch) => {
      if (current) {
        patchInteraction(current.id, patch);
      }
    },
    [current, patchInteraction],
  );

  return { patchInteraction, patchCurrentInteraction };
}

function useAddOption({
  current,
  runMutation,
  setEditingChoiceId,
  setStory,
  story,
  storyId,
}: Pick<
  SimulationAuthoringOptions,
  'current' | 'runMutation' | 'setEditingChoiceId' | 'setStory' | 'story' | 'storyId'
>) {
  return useCallback(async () => {
    if (!story) {
      return;
    }
    const creation = current
      ? ({ kind: 'child', sourceId: current.id } as const)
      : ({ kind: 'root' } as const);
    const position = await getStoryGraphClickCreationPosition(story, creation);
    await runMutation(
      () =>
        api.createInteraction(storyId, current ? { parentId: current.id, position } : { position }),
      (result) => {
        const created = findSavedInteraction(result, story);
        setStory((currentStory) =>
          currentStory ? applyInteractionResponse(currentStory, result) : currentStory,
        );
        setEditingChoiceId(created?.id);
      },
      { retryable: false },
    );
  }, [current, runMutation, setEditingChoiceId, setStory, story, storyId]);
}

function useSaveChoiceTitle({
  runMutation,
  setEditingChoiceId,
  setStory,
  storyId,
}: Pick<
  SimulationAuthoringOptions,
  'runMutation' | 'setEditingChoiceId' | 'setStory' | 'storyId'
>) {
  return useCallback(
    async (interaction: Interaction, title: string) => {
      setEditingChoiceId(undefined);
      await runMutation(
        () => api.updateInteraction(storyId, interaction.id, { title }),
        (result) => {
          setStory((currentStory) =>
            currentStory ? applyInteractionResponse(currentStory, result) : currentStory,
          );
        },
      );
    },
    [runMutation, setEditingChoiceId, setStory, storyId],
  );
}

function useReloadSimulationStory({
  applyReloadedStory,
  getCurrentSession,
  runMutation,
  storyId,
}: Pick<
  SimulationAuthoringOptions,
  'applyReloadedStory' | 'getCurrentSession' | 'runMutation' | 'storyId'
>) {
  return useCallback(async () => {
    const currentSession = getCurrentSession();
    await runMutation(
      async () => {
        const bootstrap = await api.getStoryRuntimeBootstrap(storyId);
        const runtimeStory = await loadStoryRuntimeContext(storyId, bootstrap);
        return loadStoryRuntimeSlice(
          runtimeStory,
          currentSession.currentInteractionId,
          currentSession.journeyInteractionIds,
        );
      },
      applyReloadedStory,
      { retryable: false },
    );
  }, [applyReloadedStory, getCurrentSession, runMutation, storyId]);
}

function applyInteractionResponse(story: Story, result: InteractionMutationResult | Story) {
  if ('interactions' in result) {
    return ensureStoryInteractionPositions(result);
  }
  return ensureStoryInteractionPositions(applyInteractionMutationResult(story, result));
}
