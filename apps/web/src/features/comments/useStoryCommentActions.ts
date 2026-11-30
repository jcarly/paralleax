import { useCallback } from 'react';
import type { CommentAnchor, StoryCommentThread } from '@paralleax/shared';
import type { TFunction } from 'i18next';
import { api } from '../../api';
import { apiErrorMessage } from '../../apiErrorMessages';
import type { CommentDraftAnchor } from './useStoryCommentState';

type StoryCommentActionContext = {
  storyId: string;
  draftAnchor: CommentDraftAnchor | undefined;
  setError: (error: string) => void;
  setSelectedThreadId: (threadId: string | undefined) => void;
  upsert: (thread: StoryCommentThread) => StoryCommentThread;
  t: TFunction;
};

export function useStoryCommentActions(context: StoryCommentActionContext) {
  const createReply = useCreateReplyActions(context);
  const updates = useUpdateCommentActions(context);
  const deletions = useDeleteRestoreActions(context);
  return { ...createReply, ...updates, ...deletions };
}

function useCreateReplyActions(context: StoryCommentActionContext) {
  const { draftAnchor, setError, storyId, t, upsert } = context;
  const create = useCallback(
    async (body: string) => {
      if (!draftAnchor) {
        return;
      }
      setError('');
      try {
        return upsert(await api.createCommentThread(storyId, draftAnchor, body));
      } catch (caught) {
        setError(apiErrorMessage(caught, t, t('comments.createFailed')));
      }
    },
    [draftAnchor, setError, storyId, t, upsert],
  );
  const reply = useCallback(
    async (threadId: string, body: string) => {
      setError('');
      try {
        return upsert(await api.addCommentMessage(storyId, threadId, body));
      } catch (caught) {
        setError(apiErrorMessage(caught, t, t('comments.replyFailed')));
      }
    },
    [setError, storyId, t, upsert],
  );
  return { create, reply };
}

function useUpdateCommentActions(context: StoryCommentActionContext) {
  const { setError, storyId, t, upsert } = context;
  const setStatus = useCallback(
    async (threadId: string, status: StoryCommentThread['status']) => {
      setError('');
      try {
        return upsert(await api.updateCommentThreadStatus(storyId, threadId, status));
      } catch (caught) {
        setError(apiErrorMessage(caught, t, t('comments.updateFailed')));
      }
    },
    [setError, storyId, t, upsert],
  );
  const reanchor = useCallback(
    async (threadId: string, anchor: CommentAnchor) => {
      setError('');
      try {
        return upsert(await api.updateCommentThreadAnchor(storyId, threadId, anchor));
      } catch (caught) {
        setError(apiErrorMessage(caught, t, t('comments.moveFailed')));
      }
    },
    [setError, storyId, t, upsert],
  );
  return { setStatus, reanchor };
}

function useDeleteRestoreActions(context: StoryCommentActionContext) {
  const { setError, setSelectedThreadId, storyId, t, upsert } = context;
  const deleteThread = useCallback(
    async (threadId: string) => {
      setError('');
      try {
        const deleted = upsert(await api.deleteCommentThread(storyId, threadId));
        setSelectedThreadId(undefined);
        return deleted;
      } catch (caught) {
        setError(apiErrorMessage(caught, t, t('comments.deleteFailed')));
      }
    },
    [setError, setSelectedThreadId, storyId, t, upsert],
  );
  const restoreThread = useCallback(
    async (threadId: string) => {
      setError('');
      try {
        return upsert(await api.restoreCommentThread(storyId, threadId));
      } catch (caught) {
        setError(apiErrorMessage(caught, t, t('comments.restoreFailed')));
      }
    },
    [setError, storyId, t, upsert],
  );
  return { deleteThread, restoreThread };
}
