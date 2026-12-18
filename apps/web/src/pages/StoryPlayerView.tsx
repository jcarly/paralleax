import type { ComponentProps } from 'react';
import type { Story } from '@paralleax/shared';
import {
  StoryPlayerLayout,
  type StoryPlayerLayoutProps,
} from '../features/story-player/components/StoryPlayerLayout';
import type { PlayerChoices } from '../features/story-player/components/PlayerChoices';
import type { PlayerInteractionBody } from '../features/story-player/components/PlayerInteractionBody';
import type { PlayerToolbar } from '../features/story-player/components/PlayerToolbar';
import type { useStoryPlayerController } from '../features/story-player/useStoryPlayerController';
import { useStoryPlayerSimulationFocus } from '../features/story-player/useStoryPlayerSimulationFocus';

type PlayerController = ReturnType<typeof useStoryPlayerController>;
type ToolbarProps = ComponentProps<typeof PlayerToolbar>;
type ChoicesProps = ComponentProps<typeof PlayerChoices>;
type InteractionBodyProps = ComponentProps<typeof PlayerInteractionBody>;

export function StoryPlayerView({ player }: { player: PlayerController }) {
  const focus = useStoryPlayerSimulationFocus(player.base, player.realtime, player.actions);
  if (!player.base.story) {
    return null;
  }
  return (
    <StoryPlayerLayout
      {...buildLayoutProps(
        player,
        player.base.story,
        focus.handleFocusCapture,
        focus.handleBlurCapture,
      )}
    />
  );
}

function buildLayoutProps(
  player: PlayerController,
  story: Story,
  onFocusCapture: StoryPlayerLayoutProps['card']['onFocusCapture'],
  onBlurCapture: StoryPlayerLayoutProps['card']['onBlurCapture'],
): StoryPlayerLayoutProps {
  return {
    pendingSaveGuard: player.base.pendingSaveGuard,
    toolbar: buildToolbarProps(player, story),
    card: buildPlayerCardProps(player, story, onFocusCapture, onBlurCapture),
    contextPanels: buildContextPanelProps(player, story),
    commentsPanel: buildCommentsPanelProps(player),
    saveDialog: buildSaveDialogProps(player, story),
  };
}

function buildToolbarProps(player: PlayerController, story: Story): ToolbarProps {
  const { base, presentation, realtime, actions } = player;
  return {
    storyId: story.id,
    storyTitle: story.title,
    canEditStory: story.capabilities?.canEdit === true,
    isSimulationMode: base.isSimulationMode,
    storyRealtimeStatus: realtime.status,
    simulationMutations: base.simulationMutations,
    onReloadAfterSimulationFailure: actions.reloadAfterSimulationMutationFailure,
    authenticated: base.authenticated,
    progressStatus: base.status,
    savesDialogTrigger: base.savesDialogTrigger,
    onOpenSaves: () => {
      base.setSavesOpen(true);
    },
    canStepBack: base.journey.length > 1,
    onStepBack: actions.stepBack,
    onRestart: actions.restart,
    canUseReaderComments: presentation.canUseReaderComments,
    commentsOpen: base.commentsOpen,
    openCommentCount: countOpenReaderThreads(presentation.readerCommentThreads),
    onToggleComments: () => {
      base.setCommentsOpen((open) => !open);
    },
  };
}

function countOpenReaderThreads(threads: PlayerController['presentation']['readerCommentThreads']) {
  return threads.filter(
    ({ status, deletedAt }) => status === 'open' && (deletedAt === undefined || deletedAt === ''),
  ).length;
}

function buildPlayerCardProps(
  player: PlayerController,
  story: Story,
  onFocusCapture: StoryPlayerLayoutProps['card']['onFocusCapture'],
  onBlurCapture: StoryPlayerLayoutProps['card']['onBlurCapture'],
): StoryPlayerLayoutProps['card'] {
  const { base, presentation, actions } = player;
  return {
    story,
    current: presentation.current,
    isSimulationMode: base.isSimulationMode,
    isPassingThrough: actions.isCurrentInteractionPassingThrough,
    onFocusCapture,
    onBlurCapture,
    heading: {
      playableCharacterCount: presentation.playableCharacters.length,
      playedCharacter: presentation.playedCharacter,
      simulationArrivals: actions.simulationArrivals,
      journeyIndex: base.visited.length - 1,
      onTitleChange: (title) => {
        actions.patchCurrentInteraction({ title });
      },
      onTitleSave: (title) => {
        void actions.saveCurrentInteraction({ title });
      },
    },
    scene: {
      location: presentation.currentLocation,
      characters: presentation.presentCharacters,
      currentDateTime: base.currentDateTime,
    },
    content: buildPlayerStoryContentProps(player, story),
  };
}

function buildPlayerStoryContentProps(
  player: PlayerController,
  story: Story,
): StoryPlayerLayoutProps['card']['content'] {
  const { base, runtime, presentation, actions } = player;
  return {
    current: presentation.current,
    playableCharacters: presentation.playableCharacters,
    playedCharacter: presentation.playedCharacter,
    onChooseCharacter: base.setPlayableCharacterId,
    body: buildInteractionBodyProps(player, story),
    runtimeOptionsError: runtime.runtimeOptionsError,
    runtimeSliceReady: runtime.runtimeSliceReady,
    choices: buildChoiceProps(player, story),
    simulationArrivals: actions.simulationArrivals,
    journeyLength: base.journey.length,
  };
}

function buildInteractionBodyProps(
  player: PlayerController,
  story: Story,
): InteractionBodyProps | undefined {
  const { base, presentation, actions } = player;
  const interaction = presentation.current;
  if (!interaction) {
    return undefined;
  }
  return {
    interaction,
    story,
    isSimulationMode: base.isSimulationMode,
    isEditing: actions.bodyEditor.editing,
    canUseReaderComments: presentation.canUseReaderComments,
    conditionalTextState: presentation.conditionalTextState,
    conditionalTextBlockState: presentation.conditionalTextBlockState,
    statValues: base.statValues,
    itemStatValues: base.itemStatValues,
    interactionLinkTargets: presentation.interactionLinkTargets,
    availableChoiceIds: presentation.availableChoiceIds,
    forceUnavailableOptions: base.forceUnavailableOptions,
    onStartEditing: actions.startBodyEditing,
    onBodyChange: actions.handleBodyChange,
    onConditionalTextChange: actions.handleConditionalTextChange,
    onBodyBlur: actions.handleBodyBlur,
    onBodyRegionBlur: actions.handleBodyRegionBlur,
    onChoose: actions.choose,
    onReaderComment: actions.startReaderComment,
  };
}

function buildChoiceProps(player: PlayerController, story: Story): ChoicesProps {
  const { base, runtime, presentation, actions } = player;
  return {
    choices: presentation.visibleChoices,
    editingChoiceId: base.editingChoiceId,
    editingChoiceInputRef: base.editingChoiceInputRef,
    isSimulationMode: base.isSimulationMode,
    forceUnavailableOptions: base.forceUnavailableOptions,
    journeyLength: base.journey.length,
    currentStepStartedAt: presentation.currentStepStartedAt,
    story,
    currentInteractionId: presentation.current?.id,
    showEnding:
      runtime.runtimeSliceReady &&
      presentation.choices.length === 0 &&
      Boolean(presentation.current) &&
      !base.isSimulationMode,
    onChoose: actions.choose,
    onPatchInteraction: actions.patchInteraction,
    onSaveChoiceTitle: actions.saveChoiceTitle,
    onAddOption: actions.addOption,
  };
}

function buildContextPanelProps(
  player: PlayerController,
  story: Story,
): StoryPlayerLayoutProps['contextPanels'] {
  const { base, presentation, actions } = player;
  return {
    story,
    current: presentation.current,
    playedCharacter: presentation.playedCharacter,
    playableCharacterCount: presentation.playableCharacters.length,
    statValues: base.statValues,
    ownedItemIds: base.ownedItemIds,
    itemStatValues: base.itemStatValues,
    visitedIds: base.visited,
    simulationArrivals: actions.simulationArrivals,
    isSimulationMode: base.isSimulationMode,
    forceUnavailableOptions: base.forceUnavailableOptions,
    onForceUnavailableOptionsChange: base.setForceUnavailableOptions,
  };
}

function buildCommentsPanelProps(
  player: PlayerController,
): StoryPlayerLayoutProps['commentsPanel'] {
  const { base, presentation, actions } = player;
  const { comments } = presentation;
  return {
    open: base.commentsOpen && presentation.canUseReaderComments,
    loading: comments.loading,
    error: comments.error,
    threads: presentation.readerCommentThreads,
    selectedThread: presentation.selectedReaderCommentThread,
    draftAnchor: comments.draftAnchor,
    canComment: presentation.canUseReaderComments,
    canManageThread: presentation.canManageSelectedReaderThread,
    canDeleteThread: presentation.canDeleteSelectedReaderThread,
    deletedLoading: comments.deletedLoading,
    realtimeStatus: comments.realtimeStatus,
    onClose: () => {
      base.setCommentsOpen(false);
    },
    onSelect: comments.selectThread,
    onCancelDraft: comments.cancelDraft,
    onCreate: comments.create,
    onReply: comments.reply,
    onStatus: comments.setStatus,
    onDelete: actions.deleteReaderComment,
    onRestore: comments.restoreThread,
    onLoadDeleted: comments.loadDeleted,
  };
}

function buildSaveDialogProps(
  player: PlayerController,
  story: Story,
): StoryPlayerLayoutProps['saveDialog'] {
  if (!player.base.savesOpen) {
    return undefined;
  }
  return {
    story,
    session: player.base.session,
    isSimulationMode: player.base.isSimulationMode,
    onClose: player.base.closeSavesDialog,
    onLoad: player.actions.loadSave,
  };
}
