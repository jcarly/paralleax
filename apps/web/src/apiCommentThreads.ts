import type { CommentAnchor, StoryCommentThread } from '@paralleax/shared';
import { request, loadResponseSchema } from './apiTransport';

export const commentThreadApi = {
  listCommentThreads: (storyId: string, includeDeleted = false) =>
    request<StoryCommentThread[]>(
      `/stories/${storyId}/comment-threads${includeDeleted ? '?includeDeleted=true' : ''}`,
      undefined,
      loadResponseSchema('storyCommentThreadArraySchema'),
    ),
  createCommentThread: (storyId: string, anchor: CommentAnchor, body: string) =>
    request<StoryCommentThread>(
      `/stories/${storyId}/comment-threads`,
      {
        method: 'POST',
        body: JSON.stringify({ anchor, body }),
      },
      loadResponseSchema('storyCommentThreadSchema'),
    ),
  addCommentMessage: (storyId: string, threadId: string, body: string) =>
    request<StoryCommentThread>(
      `/stories/${storyId}/comment-threads/${threadId}/messages`,
      {
        method: 'POST',
        body: JSON.stringify({ body }),
      },
      loadResponseSchema('storyCommentThreadSchema'),
    ),
  updateCommentThreadStatus: (
    storyId: string,
    threadId: string,
    status: StoryCommentThread['status'],
  ) =>
    request<StoryCommentThread>(
      `/stories/${storyId}/comment-threads/${threadId}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      },
      loadResponseSchema('storyCommentThreadSchema'),
    ),
  updateCommentThreadAnchor: (storyId: string, threadId: string, anchor: CommentAnchor) =>
    request<StoryCommentThread>(
      `/stories/${storyId}/comment-threads/${threadId}/anchor`,
      {
        method: 'PATCH',
        body: JSON.stringify({ anchor }),
      },
      loadResponseSchema('storyCommentThreadSchema'),
    ),
  deleteCommentThread: (storyId: string, threadId: string) =>
    request<StoryCommentThread>(
      `/stories/${storyId}/comment-threads/${threadId}`,
      {
        method: 'DELETE',
      },
      loadResponseSchema('storyCommentThreadSchema'),
    ),
  restoreCommentThread: (storyId: string, threadId: string) =>
    request<StoryCommentThread>(
      `/stories/${storyId}/comment-threads/${threadId}/restore`,
      {
        method: 'PATCH',
      },
      loadResponseSchema('storyCommentThreadSchema'),
    ),
};
