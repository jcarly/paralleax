import { useState } from 'react';
import {
  getStatTargets,
  getStatValueType,
  inferExpressionType,
  variableReference,
  type StatValueType,
  type Story,
} from '@paralleax/shared';
import { useTranslation } from 'react-i18next';
import { VariablePicker, type VariablePickerSelection } from './VariablePicker';

export function ExpressionEditor({
  story,
  value,
  onChange,
  onBlur,
  expectedType,
}: {
  story: Story;
  value: string;
  onChange: (nextValue: string) => void;
  onBlur?: (nextValue: string) => void;
  expectedType?: StatValueType;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [editing, setEditing] = useState({ source: value, draft: value });
  const draft = editing.source === value ? editing.draft : value;
  const targets = getStatTargets(story);
  const setDraft = (nextValue: string) => {
    setEditing({ source: value, draft: nextValue });
  };
  const isValid = isExpressionValid(draft, targets, expectedType);

  return (
    <ExpressionEditorField
      story={story}
      draft={draft}
      isValid={isValid}
      pickerOpen={pickerOpen}
      onChangeDraft={(nextValue) => {
        setDraft(nextValue);
        onChange(nextValue);
      }}
      onBlur={(nextValue) => {
        commitValidExpression(nextValue, targets, expectedType, onBlur);
      }}
      onPickerToggle={() => {
        setPickerOpen((open) => !open);
      }}
      onInsertVariable={(nextValue) => {
        setDraft(nextValue);
        onChange(nextValue);
        commitValidExpression(nextValue, targets, expectedType, onBlur);
      }}
      onPickerClose={() => {
        setPickerOpen(false);
      }}
    />
  );
}

function ExpressionEditorField({
  story,
  draft,
  isValid,
  pickerOpen,
  onChangeDraft,
  onBlur,
  onPickerToggle,
  onInsertVariable,
  onPickerClose,
}: {
  story: Story;
  draft: string;
  isValid: boolean;
  pickerOpen: boolean;
  onChangeDraft: (value: string) => void;
  onBlur: (value: string) => void;
  onPickerToggle: () => void;
  onInsertVariable: (value: string) => void;
  onPickerClose: () => void;
}) {
  return (
    <div className="expression-editor-field">
      <ExpressionTextarea
        value={draft}
        isValid={isValid}
        onChange={onChangeDraft}
        onBlur={onBlur}
      />
      <ExpressionPickerToggle onClick={onPickerToggle} />
      {pickerOpen ? (
        <ExpressionVariablePicker
          story={story}
          onSelect={onInsertVariable}
          currentValue={draft}
          onClose={onPickerClose}
        />
      ) : null}
      <ExpressionValidityMessage isValid={isValid} />
    </div>
  );
}

function commitValidExpression(
  expression: string,
  targets: ReturnType<typeof getStatTargets>,
  expectedType: StatValueType | undefined,
  onBlur: ((value: string) => void) | undefined,
) {
  if (isExpressionValid(expression, targets, expectedType)) {
    onBlur?.(expression);
  }
}

function ExpressionValidityMessage({ isValid }: { isValid: boolean }) {
  const { t } = useTranslation();
  return isValid ? null : <small role="alert">{t('interactionInspector.invalidExpression')}</small>;
}

function isExpressionValid(
  expression: string,
  targets: ReturnType<typeof getStatTargets>,
  expectedType: StatValueType | undefined,
) {
  const resultType = inferExpressionType(expression, ({ id, itemId }) => {
    const target = targets.find(
      (candidate) => candidate.assignment.id === id && candidate.itemId === itemId,
    );
    return target?.definition ? getStatValueType(target.definition) : undefined;
  });
  return resultType !== undefined && (!expectedType || resultType === expectedType);
}

function ExpressionTextarea({
  value,
  isValid,
  onChange,
  onBlur,
}: {
  value: string;
  isValid: boolean;
  onChange: (value: string) => void;
  onBlur: (value: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <textarea
      className="form-control form-control--compact form-control--multiline"
      aria-label={t('interactionInspector.variableEffectExpression')}
      aria-invalid={!isValid}
      maxLength={4000}
      value={value}
      onChange={(event) => {
        onChange(event.target.value);
      }}
      onBlur={(event) => {
        onBlur(event.target.value);
      }}
    />
  );
}

function ExpressionPickerToggle({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <button type="button" onClick={onClick}>
      {t('interactionInspector.insertVariableExpression')}
    </button>
  );
}

function ExpressionVariablePicker({
  story,
  currentValue,
  onSelect,
  onClose,
}: {
  story: Story;
  currentValue: string;
  onSelect: (value: string) => void;
  onClose: () => void;
}) {
  return (
    <VariablePicker
      story={story}
      onSelect={({ target }) => {
        onSelect(insertVariableReference(currentValue, target));
        onClose();
      }}
    />
  );
}

function insertVariableReference(currentValue: string, target: VariablePickerSelection['target']) {
  const reference = variableReference(target.assignment.id, target.itemId);
  const trimmed = currentValue.trim();
  return trimmed
    ? `${trimmed}${/[\s+\-*/<>=!()]+$/.test(trimmed) ? '' : ' '}${reference}`
    : reference;
}
