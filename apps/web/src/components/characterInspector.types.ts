import type {
  Character,
  ItemDefinition,
  MoveItemInstanceInput,
  StatDefinition,
  StatValue,
} from '@paralleax/shared';
import type {
  InspectorSemanticCommentProps,
  InspectorTextCommentProps,
} from '../features/comments/InspectorCommentField';

export type CharacterInspectorProps = {
  character: Character;
  categorySuggestions?: string[];
  statDefinitions: StatDefinition[];
  itemDefinitions: ItemDefinition[];
  onChange: (patch: Partial<Character>) => void;
  onPatch: (
    id: string,
    patch: Partial<
      Pick<Character, 'name' | 'description' | 'category' | 'imageUrl' | 'isPlayable'>
    >,
  ) => Promise<void>;
  onCreateStat: (characterId: string, statDefinitionId: string) => Promise<void>;
  onPatchStat: (
    characterId: string,
    statId: string,
    patch: { initialValue?: StatValue },
  ) => Promise<void>;
  onDeleteStat: (characterId: string, statId: string) => Promise<void>;
  onCreateItem: (characterId: string, itemDefinitionId: string) => Promise<void>;
  onDeleteItem: (characterId: string, itemId: string) => Promise<void>;
  onMoveItem: (itemId: string, placement: MoveItemInstanceInput) => Promise<void>;
} & InspectorTextCommentProps &
  InspectorSemanticCommentProps;
