import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { RichTextEditorDialog } from './RichTextEditorDialog';

export interface RichTextInteractionLinkValue {
  targetId: string;
  text: string;
}

export function RichTextInteractionLinkDialog({
  targets,
  initialValue,
  mode,
  onCancel,
  onConfirm,
}: {
  targets: Array<{ id: string; title: string }>;
  initialValue?: RichTextInteractionLinkValue;
  mode: 'create' | 'edit';
  onCancel: () => void;
  onConfirm: (value: RichTextInteractionLinkValue) => void;
}) {
  const { t } = useTranslation();
  const isEditing = mode === 'edit';
  const [text, setText] = useState(initialValue?.text ?? '');
  const [targetId, setTargetId] = useState(initialValue?.targetId ?? '');

  return (
    <RichTextEditorDialog
      className="rich-text-interaction-link-dialog"
      closeLabel={t('richText.closeInteractionLinkDialog')}
      description={t(
        isEditing
          ? 'richText.editInteractionLinkDescription'
          : 'richText.addInteractionLinkDescription',
      )}
      title={t(
        isEditing ? 'richText.editInteractionLinkTitle' : 'richText.addInteractionLinkTitle',
      )}
      onCancel={onCancel}
    >
      <RichTextInteractionLinkForm
        targets={targets}
        isEditing={isEditing}
        text={text}
        targetId={targetId}
        onTextChange={setText}
        onTargetChange={setTargetId}
        onCancel={onCancel}
        onConfirm={onConfirm}
      />
    </RichTextEditorDialog>
  );
}

function RichTextInteractionLinkForm({
  targets,
  isEditing,
  text,
  targetId,
  onTextChange,
  onTargetChange,
  onCancel,
  onConfirm,
}: {
  targets: Array<{ id: string; title: string }>;
  isEditing: boolean;
  text: string;
  targetId: string;
  onTextChange: (value: string) => void;
  onTargetChange: (value: string) => void;
  onCancel: () => void;
  onConfirm: (value: RichTextInteractionLinkValue) => void;
}) {
  const { t } = useTranslation();
  const canConfirm = Boolean(text.trim() && targets.some(({ id }) => id === targetId));
  return (
    <form
      className="rich-text-interaction-link-form"
      onSubmit={(event) => {
        submitInteractionLink(event, { canConfirm, targetId, text, onConfirm });
      }}
    >
      <InteractionLinkFields
        targets={targets}
        text={text}
        targetId={targetId}
        onTextChange={onTextChange}
        onTargetChange={onTargetChange}
      />
      <div className="modal-dialog-actions rich-text-dialog-actions">
        <button className="ghost" type="button" onClick={onCancel}>
          {t('richText.cancelInteractionLink')}
        </button>
        <button disabled={!canConfirm} type="submit">
          {t(isEditing ? 'richText.updateInteractionLink' : 'richText.insertInteractionLink')}
        </button>
      </div>
    </form>
  );
}

function InteractionLinkFields({
  targets,
  text,
  targetId,
  onTextChange,
  onTargetChange,
}: {
  targets: Array<{ id: string; title: string }>;
  text: string;
  targetId: string;
  onTextChange: (value: string) => void;
  onTargetChange: (value: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      <label className="form-field form-field--standard rich-text-variable-field">
        {t('richText.linkText')}
        <input
          className="form-control form-control--standard"
          data-modal-autofocus
          value={text}
          placeholder={t('richText.linkTextPlaceholder')}
          onChange={(event) => {
            onTextChange(event.target.value);
          }}
        />
      </label>
      <label className="form-field form-field--standard rich-text-variable-field">
        {t('richText.targetInteraction')}
        <select
          className="form-control form-control--standard"
          value={targetId}
          onChange={(event) => {
            onTargetChange(event.target.value);
          }}
        >
          <option value="" disabled>
            {t('richText.chooseInteractionTarget')}
          </option>
          {targets.map((target) => (
            <option key={target.id} value={target.id}>
              {target.title}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

function submitInteractionLink(
  event: FormEvent,
  {
    canConfirm,
    targetId,
    text,
    onConfirm,
  }: {
    canConfirm: boolean;
    targetId: string;
    text: string;
    onConfirm: (value: RichTextInteractionLinkValue) => void;
  },
) {
  event.preventDefault();
  if (canConfirm) {
    onConfirm({ targetId, text: text.trim() });
  }
}
