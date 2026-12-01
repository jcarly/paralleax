import { isNonEmptyString, type Group, type Story } from '@paralleax/shared';
import {
  projectInteractionLocationId,
  projectItemEffects,
  projectStatEffects,
  projectTriggers,
} from './persistence/story-projections';
import type { StoryAssemblyIndexes, StoryAssemblyRows, StoryRow } from './stories.repository.types';
import { accessSettings, capabilities, iso } from './stories.repository.summary';
import {
  groupBy,
  projectItemInstance,
  projectStatAssignment,
  resolveItemCharacterOwner,
  resolveItemLocationOwner,
} from './stories.repository.row-projectors';
import { projectGraphDecorationRow } from './stories.repository.decoration-projector';

export function projectStoryAssembly(storyRows: StoryRow[], rows: StoryAssemblyRows): Story[] {
  const indexes = indexStoryAssemblyRows(rows);
  return storyRows.map((row) => projectStoryRow(row, indexes));
}

function indexStoryAssemblyRows(rows: StoryAssemblyRows): StoryAssemblyIndexes {
  return {
    ...indexStoryStructure(rows),
    ...indexStoryContext(rows),
    ...indexStoryInventory(rows),
    ...indexStoryEffects(rows),
    ...indexStoryTriggers(rows),
  };
}

function indexStoryStructure(
  rows: StoryAssemblyRows,
): Pick<
  StoryAssemblyIndexes,
  'interactionsByStory' | 'graphDecorationsByStory' | 'groupsByStory' | 'interactionsByGroup'
> {
  return {
    interactionsByStory: groupBy(rows.interactions, ({ story_id }) => story_id),
    graphDecorationsByStory: groupBy(rows.graphDecorations, ({ story_id }) => story_id),
    groupsByStory: groupBy(rows.groups, ({ story_id }) => story_id),
    interactionsByGroup: groupBy(rows.groupInteractions, ({ group_id }) => group_id),
  };
}

function indexStoryContext(
  rows: StoryAssemblyRows,
): Pick<
  StoryAssemblyIndexes,
  | 'locationsByStory'
  | 'charactersByStory'
  | 'statDefinitionsByStory'
  | 'storyStatsByStory'
  | 'statsByCharacter'
  | 'statsByLocation'
  | 'statsByItemDefinition'
  | 'itemDefinitionsByStory'
  | 'charactersByInteraction'
> {
  return {
    locationsByStory: groupBy(rows.locations, ({ story_id }) => story_id),
    charactersByStory: groupBy(rows.characters, ({ story_id }) => story_id),
    statDefinitionsByStory: groupBy(rows.statDefinitions, ({ story_id }) => story_id),
    storyStatsByStory: groupBy(
      rows.statAssignments.filter(({ owner_type }) => owner_type === 'story'),
      ({ story_id }) => story_id,
    ),
    statsByCharacter: groupBy(
      rows.statAssignments.filter(({ owner_type }) => owner_type === 'character'),
      ({ character_id }) => character_id ?? '',
    ),
    statsByLocation: groupBy(
      rows.statAssignments.filter(({ owner_type }) => owner_type === 'location'),
      ({ location_id }) => location_id ?? '',
    ),
    statsByItemDefinition: groupBy(
      rows.statAssignments.filter(({ owner_type }) => owner_type === 'item_definition'),
      ({ item_definition_id }) => item_definition_id ?? '',
    ),
    itemDefinitionsByStory: groupBy(rows.itemDefinitions, ({ story_id }) => story_id),
    charactersByInteraction: groupBy(
      rows.interactionCharacters,
      ({ interaction_id }) => interaction_id,
    ),
  };
}

function indexStoryInventory(
  rows: StoryAssemblyRows,
): Pick<
  StoryAssemblyIndexes,
  'itemRowsById' | 'relationshipByChild' | 'itemsByCharacter' | 'itemsByLocation'
> {
  const itemRowsById = new Map(rows.characterItems.map((item) => [item.id, item]));
  const relationshipByChild = new Map(
    rows.itemRelationships.map((relationship) => [relationship.child_item_id, relationship]),
  );
  return {
    itemRowsById,
    relationshipByChild,
    itemsByCharacter: groupBy(rows.characterItems, (item) =>
      resolveItemCharacterOwner(item, itemRowsById, relationshipByChild),
    ),
    itemsByLocation: groupBy(rows.characterItems, (item) =>
      resolveItemLocationOwner(item, itemRowsById, relationshipByChild),
    ),
  };
}

function indexStoryEffects(
  rows: StoryAssemblyRows,
): Pick<StoryAssemblyIndexes, 'effectsByInteraction' | 'itemEffectsByInteraction'> {
  return {
    effectsByInteraction: groupBy(rows.statEffects, ({ interaction_id }) => interaction_id),
    itemEffectsByInteraction: groupBy(rows.itemEffects, ({ interaction_id }) => interaction_id),
  };
}

function indexStoryTriggers(
  rows: StoryAssemblyRows,
): Pick<StoryAssemblyIndexes, 'inputsByTrigger' | 'triggersByInteraction'> {
  return {
    inputsByTrigger: groupBy(rows.inputs, ({ trigger_id }) => trigger_id),
    triggersByInteraction: groupBy(
      rows.triggers,
      ({ output_interaction_id }) => output_interaction_id,
    ),
  };
}

function projectStoryRow(row: StoryRow, indexes: StoryAssemblyIndexes): Story {
  const storyAssignments = indexes.storyStatsByStory.get(row.id);
  return {
    id: row.id,
    revision: row.revision,
    title: row.title,
    access: accessSettings(row),
    capabilities: capabilities(row),
    owner: { id: row.creator_user_id, displayName: row.owner_display_name },
    startDateTime: row.start_date_time,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
    ...(storyAssignments !== undefined && storyAssignments.length > 0
      ? { stats: storyAssignments.map(projectStatAssignment) }
      : {}),
    groups: projectStoryGroups(row.id, indexes),
    graphDecorations: (indexes.graphDecorationsByStory.get(row.id) ?? []).map(
      projectGraphDecorationRow,
    ),
    locations: projectStoryLocations(row.id, indexes),
    characters: projectStoryCharacters(row.id, indexes),
    statDefinitions: projectStoryStatDefinitions(row.id, indexes),
    itemDefinitions: projectStoryItemDefinitions(row.id, indexes),
    interactions: projectStoryInteractions(row.id, indexes),
  };
}

function projectStoryGroups(storyId: string, indexes: StoryAssemblyIndexes): Group[] {
  return (indexes.groupsByStory.get(storyId) ?? []).map((group) => ({
    id: group.id,
    title: group.title,
    ...(isNonEmptyString(group.parent_group_id) ? { parentGroupId: group.parent_group_id } : {}),
    interactionIds: (indexes.interactionsByGroup.get(group.id) ?? []).map(
      ({ interaction_id }) => interaction_id,
    ),
  }));
}

function projectStoryLocations(storyId: string, indexes: StoryAssemblyIndexes) {
  return (indexes.locationsByStory.get(storyId) ?? []).map((location) => {
    const locationStats = indexes.statsByLocation.get(location.id);
    const locationItems = indexes.itemsByLocation.get(location.id);
    return {
      id: location.id,
      name: location.name,
      description: location.description,
      ...(location.category ? { category: location.category } : {}),
      ...(location.image_url ? { imageUrl: location.image_url } : {}),
      ...(locationStats !== undefined && locationStats.length > 0
        ? { stats: locationStats.map(projectStatAssignment) }
        : {}),
      ...(locationItems !== undefined && locationItems.length > 0
        ? {
            items: locationItems.map((item) =>
              projectItemInstance(item, indexes.relationshipByChild),
            ),
          }
        : {}),
    };
  });
}

function projectStoryCharacters(storyId: string, indexes: StoryAssemblyIndexes) {
  return (indexes.charactersByStory.get(storyId) ?? []).map((character) => ({
    id: character.id,
    name: character.name,
    description: character.description,
    ...(character.category ? { category: character.category } : {}),
    ...(character.image_url ? { imageUrl: character.image_url } : {}),
    ...(character.is_playable ? { isPlayable: true } : {}),
    stats: (indexes.statsByCharacter.get(character.id) ?? []).map(projectStatAssignment),
    items: (indexes.itemsByCharacter.get(character.id) ?? []).map((item) =>
      projectItemInstance(item, indexes.relationshipByChild),
    ),
  }));
}

function projectStoryStatDefinitions(storyId: string, indexes: StoryAssemblyIndexes) {
  return (indexes.statDefinitionsByStory.get(storyId) ?? []).map((definition) => ({
    id: definition.id,
    name: definition.name,
    valueType: definition.value_type,
    ...(definition.category ? { category: definition.category } : {}),
    ...(definition.image_url ? { imageUrl: definition.image_url } : {}),
    ...(definition.change_per_hour ? { changePerHour: definition.change_per_hour } : {}),
  }));
}

function projectStoryItemDefinitions(storyId: string, indexes: StoryAssemblyIndexes) {
  return (indexes.itemDefinitionsByStory.get(storyId) ?? []).map((definition) => ({
    id: definition.id,
    name: definition.name,
    description: definition.description,
    ...(definition.category ? { category: definition.category } : {}),
    ...(definition.image_url ? { imageUrl: definition.image_url } : {}),
    stats: (indexes.statsByItemDefinition.get(definition.id) ?? []).map(projectStatAssignment),
  }));
}

function projectStoryInteractions(storyId: string, indexes: StoryAssemblyIndexes) {
  return (indexes.interactionsByStory.get(storyId) ?? []).map((interaction) => ({
    id: interaction.id,
    title: interaction.title,
    body: interaction.body,
    position: { x: interaction.position_x, y: interaction.position_y },
    ...projectInteractionLocationId(interaction.location_id),
    durationMinutes: interaction.duration_minutes,
    conditionalTextBlocks: interaction.conditional_text_blocks,
    characterIds: (indexes.charactersByInteraction.get(interaction.id) ?? []).map(
      ({ character_id }) => character_id,
    ),
    statEffects: projectStatEffects(indexes.effectsByInteraction.get(interaction.id) ?? []),
    itemEffects: projectItemEffects(indexes.itemEffectsByInteraction.get(interaction.id) ?? []),
    triggers: projectTriggers(
      indexes.triggersByInteraction.get(interaction.id) ?? [],
      indexes.inputsByTrigger,
    ),
  }));
}
