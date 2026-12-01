import { useMemo } from 'react';
import {
  canDeleteCommentThread,
  canManageCommentThread,
  getItemDefinitionIdForInstance,
  isCommentAnchorDetached,
  type Interaction,
  type Story,
} from '@paralleax/shared';
import { useStoryComments } from '../../comments/useStoryComments';

export function useCurrentStoryInteraction(story: Story | undefined, currentId: string | null) {
  return useMemo(
    () => story?.interactions.find((interaction) => interaction.id === currentId),
    [currentId, story],
  );
}

export function useStoryPlayerCommentContext({
  storyId,
  story,
  current,
  authenticated,
  isSimulationMode,
  currentUserId,
}: {
  storyId: string;
  story: Story | undefined;
  current: Interaction | undefined;
  authenticated: boolean;
  isSimulationMode: boolean;
  currentUserId: string | undefined;
}) {
  const canUseReaderComments =
    authenticated && !isSimulationMode && story?.capabilities?.canComment === true;
  const comments = useStoryComments(storyId, canUseReaderComments);
  const readerCommentThreads = useMemo(
    () =>
      story && current
        ? comments.threads
            .filter(
              ({ anchor }) =>
                anchor.kind !== 'canvas' &&
                anchor.targetType === 'interaction' &&
                anchor.targetId === current.id,
            )
            .map((thread) => ({
              ...thread,
              detached: isCommentAnchorDetached(story, thread.anchor),
            }))
        : [],
    [comments.threads, current, story],
  );
  const selectedReaderCommentThread = readerCommentThreads.find(
    ({ id }) => id === comments.selectedThreadId,
  );
  const { canManageSelectedReaderThread, canDeleteSelectedReaderThread } =
    getSelectedReaderCommentPermissions(story, currentUserId, selectedReaderCommentThread);

  return {
    canUseReaderComments,
    comments,
    readerCommentThreads,
    selectedReaderCommentThread,
    canManageSelectedReaderThread,
    canDeleteSelectedReaderThread,
  };
}

function getSelectedReaderCommentPermissions(
  story: Story | undefined,
  currentUserId: string | undefined,
  selectedThread: ReturnType<typeof useStoryComments>['threads'][number] | undefined,
) {
  return {
    canManageSelectedReaderThread:
      selectedThread !== undefined &&
      canManageCommentThread(story?.capabilities, currentUserId, selectedThread),
    canDeleteSelectedReaderThread:
      selectedThread !== undefined &&
      canDeleteCommentThread(story?.capabilities, currentUserId, selectedThread),
  };
}

export function useStoryPlayerSceneContext({
  story,
  current,
  ownedItemIds,
  runtimeSliceMatchesRequest,
  playableCharacterId,
  currentLocationId,
}: {
  story: Story | undefined;
  current: Interaction | undefined;
  ownedItemIds: string[];
  runtimeSliceMatchesRequest: boolean;
  playableCharacterId: string | undefined;
  currentLocationId: string | null;
}) {
  const ownedItemDefinitionIds = useMemo(
    () =>
      story && runtimeSliceMatchesRequest
        ? ownedItemIds.flatMap((itemId) => {
            const definitionId = getItemDefinitionIdForInstance(story, itemId);
            return definitionId !== undefined && definitionId !== '' ? [definitionId] : [];
          })
        : [],
    [ownedItemIds, runtimeSliceMatchesRequest, story],
  );
  const playableCharacters = useMemo(
    () => (story?.characters ?? []).filter(({ isPlayable }) => isPlayable === true),
    [story],
  );
  const playedCharacter = playableCharacters.find(({ id }) => id === playableCharacterId);
  const currentLocation = story?.locations?.find(
    ({ id }) => id === (current?.locationId ?? currentLocationId),
  );
  const presentCharacters = useMemo(
    () =>
      (current?.characterIds ?? []).flatMap((characterId) => {
        const character = story?.characters?.find(({ id }) => id === characterId);
        return character ? [character] : [];
      }),
    [current?.characterIds, story?.characters],
  );

  return {
    ownedItemDefinitionIds,
    playableCharacters,
    playedCharacter,
    currentLocation,
    presentCharacters,
  };
}

export function useStoryPlayerTriggerContext({
  stepStartedAt,
  journeyLength,
  randomSeed,
  timerNow,
}: {
  stepStartedAt: string[];
  journeyLength: number;
  randomSeed: string;
  timerNow: number;
}) {
  const currentStepStartedAt = stepStartedAt[journeyLength];
  const triggerEvaluationContext = useMemo(() => {
    const startedAt = currentStepStartedAt ? Date.parse(currentStepStartedAt) : timerNow;
    return {
      randomSeed,
      step: journeyLength,
      elapsedTimeMs: Math.max(0, timerNow - (Number.isNaN(startedAt) ? timerNow : startedAt)),
    };
  }, [currentStepStartedAt, journeyLength, randomSeed, timerNow]);
  return { currentStepStartedAt, triggerEvaluationContext };
}
