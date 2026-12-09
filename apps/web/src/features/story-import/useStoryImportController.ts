import { useCallback, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api';
import { apiErrorMessage, isApiErrorLike } from '../../apiErrorMessages';
import {
  importQspFiles,
  openQspImportProgress,
  type QspImportProgressSession,
} from './qspImportClient';
import { importSelectionError, storyImportFailureReport } from './storyImportValidation';
import type {
  StoryImportController,
  StoryImportDialogProps,
  StoryImportRequestOptions,
} from './storyImportTypes';

interface StoryImportRequestResult {
  outcome: NonNullable<StoryImportController['outcome']>;
  progressSession?: QspImportProgressSession;
}

interface StoryImportHandlerOptions extends Omit<StoryImportRequestOptions, 'confirmWarnings'> {
  pending: boolean;
  selectionError: string;
}

export function useStoryImportController({
  isAdministrator,
  onClose,
  onImported,
  onImportOutcomeUnknown,
}: StoryImportDialogProps): StoryImportController {
  const { t } = useTranslation();
  const state = useStoryImportState(isAdministrator, t);
  const importOperations = useStoryImportAbortController(onClose);
  const handlers = createImportHandlers({
    format: state.format,
    files: state.files,
    isAdministrator,
    setProgress: state.setProgress,
    setRequestError: state.setRequestError,
    setPending: state.setPending,
    setOutcome: state.setOutcome,
    setActiveImport: importOperations.setActiveImport,
    clearActiveImport: importOperations.clearActiveImport,
    onImported,
    t,
    pending: state.pending,
    selectionError: state.selectionError,
  });

  return {
    isAdministrator,
    onClose,
    onImportOutcomeUnknown,
    cancelImport: importOperations.cancelImport,
    ...state,
    ...handlers,
  };
}

function useStoryImportState(isAdministrator: boolean, t: StoryImportRequestOptions['t']) {
  const [format, setFormat] = useState<StoryImportController['format']>('choicescript');
  const [files, setFiles] = useState<File[]>([]);
  const [requestError, setRequestError] = useState<StoryImportController['requestError']>();
  const [pending, setPending] = useState(false);
  const [progress, setProgress] = useState<StoryImportController['progress']>();
  const [outcome, setOutcome] = useState<StoryImportController['outcome']>();
  const sourceSize = files.reduce((total, file) => total + file.size, 0);
  const selectionError = importSelectionError({ format, files, sourceSize, isAdministrator, t });
  return {
    format,
    setFormat,
    files,
    setFiles,
    sourceSize,
    selectionError,
    requestError,
    setRequestError,
    pending,
    setPending,
    progress,
    setProgress,
    outcome,
    setOutcome,
  };
}

function useStoryImportAbortController(onClose: () => void) {
  const activeImport = useRef<AbortController | undefined>(undefined);
  const setActiveImport = useCallback((controller: AbortController) => {
    activeImport.current = controller;
  }, []);
  const clearActiveImport = useCallback((controller: AbortController) => {
    if (activeImport.current === controller) {
      activeImport.current = undefined;
    }
  }, []);
  const cancelImport = useCallback(() => {
    activeImport.current?.abort();
    onClose();
  }, [onClose]);
  return { setActiveImport, clearActiveImport, cancelImport };
}

function createImportHandlers(options: StoryImportHandlerOptions) {
  const requestImport = (confirmWarnings: boolean) =>
    submitStoryImport({ ...options, confirmWarnings });
  const runImport = async (event: FormEvent) => {
    event.preventDefault();
    if (options.pending || options.files.length === 0 || options.selectionError) {
      return;
    }
    await requestImport(false);
  };
  return { requestImport, runImport };
}

async function submitStoryImport(options: StoryImportRequestOptions) {
  const controller = new AbortController();
  let progressSession: QspImportProgressSession | undefined;
  options.setRequestError(undefined);
  options.setPending(true);
  options.setActiveImport(controller);
  options.setProgress(
    options.format === 'qsp' && options.isAdministrator
      ? { phase: 'uploading', percentage: 0 }
      : { phase: 'processing' },
  );
  try {
    const request = await performStoryImport(options, controller.signal);
    progressSession = request.progressSession;
    options.setOutcome(request.outcome);
    if (request.outcome.status === 'imported') {
      options.onImported(request.outcome.story);
    }
  } catch (caught) {
    if (!isImportRequestCancelled(caught)) {
      options.setRequestError(createStoryImportError(caught, options.format, options.t));
    }
  } finally {
    progressSession?.close();
    options.clearActiveImport(controller);
    options.setPending(false);
    options.setProgress(undefined);
  }
}

async function performStoryImport(
  options: StoryImportRequestOptions,
  signal: AbortSignal,
): Promise<StoryImportRequestResult> {
  if (options.format !== 'qsp') {
    const sources = await Promise.all(
      options.files.map(async (file) => ({ name: file.name, content: await file.text() })),
    );
    return {
      outcome: await importChoiceScript(options, sources, signal),
    };
  }
  return performQspImport(options, signal);
}

async function importChoiceScript(
  options: StoryImportRequestOptions,
  sources: Array<{ name: string; content: string }>,
  signal: AbortSignal,
) {
  return api.importChoiceScript(sources, options.confirmWarnings, signal);
}

async function performQspImport(options: StoryImportRequestOptions, signal: AbortSignal) {
  const progressSession = await openQspImportProgress((progress) => {
    options.setProgress({ phase: 'qsp-analysis', progress });
  }, signal);
  try {
    const outcome = await importQspFiles({
      files: options.files,
      isAdministrator: options.isAdministrator,
      onUploadProgress: (percentage) => {
        setUploadProgress(options.setProgress, percentage);
      },
      confirmWarnings: options.confirmWarnings,
      progressId: progressSession.progressId,
      signal,
    });
    return { outcome, progressSession };
  } catch (caught) {
    progressSession.close();
    throw caught;
  }
}

function setUploadProgress(
  setProgress: StoryImportRequestOptions['setProgress'],
  percentage: number,
) {
  setProgress(percentage >= 100 ? { phase: 'processing' } : { phase: 'uploading', percentage });
}

function createStoryImportError(
  caught: unknown,
  format: StoryImportRequestOptions['format'],
  t: StoryImportRequestOptions['t'],
) {
  return {
    summary: apiErrorMessage(
      caught,
      t,
      t(format === 'qsp' ? 'library.import.qsp.failed' : 'library.import.failed'),
    ),
    report: storyImportFailureReport(caught),
  };
}

function isImportRequestCancelled(caught: unknown) {
  return (
    (caught instanceof DOMException && caught.name === 'AbortError') ||
    (isApiErrorLike(caught) && caught.code === 'REQUEST_CANCELLED')
  );
}
