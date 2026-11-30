import { expect, it, vi } from 'vitest';
import { api } from './api';
import {
  assertApiCallSequence,
  createApiFetchMock,
  jsonResponse,
  type ApiCallExpectation,
} from './test/apiTestSupport';

const fetchMock = createApiFetchMock();
const files = [{ name: 'startup.txt', content: '*finish' }];
const choiceScriptAbortController = new AbortController();
const qspFile = { name: 'game.qsps', format: 'text' as const, contentBase64: 'U291cmNl' };
const qspImportController = new AbortController();
const adminCalls = [
  { request: () => api.listUsers(), path: '/api/admin/users' },
  {
    request: () => api.updateUserRole('user-1', 'admin'),
    path: '/api/admin/users/user-1',
    init: { method: 'PATCH', body: JSON.stringify({ role: 'admin' }) },
  },
  { request: () => api.getStoryAccess('story-1'), path: '/api/stories/story-1/access' },
  {
    request: () =>
      api.updateStoryAccess('story-1', {
        visibility: 'public',
        editPolicy: 'owner',
        commentPolicy: 'readers',
      }),
    path: '/api/stories/story-1/access',
    init: {
      method: 'PATCH',
      body: JSON.stringify({ visibility: 'public', editPolicy: 'owner', commentPolicy: 'readers' }),
    },
  },
  {
    request: () => api.setStoryCollaborator('story-1', 'editor@example.com', 'editor'),
    path: '/api/stories/story-1/access/collaborators',
    init: { method: 'POST', body: JSON.stringify({ email: 'editor@example.com', role: 'editor' }) },
  },
  {
    request: () => api.removeStoryCollaborator('story-1', 'user-1'),
    path: '/api/stories/story-1/access/collaborators/user-1',
    init: { method: 'DELETE' },
  },
  {
    request: () => api.importChoiceScript(files),
    path: '/api/stories/imports/choicescript',
    init: { method: 'POST', body: JSON.stringify({ files }) },
  },
  {
    request: () => api.importChoiceScript(files, true),
    path: '/api/stories/imports/choicescript',
    init: { method: 'POST', body: JSON.stringify({ files, confirmWarnings: true }) },
  },
  {
    request: () => api.importChoiceScript(files, false, choiceScriptAbortController.signal),
    path: '/api/stories/imports/choicescript',
    init: {
      method: 'POST',
      body: JSON.stringify({ files }),
      signal: choiceScriptAbortController.signal,
    },
  },
  {
    request: () =>
      api.importQsp(
        qspFile,
        true,
        'b460f576-c40a-4d94-9cd0-c96e6bf63619',
        qspImportController.signal,
      ),
    path: '/api/stories/imports/qsp',
    init: {
      method: 'POST',
      body: JSON.stringify({
        file: qspFile,
        confirmWarnings: true,
        progressId: 'b460f576-c40a-4d94-9cd0-c96e6bf63619',
      }),
      signal: qspImportController.signal,
    },
  },
  {
    request: () =>
      api.createGraphDecoration('story-1', {
        kind: 'frame',
        position: { x: 10, y: 20 },
        width: 300,
        height: 200,
      }),
    path: '/api/stories/story-1/graph-decorations',
    init: {
      method: 'POST',
      body: JSON.stringify({ kind: 'frame', position: { x: 10, y: 20 }, width: 300, height: 200 }),
    },
  },
  {
    request: () => api.updateGraphDecoration('story-1', 'frame-1', { width: 360 }),
    path: '/api/stories/story-1/graph-decorations/frame-1',
    init: { method: 'PATCH', body: JSON.stringify({ width: 360 }) },
  },
  {
    request: () => api.deleteGraphDecoration('story-1', 'frame-1'),
    path: '/api/stories/story-1/graph-decorations/frame-1',
    init: { method: 'DELETE' },
  },
  {
    request: () => api.deleteStatDefinition('story-1', 'definition-1'),
    path: '/api/stories/story-1/stat-definitions/definition-1',
    init: { method: 'DELETE' },
  },
  {
    request: () =>
      api.createStatAssignment('story-1', {
        statDefinitionId: 'definition-1',
        ownerType: 'character',
        ownerId: 'character-1',
        initialValue: 2,
      }),
    path: '/api/stories/story-1/stats',
    init: {
      method: 'POST',
      body: JSON.stringify({
        statDefinitionId: 'definition-1',
        ownerType: 'character',
        ownerId: 'character-1',
        initialValue: 2,
      }),
    },
  },
  {
    request: () => api.updateStatAssignment('story-1', 'stat-1', { initialValue: 3 }),
    path: '/api/stories/story-1/stats/stat-1',
    init: { method: 'PATCH', body: JSON.stringify({ initialValue: 3 }) },
  },
  {
    request: () => api.deleteStatAssignment('story-1', 'stat-1'),
    path: '/api/stories/story-1/stats/stat-1',
    init: { method: 'DELETE' },
  },
] satisfies readonly ApiCallExpectation[];

const qspResult = {
  status: 'imported' as const,
  importId: '00000000-0000-4000-8000-000000000001',
  story: {
    id: 'story-qsp',
    title: 'Large game',
    createdAt: 'now',
    updatedAt: 'now',
    interactions: [],
  },
  report: {
    format: 'qsp' as const,
    sourceFileCount: 1,
    locationCount: 1,
    actionCount: 0,
    interactionCount: 1,
    convertedStatementCount: 1,
    approximatedStatementCount: 0,
    unsupportedStatementCount: 0,
    coverage: [],
    issues: [],
  },
};

class FakeXmlHttpRequest {
  static latest: FakeXmlHttpRequest | undefined;
  status = 0;
  responseText = '';
  upload = {
    onprogress: null as ((event: ProgressEvent) => void) | null,
    onload: null as (() => void) | null,
  };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  open = vi.fn();
  setRequestHeader = vi.fn();
  send = vi.fn();
  abort = vi.fn(() => this.onabort?.());

  constructor() {
    FakeXmlHttpRequest.latest = this;
  }
}

function getLatestXmlHttpRequest(): FakeXmlHttpRequest {
  if (!FakeXmlHttpRequest.latest) {
    throw new Error('Expected an XMLHttpRequest instance.');
  }
  return FakeXmlHttpRequest.latest;
}

async function assertQspUploadProgress(content: Blob, onProgress: (percentage: number) => void) {
  const importPromise = api.importUnlimitedQsp({
    file: { name: 'large game.qsps', format: 'text', content },
    onUploadProgress: onProgress,
    confirmWarnings: true,
  });
  const xhr = getLatestXmlHttpRequest();
  expect(xhr.open).toHaveBeenCalledWith(
    'POST',
    '/api/stories/imports/qsp/admin?name=large%20game.qsps&format=text&confirmWarnings=true',
  );
  expect(xhr.setRequestHeader).toHaveBeenCalledWith('Content-Type', 'application/octet-stream');
  expect(xhr.send).toHaveBeenCalledWith(content);
  xhr.upload.onprogress?.(
    new ProgressEvent('progress', { lengthComputable: true, loaded: 42, total: 100 }),
  );
  xhr.upload.onload?.();
  expect(onProgress).toHaveBeenNthCalledWith(1, 42);
  expect(onProgress).toHaveBeenNthCalledWith(2, 100);
  xhr.status = 201;
  xhr.responseText = JSON.stringify(qspResult);
  xhr.onload?.();
  await expect(importPromise).resolves.toEqual(qspResult);
}

async function assertQspUploadCancellation(content: Blob) {
  const controller = new AbortController();
  const cancelledImport = api.importUnlimitedQsp({
    file: { name: 'large game.qsps', format: 'text', content },
    signal: controller.signal,
  });
  controller.abort();
  expect(getLatestXmlHttpRequest().abort).toHaveBeenCalledOnce();
  await expect(cancelledImport).rejects.toMatchObject({ code: 'REQUEST_CANCELLED' });
}

it('calls administration, access, import, decoration, and variable endpoints', async () => {
  fetchMock.mockResolvedValue(jsonResponse({}));
  await assertApiCallSequence(fetchMock, adminCalls);
});

it('uploads an administrator QSP import with measurable progress', async () => {
  const content = new Blob(['QSP source']);
  vi.stubGlobal('XMLHttpRequest', FakeXmlHttpRequest);
  await assertQspUploadProgress(content, vi.fn<(percentage: number) => void>());
  await assertQspUploadCancellation(content);
});
