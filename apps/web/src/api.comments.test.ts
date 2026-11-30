import { it } from 'vitest';
import { api } from './api';
import {
  assertApiCallSequence,
  createApiFetchMock,
  jsonResponse,
  type ApiCallExpectation,
} from './test/apiTestSupport';

const fetchMock = createApiFetchMock();
const anchor = {
  kind: 'entity' as const,
  targetType: 'interaction' as const,
  targetId: 'interaction-1',
};
const canvasAnchor = { kind: 'canvas' as const, position: { x: 10, y: 20 } };
const commentCalls = [
  {
    request: () => api.listCommentThreads('story-1'),
    path: '/api/stories/story-1/comment-threads',
  },
  {
    request: () => api.createCommentThread('story-1', anchor, 'Review note'),
    path: '/api/stories/story-1/comment-threads',
    init: { method: 'POST', body: JSON.stringify({ anchor, body: 'Review note' }) },
  },
  {
    request: () => api.addCommentMessage('story-1', 'thread-1', 'Reply'),
    path: '/api/stories/story-1/comment-threads/thread-1/messages',
    init: { method: 'POST', body: JSON.stringify({ body: 'Reply' }) },
  },
  {
    request: () => api.updateCommentThreadStatus('story-1', 'thread-1', 'resolved'),
    path: '/api/stories/story-1/comment-threads/thread-1/status',
    init: { method: 'PATCH', body: JSON.stringify({ status: 'resolved' }) },
  },
  {
    request: () => api.updateCommentThreadAnchor('story-1', 'thread-1', canvasAnchor),
    path: '/api/stories/story-1/comment-threads/thread-1/anchor',
    init: { method: 'PATCH', body: JSON.stringify({ anchor: canvasAnchor }) },
  },
  {
    request: () => api.listCommentThreads('story-1', true),
    path: '/api/stories/story-1/comment-threads?includeDeleted=true',
  },
  {
    request: () => api.deleteCommentThread('story-1', 'thread-1'),
    path: '/api/stories/story-1/comment-threads/thread-1',
    init: { method: 'DELETE' },
  },
  {
    request: () => api.restoreCommentThread('story-1', 'thread-1'),
    path: '/api/stories/story-1/comment-threads/thread-1/restore',
    init: { method: 'PATCH' },
  },
] satisfies readonly ApiCallExpectation[];

it('calls anchored comment thread endpoints', async () => {
  fetchMock.mockResolvedValue(jsonResponse([]));
  await assertApiCallSequence(fetchMock, commentCalls);
});
