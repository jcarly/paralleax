import type { Story, TriggerCondition } from '@paralleax/shared';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { conditionUnavailableReasons, createTriggerCondition } from '../triggerConditionAuthoring';
import { AddConditionControl, TriggerConditionFields } from './TriggerConditionEditor';
import { RichTextEditorDialog } from './RichTextEditorDialog';

export function RichTextConditionDialog({
  story,
  currentInteractionId,
  initialCondition,
  mode,
  onCancel,
  onConfirm,
}: {
  story: Story;
  currentInteractionId: string;
  initialCondition?: TriggerCondition;
  mode: 'create' | 'edit';
  onCancel: () => void;
  onConfirm: (condition: TriggerCondition) => void;
}) {
  const { t } = useTranslation();
  const [condition, setCondition] = useState(initialCondition);
  const isEditing = mode === 'edit';
  return (
    <RichTextEditorDialog
      className="rich-text-condition-dialog"
      closeLabel={t('richText.closeConditionDialog')}
      description={t(
        isEditing ? 'richText.editConditionDescription' : 'richText.addConditionDescription',
      )}
      title={t(isEditing ? 'richText.editConditionTitle' : 'richText.addConditionTitle')}
      onCancel={onCancel}
    >
      <RichTextConditionForm
        story={story}
        currentInteractionId={currentInteractionId}
        condition={condition}
        isEditing={isEditing}
        onConditionChange={setCondition}
        onCancel={onCancel}
        onConfirm={onConfirm}
      />
    </RichTextEditorDialog>
  );
}

function RichTextConditionForm({
  story,
  currentInteractionId,
  condition,
  isEditing,
  onConditionChange,
  onCancel,
  onConfirm,
}: {
  story: Story;
  currentInteractionId: string;
  condition: TriggerCondition | undefined;
  isEditing: boolean;
  onConditionChange: (condition: TriggerCondition | undefined) => void;
  onCancel: () => void;
  onConfirm: (condition: TriggerCondition) => void;
}) {
  const { t } = useTranslation();
  const submit = (event: FormEvent) => {
    submitCondition(event, condition, onConfirm);
  };
  return (
    <form className="rich-text-condition-form" onSubmit={submit}>
      <RichTextConditionFields
        story={story}
        currentInteractionId={currentInteractionId}
        condition={condition}
        onChange={onConditionChange}
      />
      <div className="modal-dialog-actions rich-text-dialog-actions">
        <button className="ghost" type="button" onClick={onCancel}>
          {t('richText.cancelCondition')}
        </button>
        <button disabled={!condition} type="submit">
          {t(isEditing ? 'richText.updateCondition' : 'richText.insertCondition')}
        </button>
      </div>
    </form>
  );
}

function RichTextConditionFields({
  story,
  currentInteractionId,
  condition,
  onChange,
}: {
  story: Story;
  currentInteractionId: string;
  condition: TriggerCondition | undefined;
  onChange: (condition: TriggerCondition | undefined) => void;
}) {
  const { t } = useTranslation();
  return condition ? (
    <div className="condition rich-text-condition-fields">
      <TriggerConditionFields
        condition={condition}
        currentInteractionId={currentInteractionId}
        story={story}
        onChange={onChange}
      />
    </div>
  ) : (
    <AddConditionControl
      initiallyOpen
      unavailableReasons={conditionUnavailableReasons(story, currentInteractionId, t)}
      onAdd={(type) => {
        onChange(createTriggerCondition(story, currentInteractionId, type));
      }}
    />
  );
}

function submitCondition(
  event: FormEvent,
  condition: TriggerCondition | undefined,
  onConfirm: (condition: TriggerCondition) => void,
) {
  event.preventDefault();
  if (condition) {
    onConfirm(condition);
  }
}
