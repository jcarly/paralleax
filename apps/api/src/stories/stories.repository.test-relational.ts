
import {
  isNonEmptyString,
  getTriggerAppearanceProbability,
  getTriggerConditionGroups,
  getTriggerTimerSeconds,
  type Story,
} from '@paralleax/shared';
import type { MockQueryResult, QueryMock } from './stories.repository.test-db';
import { story, storyRow } from './stories.repository.test-fixtures';

export function relationalRead(query: QueryMock, saved = story()) {
  query.mockImplementation((sql) => {
    const reader = relationalReaders.find((candidate) => sql.includes(candidate.table));
    return reader ? reader.read(saved) : Promise.resolve({ rows: [] });
  });
}

export type RelationalReader = (saved: Story) => Promise<MockQueryResult>;

export const relationalReaders: Array<{ table: string; read: RelationalReader }> = [
  { table: 'FROM stories', read: readStories },
  { table: 'FROM trigger_inputs', read: readTriggerInputs },
  { table: 'FROM locations', read: readLocations },
  { table: 'FROM graph_decorations', read: readGraphDecorations },
  { table: 'FROM interaction_characters', read: readInteractionCharacters },
  { table: 'FROM interaction_stat_effects', read: readInteractionStatEffects },
  { table: 'FROM interaction_item_effects', read: readInteractionItemEffects },
  { table: 'FROM stat_definitions', read: readStatDefinitions },
  { table: 'FROM stat_assignments', read: readStatAssignments },
  { table: 'FROM item_definitions', read: readItemDefinitions },
  { table: 'FROM item_instances', read: readItemInstances },
  { table: 'FROM item_instance_relationships', read: readItemInstanceRelationships },
  { table: 'FROM characters', read: readCharacters },
  { table: 'FROM triggers', read: readTriggers },
  { table: 'FROM interactions', read: readInteractions },
];

export function readStories(saved: Story): Promise<MockQueryResult> {
  return Promise.resolve({ rows: [storyRow(saved)], rowCount: 1 });
}

export function readTriggerInputs(saved: Story): Promise<MockQueryResult> {
  return Promise.resolve({
    rows: saved.interactions.flatMap((interaction) =>
      interaction.triggers.flatMap((trigger) =>
        trigger.inputInteractionIds.map((inputId, index) => ({
          story_id: saved.id,
          trigger_id: trigger.id,
          input_interaction_id: inputId,
          sort_order: index,
        })),
      ),
    ),
  });
}

export function readLocations(saved: Story): Promise<MockQueryResult> {
  return Promise.resolve({
    rows: (saved.locations ?? []).map((location, index) => ({
      id: location.id,
      story_id: saved.id,
      name: location.name,
      description: location.description,
      category: location.category ?? '',
      sort_order: index,
    })),
  });
}

export function readGraphDecorations(saved: Story): Promise<MockQueryResult> {
  return Promise.resolve({
    rows: (saved.graphDecorations ?? []).map((decoration, index) => ({
      id: decoration.id,
      story_id: saved.id,
      kind: decoration.kind,
      position_x: decoration.position.x,
      position_y: decoration.position.y,
      width: decoration.kind === 'frame' ? decoration.width : null,
      height: decoration.kind === 'frame' ? decoration.height : null,
      text_content: decoration.kind === 'text' ? decoration.text : null,
      color: decoration.color,
      font_size: decoration.kind === 'text' ? decoration.fontSize : null,
      font_family: decoration.kind === 'text' ? decoration.fontFamily : null,
      font_weight: decoration.kind === 'text' ? decoration.fontWeight : null,
      font_style: decoration.kind === 'text' ? decoration.fontStyle : null,
      sort_order: index,
    })),
  });
}

export function readInteractionCharacters(saved: Story): Promise<MockQueryResult> {
  return Promise.resolve({
    rows: saved.interactions.flatMap((interaction) =>
      (interaction.characterIds ?? []).map((characterId, index) => ({
        story_id: saved.id,
        interaction_id: interaction.id,
        character_id: characterId,
        sort_order: index,
      })),
    ),
  });
}

export function readInteractionStatEffects(saved: Story): Promise<MockQueryResult> {
  return Promise.resolve({
    rows: saved.interactions.flatMap((interaction) =>
      (interaction.statEffects ?? []).map((effect, index) => ({
        story_id: saved.id,
        interaction_id: interaction.id,
        stat_id: effect.statId,
        item_id: effect.itemId ?? null,
        operation: effect.operation,
        value: effect.value,
        sort_order: index,
      })),
    ),
  });
}

export function readInteractionItemEffects(saved: Story): Promise<MockQueryResult> {
  return Promise.resolve({
    rows: saved.interactions.flatMap((interaction) =>
      (interaction.itemEffects ?? []).map((effect, index) => ({
        story_id: saved.id,
        interaction_id: interaction.id,
        item_id: effect.itemId,
        operation: effect.operation,
        sort_order: index,
      })),
    ),
  });
}

export function readStatDefinitions(saved: Story): Promise<MockQueryResult> {
  return Promise.resolve({
    rows: (saved.statDefinitions ?? []).map((definition, index) => ({
      id: definition.id,
      story_id: saved.id,
      name: definition.name,
      value_type: definition.valueType,
      category: definition.category ?? '',
      image_url: definition.imageUrl ?? '',
      change_per_hour: definition.changePerHour ?? 0,
      sort_order: index,
    })),
  });
}

export function readStatAssignments(saved: Story): Promise<MockQueryResult> {
  return Promise.resolve({
    rows: collectStatAssignments(saved).map((assignment) => statAssignmentRow(saved, assignment)),
  });
}

export function collectStatAssignments(saved: Story) {
  return [
    ...(saved.stats ?? []).map((stat, index) => ({
      stat,
      owner_type: 'story',
      character_id: null,
      location_id: null,
      item_definition_id: null,
      sort_order: index,
    })),
    ...(saved.characters ?? []).flatMap((character) =>
      (character.stats ?? []).map((stat, index) => ({
        stat,
        owner_type: 'character',
        character_id: character.id,
        location_id: null,
        item_definition_id: null,
        sort_order: index,
      })),
    ),
    ...(saved.locations ?? []).flatMap((location) =>
      (location.stats ?? []).map((stat, index) => ({
        stat,
        owner_type: 'location',
        character_id: null,
        location_id: location.id,
        item_definition_id: null,
        sort_order: index,
      })),
    ),
    ...(saved.itemDefinitions ?? []).flatMap((definition) =>
      (definition.stats ?? []).map((stat, index) => ({
        stat,
        owner_type: 'item_definition',
        character_id: null,
        location_id: null,
        item_definition_id: definition.id,
        sort_order: index,
      })),
    ),
  ];
}

export function statAssignmentRow(
  saved: Story,
  { stat, ...owner }: ReturnType<typeof collectStatAssignments>[number],
) {
  return {
    id: stat.id,
    story_id: saved.id,
    stat_definition_id: stat.statDefinitionId,
    initial_value: stat.initialValue,
    ...owner,
  };
}

export function readItemDefinitions(saved: Story): Promise<MockQueryResult> {
  return Promise.resolve({
    rows: (saved.itemDefinitions ?? []).map((definition, index) => ({
      id: definition.id,
      story_id: saved.id,
      name: definition.name,
      description: definition.description,
      category: definition.category ?? '',
      image_url: definition.imageUrl ?? '',
      sort_order: index,
    })),
  });
}

export function readItemInstances(saved: Story): Promise<MockQueryResult> {
  return Promise.resolve({
    rows: [
      ...(saved.characters ?? []).flatMap((character) =>
        (character.items ?? []).map((item, index) => ({
          id: item.id,
          story_id: saved.id,
          character_id: isNonEmptyString(item.parentItemId) ? null : character.id,
          location_id: null,
          item_definition_id: item.itemDefinitionId,
          sort_order: index,
        })),
      ),
      ...(saved.locations ?? []).flatMap((location) =>
        (location.items ?? []).map((item, index) => ({
          id: item.id,
          story_id: saved.id,
          character_id: null,
          location_id: isNonEmptyString(item.parentItemId) ? null : location.id,
          item_definition_id: item.itemDefinitionId,
          sort_order: index,
        })),
      ),
    ],
  });
}

export function readItemInstanceRelationships(saved: Story): Promise<MockQueryResult> {
  return Promise.resolve({
    rows: [...(saved.characters ?? []), ...(saved.locations ?? [])].flatMap((owner) =>
      (owner.items ?? []).flatMap((item, index) =>
        isNonEmptyString(item.parentItemId) && item.relationshipType
          ? [
              {
                story_id: saved.id,
                parent_item_id: item.parentItemId,
                child_item_id: item.id,
                relationship_type: item.relationshipType,
                slot_key: item.slotKey ?? null,
                sort_order: index,
              },
            ]
          : [],
      ),
    ),
  });
}

export function readCharacters(saved: Story): Promise<MockQueryResult> {
  return Promise.resolve({
    rows: (saved.characters ?? []).map((character, index) => ({
      id: character.id,
      story_id: saved.id,
      name: character.name,
      description: character.description,
      category: character.category ?? '',
      sort_order: index,
    })),
  });
}

export function readTriggers(saved: Story): Promise<MockQueryResult> {
  return Promise.resolve({
    rows: saved.interactions.flatMap((interaction) =>
      interaction.triggers.map((trigger, index) => ({
        id: trigger.id,
        story_id: saved.id,
        output_interaction_id: interaction.id,
        position_x: trigger.position?.x ?? null,
        position_y: trigger.position?.y ?? null,
        sort_order: index,
        condition_groups: getTriggerConditionGroups(trigger),
        appearance_probability: getTriggerAppearanceProbability(trigger),
        timer_seconds: getTriggerTimerSeconds(trigger),
      })),
    ),
  });
}

export function readInteractions(saved: Story): Promise<MockQueryResult> {
  return Promise.resolve({
    rows: saved.interactions.map((interaction, index) => ({
      id: interaction.id,
      story_id: saved.id,
      title: interaction.title,
      body: interaction.body,
      position_x: interaction.position.x,
      position_y: interaction.position.y,
      location_id: interaction.locationId ?? null,
      duration_minutes: interaction.durationMinutes ?? 0,
      conditional_text_blocks: interaction.conditionalTextBlocks ?? [],
      sort_order: index,
    })),
  });
}
