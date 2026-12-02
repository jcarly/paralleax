import {
  type StoryEditorInteractionContentPage,
  type StatValue,
  type TriggerConditionGroup,
} from '@paralleax/shared';

export interface ReadPageOptions {
  storyId: string;
  revision: number;
  page: number;
  pageSize: number;
}

export type ContextRow = {
  id: string;
  name: string;
  description: string;
  category: string;
  image_url: string;
  sort_order: number;
};

export type CharacterRow = ContextRow & { is_playable: boolean };

export type StatDefinitionRow = {
  id: string;
  name: string;
  value_type: 'number' | 'boolean' | 'string';
  category: string;
  image_url: string;
  change_per_hour: number;
  sort_order: number;
};

export type StatAssignmentRow = {
  id: string;
  stat_definition_id: string;
  owner_type: 'story' | 'character' | 'location' | 'item_definition';
  character_id: string | null;
  location_id: string | null;
  item_definition_id: string | null;
  initial_value: StatValue;
  sort_order: number;
};

export type ItemInstanceRow = {
  id: string;
  owner_character_id: string | null;
  owner_location_id: string | null;
  item_definition_id: string;
  parent_item_id: string | null;
  relationship_type:
    'contained' | 'equipped' | 'attached' | 'part_of' | 'installed' | 'worn' | 'held' | null;
  slot_key: string | null;
  sort_order: number;
};

export type GraphDecorationRow = {
  id: string;
  kind: 'frame' | 'text';
  position_x: number;
  position_y: number;
  width: number | null;
  height: number | null;
  text_content: string | null;
  color: string;
  font_size: number | null;
  font_family: 'sans' | 'serif' | 'monospace' | 'display' | null;
  font_weight: 'normal' | 'bold' | null;
  font_style: 'normal' | 'italic' | null;
  sort_order: number;
};

export type GroupRow = {
  parent_group_id: string | null;
  id: string;
  title: string;
  sort_order: number;
};

export type GroupInteractionRow = {
  group_id: string;
  interaction_id: string;
  sort_order: number;
};

export type InteractionSummaryRow = {
  id: string;
  title: string;
  position_x: number;
  position_y: number;
  location_id: string | null;
  sort_order: number;
};

export type TriggerStructureRow = {
  id: string;
  output_interaction_id: string;
  position_x: number | null;
  position_y: number | null;
  interaction_sort_order: number;
  sort_order: number;
};

export type TriggerInputRow = {
  trigger_id: string;
  input_interaction_id: string;
  sort_order: number;
};

export type InteractionContentRow = {
  id: string;
  body: string;
  duration_minutes: number;
  conditional_text_blocks: StoryEditorInteractionContentPage['interactions'][number]['conditionalTextBlocks'];
  sort_order: number;
};

export type InteractionCharacterRow = {
  interaction_id: string;
  character_id: string;
  sort_order: number;
};

export type StatEffectRow = {
  interaction_id: string;
  stat_id: string;
  item_id: string | null;
  operation: 'add' | 'set';
  value: StatValue | null;
  expression: string | null;
  sort_order: number;
};

export type ItemEffectRow = {
  interaction_id: string;
  item_id: string | null;
  item_definition_id: string | null;
  character_id: string | null;
  operation: 'obtain' | 'lose';
  sort_order: number;
};

export type TriggerContentRow = {
  id: string;
  condition_groups: TriggerConditionGroup[];
  appearance_probability: number;
  timer_seconds: number | null;
  probability_key: string | null;
  interaction_sort_order: number;
  sort_order: number;
};

export type ContextPageRows = {
  locations: ContextRow[];
  characters: CharacterRow[];
  statDefinitions: StatDefinitionRow[];
  statAssignments: StatAssignmentRow[];
  itemDefinitions: ContextRow[];
  itemInstances: ItemInstanceRow[];
  graphDecorations: GraphDecorationRow[];
  groups: GroupRow[];
};
