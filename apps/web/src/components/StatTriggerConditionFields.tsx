import {
  variableReference,
  type StatAssignmentCondition,
  type StatCondition,
  type StatComparisonOperator,
  type StatExpressionCondition,
  type StatLiteralCondition,
  type Story,
} from '@paralleax/shared';
import { useTranslation } from 'react-i18next';
import { statTargetId, statTargetLabel, statTargetValueType, type StatTarget } from '../storyStats';
import { hasNonEmptyItemId } from '../triggerConditionAuthoring';
import { ExpressionEditor } from './ExpressionEditor';
import { VariablePicker } from './VariablePicker';

type StatValueType = ReturnType<typeof statTargetValueType>;

export function StatConditionFields({
  condition,
  story,
  targets,
  storyLabel,
  onChange,
}: {
  condition: StatCondition;
  story: Story;
  targets: StatTarget[];
  storyLabel: string;
  onChange: (condition: StatCondition) => void;
}) {
  const {
    selectedTarget,
    valueType,
    comparisonTargets,
    initialComparisonTarget,
    comparisonTarget,
  } = getStatConditionModel(condition, targets);

  return (
    <>
      <StatTargetField story={story} selectedTarget={selectedTarget} onChange={onChange} />
      <StatOperatorField condition={condition} valueType={valueType} onChange={onChange} />
      <ComparisonKindField
        condition={condition}
        selectedTarget={selectedTarget}
        initialComparisonTarget={initialComparisonTarget}
        onChange={onChange}
      />
      <ComparisonValueField
        condition={condition}
        story={story}
        storyLabel={storyLabel}
        valueType={valueType}
        comparisonTargets={comparisonTargets}
        comparisonTarget={comparisonTarget}
        onChange={onChange}
      />
    </>
  );
}

function StatTargetField({
  story,
  selectedTarget,
  onChange,
}: {
  story: Story;
  selectedTarget: StatTarget | undefined;
  onChange: (condition: StatCondition) => void;
}) {
  const { t } = useTranslation();
  return (
    <div aria-label={t('triggerInspector.conditionStat')}>
      <VariablePicker
        story={story}
        selectedTarget={selectedTarget}
        onSelect={({ target }) => {
          const valueType = statTargetValueType(target);
          onChange({
            statId: target.assignment.id,
            ...(hasNonEmptyItemId(target.itemId) ? { itemId: target.itemId } : {}),
            operator: valueType === 'number' ? 'gte' : 'eq',
            value: target.assignment.initialValue,
          });
        }}
      />
    </div>
  );
}

function StatOperatorField({
  condition,
  valueType,
  onChange,
}: {
  condition: StatCondition;
  valueType: StatValueType;
  onChange: (condition: StatCondition) => void;
}) {
  const { t } = useTranslation();
  return (
    <select
      className="form-control form-control--compact"
      aria-label={t('triggerInspector.statOperator')}
      value={condition.operator}
      onChange={(event) => {
        const operator = event.target.value;
        if (isStatOperator(operator, valueType === 'number')) {
          onChange({ ...condition, operator });
        }
      }}
    >
      <option value="eq">{t('triggerInspector.equals')}</option>
      <option value="neq">{t('triggerInspector.notEquals')}</option>
      {valueType === 'number' ? (
        <>
          <option value="lt">{t('triggerInspector.lessThan')}</option>
          <option value="lte">{t('triggerInspector.atMost')}</option>
          <option value="gt">{t('triggerInspector.greaterThan')}</option>
          <option value="gte">{t('triggerInspector.atLeast')}</option>
        </>
      ) : null}
    </select>
  );
}

function ComparisonKindField({
  condition,
  selectedTarget,
  initialComparisonTarget,
  onChange,
}: {
  condition: StatCondition;
  selectedTarget: StatTarget | undefined;
  initialComparisonTarget: StatTarget | undefined;
  onChange: (condition: StatCondition) => void;
}) {
  const { t } = useTranslation();
  const value = isStatAssignmentCondition(condition)
    ? 'stat'
    : isStatExpressionCondition(condition)
      ? 'expression'
      : 'literal';
  return (
    <select
      className="form-control form-control--compact"
      aria-label={t('triggerInspector.statComparisonKind')}
      value={value}
      onChange={(event) => {
        const next = changeComparisonType(
          condition,
          event.target.value,
          selectedTarget,
          initialComparisonTarget,
        );
        if (next) {
          onChange(next);
        }
      }}
    >
      <option value="literal">{t('triggerInspector.statComparisonLiteral')}</option>
      <option value="expression">{t('triggerInspector.statComparisonExpression')}</option>
      <option value="stat">{t('triggerInspector.statComparisonVariable')}</option>
    </select>
  );
}

function changeComparisonType(
  condition: StatCondition,
  kind: string,
  selectedTarget: StatTarget | undefined,
  initialComparisonTarget: StatTarget | undefined,
): StatCondition | undefined {
  const base = conditionIdentity(condition);
  if (kind === 'stat') {
    if (!initialComparisonTarget) {
      return undefined;
    }
    return {
      ...base,
      comparisonStatId: initialComparisonTarget.assignment.id,
      ...(hasNonEmptyItemId(initialComparisonTarget.itemId)
        ? { comparisonItemId: initialComparisonTarget.itemId }
        : {}),
    };
  }
  if (kind === 'expression') {
    return {
      ...base,
      expression: selectedTarget
        ? variableReference(selectedTarget.assignment.id, selectedTarget.itemId)
        : '@{}',
    };
  }
  if (kind === 'literal') {
    return { ...base, value: selectedTarget?.assignment.initialValue ?? 0 };
  }
  return undefined;
}

function conditionIdentity(condition: StatCondition) {
  return {
    statId: condition.statId,
    ...(hasNonEmptyItemId(condition.itemId) ? { itemId: condition.itemId } : {}),
    operator: condition.operator,
  };
}

function ComparisonValueField({
  condition,
  story,
  storyLabel,
  valueType,
  comparisonTargets,
  comparisonTarget,
  onChange,
}: {
  condition: StatCondition;
  story: Story;
  storyLabel: string;
  valueType: StatValueType;
  comparisonTargets: StatTarget[];
  comparisonTarget: StatTarget | undefined;
  onChange: (condition: StatCondition) => void;
}) {
  if (isStatAssignmentCondition(condition)) {
    return (
      <ComparisonStatField
        condition={condition}
        storyLabel={storyLabel}
        comparisonTargets={comparisonTargets}
        comparisonTarget={comparisonTarget}
        onChange={onChange}
      />
    );
  }
  if (isStatExpressionCondition(condition)) {
    return (
      <ComparisonExpressionField
        condition={condition}
        story={story}
        valueType={valueType}
        onChange={onChange}
      />
    );
  }
  if (valueType === 'boolean') {
    return <ComparisonBooleanField condition={condition} onChange={onChange} />;
  }
  return <ComparisonLiteralField condition={condition} valueType={valueType} onChange={onChange} />;
}

function ComparisonStatField({
  condition,
  storyLabel,
  comparisonTargets,
  comparisonTarget,
  onChange,
}: {
  condition: StatAssignmentCondition;
  storyLabel: string;
  comparisonTargets: StatTarget[];
  comparisonTarget: StatTarget | undefined;
  onChange: (condition: StatCondition) => void;
}) {
  const { t } = useTranslation();
  return (
    <select
      className="form-control form-control--compact"
      aria-label={t('triggerInspector.comparisonStat')}
      value={comparisonTarget ? statTargetId(comparisonTarget) : ''}
      onChange={(event) => {
        const target = comparisonTargets.find(
          (candidate) => statTargetId(candidate) === event.target.value,
        );
        if (target) {
          onChange({
            ...conditionIdentity(condition),
            comparisonStatId: target.assignment.id,
            ...(hasNonEmptyItemId(target.itemId) ? { comparisonItemId: target.itemId } : {}),
          });
        }
      }}
    >
      {comparisonTargets.map((target) => (
        <option key={statTargetId(target)} value={statTargetId(target)}>
          {statTargetLabel(target, storyLabel, { separator: ' → ' })}
        </option>
      ))}
    </select>
  );
}

function ComparisonExpressionField({
  condition,
  story,
  valueType,
  onChange,
}: {
  condition: StatExpressionCondition;
  story: Story;
  valueType: StatValueType;
  onChange: (condition: StatCondition) => void;
}) {
  return (
    <ExpressionEditor
      key={`${condition.statId}:${condition.itemId ?? ''}`}
      story={story}
      value={condition.expression}
      expectedType={valueType}
      onChange={() => undefined}
      onBlur={(expression) => {
        onChange({ ...conditionIdentity(condition), expression });
      }}
    />
  );
}

function ComparisonBooleanField({
  condition,
  onChange,
}: {
  condition: StatLiteralCondition;
  onChange: (condition: StatCondition) => void;
}) {
  const { t } = useTranslation();
  return (
    <select
      className="form-control form-control--compact"
      aria-label={t('triggerInspector.statValue')}
      value={String(condition.value)}
      onChange={(event) => {
        onChange({ ...conditionIdentity(condition), value: event.target.value === 'true' });
      }}
    >
      <option value="true">true</option>
      <option value="false">false</option>
    </select>
  );
}

function ComparisonLiteralField({
  condition,
  valueType,
  onChange,
}: {
  condition: StatLiteralCondition;
  valueType: StatValueType;
  onChange: (condition: StatCondition) => void;
}) {
  const { t } = useTranslation();
  return (
    <input
      className="form-control form-control--compact"
      aria-label={t('triggerInspector.statValue')}
      type={valueType === 'number' ? 'number' : 'text'}
      value={String(condition.value)}
      onChange={(event) => {
        onChange({
          ...conditionIdentity(condition),
          value: valueType === 'number' ? Number(event.target.value) : event.target.value,
        });
      }}
    />
  );
}

function getSelectedComparisonTarget(condition: StatCondition, targets: StatTarget[]) {
  if (!isStatAssignmentCondition(condition)) {
    return undefined;
  }
  return targets.find(
    (target) =>
      target.assignment.id === condition.comparisonStatId &&
      target.itemId === condition.comparisonItemId,
  );
}

function getStatConditionModel(condition: StatCondition, targets: StatTarget[]) {
  const selectedTarget = targets.find(
    (target) => target.assignment.id === condition.statId && target.itemId === condition.itemId,
  );
  const valueType = selectedTarget ? statTargetValueType(selectedTarget) : 'number';
  const comparisonTargets = targets.filter((target) => statTargetValueType(target) === valueType);
  const initialComparisonTarget =
    comparisonTargets.find(
      (target) => target.assignment.id !== condition.statId || target.itemId !== condition.itemId,
    ) ?? comparisonTargets.at(0);
  return {
    selectedTarget,
    valueType,
    comparisonTargets,
    initialComparisonTarget,
    comparisonTarget: getSelectedComparisonTarget(condition, comparisonTargets),
  };
}

function isStatAssignmentCondition(condition: StatCondition): condition is StatAssignmentCondition {
  return 'comparisonStatId' in condition && typeof condition.comparisonStatId === 'string';
}

function isStatExpressionCondition(condition: StatCondition): condition is StatExpressionCondition {
  return 'expression' in condition && typeof condition.expression === 'string';
}

function isStatOperator(value: string, supportsOrdering: boolean): value is StatComparisonOperator {
  return (
    value === 'eq' ||
    value === 'neq' ||
    (supportsOrdering && (value === 'lt' || value === 'lte' || value === 'gt' || value === 'gte'))
  );
}
