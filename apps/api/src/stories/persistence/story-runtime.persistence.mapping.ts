import type { ConditionalTextBlock } from '@paralleax/shared';
import {
  projectInteractionLocationId,
  projectItemEffects,
  projectStatEffects,
  projectTriggers,
  type PersistedItemEffectRow,
  type PersistedStatEffectRow,
  type PersistedTriggerInputRow,
  type PersistedTriggerRow,
} from './story-projections';

export type RuntimeInteractionRow = {
  id: string;
  title: string;
  body: string;
  position_x: number;
  position_y: number;
  location_id: string | null;
  duration_minutes: number;
  conditional_text_blocks: ConditionalTextBlock[];
  sort_order: number;
};

export type RuntimeInteractionCharacterRow = {
  interaction_id: string;
  character_id: string;
  sort_order: number;
};

export type RuntimeSliceRows = {
  interactions: RuntimeInteractionRow[];
  triggerRows: PersistedTriggerRow[];
  triggerInputs: PersistedTriggerInputRow[];
  characters: RuntimeInteractionCharacterRow[];
  statEffects: PersistedStatEffectRow[];
  itemEffects: PersistedItemEffectRow[];
  references: { id: string; title: string }[];
};

type RuntimeRowIndexes = {
  triggersByInteraction: Map<string, PersistedTriggerRow[]>;
  inputsByTrigger: Map<string, PersistedTriggerInputRow[]>;
  charactersByInteraction: Map<string, RuntimeInteractionCharacterRow[]>;
  statEffectsByInteraction: Map<string, PersistedStatEffectRow[]>;
  itemEffectsByInteraction: Map<string, PersistedItemEffectRow[]>;
};

export function mapRuntimeInteractions(rows: RuntimeSliceRows) {
  const indexes = indexRuntimeRows(rows);
  return rows.interactions.map((interaction) => mapRuntimeInteraction(interaction, indexes));
}

function indexRuntimeRows(rows: RuntimeSliceRows): RuntimeRowIndexes {
  return {
    triggersByInteraction: groupBy(
      rows.triggerRows,
      ({ output_interaction_id }) => output_interaction_id,
    ),
    inputsByTrigger: groupBy(rows.triggerInputs, ({ trigger_id }) => trigger_id),
    charactersByInteraction: groupBy(rows.characters, ({ interaction_id }) => interaction_id),
    statEffectsByInteraction: groupBy(rows.statEffects, ({ interaction_id }) => interaction_id),
    itemEffectsByInteraction: groupBy(rows.itemEffects, ({ interaction_id }) => interaction_id),
  };
}

function mapRuntimeInteraction(interaction: RuntimeInteractionRow, indexes: RuntimeRowIndexes) {
  return {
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
    statEffects: projectStatEffects(indexes.statEffectsByInteraction.get(interaction.id) ?? []),
    itemEffects: projectItemEffects(indexes.itemEffectsByInteraction.get(interaction.id) ?? []),
    triggers: projectTriggers(
      indexes.triggersByInteraction.get(interaction.id) ?? [],
      indexes.inputsByTrigger,
    ),
  };
}

function groupBy<T>(items: readonly T[], keyOf: (item: T) => string): Map<string, T[]> {
  const result = new Map<string, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    result.set(key, [...(result.get(key) ?? []), item]);
  }
  return result;
}
