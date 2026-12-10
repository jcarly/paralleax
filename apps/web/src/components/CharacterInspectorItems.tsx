import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ItemDefinition } from '@paralleax/shared';
import { InspectorCommentSlot } from '../features/comments/InspectorCommentField';
import { ItemInstanceTree } from './ItemInstanceTree';
import type { CharacterInspectorProps } from './characterInspector.types';

type CharacterItemsProps = Pick<
  CharacterInspectorProps,
  | 'character'
  | 'itemDefinitions'
  | 'statDefinitions'
  | 'onCreateItem'
  | 'onDeleteItem'
  | 'onMoveItem'
  | 'semanticCommentCounts'
  | 'onOpenSemanticComments'
>;

export function CharacterItemsSection(props: CharacterItemsProps) {
  const { t } = useTranslation();
  const { character, itemDefinitions } = props;
  const [selectedDefinitionId, setSelectedDefinitionId] = useState('');
  const selectedId = itemDefinitions.some(({ id }) => id === selectedDefinitionId)
    ? selectedDefinitionId
    : (itemDefinitions[0]?.id ?? '');
  const items = character.items ?? [];
  return (
    <InspectorCommentSlot
      slot={{ kind: 'section', section: 'items' }}
      label={t('inspector.items')}
      semanticCommentCounts={props.semanticCommentCounts}
      onOpenSemanticComments={props.onOpenSemanticComments}
    >
      <CharacterItemsHeading />
      <CharacterItemAssignment
        characterId={character.id}
        selectedId={selectedId}
        itemDefinitions={itemDefinitions}
        onSelect={setSelectedDefinitionId}
        onCreate={props.onCreateItem}
      />
      {items.length === 0 ? (
        <p className="hint">{t('inspector.noOwnedItems')}</p>
      ) : (
        <ItemInstanceTree
          items={items}
          itemDefinitions={itemDefinitions}
          statDefinitions={props.statDefinitions}
          rootPlacement={{ characterId: character.id }}
          onMove={props.onMoveItem}
          onDelete={(itemId) => props.onDeleteItem(character.id, itemId)}
        />
      )}
    </InspectorCommentSlot>
  );
}

function CharacterItemsHeading() {
  const { t } = useTranslation();
  return (
    <div className="inspector-section-header editor-heading-row">
      <h3>{t('inspector.items')}</h3>
    </div>
  );
}

function CharacterItemAssignment({
  characterId,
  selectedId,
  itemDefinitions,
  onSelect,
  onCreate,
}: {
  characterId: string;
  selectedId: string;
  itemDefinitions: ItemDefinition[];
  onSelect: (id: string) => void;
  onCreate: CharacterInspectorProps['onCreateItem'];
}) {
  const { t } = useTranslation();
  if (itemDefinitions.length === 0) {
    return <p className="hint">{t('inspector.createItemFirst')}</p>;
  }
  return (
    <div className="stat-assignment">
      <select
        className="form-control form-control--compact"
        aria-label={t('inspector.itemToAdd')}
        value={selectedId}
        onChange={(event) => {
          onSelect(event.target.value);
        }}
      >
        {itemDefinitions.map((definition) => (
          <option key={definition.id} value={definition.id}>
            {definition.name}
          </option>
        ))}
      </select>
      <button
        className="secondary"
        type="button"
        aria-label={t('inspector.addItem')}
        onClick={() => void onCreate(characterId, selectedId)}
      >
        {t('inspector.add')}
      </button>
    </div>
  );
}
