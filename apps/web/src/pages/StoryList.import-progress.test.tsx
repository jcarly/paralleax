import { requireValue } from '../test/assertions';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import type { Story } from '@paralleax/shared';
import { StoryList } from './StoryList';
import { api, type QspImportResponse } from '../api';
import {
  administrator,
  FakeEventSource,
  importedStorySummary,
  openEmptyStoryImport,
  qspImportReport,
  setupStoryListTestSuite,
  standardUser,
  storyPage,
} from './storyListTestSupport';

vi.mock('../api', () => ({
  api: {
    listStories: vi.fn(),
    listPublicStories: vi.fn(),
    createStory: vi.fn(),
    createDemoStories: vi.fn(),
    importChoiceScript: vi.fn(),
    importReportUrl: vi.fn((importId: string) => `/api/imports/${importId}/report`),
    importQsp: vi.fn(),
    importUnlimitedQsp: vi.fn(),
    deleteStory: vi.fn(),
  },
}));

vi.mock('./storyRouteLoaders', () => ({
  loadStoryEditor: vi.fn(() => Promise.resolve()),
  loadStoryPlayer: vi.fn(() => Promise.resolve()),
}));

setupStoryListTestSuite();

function deferredQspImport() {
  let finish!: (result: QspImportResponse) => void;
  const result = new Promise<QspImportResponse>((resolve) => {
    finish = resolve;
  });
  return { finish, result };
}

async function startStreamedQspImport(
  user: ReturnType<typeof userEvent.setup>,
  pending: ReturnType<typeof deferredQspImport>,
) {
  vi.mocked(api.listStories).mockResolvedValue(storyPage([]));
  vi.mocked(api.importQsp).mockImplementation(() => pending.result);
  const input = await openEmptyStoryImport(user, 'qsp');
  await user.upload(
    input,
    new File(["# Start\n'Hello'\n--- Start ---"], 'progress.qsps', { type: 'text/plain' }),
  );
  await user.click(screen.getByRole('button', { name: 'Import story' }));
  await waitFor(() => {
    expect(api.importQsp).toHaveBeenCalledOnce();
  });
}

function emitQspAnalysisProgress() {
  act(() => {
    FakeEventSource.instances[0].emit(
      'progress',
      JSON.stringify({
        phase: 'parsing',
        completed: 12,
        total: 42,
        currentFile: 'locations/room.qsrc',
      }),
    );
  });
}

function expectQspAnalysisProgress() {
  expect(screen.getByText(/Parsing QSP locations/)).toBeVisible();
  expect(screen.getByText('Current file: locations/room.qsrc')).toBeVisible();
  expect(screen.getByRole('progressbar', { name: /Parsing QSP locations/ })).toHaveAttribute(
    'aria-valuenow',
    '12',
  );
  expect(screen.getByRole('progressbar', { name: /Parsing QSP locations/ })).toHaveAttribute(
    'aria-valuemax',
    '42',
  );
}

async function completeStreamedQspImport(pending: ReturnType<typeof deferredQspImport>) {
  await act(async () => {
    pending.finish({
      status: 'confirmation_required',
      importId: '00000000-0000-4000-8000-000000000005',
      report: qspImportReport(),
    });
  });
  expect(await screen.findByRole('heading', { name: 'Review the import report' })).toBeVisible();
  expect(FakeEventSource.instances[0].closed).toBe(true);
}

it('displays streamed QSP analysis progress while the import is running', async () => {
  const user = userEvent.setup();
  const pending = deferredQspImport();
  await startStreamedQspImport(user, pending);
  emitQspAnalysisProgress();
  expectQspAnalysisProgress();
  await completeStreamedQspImport(pending);
});

function mockQspConversionFailure() {
  vi.mocked(api.importQsp).mockRejectedValue(
    Object.assign(new Error('QSP import failed'), {
      status: 400,
      code: 'STORY_IMPORT_FAILED',
      details: {
        importId: '00000000-0000-4000-8000-000000000008',
        report: {
          format: 'qsp',
          warningCount: 0,
          errorCount: 2,
          sourceFileCount: 1,
          locationCount: 0,
          actionCount: 0,
          interactionCount: 0,
          convertedStatementCount: 0,
          approximatedStatementCount: 0,
          unsupportedStatementCount: 0,
          coverage: [],
          issues: [],
        },
      },
    }),
  );
}

async function submitBrokenQspSource(user: ReturnType<typeof userEvent.setup>) {
  const input = await openEmptyStoryImport(user, 'qsp');
  await user.upload(input, new File(["# Start\n*pl 'unterminated\n---"], 'broken.qsps'));
  await user.click(screen.getByRole('button', { name: 'Import story' }));
}

async function expectQspConversionFailureReport() {
  const alert = await screen.findByRole('alert');
  expect(within(alert).getByText('The source could not be converted into a story.')).toBeVisible();
  const errorReport = requireValue(
    screen
      .getByRole('button', { name: 'Download preview' })
      .closest<HTMLElement>('.choicescript-import-result'),
    'import error report',
  );
  expect(within(errorReport).getByText('2')).toBeVisible();
  expect(
    within(errorReport).queryByText('The QSP statement is malformed.'),
  ).not.toBeInTheDocument();
  expect(within(errorReport).getByRole('button', { name: 'Download preview' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Confirm import' })).not.toBeInTheDocument();
}

it('displays the QSP conversion error report returned by the API', async () => {
  const user = userEvent.setup();
  mockQspConversionFailure();
  await submitBrokenQspSource(user);
  await expectQspConversionFailureReport();
});

it('downloads the report after a Story save failure', async () => {
  const user = userEvent.setup();
  vi.mocked(api.listStories).mockResolvedValue(storyPage([]));
  vi.mocked(api.importChoiceScript).mockRejectedValue(
    Object.assign(new Error('The converted Story could not be saved.'), {
      status: 500,
      code: 'STORY_IMPORT_SAVE_FAILED',
      details: {
        importId: '00000000-0000-4000-8000-000000000009',
        report: {
          format: 'choicescript',
          warningCount: 2,
          errorCount: 0,
          sourceFileCount: 1,
          sceneCount: 1,
          interactionCount: 1,
          convertedCommandCount: 0,
          approximatedCommandCount: 0,
          ignoredCommandCount: 0,
          issues: [],
        },
      },
    }),
  );

  render(
    <MemoryRouter>
      <StoryList user={standardUser} />
    </MemoryRouter>,
  );
  await screen.findByRole('heading', { name: 'No stories found' });
  await user.click(screen.getByRole('button', { name: 'Import a story' }));
  await user.upload(
    await screen.findByLabelText('ChoiceScript scene files'),
    new File(['A chapter begins.'], 'startup.txt', { type: 'text/plain' }),
  );
  await user.click(screen.getByRole('button', { name: 'Import story' }));

  expect(await screen.findByRole('button', { name: 'Download preview' })).toBeVisible();
});

function qspLocationsStory(): Story {
  return {
    id: 'story-qsrc',
    title: 'QSP locations',
    createdAt: '2026-09-07T08:00:00.000Z',
    updatedAt: '2026-09-07T08:00:00.000Z',
    interactions: [],
  };
}

function mockQspLocationsImport() {
  const importedStory = qspLocationsStory();
  vi.mocked(api.listStories).mockResolvedValue(storyPage([]));
  vi.mocked(api.importQsp).mockResolvedValue({
    status: 'imported',
    importId: '00000000-0000-4000-8000-000000000006',
    story: importedStorySummary(importedStory),
    report: {
      format: 'qsp',
      warningCount: 0,
      errorCount: 0,
      sourceFileCount: 2,
      locationCount: 2,
      actionCount: 0,
      interactionCount: 2,
      convertedStatementCount: 0,
      approximatedStatementCount: 0,
      unsupportedStatementCount: 0,
      coverage: [],
      issues: [],
    },
  });
}

async function submitQspLocationFiles(user: ReturnType<typeof userEvent.setup>) {
  const input = await openEmptyStoryImport(user, 'qsp');
  await user.upload(input, [
    new File(['# start\n--- start ---'], 'start.qsrc', { type: 'text/plain' }),
    new File(['# room\n--- room ---'], 'room.qsrc', { type: 'text/plain' }),
  ]);
  await user.click(screen.getByRole('button', { name: 'Import story' }));
  await waitFor(() => {
    expect(api.importQsp).toHaveBeenCalledTimes(1);
  });
}

function expectQspLocationFilesBundled() {
  const request = vi.mocked(api.importQsp).mock.calls[0][0];
  expect(request).toMatchObject({ name: 'QSP locations.qsrc', format: 'locations' });
  expect(JSON.parse(atob(request.contentBase64))).toEqual({
    version: 1,
    files: [
      { name: 'start.qsrc', content: '# start\n--- start ---' },
      { name: 'room.qsrc', content: '# room\n--- room ---' },
    ],
  });
}

it('bundles multiple qsrc location files for the QSP importer', async () => {
  const user = userEvent.setup();
  mockQspLocationsImport();
  await submitQspLocationFiles(user);
  expectQspLocationFilesBundled();
});

function largeQspStory(): Story {
  return {
    id: 'story-large-qsp',
    title: 'Large QSP story',
    createdAt: '2026-09-02T08:00:00.000Z',
    updatedAt: '2026-09-02T08:00:00.000Z',
    interactions: [
      {
        id: 'interaction-start',
        title: 'Start',
        body: '<p>Start.</p>',
        position: { x: 80, y: 120 },
        triggers: [{ id: 'trigger-start', inputInteractionIds: [], conditions: [] }],
      },
    ],
  };
}

function largeQspImportResult(): QspImportResponse {
  const importedStory = largeQspStory();
  return {
    status: 'imported',
    importId: '00000000-0000-4000-8000-000000000007',
    story: importedStorySummary(importedStory),
    report: {
      format: 'qsp',
      warningCount: 0,
      errorCount: 0,
      sourceFileCount: 1,
      locationCount: 1,
      actionCount: 0,
      interactionCount: 1,
      convertedStatementCount: 1,
      approximatedStatementCount: 0,
      unsupportedStatementCount: 0,
      coverage: [{ feature: 'locations', support: 'supported', occurrences: 1 }],
      issues: [],
    },
  };
}

function mockUnlimitedQspUpload() {
  let reportUploadProgress: ((percentage: number) => void) | undefined;
  let finishImport: ((result: QspImportResponse) => void) | undefined;
  const result = new Promise<QspImportResponse>((resolve) => {
    finishImport = resolve;
  });
  vi.mocked(api.importUnlimitedQsp).mockImplementation(({ onUploadProgress }) => {
    reportUploadProgress = onUploadProgress;
    return result;
  });
  return {
    reportProgress: (percentage: number) => reportUploadProgress?.(percentage),
    finish: (importResult: QspImportResponse) => finishImport?.(importResult),
  };
}

async function uploadLargeQspSource(user: ReturnType<typeof userEvent.setup>) {
  const source = new File([' '.repeat(81 * 1024)], 'large.qsps', {
    type: 'text/plain',
  });
  const input = await openEmptyStoryImport(user, 'qsp', administrator);
  await user.upload(input, source);
  expect(
    screen.getByText('Approximately 81 KiB · no Paralleax limit for administrators'),
  ).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Import story' })).toBeEnabled();
  await user.click(screen.getByRole('button', { name: 'Import story' }));
  return source;
}

function expectUnlimitedQspRequest(source: File) {
  const request = vi.mocked(api.importUnlimitedQsp).mock.lastCall?.[0];
  if (!request) {
    throw new Error('Expected an unlimited QSP import request');
  }
  expect(request.file).toEqual({ name: 'large.qsps', format: 'text', content: source });
  expect(typeof request.onUploadProgress).toBe('function');
  expect(request.confirmWarnings).toBe(false);
  expect(typeof request.progressId).toBe('string');
  expect(request.signal?.aborted).toBe(false);
}

function expectUploadProgress(
  upload: ReturnType<typeof mockUnlimitedQspUpload>,
  percentage: number,
) {
  act(() => upload.reportProgress(percentage));
  expect(screen.getByText(`Uploading the file… ${percentage}%`)).toBeInTheDocument();
  expect(
    screen.getByRole('progressbar', { name: `Uploading the file… ${percentage}%` }),
  ).toHaveAttribute('aria-valuenow', String(percentage));
}

it('streams QSP games larger than the standard limit for administrators', async () => {
  const user = userEvent.setup();
  const upload = mockUnlimitedQspUpload();
  const source = await uploadLargeQspSource(user);
  expectUnlimitedQspRequest(source);
  expectUploadProgress(upload, 42);

  act(() => upload.reportProgress(100));
  expect(
    screen.getByRole('progressbar', {
      name: 'File received. Analysing and creating the story…',
    }),
  ).not.toHaveAttribute('aria-valuenow');

  await act(async () => {
    upload.finish(largeQspImportResult());
  });
  expect(await screen.findByRole('heading', { name: 'QSP story imported' })).toBeInTheDocument();
  expect(api.importQsp).not.toHaveBeenCalled();
});

it('allows retrying an import after a request failure', async () => {
  const user = userEvent.setup();
  vi.mocked(api.importChoiceScript)
    .mockRejectedValueOnce(new Error('Network unavailable'))
    .mockResolvedValueOnce({
      status: 'confirmation_required',
      importId: 'retry',
      report: {
        format: 'choicescript',
        sourceFileCount: 1,
        sceneCount: 1,
        interactionCount: 1,
        convertedCommandCount: 0,
        approximatedCommandCount: 1,
        ignoredCommandCount: 0,
        warningCount: 1,
        errorCount: 0,
        issues: [{ severity: 'warning', code: 'approximation', message: 'Example warning' }],
      },
    });
  await openEmptyStoryImport(user, 'choicescript');
  await user.upload(
    screen.getByLabelText('ChoiceScript scene files'),
    new File(['*finish'], 'startup.txt'),
  );
  await user.click(screen.getByRole('button', { name: 'Import story' }));
  expect(await screen.findByRole('alert')).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Import story' }));
  expect(await screen.findByRole('heading', { name: 'Review the import report' })).toBeVisible();
  expect(screen.getByText('Warning: Example warning')).toBeVisible();
  expect(api.importChoiceScript).toHaveBeenCalledTimes(2);
});

it('aborts a pending import when the dialog is cancelled', async () => {
  const user = userEvent.setup();
  let activeSignal: AbortSignal | undefined;
  vi.mocked(api.importChoiceScript).mockImplementation((_files, _confirm, signal) => {
    activeSignal = signal;
    return new Promise((_resolve, reject) => {
      signal?.addEventListener('abort', () => {
        reject(new DOMException('Cancelled', 'AbortError'));
      });
    });
  });
  await openEmptyStoryImport(user, 'choicescript');
  await user.upload(
    screen.getByLabelText('ChoiceScript scene files'),
    new File(['*finish'], 'startup.txt'),
  );
  await user.click(screen.getByRole('button', { name: 'Import story' }));
  await waitFor(() => {
    expect(activeSignal).toBeDefined();
  });
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(activeSignal?.aborted).toBe(true);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});
