import type {
  ConditionalTextBlock,
  ItemRelationshipType,
  ReaderProgressState,
  StatValue,
  StatValueType,
  Story,
  StoryAccessSettings,
  StoryCollaboratorRole,
} from '@paralleax/shared';
import type { CommittedStoryChangeProposal } from './persistence/story-history.persistence';
import type {
  PersistedItemEffectRow,
  PersistedStatEffectRow,
  PersistedTriggerInputRow,
  PersistedTriggerRow,
} from './persistence/story-projections';

export type StoryChangeProposalCommit =
  | { kind: 'committed'; story: Story }
  | { kind: 'replayed'; proposal: CommittedStoryChangeProposal }
  | { kind: 'missing' };

export type StoryRow = {
  id: string;
  revision: number;
  title: string;
  creator_user_id: string;
  owner_email: string;
  owner_display_name: string;
  visibility: StoryAccessSettings['visibility'];
  edit_policy: StoryAccessSettings['editPolicy'];
  comment_policy: StoryAccessSettings['commentPolicy'];
  actor_id: string | null;
  actor_role: 'user' | 'admin' | null;
  collaborator_role: StoryCollaboratorRole | null;
  start_date_time: string;
  created_at: Date | string;
  updated_at: Date | string;
};
export type StorySummaryRow = StoryRow & {
  interaction_count: number | string;
  total_count: number | string;
};
export type PublicStorySummaryRow = Omit<StorySummaryRow, 'owner_email'>;
export type StoryEditorBootstrapRow = StoryRow & {
  location_count: number | string;
  character_count: number | string;
  stat_definition_count: number | string;
  stat_assignment_count: number | string;
  item_definition_count: number | string;
  item_instance_count: number | string;
  group_count: number | string;
  graph_decoration_count: number | string;
  interaction_count: number | string;
  trigger_count: number | string;
};
export type InteractionRow = {
  id: string;
  story_id: string;
  title: string;
  body: string;
  position_x: number;
  position_y: number;
  location_id: string | null;
  duration_minutes: number;
  conditional_text_blocks: ConditionalTextBlock[];
  sort_order: number;
};
export type GraphDecorationRow = {
  id: string;
  story_id: string;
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
} & ({ kind: 'frame' } | { kind: 'text' });
export type GroupRow = {
  parent_group_id: string | null;
  id: string;
  story_id: string;
  title: string;
  sort_order: number;
};
export type GroupInteractionRow = {
  story_id: string;
  group_id: string;
  interaction_id: string;
  sort_order: number;
};
export type LocationRow = {
  id: string;
  story_id: string;
  name: string;
  description: string;
  category: string;
  image_url: string;
  sort_order: number;
};
export type CharacterRow = LocationRow & {
  is_playable: boolean;
};
export type StatDefinitionRow = {
  id: string;
  story_id: string;
  name: string;
  value_type: StatValueType;
  category: string;
  image_url: string;
  change_per_hour: number;
  sort_order: number;
};
export type StatAssignmentRow = {
  id: string;
  story_id: string;
  stat_definition_id: string;
  owner_type: 'story' | 'character' | 'location' | 'item_definition';
  character_id: string | null;
  location_id: string | null;
  item_definition_id: string | null;
  initial_value: StatValue;
  sort_order: number;
};
export type ItemDefinitionRow = LocationRow;
export type InteractionCharacterRow = {
  story_id: string;
  interaction_id: string;
  character_id: string;
  sort_order: number;
};
export type CharacterItemRow = {
  id: string;
  story_id: string;
  character_id: string | null;
  location_id: string | null;
  item_definition_id: string;
  sort_order: number;
};
export type ItemRelationshipRow = {
  story_id: string;
  parent_item_id: string;
  child_item_id: string;
  relationship_type: ItemRelationshipType;
  slot_key: string | null;
  sort_order: number;
};
export type ReaderProgressRow = {
  slot_id: string;
  name: string | null;
  state: ReaderProgressState;
  created_at: Date | string;
  updated_at: Date | string;
  current_interaction_title?: string | null;
};
export type ReaderProgressSaveArguments = [
  state: ReaderProgressState,
  updatedAt: string,
  slotId?: string,
  name?: string,
  createdAt?: string,
];
export type StoryAssemblyRows = {
  interactions: InteractionRow[];
  graphDecorations: GraphDecorationRow[];
  groups: GroupRow[];
  groupInteractions: GroupInteractionRow[];
  locations: LocationRow[];
  characters: CharacterRow[];
  statDefinitions: StatDefinitionRow[];
  statAssignments: StatAssignmentRow[];
  itemDefinitions: ItemDefinitionRow[];
  interactionCharacters: InteractionCharacterRow[];
  characterItems: CharacterItemRow[];
  itemRelationships: ItemRelationshipRow[];
  statEffects: PersistedStatEffectRow[];
  itemEffects: PersistedItemEffectRow[];
  triggers: PersistedTriggerRow[];
  inputs: PersistedTriggerInputRow[];
};
export type StoryAssemblyIndexes = {
  interactionsByStory: Map<string, InteractionRow[]>;
  graphDecorationsByStory: Map<string, GraphDecorationRow[]>;
  groupsByStory: Map<string, GroupRow[]>;
  interactionsByGroup: Map<string, GroupInteractionRow[]>;
  locationsByStory: Map<string, LocationRow[]>;
  charactersByStory: Map<string, CharacterRow[]>;
  statDefinitionsByStory: Map<string, StatDefinitionRow[]>;
  storyStatsByStory: Map<string, StatAssignmentRow[]>;
  statsByCharacter: Map<string, StatAssignmentRow[]>;
  statsByLocation: Map<string, StatAssignmentRow[]>;
  statsByItemDefinition: Map<string, StatAssignmentRow[]>;
  itemDefinitionsByStory: Map<string, ItemDefinitionRow[]>;
  charactersByInteraction: Map<string, InteractionCharacterRow[]>;
  itemRowsById: Map<string, CharacterItemRow>;
  relationshipByChild: Map<string, ItemRelationshipRow>;
  itemsByCharacter: Map<string, CharacterItemRow[]>;
  itemsByLocation: Map<string, CharacterItemRow[]>;
  effectsByInteraction: Map<string, PersistedStatEffectRow[]>;
  itemEffectsByInteraction: Map<string, PersistedItemEffectRow[]>;
  inputsByTrigger: Map<string, PersistedTriggerInputRow[]>;
  triggersByInteraction: Map<string, PersistedTriggerRow[]>;
};
