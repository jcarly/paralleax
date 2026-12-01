import { getStatValueType, type ItemDefinition, type StatDefinition } from '@paralleax/shared';
import { useTranslation } from 'react-i18next';
import {
  InspectorCommentSlot,
  type InspectorSemanticCommentProps,
  type InspectorTextCommentProps,
} from '../features/comments/InspectorCommentField';
import { RemoveRowButton } from './RemoveRowButton';
import { StatValueField } from './StatValueField';
import {
  InspectorCategoryField,
  InspectorDescriptionField,
  InspectorImageField,
  InspectorNameField,
} from './InspectorEntityFields';

type ItemDefinitionPatch = Partial<
  Pick<ItemDefinition, 'name' | 'description' | 'category' | 'imageUrl' | 'stats'>
>;
type ItemDefinitionChange = (next: ItemDefinition) => void;
type ItemDefinitionPatchAction = (id: string, patch: ItemDefinitionPatch) => Promise<void>;

type ItemDefinitionFieldProps = {
  itemDefinition: ItemDefinition;
  categorySuggestions: string[];
  onChange: ItemDefinitionChange;
  onPatch: ItemDefinitionPatchAction;
} & InspectorTextCommentProps &
  InspectorSemanticCommentProps;

export function ItemDefinitionInspectorFields(props: ItemDefinitionFieldProps) {
  const { itemDefinition, onChange, onPatch } = props;
  return (
    <>
      <InspectorImageField
        imageUrl={itemDefinition.imageUrl}
        semanticCommentCounts={props.semanticCommentCounts}
        onOpenSemanticComments={props.onOpenSemanticComments}
        onChange={(imageUrl) => {
          onChange({ ...itemDefinition, imageUrl });
        }}
        onCommit={(imageUrl) => {
          void onPatch(itemDefinition.id, { imageUrl });
        }}
      />
      <InspectorNameField
        value={itemDefinition.name}
        textCommentCounts={props.textCommentCounts}
        onOpenTextComments={props.onOpenTextComments}
        onChange={(name) => {
          onChange({ ...itemDefinition, name });
        }}
        onCommit={(name) => onPatch(itemDefinition.id, { name })}
      />
      <InspectorCategoryField
        category={itemDefinition.category}
        suggestions={props.categorySuggestions}
        semanticCommentCounts={props.semanticCommentCounts}
        onOpenSemanticComments={props.onOpenSemanticComments}
        onChange={(category) => {
          onChange({ ...itemDefinition, category });
        }}
        onCommit={(category) => {
          void onPatch(itemDefinition.id, { category });
        }}
      />
      <InspectorDescriptionField
        value={itemDefinition.description}
        textCommentCounts={props.textCommentCounts}
        onOpenTextComments={props.onOpenTextComments}
        onChange={(description) => {
          onChange({ ...itemDefinition, description });
        }}
        onCommit={(description) => {
          void onPatch(itemDefinition.id, { description });
        }}
      />
    </>
  );
}

export function ItemDefinitionStatsSection({
  itemDefinition,
  statDefinitions,
  onChange,
  onPatch,
  semanticCommentCounts,
  onOpenSemanticComments,
}: {
  itemDefinition: ItemDefinition;
  statDefinitions: StatDefinition[];
  onChange: ItemDefinitionChange;
  onPatch: ItemDefinitionPatchAction;
} & InspectorSemanticCommentProps) {
  const { t } = useTranslation();
  const itemStats = itemDefinition.stats ?? [];
  return (
    <InspectorCommentSlot
      slot={{ kind: 'section', section: 'stats' }}
      label={t('inspector.itemStats')}
      semanticCommentCounts={semanticCommentCounts}
      onOpenSemanticComments={onOpenSemanticComments}
    >
      <header className="inspector-section-header editor-heading-row">
        <h3>{t('inspector.itemStats')}</h3>
        <AddItemStatButton
          itemDefinition={itemDefinition}
          itemStats={itemStats}
          statDefinitions={statDefinitions}
          onChange={onChange}
          onPatch={onPatch}
        />
      </header>
      {itemStats.map((stat, index) => (
        <ItemStatRow
          key={stat.statDefinitionId}
          itemDefinition={itemDefinition}
          stat={stat}
          index={index}
          statDefinitions={statDefinitions}
          onChange={onChange}
          onPatch={onPatch}
        />
      ))}
    </InspectorCommentSlot>
  );
}

function AddItemStatButton({
  itemDefinition,
  itemStats,
  statDefinitions,
  onChange,
  onPatch,
}: {
  itemDefinition: ItemDefinition;
  itemStats: NonNullable<ItemDefinition['stats']>;
  statDefinitions: StatDefinition[];
  onChange: ItemDefinitionChange;
  onPatch: ItemDefinitionPatchAction;
}) {
  const { t } = useTranslation();
  return (
    <button
      className="secondary"
      type="button"
      disabled={itemStats.length >= statDefinitions.length}
      onClick={() => {
        addItemStat({ itemDefinition, itemStats, statDefinitions, onChange, onPatch });
      }}
    >
      {t('inspector.addStat')}
    </button>
  );
}

function addItemStat({
  itemDefinition,
  itemStats,
  statDefinitions,
  onChange,
  onPatch,
}: {
  itemDefinition: ItemDefinition;
  itemStats: NonNullable<ItemDefinition['stats']>;
  statDefinitions: StatDefinition[];
  onChange: ItemDefinitionChange;
  onPatch: ItemDefinitionPatchAction;
}) {
  const candidate = statDefinitions.find(
    ({ id }) => !itemStats.some(({ statDefinitionId }) => statDefinitionId === id),
  );
  if (!candidate) {
    throw new Error('Expected an unused stat definition when adding an item stat.');
  }
  const stats = [...itemStats, createInitialItemStat(candidate)];
  onChange({ ...itemDefinition, stats });
  void onPatch(itemDefinition.id, { stats });
}

function createInitialItemStat(definition: StatDefinition) {
  return {
    id: crypto.randomUUID(),
    statDefinitionId: definition.id,
    initialValue: createInitialItemStatValue(definition),
  };
}

function createInitialItemStatValue(definition: StatDefinition) {
  const valueType = getStatValueType(definition);
  return valueType === 'number' ? 0 : valueType === 'boolean' ? false : '';
}

function ItemStatRow({
  itemDefinition,
  stat,
  index,
  statDefinitions,
  onChange,
  onPatch,
}: {
  itemDefinition: ItemDefinition;
  stat: NonNullable<ItemDefinition['stats']>[number];
  index: number;
  statDefinitions: StatDefinition[];
  onChange: ItemDefinitionChange;
  onPatch: ItemDefinitionPatchAction;
}) {
  const { t } = useTranslation();
  const itemStats = itemDefinition.stats ?? [];
  return (
    <div className="stat-effect-row">
      <ItemStatDefinitionSelect
        itemDefinition={itemDefinition}
        itemStats={itemStats}
        stat={stat}
        index={index}
        statDefinitions={statDefinitions}
        onChange={onChange}
        onPatch={onPatch}
      />
      <ItemStatInitialValueField
        itemDefinition={itemDefinition}
        stat={stat}
        index={index}
        statDefinitions={statDefinitions}
        onChange={onChange}
        onPatch={onPatch}
      />
      <RemoveRowButton
        label={t('inspector.deleteItemStat')}
        onRemove={() => {
          removeItemStat({ itemDefinition, index, onChange, onPatch });
        }}
      />
    </div>
  );
}

function ItemStatDefinitionSelect({
  itemDefinition,
  itemStats,
  stat,
  index,
  statDefinitions,
  onChange,
  onPatch,
}: {
  itemDefinition: ItemDefinition;
  itemStats: NonNullable<ItemDefinition['stats']>;
  stat: NonNullable<ItemDefinition['stats']>[number];
  index: number;
  statDefinitions: StatDefinition[];
  onChange: ItemDefinitionChange;
  onPatch: ItemDefinitionPatchAction;
}) {
  const { t } = useTranslation();
  return (
    <select
      className="form-control form-control--compact"
      aria-label={t('inspector.itemStat')}
      value={stat.statDefinitionId}
      onChange={(event) => {
        updateItemStatDefinition({
          itemDefinition,
          itemStats,
          stat,
          index,
          statDefinitions,
          statDefinitionId: event.target.value,
          onChange,
          onPatch,
        });
      }}
    >
      <ItemStatOptions itemStats={itemStats} index={index} statDefinitions={statDefinitions} />
    </select>
  );
}

function ItemStatOptions({
  itemStats,
  index,
  statDefinitions,
}: {
  itemStats: NonNullable<ItemDefinition['stats']>;
  index: number;
  statDefinitions: StatDefinition[];
}) {
  return statDefinitions.map((definition) => (
    <option
      key={definition.id}
      value={definition.id}
      disabled={itemStats.some(
        (candidate, candidateIndex) =>
          candidateIndex !== index && candidate.statDefinitionId === definition.id,
      )}
    >
      {definition.name}
    </option>
  ));
}

function ItemStatInitialValueField({
  itemDefinition,
  stat,
  index,
  statDefinitions,
  onChange,
  onPatch,
}: {
  itemDefinition: ItemDefinition;
  stat: NonNullable<ItemDefinition['stats']>[number];
  index: number;
  statDefinitions: StatDefinition[];
  onChange: ItemDefinitionChange;
  onPatch: ItemDefinitionPatchAction;
}) {
  const { t } = useTranslation();
  return (
    <StatValueField
      ariaLabel={t('inspector.itemStatInitialValue')}
      value={stat.initialValue}
      valueType={getStatValueType(
        statDefinitions.find(({ id }) => id === stat.statDefinitionId) ?? {
          id: stat.statDefinitionId,
          name: stat.statDefinitionId,
        },
      )}
      onChange={(initialValue) => {
        updateItemStatValue({ itemDefinition, stat, index, initialValue, onChange });
      }}
      onBlur={(initialValue) => {
        updateItemStatValue({ itemDefinition, stat, index, initialValue, onPatch });
      }}
    />
  );
}

function updateItemStatDefinition({
  itemDefinition,
  itemStats,
  stat,
  index,
  statDefinitions,
  statDefinitionId,
  onChange,
  onPatch,
}: {
  itemDefinition: ItemDefinition;
  itemStats: NonNullable<ItemDefinition['stats']>;
  stat: NonNullable<ItemDefinition['stats']>[number];
  index: number;
  statDefinitions: StatDefinition[];
  statDefinitionId: string;
  onChange: ItemDefinitionChange;
  onPatch: ItemDefinitionPatchAction;
}) {
  const definition = statDefinitions.find(({ id }) => id === statDefinitionId);
  if (!definition) {
    throw new Error(`Expected stat definition ${statDefinitionId} to exist.`);
  }
  const stats = [...itemStats];
  stats[index] = {
    ...stat,
    statDefinitionId: definition.id,
    initialValue: createInitialItemStatValue(definition),
  };
  onChange({ ...itemDefinition, stats });
  void onPatch(itemDefinition.id, { stats });
}

function updateItemStatValue({
  itemDefinition,
  stat,
  index,
  initialValue,
  onChange,
  onPatch,
}: {
  itemDefinition: ItemDefinition;
  stat: NonNullable<ItemDefinition['stats']>[number];
  index: number;
  initialValue: NonNullable<ItemDefinition['stats']>[number]['initialValue'];
  onChange?: ItemDefinitionChange;
  onPatch?: ItemDefinitionPatchAction;
}) {
  const stats = [...(itemDefinition.stats ?? [])];
  stats[index] = { ...stat, initialValue };
  onChange?.({ ...itemDefinition, stats });
  if (onPatch) {
    void onPatch(itemDefinition.id, { stats });
  }
}

function removeItemStat({
  itemDefinition,
  index,
  onChange,
  onPatch,
}: {
  itemDefinition: ItemDefinition;
  index: number;
  onChange: ItemDefinitionChange;
  onPatch: ItemDefinitionPatchAction;
}) {
  const stats = (itemDefinition.stats ?? []).filter(
    (_, candidateIndex) => candidateIndex !== index,
  );
  onChange({ ...itemDefinition, stats });
  void onPatch(itemDefinition.id, { stats });
}
