import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { TFunction } from 'i18next';
import type { QspImportProgress } from '@paralleax/shared';
import { handleModalDialogKeyDown } from '../../components/modalDialogKeyboard';
import { ModalPortal } from '../../components/ModalPortal';
import { loadStoryEditor } from '../../pages/storyRouteLoaders';
import { NativeStoryImportForm } from './NativeStoryImportForm';
import { StoryImportReportView } from './StoryImportReportView';
import type {
  StoryImportController,
  StoryImportFormat,
  StoryImportProgress,
  StoryImportRequestError,
} from './storyImportTypes';

type StoryImportTitleKey =
  | 'library.import.native.title'
  | 'library.import.reviewTitle'
  | 'library.import.qsp.resultTitle'
  | 'library.import.resultTitle'
  | 'library.import.qsp.title'
  | 'library.import.title';

export function StoryImportDialogView({ controller }: { controller: StoryImportController }) {
  const title = storyImportTitleKey(controller.format, controller.outcome);
  return (
    <ModalPortal
      onDialogKeyDown={(event) => {
        handleModalDialogKeyDown(event, () => {
          if (!controller.pending) {
            controller.onClose();
          }
        });
      }}
    >
      <div className="modal-backdrop product-page" role="presentation">
        <section
          className="new-story-dialog choicescript-import-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="story-import-title"
        >
          <ImportDialogHeader title={title} native={controller.format === 'native'} />
          {controller.format === 'native' ? (
            <>
              <ImportFormatSelect controller={controller} />
              <NativeStoryImportForm
                onClose={controller.onClose}
                onPendingChange={controller.setPending}
                onImportOutcomeUnknown={controller.onImportOutcomeUnknown}
              />
            </>
          ) : controller.outcome ? (
            <StoryImportReportView
              key={controller.outcome.status}
              mode={controller.outcome.status === 'imported' ? 'imported' : 'review'}
              report={controller.outcome.report}
            />
          ) : (
            <StoryImportForm controller={controller} />
          )}
          {controller.outcome ? <ImportOutcomeActions controller={controller} /> : null}
        </section>
      </div>
    </ModalPortal>
  );
}

function storyImportTitleKey(
  format: StoryImportFormat,
  outcome: StoryImportController['outcome'],
): StoryImportTitleKey {
  if (format === 'native') {
    return 'library.import.native.title';
  }
  if (outcome?.status === 'confirmation_required') {
    return 'library.import.reviewTitle';
  }
  if (outcome) {
    return format === 'qsp' ? 'library.import.qsp.resultTitle' : 'library.import.resultTitle';
  }
  return format === 'qsp' ? 'library.import.qsp.title' : 'library.import.title';
}

function ImportDialogHeader({ title, native }: { title: StoryImportTitleKey; native: boolean }) {
  const { t } = useTranslation();
  return (
    <>
      <div className="dialog-icon" aria-hidden="true">
        â‡§
      </div>
      <span className="product-eyebrow">
        {t(native ? 'library.import.native.eyebrow' : 'library.import.eyebrow')}
      </span>
      <h2 id="story-import-title">{t(title)}</h2>
    </>
  );
}

function StoryImportForm({ controller }: { controller: StoryImportController }) {
  const { t } = useTranslation();
  const descriptionKey =
    controller.format === 'qsp' ? 'library.import.qsp.description' : 'library.import.description';
  const noticeKey =
    controller.format === 'qsp' ? 'library.import.qsp.notice' : 'library.import.notice';
  return (
    <>
      <p>{t(descriptionKey)}</p>
      <form
        onSubmit={(event) => {
          void controller.runImport(event);
        }}
      >
        <ImportFormatSelect controller={controller} />
        <ImportFileSelect controller={controller} />
        {controller.files.length > 0 ? <ImportFileSummary controller={controller} /> : null}
        {controller.selectionError || controller.requestError ? (
          <ImportRequestError
            selectionError={controller.selectionError}
            error={controller.requestError}
          />
        ) : null}
        <p className="choicescript-import-notice">{t(noticeKey)}</p>
        {controller.pending && controller.progress ? (
          <ImportProgress progress={controller.progress} />
        ) : null}
        <ImportFormActions controller={controller} />
      </form>
    </>
  );
}

function ImportFormatSelect({ controller }: { controller: StoryImportController }) {
  const { t } = useTranslation();
  return (
    <label className="form-field form-field--standard">
      <span>{t('library.import.formatLabel')}</span>
      <select
        className="form-control form-control--standard"
        value={controller.format}
        disabled={controller.pending}
        onChange={(event) => {
          const format = event.currentTarget.value;
          if (!isStoryImportFormat(format)) {
            return;
          }
          controller.setFormat(format);
          controller.setFiles([]);
          controller.setRequestError(undefined);
        }}
      >
        <option value="choicescript">{t('library.import.formats.choicescript')}</option>
        <option value="qsp">{t('library.import.formats.qsp')}</option>
        <option value="native">{t('library.import.formats.native')}</option>
      </select>
    </label>
  );
}

function isStoryImportFormat(value: string): value is StoryImportFormat {
  return value === 'choicescript' || value === 'qsp' || value === 'native';
}

function ImportFileSelect({ controller }: { controller: StoryImportController }) {
  const { t } = useTranslation();
  const isQsp = controller.format === 'qsp';
  return (
    <label className="form-field form-field--standard choicescript-file-field">
      <span>{t(isQsp ? 'library.import.qsp.filesLabel' : 'library.import.filesLabel')}</span>
      <input
        key={controller.format}
        data-modal-autofocus
        multiple
        accept={isQsp ? '.qsp,.gam,.qsps,.qsp-txt,.txt-qsp,.qsrc' : '.txt,text/plain'}
        type="file"
        onChange={(event) => {
          controller.setFiles(Array.from(event.currentTarget.files ?? []));
          controller.setRequestError(undefined);
        }}
      />
    </label>
  );
}

function ImportFileSummary({ controller }: { controller: StoryImportController }) {
  const { t } = useTranslation();
  const sizeLabel =
    controller.format === 'qsp'
      ? controller.isAdministrator
        ? 'library.import.qsp.sizeAdministrator'
        : 'library.import.qsp.size'
      : 'library.import.size';
  return (
    <div className="choicescript-file-summary" aria-live="polite">
      <b>{t('library.import.selected', { count: controller.files.length })}</b>
      <span>{summarizeFileNames(controller.files, t)}</span>
      <small>{t(sizeLabel, { size: Math.ceil(controller.sourceSize / 1024) })}</small>
    </div>
  );
}

function summarizeFileNames(files: File[], t: TFunction) {
  const visible = files.slice(0, 4).map(({ name }) => name);
  return files.length > visible.length
    ? `${visible.join(', ')} · ${t('library.import.moreFiles', { count: files.length - visible.length })}`
    : visible.join(', ');
}

function ImportFormActions({ controller }: { controller: StoryImportController }) {
  const { t } = useTranslation();
  return (
    <div className="dialog-actions">
      <button className="product-secondary" type="button" onClick={controller.cancelImport}>
        {t('library.import.cancel')}
      </button>
      <button
        className="product-primary"
        type="submit"
        disabled={
          controller.files.length === 0 || Boolean(controller.selectionError) || controller.pending
        }
      >
        {t(controller.pending ? 'library.import.importing' : 'library.import.submit')}
      </button>
    </div>
  );
}

function ImportOutcomeActions({ controller }: { controller: StoryImportController }) {
  const { t } = useTranslation();
  const outcome = controller.outcome;
  if (!outcome) {
    return null;
  }
  return (
    <>
      {controller.requestError ? <ImportRequestError error={controller.requestError} /> : null}
      {controller.pending && controller.progress ? (
        <ImportProgress progress={controller.progress} />
      ) : null}
      <div className="dialog-actions">
        <button className="product-secondary" type="button" onClick={controller.cancelImport}>
          {t('library.import.close')}
        </button>
        {outcome.status === 'confirmation_required' ? (
          <button
            className="product-primary"
            type="button"
            disabled={controller.pending}
            onClick={() => {
              void controller.requestImport(true);
            }}
          >
            {t(controller.pending ? 'library.import.importing' : 'library.import.confirm')}
          </button>
        ) : (
          <Link
            className="product-primary"
            to={`/stories/${outcome.story.id}/edit`}
            onMouseEnter={() => void loadStoryEditor()}
            onFocus={() => void loadStoryEditor()}
          >
            {t('library.import.open')}
          </Link>
        )}
      </div>
    </>
  );
}

function ImportRequestError({
  selectionError,
  error,
}: {
  selectionError?: string;
  error?: StoryImportRequestError;
}) {
  const message =
    selectionError !== undefined && selectionError !== '' ? selectionError : error?.summary;
  return (
    <>
      <div className="library-error choicescript-import-error" role="alert">
        <p>{message}</p>
      </div>
      {error?.report ? <StoryImportReportView mode="failure" report={error.report} /> : null}
    </>
  );
}

function ImportProgress({ progress }: { progress: StoryImportProgress }) {
  const { t } = useTranslation();
  const display = getImportProgressDisplay(progress, t);
  return (
    <div className="story-import-progress" aria-live="polite">
      <span>{display.label}</span>
      {display.currentFile !== undefined && display.currentFile !== '' ? (
        <small>{t('library.import.progress.currentFile', { file: display.currentFile })}</small>
      ) : null}
      <div
        aria-label={display.label}
        aria-valuemax={display.determinate ? (display.maximum ?? 100) : 100}
        aria-valuemin={0}
        aria-valuenow={display.determinate ? display.value : undefined}
        className={`story-import-progress-track${display.determinate ? '' : ' is-indeterminate'}`}
        role="progressbar"
      >
        <span
          style={display.percentage === undefined ? undefined : { width: `${display.percentage}%` }}
        />
      </div>
    </div>
  );
}

function getImportProgressDisplay(progress: StoryImportProgress, t: TFunction) {
  if (progress.phase === 'uploading') {
    return {
      label: t('library.import.progress.uploading', { percentage: progress.percentage }),
      value: progress.percentage,
      maximum: 100,
      determinate: true,
      percentage: progress.percentage,
      currentFile: undefined,
    };
  }
  if (progress.phase === 'processing') {
    return {
      label: t('library.import.progress.processing'),
      value: undefined,
      maximum: undefined,
      determinate: false,
      percentage: undefined,
      currentFile: undefined,
    };
  }
  return qspProgressDisplay(progress.progress, t);
}

function qspProgressDisplay(analysis: QspImportProgress, t: TFunction) {
  const maximum = analysis.total;
  const determinate = maximum !== undefined && maximum > 0;
  const label =
    maximum === undefined
      ? t(`library.import.progress.phases.${analysis.phase}`)
      : t('library.import.progress.analyzing', {
          phase: t(`library.import.progress.phases.${analysis.phase}`),
          completed: analysis.completed,
          total: maximum,
        });
  const percentage = determinate ? Math.min(100, (analysis.completed / maximum) * 100) : undefined;
  return {
    label,
    value: analysis.completed,
    maximum,
    determinate,
    percentage,
    currentFile: analysis.currentFile,
  };
}
