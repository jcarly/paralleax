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
const commentThread = (
  threadAnchor: typeof anchor | typeof canvasAnchor = anchor,
  status: 'open' | 'resolved' = 'open',
) =>
  jsonResponse({
    id: 'thread-1',
    storyId: 'story-1',
    anchor: threadAnchor,
    anchorLabel: 'Interaction title',
    status,
    createdBy: { id: 'author-1', displayName: 'Author' },
    createdAt: 'now',
    updatedAt: 'now',
    messages: [
      {
        id: 'message-1',
        threadId: 'thread-1',
        author: { id: 'author-1', displayName: 'Author' },
        body: 'Review note',
        createdAt: 'now',
      },
    ],
  });
const commentCalls = [
  {
    request: () => api.listCommentThreads('story-1'),
    path: '/api/stories/story-1/comment-threads',
    response: jsonResponse([]),
  },
  {
    request: () => api.createCommentThread('story-1', anchor, 'Review note'),
    path: '/api/stories/story-1/comment-threads',
    init: { method: 'POST', body: JSON.stringify({ anchor, body: 'Review note' }) },
    response: commentThread(),
  },
  {
    request: () => api.addCommentMessage('story-1', 'thread-1', 'Reply'),
    path: '/api/stories/story-1/comment-threads/thread-1/messages',
    init: { method: 'POST', body: JSON.stringify({ body: 'Reply' }) },
    response: commentThread(),
  },
  {
    request: () => api.updateCommentThreadStatus('story-1', 'thread-1', 'resolved'),
    path: '/api/stories/story-1/comment-threads/thread-1/status',
    init: { method: 'PATCH', body: JSON.stringify({ status: 'resolved' }) },
    response: commentThread(anchor, 'resolved'),
  },
  {
    request: () => api.updateCommentThreadAnchor('story-1', 'thread-1', canvasAnchor),
    path: '/api/stories/story-1/comment-threads/thread-1/anchor',
    init: { method: 'PATCH', body: JSON.stringify({ anchor: canvasAnchor }) },
    response: commentThread(canvasAnchor),
  },
  {
    request: () => api.listCommentThreads('story-1', true),
    path: '/api/stories/story-1/comment-threads?includeDeleted=true',
    response: jsonResponse([]),
  },
  {
    request: () => api.deleteCommentThread('story-1', 'thread-1'),
    path: '/api/stories/story-1/comment-threads/thread-1',
    init: { method: 'DELETE' },
    response: commentThread(),
  },
  {
    request: () => api.restoreCommentThread('story-1', 'thread-1'),
    path: '/api/stories/story-1/comment-threads/thread-1/restore',
    init: { method: 'PATCH' },
    response: commentThread(),
  },
] satisfies readonly ApiCallExpectation[];

it('calls anchored comment thread endpoints', async () => {
  fetchMock.mockResolvedValue(jsonResponse([]));
  await assertApiCallSequence(fetchMock, commentCalls);
});
