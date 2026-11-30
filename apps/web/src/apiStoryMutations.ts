import type {
  CharacterMutationResult,
  CharacterItemMutationResult,
  CharacterItemDeletionResult,
  CharacterStatMutationResult,
  CharacterStatDeletionResult,
  CreateCharacterInput,
  CreateStatAssignmentInput,
  CreateCharacterItemInput,
  CreateCharacterStatInput,
  CreateInteractionInput,
  CreateGraphDecorationInput,
  CreateGroupInput,
  CreateItemDefinitionInput,
  CreateLocationInput,
  CreateStatDefinitionInput,
  InteractionMutationResult,
  InteractionDeletionResult,
  GraphDecorationMutationResult,
  GraphDecorationDeletionResult,
  GroupMutationResult,
  GroupDeletionResult,
  UpdateGroupInput,
  ItemDefinitionMutationResult,
  LocationMutationResult,
  MoveItemInstanceInput,
  StatDefinitionMutationResult,
  Story,
  TriggerMutationResult,
  TriggerDeletionResult,
  UpdateInteractionInput,
  UpdateStatAssignmentInput,
  UpdateGraphDecorationInput,
  UpdateItemDefinitionInput,
  UpdateCharacterInput,
  UpdateCharacterStatInput,
  UpdateLocationInput,
  UpdateStatDefinitionInput,
  UpdateTriggerInput,
} from '@paralleax/shared';
import { request, loadResponseSchema } from './apiTransport';

type InteractionSaveResponse = InteractionMutationResult | Story;
type TriggerSaveResponse = TriggerMutationResult | Story;

export const storyMutationApi = {
  createInteraction: (storyId: string, input: CreateInteractionInput) =>
    request<InteractionSaveResponse>(
      `/stories/${storyId}/interactions`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
      loadResponseSchema('interactionSaveResponseSchema'),
    ),
  updateInteraction: (storyId: string, interactionId: string, input: UpdateInteractionInput) =>
    request<InteractionSaveResponse>(
      `/stories/${storyId}/interactions/${interactionId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      },
      loadResponseSchema('interactionSaveResponseSchema'),
    ),
  deleteInteraction: (storyId: string, interactionId: string) =>
    request<InteractionDeletionResult>(
      `/stories/${storyId}/interactions/${interactionId}`,
      {
        method: 'DELETE',
      },
      loadResponseSchema('interactionDeletionResultSchema'),
    ),
  createGraphDecoration: (storyId: string, input: CreateGraphDecorationInput) =>
    request<GraphDecorationMutationResult>(
      `/stories/${storyId}/graph-decorations`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
      loadResponseSchema('graphDecorationMutationResultSchema'),
    ),
  createGroup: (storyId: string, input: CreateGroupInput) =>
    request<GroupMutationResult>(
      `/stories/${storyId}/groups`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
      loadResponseSchema('groupMutationResultSchema'),
    ),
  updateGroup: (storyId: string, groupId: string, input: UpdateGroupInput) =>
    request<GroupMutationResult>(
      `/stories/${storyId}/groups/${groupId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      },
      loadResponseSchema('groupMutationResultSchema'),
    ),
  deleteGroup: (storyId: string, groupId: string) =>
    request<GroupDeletionResult>(
      `/stories/${storyId}/groups/${groupId}`,
      { method: 'DELETE' },
      loadResponseSchema('groupDeletionResultSchema'),
    ),
  updateGraphDecoration: (
    storyId: string,
    decorationId: string,
    input: UpdateGraphDecorationInput,
  ) =>
    request<GraphDecorationMutationResult>(
      `/stories/${storyId}/graph-decorations/${decorationId}`,
      { method: 'PATCH', body: JSON.stringify(input) },
      loadResponseSchema('graphDecorationMutationResultSchema'),
    ),
  deleteGraphDecoration: (storyId: string, decorationId: string) =>
    request<GraphDecorationDeletionResult>(
      `/stories/${storyId}/graph-decorations/${decorationId}`,
      {
        method: 'DELETE',
      },
      loadResponseSchema('graphDecorationDeletionResultSchema'),
    ),
  createLocation: (storyId: string, input: CreateLocationInput) =>
    request<LocationMutationResult>(
      `/stories/${storyId}/locations`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
      loadResponseSchema('locationMutationResultSchema'),
    ),
  updateLocation: (storyId: string, locationId: string, input: UpdateLocationInput) =>
    request<LocationMutationResult>(
      `/stories/${storyId}/locations/${locationId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      },
      loadResponseSchema('locationMutationResultSchema'),
    ),
  createCharacter: (storyId: string, input: CreateCharacterInput) =>
    request<CharacterMutationResult>(
      `/stories/${storyId}/characters`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
      loadResponseSchema('characterMutationResultSchema'),
    ),
  updateCharacter: (storyId: string, characterId: string, input: UpdateCharacterInput) =>
    request<CharacterMutationResult>(
      `/stories/${storyId}/characters/${characterId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      },
      loadResponseSchema('characterMutationResultSchema'),
    ),
  createStatDefinition: (storyId: string, input: CreateStatDefinitionInput) =>
    request<StatDefinitionMutationResult>(
      `/stories/${storyId}/stat-definitions`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
      loadResponseSchema('statDefinitionMutationResultSchema'),
    ),
  updateStatDefinition: (
    storyId: string,
    statDefinitionId: string,
    input: UpdateStatDefinitionInput,
  ) =>
    request<StatDefinitionMutationResult>(
      `/stories/${storyId}/stat-definitions/${statDefinitionId}`,
      { method: 'PATCH', body: JSON.stringify(input) },
      loadResponseSchema('statDefinitionMutationResultSchema'),
    ),
  deleteStatDefinition: (storyId: string, statDefinitionId: string) =>
    request<Story>(
      `/stories/${storyId}/stat-definitions/${statDefinitionId}`,
      {
        method: 'DELETE',
      },
      loadResponseSchema('storySchema'),
    ),
  createStatAssignment: (storyId: string, input: CreateStatAssignmentInput) =>
    request<Story>(
      `/stories/${storyId}/stats`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
      loadResponseSchema('storySchema'),
    ),
  updateStatAssignment: (storyId: string, statId: string, input: UpdateStatAssignmentInput) =>
    request<Story>(
      `/stories/${storyId}/stats/${statId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      },
      loadResponseSchema('storySchema'),
    ),
  deleteStatAssignment: (storyId: string, statId: string) =>
    request<Story>(
      `/stories/${storyId}/stats/${statId}`,
      {
        method: 'DELETE',
      },
      loadResponseSchema('storySchema'),
    ),
  createItemDefinition: (storyId: string, input: CreateItemDefinitionInput) =>
    request<ItemDefinitionMutationResult>(
      `/stories/${storyId}/item-definitions`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
      loadResponseSchema('itemDefinitionMutationResultSchema'),
    ),
  updateItemDefinition: (
    storyId: string,
    itemDefinitionId: string,
    input: UpdateItemDefinitionInput,
  ) =>
    request<ItemDefinitionMutationResult>(
      `/stories/${storyId}/item-definitions/${itemDefinitionId}`,
      { method: 'PATCH', body: JSON.stringify(input) },
      loadResponseSchema('itemDefinitionMutationResultSchema'),
    ),
  createCharacterStat: (storyId: string, characterId: string, input: CreateCharacterStatInput) =>
    request<CharacterStatMutationResult>(
      `/stories/${storyId}/characters/${characterId}/stats`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
      loadResponseSchema('characterStatMutationResultSchema'),
    ),
  updateCharacterStat: (
    storyId: string,
    characterId: string,
    statId: string,
    input: UpdateCharacterStatInput,
  ) =>
    request<CharacterStatMutationResult>(
      `/stories/${storyId}/characters/${characterId}/stats/${statId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      },
      loadResponseSchema('characterStatMutationResultSchema'),
    ),
  deleteCharacterStat: (storyId: string, characterId: string, statId: string) =>
    request<CharacterStatDeletionResult>(
      `/stories/${storyId}/characters/${characterId}/stats/${statId}`,
      {
        method: 'DELETE',
      },
      loadResponseSchema('characterStatDeletionResultSchema'),
    ),
  createCharacterItem: (storyId: string, characterId: string, input: CreateCharacterItemInput) =>
    request<CharacterItemMutationResult>(
      `/stories/${storyId}/characters/${characterId}/items`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
      loadResponseSchema('characterItemMutationResultSchema'),
    ),
  deleteCharacterItem: (storyId: string, characterId: string, itemId: string) =>
    request<CharacterItemDeletionResult>(
      `/stories/${storyId}/characters/${characterId}/items/${itemId}`,
      { method: 'DELETE' },
      loadResponseSchema('characterItemDeletionResultSchema'),
    ),
  moveItemInstance: (storyId: string, itemId: string, input: MoveItemInstanceInput) =>
    request<Story>(
      `/stories/${storyId}/items/${itemId}/placement`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      },
      loadResponseSchema('storySchema'),
    ),
  addTrigger: (
    storyId: string,
    interactionId: string,
    input: UpdateTriggerInput = { inputInteractionIds: [] },
  ) =>
    request<TriggerSaveResponse>(
      `/stories/${storyId}/interactions/${interactionId}/triggers`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
      loadResponseSchema('triggerSaveResponseSchema'),
    ),
  updateTrigger: (
    storyId: string,
    interactionId: string,
    triggerId: string,
    input: UpdateTriggerInput,
  ) =>
    request<TriggerSaveResponse>(
      `/stories/${storyId}/interactions/${interactionId}/triggers/${triggerId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      },
      loadResponseSchema('triggerSaveResponseSchema'),
    ),
  deleteTrigger: (storyId: string, interactionId: string, triggerId: string) =>
    request<TriggerDeletionResult>(
      `/stories/${storyId}/interactions/${interactionId}/triggers/${triggerId}`,
      { method: 'DELETE' },
      loadResponseSchema('triggerDeletionResultSchema'),
    ),
};
