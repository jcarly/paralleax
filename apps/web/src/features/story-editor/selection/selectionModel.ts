import type { CommentTargetType, Story } from '@paralleax/shared';
import type { StoryContextReference } from '../../../storyNavigation';
import type { StoryGraphSelection } from '../../../storyGraphSelection';

export type SelectionGestureMode = 'replace' | 'add' | 'remove';

export function hasNonEmptyIdentifier(value: string | undefined): value is string {
  return value !== undefined && value !== '';
}

export function getGraphSelectionBase(
  graphSelection: StoryGraphSelection | undefined,
  selectedId: string | undefined,
) {
  if (graphSelection !== undefined) {
    return graphSelection;
  }
  return hasNonEmptyIdentifier(selectedId)
    ? { interactionIds: [selectedId], triggers: [] }
    : undefined;
}

export function getSelectionGestureMode(event?: {
  shiftKey: boolean;
  altKey: boolean;
}): SelectionGestureMode {
  if (event?.altKey === true) {
    return 'remove';
  }
  return event?.shiftKey === true ? 'add' : 'replace';
}

export function getNextGraphSelection(
  candidate: StoryGraphSelection | undefined,
  base: StoryGraphSelection | undefined,
  mode: SelectionGestureMode,
) {
  if (mode === 'replace' || base === undefined) {
    return mode === 'remove' ? base : candidate;
  }
  const interactionIds = combineInteractionSelection(candidate, base, mode);
  const triggers = combineTriggerSelection(candidate, base, mode);
  return interactionIds.length > 0 || triggers.length > 0
    ? { interactionIds, triggers }
    : undefined;
}

function combineInteractionSelection(
  candidate: StoryGraphSelection | undefined,
  base: StoryGraphSelection,
  mode: Exclude<SelectionGestureMode, 'replace'>,
) {
  const selectedIds = new Set(candidate?.interactionIds ?? []);
  return mode === 'add'
    ? [...new Set([...base.interactionIds, ...selectedIds])]
    : base.interactionIds.filter((id) => !selectedIds.has(id));
}

function combineTriggerSelection(
  candidate: StoryGraphSelection | undefined,
  base: StoryGraphSelection,
  mode: Exclude<SelectionGestureMode, 'replace'>,
) {
  const selectedTriggerIds = new Set(candidate?.triggers.map(({ nodeId }) => nodeId) ?? []);
  return mode === 'add'
    ? [
        ...base.triggers.filter(({ nodeId }) => !selectedTriggerIds.has(nodeId)),
        ...(candidate?.triggers ?? []),
      ]
    : base.triggers.filter(({ nodeId }) => !selectedTriggerIds.has(nodeId));
}

export function hasAnyInspectorSelection(selections: {
  graphSelection: StoryGraphSelection | undefined;
  selected: { id: string } | undefined;
  selectedTriggerTarget: { trigger: { id: string } } | undefined;
  selectedGraphDecoration: NonNullable<Story['graphDecorations']>[number] | undefined;
  selectedLocation: NonNullable<Story['locations']>[number] | undefined;
  selectedCharacter: NonNullable<Story['characters']>[number] | undefined;
  selectedStatDefinition: NonNullable<Story['statDefinitions']>[number] | undefined;
  selectedItemDefinition: NonNullable<Story['itemDefinitions']>[number] | undefined;
  isCreatingStatDefinition: boolean;
}) {
  return Boolean(
    [
      selections.graphSelection,
      selections.selected,
      selections.selectedTriggerTarget,
      selections.selectedGraphDecoration,
      selections.selectedLocation,
      selections.selectedCharacter,
      selections.selectedStatDefinition,
      selections.isCreatingStatDefinition || selections.selectedItemDefinition,
    ].some(Boolean),
  );
}

export function getSelectedContextReference(selection: {
  selectedLocationId: string | undefined;
  selectedCharacterId: string | undefined;
  selectedStatDefinitionId: string | undefined;
  selectedItemDefinitionId: string | undefined;
}): StoryContextReference | undefined {
  if (hasNonEmptyIdentifier(selection.selectedLocationId)) {
    return { type: 'location', id: selection.selectedLocationId };
  }
  if (hasNonEmptyIdentifier(selection.selectedCharacterId)) {
    return { type: 'character', id: selection.selectedCharacterId };
  }
  if (hasNonEmptyIdentifier(selection.selectedStatDefinitionId)) {
    return { type: 'stat', id: selection.selectedStatDefinitionId };
  }
  return hasNonEmptyIdentifier(selection.selectedItemDefinitionId)
    ? { type: 'item', id: selection.selectedItemDefinitionId }
    : undefined;
}

export function getSelectedCommentTarget(entities: {
  selected: { id: string } | undefined;
  selectedTriggerTarget: { trigger: { id: string } } | undefined;
  selectedLocation: { id: string } | undefined;
  selectedCharacter: { id: string } | undefined;
  selectedStatDefinition: { id: string } | undefined;
  selectedItemDefinition: { id: string } | undefined;
}): { targetType: CommentTargetType; targetId: string } | undefined {
  if (entities.selected) {
    return { targetType: 'interaction', targetId: entities.selected.id };
  }
  if (entities.selectedTriggerTarget) {
    return { targetType: 'trigger', targetId: entities.selectedTriggerTarget.trigger.id };
  }
  if (entities.selectedLocation) {
    return { targetType: 'location', targetId: entities.selectedLocation.id };
  }
  if (entities.selectedCharacter) {
    return { targetType: 'character', targetId: entities.selectedCharacter.id };
  }
  if (entities.selectedStatDefinition) {
    return { targetType: 'statDefinition', targetId: entities.selectedStatDefinition.id };
  }
  return entities.selectedItemDefinition
    ? { targetType: 'itemDefinition', targetId: entities.selectedItemDefinition.id }
    : undefined;
}
