import {
  serializeQspLocationBundle,
  type QspImportProgress,
  type QspSourceFormat,
} from '@paralleax/shared';
import { api } from '../../api';

export interface QspImportProgressSession {
  progressId?: string;
  close: () => void;
}

interface OpenProgressOptions {
  progressId: string;
  stream: EventSource;
  signal: AbortSignal | undefined;
  onProgress: (progress: QspImportProgress) => void;
  resolve: (session: QspImportProgressSession) => void;
  reject: (reason?: unknown) => void;
}

interface ProgressHandlers {
  abort: () => void;
  receiveReady: EventListener;
  receiveProgress: EventListener;
  rejectUnavailableStream: EventListener;
}

interface ImportQspFilesOptions {
  files: File[];
  isAdministrator: boolean;
  onUploadProgress: (percentage: number) => void;
  confirmWarnings: boolean;
  progressId?: string;
  signal?: AbortSignal;
}

interface PreparedQspSource {
  name: string;
  format: QspSourceFormat;
  content: Blob;
}

export function openQspImportProgress(
  onProgress: (progress: QspImportProgress) => void,
  signal?: AbortSignal,
): Promise<QspImportProgressSession> {
  if (typeof EventSource === 'undefined') {
    return Promise.resolve({ close: () => undefined });
  }
  if (signal?.aborted === true) {
    return Promise.reject(new DOMException('The QSP import was cancelled.', 'AbortError'));
  }

  const progressId = crypto.randomUUID();
  const stream = new EventSource(`/api/stories/imports/qsp/progress/${progressId}`);
  return new Promise((resolve, reject) => {
    openProgressStream({ progressId, stream, signal, onProgress, resolve, reject });
  });
}

function openProgressStream(options: OpenProgressOptions) {
  const { progressId, stream, signal, onProgress, resolve, reject } = options;
  const state: { ready: boolean; close: () => void } = {
    ready: false,
    close: () => undefined,
  };
  const handlers = createProgressHandlers({
    progressId,
    stream,
    signal,
    onProgress,
    resolve,
    reject,
    state,
  });
  state.close = createProgressCloser(stream, signal, handlers);
  registerProgressListeners(stream, signal, handlers);
}

function createProgressHandlers(
  options: OpenProgressOptions & { state: { ready: boolean; close: () => void } },
): ProgressHandlers {
  const { progressId, stream, signal, onProgress, resolve, reject, state } = options;
  const abort = () => {
    state.close();
    reject(new DOMException('The QSP import was cancelled.', 'AbortError'));
  };
  const receiveReady = () => {
    if (state.ready) {
      return;
    }
    state.ready = true;
    signal?.removeEventListener('abort', abort);
    stream.removeEventListener('ready', receiveReady);
    stream.removeEventListener('error', rejectUnavailableStream);
    resolve({ progressId, close: state.close });
  };
  const receiveProgress = (event: Event) => {
    reportQspProgress(event, onProgress);
  };
  const rejectUnavailableStream = () => {
    if (!state.ready) {
      state.close();
      resolve({ close: () => undefined });
    }
  };
  return { abort, receiveReady, receiveProgress, rejectUnavailableStream };
}

function createProgressCloser(
  stream: EventSource,
  signal: AbortSignal | undefined,
  handlers: ProgressHandlers,
) {
  return () => {
    signal?.removeEventListener('abort', handlers.abort);
    stream.removeEventListener('ready', handlers.receiveReady);
    stream.removeEventListener('progress', handlers.receiveProgress);
    stream.removeEventListener('error', handlers.rejectUnavailableStream);
    stream.close();
  };
}

function registerProgressListeners(
  stream: EventSource,
  signal: AbortSignal | undefined,
  handlers: ProgressHandlers,
) {
  if (signal?.aborted === true) {
    handlers.abort();
    return;
  }
  stream.addEventListener('ready', handlers.receiveReady);
  stream.addEventListener('progress', handlers.receiveProgress);
  stream.addEventListener('error', handlers.rejectUnavailableStream);
  signal?.addEventListener('abort', handlers.abort, { once: true });
}

function reportQspProgress(event: Event, onProgress: (progress: QspImportProgress) => void) {
  if (typeof MessageEvent === 'undefined' || !(event instanceof MessageEvent)) {
    return;
  }
  const eventData: unknown = event.data;
  if (typeof eventData !== 'string') {
    return;
  }
  try {
    const payload: unknown = JSON.parse(eventData);
    if (isQspImportProgress(payload)) {
      onProgress(payload);
    }
  } catch {
    // Ignore malformed transient progress events; the import response remains authoritative.
  }
}

function isQspImportProgress(value: unknown): value is QspImportProgress {
  if (!isRecord(value) || !isQspImportPhase(value.phase) || !isNonNegativeNumber(value.completed)) {
    return false;
  }
  return (
    (value.total === undefined || isNonNegativeNumber(value.total)) &&
    (value.currentFile === undefined || typeof value.currentFile === 'string')
  );
}

function isQspImportPhase(value: unknown): value is QspImportProgress['phase'] {
  return value === 'decoding' || value === 'parsing' || value === 'mapping' || value === 'saving';
}

function isNonNegativeNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function importQspFiles(options: ImportQspFilesOptions) {
  const source = await prepareQspSource(options.files);
  return options.isAdministrator
    ? api.importUnlimitedQsp({
        file: source,
        onUploadProgress: options.onUploadProgress,
        confirmWarnings: options.confirmWarnings,
        progressId: options.progressId,
        signal: options.signal,
      })
    : api.importQsp(
        {
          name: source.name,
          format: source.format,
          contentBase64: await readBlobAsBase64(source.content),
        },
        options.confirmWarnings,
        options.progressId,
        options.signal,
      );
}

async function prepareQspSource(files: File[]): Promise<PreparedQspSource> {
  const format = qspFormatForFileName(files[0].name);
  if (format !== 'locations') {
    return { name: files[0].name, format, content: files[0] };
  }
  const sources = await Promise.all(
    files.map(async (file) => ({
      name: file.webkitRelativePath || file.name,
      content: await file.text(),
    })),
  );
  return {
    name: qspLocationsSourceName(files),
    format,
    content: new Blob([serializeQspLocationBundle(sources)], {
      type: 'application/octet-stream',
    }),
  };
}

function qspFormatForFileName(name: string): QspSourceFormat {
  if (/\.(?:qsp|gam)$/i.test(name)) {
    return 'binary';
  }
  return /\.qsrc$/i.test(name) ? 'locations' : 'text';
}

function qspLocationsSourceName(files: File[]) {
  const relativeRoot = files
    .map(({ webkitRelativePath }) =>
      typeof webkitRelativePath === 'string' && webkitRelativePath.length > 0
        ? webkitRelativePath.split('/').filter(Boolean)[0]
        : undefined,
    )
    .find(Boolean);
  return `${relativeRoot ?? 'QSP locations'}.qsrc`;
}

async function readBlobAsBase64(file: Blob) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}
