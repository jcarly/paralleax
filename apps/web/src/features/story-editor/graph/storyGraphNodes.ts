import { getTriggerConditions, type Story, type Trigger } from '@paralleax/shared';
import type { InteractionNodeData } from '../../../components/InteractionNode';
import type { TriggerNodeData } from '../../../components/TriggerNode';
import { getInteractionsNeedingChoiceLabel } from '../../story/choiceLabelDiagnostics';
import { getInteractionPosition, getTriggerNodePosition } from './storyGraphGeometry';
import type {
  InteractionFlowNode,
  InteractionNodeActions,
  LinkedTriggerGroup,
  SelectedTrigger,
  TriggerFlowNode,
  TriggerNodeActions,
} from './storyGraphTypes';

type InteractionNodeContext = {
  needsChoiceLabel: ReadonlySet<string>;
  selectedId: string | undefined;
  selectedTrigger: SelectedTrigger | undefined;
  actions: InteractionNodeActions;
  locationsById: Map<string, NonNullable<Story['locations']>[number]>;
  charactersById: Map<string, NonNullable<Story['characters']>[number]>;
};

export function buildInteractionNodes(
  story: Story | undefined,
  selectedId: string | undefined,
  selectedTrigger?: SelectedTrigger,
  actions: InteractionNodeActions = {},
): InteractionFlowNode[] {
  if (!story) {
    return [];
  }
  const context = {
    needsChoiceLabel: getInteractionsNeedingChoiceLabel(story),
    selectedId,
    selectedTrigger,
    actions,
    locationsById: new Map((story.locations ?? []).map((location) => [location.id, location])),
    charactersById: new Map((story.characters ?? []).map((character) => [character.id, character])),
  };
  return story.interactions.map((item, index) => buildInteractionNode(item, index, context));
}

function buildInteractionNode(
  item: Story['interactions'][number],
  index: number,
  context: InteractionNodeContext,
): InteractionFlowNode {
  const rootTrigger = item.triggers.find((trigger) => trigger.inputInteractionIds.length === 0);
  const locationId = item.locationId;
  const location =
    typeof locationId === 'string' && locationId.length > 0
      ? context.locationsById.get(locationId)
      : undefined;
  const characters = (item.characterIds ?? []).flatMap((characterId) => {
    const character = context.charactersById.get(characterId);
    return character
      ? [
          {
            id: character.id,
            name: character.name,
            ...(character.imageUrl !== undefined && character.imageUrl.length > 0
              ? { imageUrl: character.imageUrl }
              : {}),
          },
        ]
      : [];
  });
  return {
    id: item.id,
    type: 'interaction',
    position: getInteractionPosition(item, index),
    data: buildInteractionNodeData(item, context, rootTrigger, { location, characters }),
  };
}

function buildInteractionNodeData(
  item: Story['interactions'][number],
  context: InteractionNodeContext,
  rootTrigger: Trigger | undefined,
  nodeData: {
    location: NonNullable<Story['locations']>[number] | undefined;
    characters: NonNullable<InteractionNodeData['characters']>;
  },
): InteractionNodeData {
  const { actions } = context;
  return {
    title: item.title,
    body: item.body,
    ...getInteractionNodeDetailData(item, actions, nodeData),
    ...getInteractionNodeSelectionData(item, context, rootTrigger),
    ...getInteractionNodeActionData(actions),
  };
}

function getInteractionNodeDetailData(
  item: Story['interactions'][number],
  actions: InteractionNodeActions,
  nodeData: {
    location: NonNullable<Story['locations']>[number] | undefined;
    characters: NonNullable<InteractionNodeData['characters']>;
  },
): Partial<InteractionNodeData> {
  return {
    ...getInteractionNodeEffectData(item),
    ...getInteractionNodePresentationData(nodeData),
    ...getInteractionNodeActivityData(item, actions),
  };
}

function getInteractionNodeEffectData(
  item: Story['interactions'][number],
): Partial<InteractionNodeData> {
  const statEffectCount = item.statEffects?.length ?? 0;
  const itemEffectCount = item.itemEffects?.length ?? 0;
  return {
    ...(statEffectCount > 0 ? { statEffectCount } : {}),
    ...(itemEffectCount > 0 ? { itemEffectCount } : {}),
  };
}

function getInteractionNodePresentationData(nodeData: {
  location: NonNullable<Story['locations']>[number] | undefined;
  characters: NonNullable<InteractionNodeData['characters']>;
}): Partial<InteractionNodeData> {
  const { location, characters } = nodeData;
  return {
    ...(location ? { location: { id: location.id, name: location.name } } : {}),
    ...(characters.length > 0 ? { characters } : {}),
  };
}

function getInteractionNodeActivityData(
  item: Story['interactions'][number],
  actions: InteractionNodeActions,
): Partial<InteractionNodeData> {
  const occurrenceCount = actions.occurrenceCounts?.get(item.id) ?? 0;
  const commentCount = actions.commentCounts?.get(item.id) ?? 0;
  return {
    ...(occurrenceCount > 0 ? { occurrenceCount } : {}),
    ...(commentCount > 0 ? { commentCount } : {}),
  };
}

function getInteractionNodeSelectionData(
  item: Story['interactions'][number],
  context: InteractionNodeContext,
  rootTrigger: Trigger | undefined,
): Pick<InteractionNodeData, 'selected'> & Partial<InteractionNodeData> {
  const { actions, selectedId, selectedTrigger } = context;
  return {
    selected: item.id === selectedId,
    ...(actions.onboardingBranchSourceId === item.id ? { onboardingBranchAdd: true } : {}),
    ...(context.needsChoiceLabel.has(item.id) ? { needsChoiceLabel: true } : {}),
    ...(actions.emphasizedInteractionIds
      ? { dimmed: !actions.emphasizedInteractionIds.has(item.id) }
      : {}),
    ...getRootTriggerSelectionData(item, rootTrigger, selectedTrigger, actions),
  };
}

function getRootTriggerSelectionData(
  item: Story['interactions'][number],
  rootTrigger: Trigger | undefined,
  selectedTrigger: SelectedTrigger | undefined,
  actions: InteractionNodeActions,
): Partial<InteractionNodeData> {
  if (!rootTrigger) {
    return {};
  }
  const rootTriggerCommentCount = actions.commentCounts?.get(rootTrigger.id) ?? 0;
  return {
    rootTriggerId: rootTrigger.id,
    ...(rootTriggerCommentCount > 0 ? { rootTriggerCommentCount } : {}),
    rootTriggerSelected:
      selectedTrigger?.interactionId === item.id && selectedTrigger.triggerId === rootTrigger.id,
  };
}

function getInteractionNodeActionData(
  actions: InteractionNodeActions,
): Partial<InteractionNodeData> {
  return {
    ...(actions.onCreateChild ? { onCreateChild: actions.onCreateChild } : {}),
    ...(actions.onCreateParent ? { onCreateParent: actions.onCreateParent } : {}),
    ...(actions.onSelectRootTrigger ? { onSelectRootTrigger: actions.onSelectRootTrigger } : {}),
    ...(actions.onOpenComments ? { onOpenComments: actions.onOpenComments } : {}),
  };
}

export function buildTriggerNodes(
  story: Story | undefined,
  selectedTrigger?: SelectedTrigger,
  actions: TriggerNodeActions = {},
): TriggerFlowNode[] {
  if (!story) {
    return [];
  }
  return story.interactions.flatMap((target, targetIndex) => {
    const context = { story, target, targetIndex, selectedTrigger, actions };
    return getLinkedTriggerGroups(target).map((group, triggerIndex) =>
      buildTriggerNode(context, group, triggerIndex),
    );
  });
}

function buildTriggerNode(
  context: {
    story: Story;
    target: Story['interactions'][number];
    targetIndex: number;
    selectedTrigger: SelectedTrigger | undefined;
    actions: TriggerNodeActions;
  },
  group: LinkedTriggerGroup,
  triggerIndex: number,
): TriggerFlowNode {
  const { story, target, targetIndex, selectedTrigger, actions } = context;
  return {
    id: getTriggerNodeId(target.id, group.primaryTrigger.id),
    type: 'trigger',
    position: getTriggerNodePosition({ story, target, targetIndex, group, triggerIndex }),
    draggable: true,
    selectable: true,
    data: buildTriggerNodeData(target.id, group, selectedTrigger, actions),
  };
}

function buildTriggerNodeData(
  targetId: string,
  group: LinkedTriggerGroup,
  selectedTrigger: SelectedTrigger | undefined,
  actions: TriggerNodeActions,
): TriggerNodeData {
  const triggerIds = group.triggers.map(({ id }) => id);
  const commentCount = triggerIds.reduce(
    (total, triggerId) => total + (actions.commentCounts?.get(triggerId) ?? 0),
    0,
  );
  const commentTargetId = triggerIds.find(
    (triggerId) => (actions.commentCounts?.get(triggerId) ?? 0) > 0,
  );
  return {
    interactionId: targetId,
    triggerId: group.primaryTrigger.id,
    triggerIds,
    selected:
      selectedTrigger?.interactionId === targetId &&
      Boolean(selectedTrigger.triggerId && triggerIds.includes(selectedTrigger.triggerId)),
    conditionCount: getTotalConditionCount(group.triggers),
    inputCount: group.inputInteractionIds.length,
    orGroupCount: group.triggers.length,
    ...(actions.conditionSummary
      ? { conditionSummary: actions.conditionSummary(group.triggers) }
      : {}),
    ...(commentCount > 0 ? { commentCount } : {}),
    ...(commentTargetId !== undefined ? { commentTargetId } : {}),
    ...(actions.onSelectTrigger ? { onSelectTrigger: actions.onSelectTrigger } : {}),
    ...(actions.onOpenComments ? { onOpenComments: actions.onOpenComments } : {}),
  };
}

export function getLinkedTriggerGroups(
  interaction: Story['interactions'][number],
): LinkedTriggerGroup[] {
  return interaction.triggers
    .filter((trigger) => trigger.inputInteractionIds.length > 0)
    .map((trigger) => ({
      inputInteractionIds: [...trigger.inputInteractionIds],
      primaryTrigger: trigger,
      triggers: [trigger],
    }));
}

export function getTotalConditionCount(triggers: Story['interactions'][number]['triggers']) {
  return triggers.reduce((total, trigger) => total + getTriggerConditions(trigger).length, 0);
}

export function getTriggerNodeId(interactionId: string, triggerId: string) {
  return `trigger:${interactionId}:${triggerId}`;
}
