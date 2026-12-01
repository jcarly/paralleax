import type { getStatValueType, StatEffect } from '@paralleax/shared';
import { useTranslation } from 'react-i18next';
import { InteractionEffectCard } from './InteractionEffectCard';
import { ExpressionEditor } from './ExpressionEditor';
import { VariablePicker } from './VariablePicker';
import { withStableOccurrenceKeys } from '../stableListEntries';
import type { getInteractionEffectSummaries } from '../features/story/interactionEffectSummaries';
import type { StatTarget } from '../storyStats';
import type { InteractionInspectorProps } from './interactionInspector.types';
import {
  isSameStatTarget,
  replaceStatEffect,
  selectStatEffectTarget,
  targetValueType,
  toggleStatEffectExpression,
  updateStatEffectOperation,
  updateStatEffectValue,
} from './interactionInspectorEffectsModel';

type StatEffectsProps = Pick<InteractionInspectorProps, 'story' | 'interaction' | 'onPatch'> & {
  statTargets: StatTarget[];
  effectSummaries: ReturnType<typeof getInteractionEffectSummaries>;
  onSave: (effects: StatEffect[], persist?: boolean) => void;
};

export function InteractionStatEffectsSection(props: StatEffectsProps) {
  const { t } = useTranslation();
  const effects = props.interaction.statEffects ?? [];
  if (effects.length === 0) {
    return null;
  }
  return (
    <section className="interaction-effect-group">
      <h4 className="sr-only">{t('interactionInspector.statEffects')}</h4>
      {withStableOccurrenceKeys(effects, (effect) =>
        JSON.stringify([effect.itemId ?? null, effect.statId]),
      ).map(({ item: effect, key }, index) => (
        <StatEffectRow key={key} props={props} effect={effect} index={index} effects={effects} />
      ))}
    </section>
  );
}

function StatEffectRow({
  props,
  effect,
  index,
  effects,
}: {
  props: StatEffectsProps;
  effect: StatEffect;
  index: number;
  effects: StatEffect[];
}) {
  const { t } = useTranslation();
  const target = props.statTargets.find((candidate) => isSameStatTarget(effect, candidate));
  const valueType = targetValueType(target);
  return (
    <details className="interaction-effect-editor">
      <summary>{props.effectSummaries[index]?.label}</summary>
      <InteractionEffectCard
        title={t('interactionInspector.statChange', { number: index + 1 })}
        removeAction={
          <button
            aria-label={t('interactionInspector.deleteStatEffect')}
            className="ghost danger interaction-effect-remove"
            type="button"
            onClick={() => {
              props.onSave(effects.filter((_, currentIndex) => currentIndex !== index));
            }}
          >
            x
          </button>
        }
      >
        <StatEffectTargetField props={props} effect={effect} index={index} valueType={valueType} />
        <StatEffectOperationField
          props={props}
          effect={effect}
          index={index}
          valueType={valueType}
        />
        <StatEffectValueField
          props={props}
          effect={effect}
          index={index}
          target={target}
          valueType={valueType}
        />
      </InteractionEffectCard>
    </details>
  );
}

function StatEffectTargetField({
  props,
  effect,
  index,
  valueType,
}: {
  props: StatEffectsProps;
  effect: StatEffect;
  index: number;
  valueType: ReturnType<typeof getStatValueType> | 'number';
}) {
  const { t } = useTranslation();
  const effects = props.interaction.statEffects ?? [];
  return (
    <div aria-label={t('interactionInspector.statEffectTarget')}>
      <VariablePicker
        story={props.story}
        selectedTarget={props.statTargets.find((target) => isSameStatTarget(effect, target))}
        filter={(target) =>
          !effects.some(
            (candidate, candidateIndex) =>
              candidateIndex !== index && isSameStatTarget(candidate, target),
          )
        }
        onSelect={({ target }) => {
          props.onSave(
            selectStatEffectTarget({
              statEffects: effects,
              index,
              effect,
              target,
              valueType,
            }),
          );
        }}
      />
    </div>
  );
}

function StatEffectOperationField({
  props,
  effect,
  index,
  valueType,
}: {
  props: StatEffectsProps;
  effect: StatEffect;
  index: number;
  valueType: ReturnType<typeof getStatValueType> | 'number';
}) {
  const { t } = useTranslation();
  const effects = props.interaction.statEffects ?? [];
  return (
    <label className="form-field form-field--compact">
      {t('interactionInspector.operation')}
      <select
        className="form-control form-control--compact"
        aria-label={t('interactionInspector.statEffectOperation')}
        disabled={valueType !== 'number'}
        value={effect.operation}
        onChange={(event) => {
          const next = updateStatEffectOperation(effects, index, effect, event.target.value);
          if (next) {
            props.onSave(next);
          }
        }}
      >
        {valueType === 'number' ? (
          <option value="add">{t('interactionInspector.addOperation')}</option>
        ) : null}
        <option value="set">{t('interactionInspector.setOperation')}</option>
      </select>
    </label>
  );
}

function StatEffectValueField({
  props,
  effect,
  index,
  target,
  valueType,
}: {
  props: StatEffectsProps;
  effect: StatEffect;
  index: number;
  target: StatTarget | undefined;
  valueType: ReturnType<typeof getStatValueType> | 'number';
}) {
  const { t } = useTranslation();
  const effects = props.interaction.statEffects ?? [];
  return (
    <div className="form-field form-field--compact">
      <label>{t('interactionInspector.value')}</label>
      <button
        type="button"
        onClick={() => {
          props.onSave(
            toggleStatEffectExpression({
              statEffects: effects,
              index,
              effect,
              target,
              fallbackTarget: target ?? props.statTargets[0],
            }),
          );
        }}
      >
        {effect.expression !== undefined
          ? t('interactionInspector.literalValue')
          : t('interactionInspector.expressionValue')}
      </button>
      {effect.expression !== undefined ? (
        <StatEffectExpressionField
          props={props}
          effect={effect}
          index={index}
          valueType={valueType}
        />
      ) : (
        <StatEffectLiteralField props={props} effect={effect} index={index} valueType={valueType} />
      )}
    </div>
  );
}

function StatEffectExpressionField({
  props,
  effect,
  index,
  valueType,
}: {
  props: StatEffectsProps;
  effect: StatEffect;
  index: number;
  valueType: ReturnType<typeof getStatValueType> | 'number';
}) {
  const effects = props.interaction.statEffects ?? [];
  const nextEffects = (expression: string) =>
    replaceStatEffect(effects, index, { ...effect, value: undefined, expression });
  return (
    <ExpressionEditor
      key={`${effect.statId}:${effect.itemId ?? ''}`}
      story={props.story}
      value={effect.expression ?? ''}
      expectedType={valueType}
      onChange={(expression) => {
        props.onSave(nextEffects(expression), false);
      }}
      onBlur={(expression) => {
        void props.onPatch(props.interaction.id, { statEffects: nextEffects(expression) });
      }}
    />
  );
}

function StatEffectLiteralField({
  props,
  effect,
  index,
  valueType,
}: {
  props: StatEffectsProps;
  effect: StatEffect;
  index: number;
  valueType: ReturnType<typeof getStatValueType> | 'number';
}) {
  return valueType === 'boolean' ? (
    <StatEffectBooleanField props={props} effect={effect} index={index} valueType={valueType} />
  ) : (
    <StatEffectTextField props={props} effect={effect} index={index} valueType={valueType} />
  );
}

function StatEffectBooleanField({
  props,
  effect,
  index,
  valueType,
}: {
  props: StatEffectsProps;
  effect: StatEffect;
  index: number;
  valueType: ReturnType<typeof getStatValueType> | 'number';
}) {
  const { t } = useTranslation();
  return (
    <select
      className="form-control form-control--compact"
      aria-label={t('interactionInspector.statEffectValue')}
      value={String(effect.value)}
      onChange={(event) => {
        const next = updateStatEffectValue({
          statEffects: props.interaction.statEffects ?? [],
          index,
          effect,
          value: event.target.value,
          valueType,
        });
        props.onSave(next);
      }}
    >
      <option value="true">true</option>
      <option value="false">false</option>
    </select>
  );
}

function StatEffectTextField({
  props,
  effect,
  index,
  valueType,
}: {
  props: StatEffectsProps;
  effect: StatEffect;
  index: number;
  valueType: ReturnType<typeof getStatValueType> | 'number';
}) {
  const { t } = useTranslation();
  const getNextEffects = (value: string) =>
    updateStatEffectValue({
      statEffects: props.interaction.statEffects ?? [],
      index,
      effect,
      value,
      valueType,
    });
  return (
    <input
      className="form-control form-control--compact"
      aria-label={t('interactionInspector.statEffectValue')}
      type={valueType === 'number' ? 'number' : 'text'}
      value={String(effect.value ?? '')}
      onChange={(event) => {
        props.onSave(getNextEffects(event.target.value), false);
      }}
      onBlur={(event) => {
        void props.onPatch(props.interaction.id, {
          statEffects: getNextEffects(event.target.value),
        });
      }}
    />
  );
}
