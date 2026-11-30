import {
  isNonEmptyString,
  updateInteractionInStory,
  type ItemEffect,
  type Story,
} from '@paralleax/shared';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { InteractionEffectCard } from './InteractionEffectCard';
import { withStableOccurrenceKeys } from '../stableListEntries';
import type { getInteractionEffectSummaries } from '../features/story/interactionEffectSummaries';
import type { InteractionInspectorProps } from './interactionInspector.types';

type ItemEffectsProps = Pick<
  InteractionInspectorProps,
  'story' | 'interaction' | 'onChange' | 'onPatch'
> & {
  effectSummaries: ReturnType<typeof getInteractionEffectSummaries>;
  characters: NonNullable<Story['characters']>;
  itemDefinitions: NonNullable<Story['itemDefinitions']>;
};

export function InteractionItemEffectsSection(props: ItemEffectsProps) {
  const { t } = useTranslation();
  const effects = props.interaction.itemEffects ?? [];
  if (effects.length === 0) {
    return null;
  }
  return (
    <section className="interaction-effect-group">
      <h4 className="sr-only">{t('interactionInspector.itemEffects')}</h4>
      {withStableOccurrenceKeys(effects, (effect) =>
        JSON.stringify([
          effect.characterId ?? null,
          effect.itemDefinitionId ?? null,
          effect.itemId ?? null,
        ]),
      ).map(({ item: effect, key }, index) => (
        <ItemEffectRow key={key} props={props} effect={effect} index={index} effects={effects} />
      ))}
    </section>
  );
}

function ItemEffectRow({
  props,
  effect,
  index,
  effects,
}: {
  props: ItemEffectsProps;
  effect: ItemEffect;
  index: number;
  effects: ItemEffect[];
}) {
  const { t } = useTranslation();
  const summaryIndex = (props.interaction.statEffects?.length ?? 0) + index;
  return (
    <details className="interaction-effect-editor">
      <summary>{props.effectSummaries[summaryIndex]?.label}</summary>
      <InteractionEffectCard
        title={t('interactionInspector.inventoryChange', { number: index + 1 })}
        removeAction={
          <button
            aria-label={t('interactionInspector.deleteItemEffect')}
            className="ghost danger interaction-effect-remove"
            type="button"
            onClick={() => {
              saveItemEffects(
                props,
                effects.filter((_, itemIndex) => itemIndex !== index),
              );
            }}
          >
            x
          </button>
        }
      >
        <ItemEffectCharacterField props={props} effect={effect} index={index} />
        <ItemEffectDefinitionField props={props} effect={effect} index={index} />
        <ItemEffectOperationField props={props} effect={effect} index={index} />
      </InteractionEffectCard>
    </details>
  );
}

function ItemEffectCharacterField({
  props,
  effect,
  index,
}: {
  props: ItemEffectsProps;
  effect: ItemEffect;
  index: number;
}) {
  const { t } = useTranslation();
  const effects = props.interaction.itemEffects ?? [];
  return (
    <SearchableInteractionTargetField
      ariaLabel={t('interactionInspector.itemEffectTarget')}
      value={effect.characterId ?? ''}
      options={props.characters.map((character) => ({
        id: character.id,
        label: character.name,
        disabled: effects.some(
          (candidate, candidateIndex) =>
            candidateIndex !== index &&
            candidate.itemDefinitionId === effect.itemDefinitionId &&
            candidate.characterId === character.id,
        ),
      }))}
      onSelect={(characterId) => {
        const itemEffects = [...effects];
        itemEffects[index] = { ...effect, characterId };
        saveItemEffects(props, itemEffects);
      }}
    />
  );
}

function ItemEffectDefinitionField({
  props,
  effect,
  index,
}: {
  props: ItemEffectsProps;
  effect: ItemEffect;
  index: number;
}) {
  const { t } = useTranslation();
  const effects = props.interaction.itemEffects ?? [];
  return (
    <label className="form-field form-field--compact">
      {t('interactionInspector.item')}
      <select
        className="form-control form-control--compact"
        aria-label={t('interactionInspector.affectedItem')}
        value={effect.itemDefinitionId ?? ''}
        onChange={(event) => {
          const itemEffects = [...effects];
          itemEffects[index] = {
            itemDefinitionId: event.target.value,
            characterId: effect.characterId,
            operation: effect.operation,
          };
          saveItemEffects(props, itemEffects);
        }}
      >
        {isNonEmptyString(effect.itemId) ? (
          <option value="">{t('interactionInspector.legacyItem')}</option>
        ) : null}
        {props.itemDefinitions.map((definition) => (
          <option key={definition.id} value={definition.id}>
            {definition.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function ItemEffectOperationField({
  props,
  effect,
  index,
}: {
  props: ItemEffectsProps;
  effect: ItemEffect;
  index: number;
}) {
  const { t } = useTranslation();
  const effects = props.interaction.itemEffects ?? [];
  return (
    <label className="form-field form-field--compact">
      {t('interactionInspector.operation')}
      <select
        className="form-control form-control--compact"
        aria-label={t('interactionInspector.itemEffectOperation')}
        value={effect.operation}
        onChange={(event) => {
          const operation = event.target.value;
          if (operation !== 'obtain' && operation !== 'lose') {
            return;
          }
          const itemEffects = [...effects];
          itemEffects[index] = { ...effect, operation };
          saveItemEffects(props, itemEffects);
        }}
      >
        <option value="obtain">{t('interactionInspector.obtainOperation')}</option>
        <option value="lose">{t('interactionInspector.loseOperation')}</option>
      </select>
    </label>
  );
}

function SearchableInteractionTargetField({
  ariaLabel,
  value,
  options,
  onSelect,
}: {
  ariaLabel: string;
  value: string;
  options: Array<{ id: string; label: string; disabled?: boolean }>;
  onSelect: (id: string) => void;
}) {
  const { t } = useTranslation();
  const listId = `effect-target-${useId().replace(/:/g, '')}`;
  const selectedLabel = options.find((option) => option.id === value)?.label ?? '';
  return (
    <label className="form-field form-field--compact">
      {t('interactionInspector.target')}
      <input
        className="form-control form-control--compact"
        aria-label={ariaLabel}
        autoComplete="off"
        defaultValue={selectedLabel}
        key={`${value}:${selectedLabel}`}
        list={listId}
        onChange={(event) => {
          const option = options.find(
            (candidate) => candidate.label === event.target.value && candidate.disabled !== true,
          );
          if (option) {
            onSelect(option.id);
          }
        }}
        onBlur={(event) => {
          if (
            !options.some(
              (option) => option.label === event.currentTarget.value && option.disabled !== true,
            )
          ) {
            event.currentTarget.value = selectedLabel;
          }
        }}
      />
      <datalist id={listId}>
        {options.map((option) => (
          <option disabled={option.disabled} key={option.id} value={option.label} />
        ))}
      </datalist>
    </label>
  );
}

function saveItemEffects(props: ItemEffectsProps, itemEffects: ItemEffect[]) {
  props.onChange(updateInteractionInStory(props.story, props.interaction.id, { itemEffects }));
  void props.onPatch(props.interaction.id, { itemEffects });
}
