import type { FormEvent } from 'react';
import {
  MAX_MANUAL_READER_SAVES,
  MAX_READER_SAVE_NAME_LENGTH,
  type ReaderSaveSummary,
} from '@paralleax/shared';
import { useTranslation } from 'react-i18next';
import { handleModalDialogKeyDown } from '../../components/modalDialogKeyboard';
import { ModalPortal } from '../../components/ModalPortal';

export interface ReaderSaveDialogViewProps {
  saves: ReaderSaveSummary[];
  name: string;
  loading: boolean;
  pending: string | undefined;
  error: string;
  manualCount: number;
  interactionTitles: ReadonlyMap<string, string>;
  onClose: () => void;
  onCreate: (event: FormEvent<HTMLFormElement>) => void;
  onNameChange: (name: string) => void;
  onLoad: (saveId: string) => void;
  onOverwrite: (save: ReaderSaveSummary) => void;
  onRemove: (save: ReaderSaveSummary) => void;
}

export function ReaderSaveDialogView(props: ReaderSaveDialogViewProps) {
  return (
    <ModalPortal
      onDialogKeyDown={(event) => {
        handleModalDialogKeyDown(event, props.onClose);
      }}
    >
      <div
        className="modal-dialog-backdrop"
        role="presentation"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) {
            props.onClose();
          }
        }}
      >
        <section
          className="modal-dialog reader-save-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reader-save-dialog-title"
        >
          <ReaderSaveDialogContent props={props} />
        </section>
      </div>
    </ModalPortal>
  );
}

function ReaderSaveDialogContent({ props }: { props: ReaderSaveDialogViewProps }) {
  const { t } = useTranslation();
  return (
    <>
      <ReaderSaveDialogHeader onClose={props.onClose} />
      <ReaderSaveCreateForm
        name={props.name}
        manualCount={props.manualCount}
        pending={props.pending}
        onNameChange={props.onNameChange}
        onSubmit={props.onCreate}
      />
      <small className="reader-save-limit">
        {t('player.saves.limit', { count: props.manualCount, max: MAX_MANUAL_READER_SAVES })}
      </small>
      {props.error ? (
        <p className="error" role="alert">
          {props.error}
        </p>
      ) : null}
      <ReaderSaveList
        saves={props.saves}
        loading={props.loading}
        pending={props.pending}
        interactionTitles={props.interactionTitles}
        onLoad={props.onLoad}
        onOverwrite={props.onOverwrite}
        onRemove={props.onRemove}
      />
    </>
  );
}

function ReaderSaveDialogHeader({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="reader-save-dialog-header">
      <div>
        <span className="product-eyebrow">{t('player.saves.eyebrow')}</span>
        <h2 id="reader-save-dialog-title">{t('player.saves.title')}</h2>
      </div>
      <button type="button" onClick={onClose} aria-label={t('player.saves.close')}>
        ×
      </button>
    </div>
  );
}

function ReaderSaveCreateForm({
  name,
  manualCount,
  pending,
  onNameChange,
  onSubmit,
}: Pick<ReaderSaveDialogViewProps, 'name' | 'manualCount' | 'pending' | 'onNameChange'> & {
  onSubmit: ReaderSaveDialogViewProps['onCreate'];
}) {
  const { t } = useTranslation();
  return (
    <form
      className="reader-save-create"
      onSubmit={(event) => {
        onSubmit(event);
      }}
    >
      <label className="form-field form-field--standard">
        <span className="form-field-label">{t('player.saves.name')}</span>
        <input
          className="form-control form-control--standard"
          data-modal-autofocus
          value={name}
          maxLength={MAX_READER_SAVE_NAME_LENGTH}
          placeholder={t('player.saves.namePlaceholder')}
          onChange={(event) => {
            onNameChange(event.target.value);
          }}
        />
      </label>
      <button
        type="submit"
        disabled={!name.trim() || pending !== undefined || manualCount >= MAX_MANUAL_READER_SAVES}
      >
        {pending === 'create' ? t('player.saves.saving') : t('player.saves.create')}
      </button>
    </form>
  );
}

function ReaderSaveList({
  saves,
  loading,
  pending,
  interactionTitles,
  onLoad,
  onOverwrite,
  onRemove,
}: Pick<
  ReaderSaveDialogViewProps,
  'saves' | 'loading' | 'pending' | 'interactionTitles' | 'onLoad' | 'onOverwrite' | 'onRemove'
>) {
  const { t } = useTranslation();
  if (loading) {
    return <p>{t('player.saves.loading')}</p>;
  }
  if (saves.length === 0) {
    return <p>{t('player.saves.empty')}</p>;
  }
  return (
    <div className="reader-save-list">
      {saves.map((save) => (
        <ReaderSaveRow
          key={save.id}
          save={save}
          pending={pending}
          interactionTitles={interactionTitles}
          onLoad={onLoad}
          onOverwrite={onOverwrite}
          onRemove={onRemove}
        />
      ))}
    </div>
  );
}

function ReaderSaveRow({
  save,
  pending,
  interactionTitles,
  onLoad,
  onOverwrite,
  onRemove,
}: Pick<
  ReaderSaveDialogViewProps,
  'pending' | 'interactionTitles' | 'onLoad' | 'onOverwrite' | 'onRemove'
> & { save: ReaderSaveSummary }) {
  const { t } = useTranslation();
  const currentTitle = currentInteractionTitle(save, interactionTitles);
  return (
    <article>
      <div>
        <strong>{saveLabel(save, t)}</strong>
        <small>
          {currentTitle ?? t('player.saves.beforeStart')} ·{' '}
          {t('player.saves.steps', { count: save.journeyLength })}
        </small>
        <time dateTime={save.updatedAt}>{new Date(save.updatedAt).toLocaleString()}</time>
      </div>
      <div className="reader-save-actions">
        <button
          type="button"
          disabled={pending !== undefined}
          onClick={() => {
            onLoad(save.id);
          }}
        >
          {pending === `load:${save.id}` ? t('player.saves.loadingSave') : t('player.saves.load')}
        </button>
        {save.kind === 'manual' ? (
          <ReaderManualSaveActions
            save={save}
            pending={pending}
            onOverwrite={onOverwrite}
            onRemove={onRemove}
          />
        ) : null}
      </div>
    </article>
  );
}

function ReaderManualSaveActions({
  save,
  pending,
  onOverwrite,
  onRemove,
}: Pick<ReaderSaveDialogViewProps, 'pending' | 'onOverwrite' | 'onRemove'> & {
  save: ReaderSaveSummary;
}) {
  const { t } = useTranslation();
  return (
    <>
      <button
        type="button"
        disabled={pending !== undefined}
        onClick={() => {
          onOverwrite(save);
        }}
      >
        {t('player.saves.overwrite')}
      </button>
      <button
        type="button"
        disabled={pending !== undefined}
        onClick={() => {
          onRemove(save);
        }}
      >
        {t('player.saves.delete')}
      </button>
    </>
  );
}

function saveLabel(
  save: ReaderSaveSummary,
  t: (key: string, options?: Record<string, unknown>) => string,
): string {
  if (save.kind === 'reader-autosave') {
    return t('player.saves.readerAutosave');
  }
  if (save.kind === 'simulation-autosave') {
    return t('player.saves.simulationAutosave');
  }
  return save.name ?? t('player.saves.manual');
}

function currentInteractionTitle(
  save: ReaderSaveSummary,
  interactionTitles: ReadonlyMap<string, string>,
) {
  const storedTitle = save.currentInteractionTitle?.trim();
  if (save.currentInteractionId === null || save.currentInteractionId === '') {
    return undefined;
  }
  return storedTitle !== undefined && storedTitle !== ''
    ? storedTitle
    : interactionTitles.get(save.currentInteractionId);
}
