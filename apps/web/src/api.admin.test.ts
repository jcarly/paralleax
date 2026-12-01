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
const managedUser = {
  id: 'user-1',
  email: 'author@example.com',
  displayName: 'Author',
  role: 'admin' as const,
  createdAt: 'now',
};
const access = {
  visibility: 'public' as const,
  editPolicy: 'owner' as const,
  commentPolicy: 'readers' as const,
  owner: { id: 'owner-1', displayName: 'Owner', email: 'owner@example.com' },
  collaborators: [],
};
const choiceScriptConfirmation = {
  status: 'confirmation_required' as const,
  importId: 'import-1',
  report: {
    format: 'choicescript' as const,
    sourceFileCount: 1,
    sceneCount: 1,
    interactionCount: 1,
    convertedCommandCount: 1,
    approximatedCommandCount: 0,
    ignoredCommandCount: 0,
    warningCount: 0,
    errorCount: 0,
    issues: [],
  },
};
const qspResult = {
  status: 'imported' as const,
  importId: '00000000-0000-4000-8000-000000000001',
  story: {
    id: 'story-qsp',
    title: 'Large game',
    interactionCount: 1,
    createdAt: 'now',
    updatedAt: 'now',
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
    warningCount: 0,
    errorCount: 0,
    issues: [],
  },
};
const story = {
  id: 'story-1',
  title: 'Story',
  interactions: [],
  createdAt: 'now',
  updatedAt: 'now',
};
const decoration = {
  id: 'frame-1',
  kind: 'frame' as const,
  position: { x: 10, y: 20 },
  color: '#5b6ee1',
  width: 300,
  height: 200,
};
const mutationMetadata = { revision: 1, updatedAt: 'now' };
const adminCalls = [
  {
    request: () => api.listUsers(),
    path: '/api/admin/users',
    response: jsonResponse([managedUser]),
  },
  {
    request: () => api.updateUserRole('user-1', 'admin'),
    path: '/api/admin/users/user-1',
    init: { method: 'PATCH', body: JSON.stringify({ role: 'admin' }) },
    response: jsonResponse(managedUser),
  },
  {
    request: () => api.getStoryAccess('story-1'),
    path: '/api/stories/story-1/access',
    response: jsonResponse(access),
  },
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
    response: jsonResponse(access),
  },
  {
    request: () => api.setStoryCollaborator('story-1', 'editor@example.com', 'editor'),
    path: '/api/stories/story-1/access/collaborators',
    init: { method: 'POST', body: JSON.stringify({ email: 'editor@example.com', role: 'editor' }) },
    response: jsonResponse(access),
  },
  {
    request: () => api.removeStoryCollaborator('story-1', 'user-1'),
    path: '/api/stories/story-1/access/collaborators/user-1',
    init: { method: 'DELETE' },
    response: jsonResponse('', { status: 204 }),
  },
  {
    request: () => api.importChoiceScript(files),
    path: '/api/stories/imports/choicescript',
    init: { method: 'POST', body: JSON.stringify({ files }) },
    response: jsonResponse(choiceScriptConfirmation),
  },
  {
    request: () => api.importChoiceScript(files, true),
    path: '/api/stories/imports/choicescript',
    init: { method: 'POST', body: JSON.stringify({ files, confirmWarnings: true }) },
    response: jsonResponse(choiceScriptConfirmation),
  },
  {
    request: () => api.importChoiceScript(files, false, choiceScriptAbortController.signal),
    path: '/api/stories/imports/choicescript',
    init: {
      method: 'POST',
      body: JSON.stringify({ files }),
      signal: choiceScriptAbortController.signal,
    },
    response: jsonResponse(choiceScriptConfirmation),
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
    response: jsonResponse(qspResult),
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
    response: jsonResponse({ ...mutationMetadata, decoration }),
  },
  {
    request: () => api.updateGraphDecoration('story-1', 'frame-1', { width: 360 }),
    path: '/api/stories/story-1/graph-decorations/frame-1',
    init: { method: 'PATCH', body: JSON.stringify({ width: 360 }) },
    response: jsonResponse({ ...mutationMetadata, decoration: { ...decoration, width: 360 } }),
  },
  {
    request: () => api.deleteGraphDecoration('story-1', 'frame-1'),
    path: '/api/stories/story-1/graph-decorations/frame-1',
    init: { method: 'DELETE' },
    response: jsonResponse({ ...mutationMetadata, decorationId: 'frame-1' }),
  },
  {
    request: () => api.deleteStatDefinition('story-1', 'definition-1'),
    path: '/api/stories/story-1/stat-definitions/definition-1',
    init: { method: 'DELETE' },
    response: jsonResponse(story),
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
    response: jsonResponse(story),
  },
  {
    request: () => api.updateStatAssignment('story-1', 'stat-1', { initialValue: 3 }),
    path: '/api/stories/story-1/stats/stat-1',
    init: { method: 'PATCH', body: JSON.stringify({ initialValue: 3 }) },
    response: jsonResponse(story),
  },
  {
    request: () => api.deleteStatAssignment('story-1', 'stat-1'),
    path: '/api/stories/story-1/stats/stat-1',
    init: { method: 'DELETE' },
    response: jsonResponse(story),
  },
] satisfies readonly ApiCallExpectation[];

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
  await vi.waitFor(() => {
    expect(FakeXmlHttpRequest.latest).toBeDefined();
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
  FakeXmlHttpRequest.latest = undefined;
  const controller = new AbortController();
  const cancelledImport = api.importUnlimitedQsp({
    file: { name: 'large game.qsps', format: 'text', content },
    signal: controller.signal,
  });
  const cancellation = expect(cancelledImport).rejects.toMatchObject({ code: 'REQUEST_CANCELLED' });
  await vi.waitFor(() => {
    expect(FakeXmlHttpRequest.latest).toBeDefined();
  });
  controller.abort();
  expect(getLatestXmlHttpRequest().abort).toHaveBeenCalledOnce();
  await cancellation;
}

it('calls administration, access, import, decoration, and variable endpoints', async () => {
  fetchMock.mockResolvedValue(jsonResponse(story));
  await assertApiCallSequence(fetchMock, adminCalls);
});

it('uploads an administrator QSP import with measurable progress', async () => {
  const content = new Blob(['QSP source']);
  vi.stubGlobal('XMLHttpRequest', FakeXmlHttpRequest);
  await assertQspUploadProgress(content, vi.fn<(percentage: number) => void>());
  await assertQspUploadCancellation(content);
});
