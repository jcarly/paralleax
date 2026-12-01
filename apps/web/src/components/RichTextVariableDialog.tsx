import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isNonEmptyString, type StatTarget, type Story } from '@paralleax/shared';
import { statTargetPathLabel } from '../storyStats';
import { RichTextVariablePicker, type RichTextVariableSelection } from './RichTextVariablePicker';
import { RichTextEditorDialog } from './RichTextEditorDialog';

export function RichTextVariableDialog({
  story,
  initialTarget,
  initialReference,
  mode,
  onCancel,
  onConfirm,
}: {
  story: Story;
  initialTarget?: StatTarget;
  initialReference?: string;
  mode: 'create' | 'edit';
  onCancel: () => void;
  onConfirm: (target: StatTarget, reference: string) => void;
}) {
  const { t } = useTranslation();
  const isEditing = mode === 'edit';
  const [selection, setSelection] = useState<RichTextVariableSelection | undefined>(() =>
    initialTarget && isNonEmptyString(initialReference)
      ? {
          target: initialTarget,
          reference: initialReference,
          label: statTargetPathLabel(initialTarget, t('attributes.owner.story')),
        }
      : undefined,
  );

  return (
    <RichTextEditorDialog
      className="rich-text-variable-dialog"
      closeLabel={t('richText.closeVariableDialog')}
      description={t(
        isEditing ? 'richText.editVariableDescription' : 'richText.addVariableDescription',
      )}
      title={t(isEditing ? 'richText.editVariableTitle' : 'richText.addVariableTitle')}
      onCancel={onCancel}
    >
      <RichTextVariableDialogContent
        story={story}
        initialTarget={initialTarget}
        isEditing={isEditing}
        selection={selection}
        onSelectionChange={setSelection}
        onCancel={onCancel}
        onConfirm={onConfirm}
      />
    </RichTextEditorDialog>
  );
}

function RichTextVariableDialogContent({
  story,
  initialTarget,
  isEditing,
  selection,
  onSelectionChange,
  onCancel,
  onConfirm,
}: {
  story: Story;
  initialTarget: StatTarget | undefined;
  isEditing: boolean;
  selection: RichTextVariableSelection | undefined;
  onSelectionChange: (selection: RichTextVariableSelection | undefined) => void;
  onCancel: () => void;
  onConfirm: (target: StatTarget, reference: string) => void;
}) {
  return (
    <>
      <RichTextVariablePicker
        focusWhenOpened
        story={story}
        selectedTarget={initialTarget}
        onSelectionClear={() => {
          onSelectionChange(undefined);
        }}
        onSelect={onSelectionChange}
      />
      <VariableSelectionDescription selection={selection} />
      <RichTextVariableDialogActions
        selection={selection}
        isEditing={isEditing}
        onCancel={onCancel}
        onConfirm={onConfirm}
      />
    </>
  );
}

function VariableSelectionDescription({
  selection,
}: {
  selection: RichTextVariableSelection | undefined;
}) {
  const { t } = useTranslation();
  return selection ? (
    <p className="rich-text-variable-dialog-selection">
      {t('richText.selectedVariable')} <strong>{selection.label}</strong>
    </p>
  ) : null;
}

function RichTextVariableDialogActions({
  selection,
  isEditing,
  onCancel,
  onConfirm,
}: {
  selection: RichTextVariableSelection | undefined;
  isEditing: boolean;
  onCancel: () => void;
  onConfirm: (target: StatTarget, reference: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="modal-dialog-actions rich-text-dialog-actions">
      <button className="ghost" type="button" onClick={onCancel}>
        {t('richText.cancelVariable')}
      </button>
      <button
        disabled={!selection}
        type="button"
        onClick={() => {
          confirmRichTextVariable(selection, onConfirm);
        }}
      >
        {t(isEditing ? 'richText.updateVariable' : 'richText.insertVariable')}
      </button>
    </div>
  );
}

function confirmRichTextVariable(
  selection: RichTextVariableSelection | undefined,
  onConfirm: (target: StatTarget, reference: string) => void,
) {
  if (selection) {
    onConfirm(selection.target, selection.reference);
  }
}
