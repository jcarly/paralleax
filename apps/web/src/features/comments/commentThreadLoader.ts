import type { StoryCommentThread } from '@paralleax/shared';
import type { TFunction } from 'i18next';
import { api } from '../../api';
import { apiErrorMessage } from '../../apiErrorMessages';

export type CommentRequestSequenceRef = { current: number };
export type IncludeDeletedRef = { current: boolean };

export type CommentLoadState = {
  storyId: string;
  sequence: number;
  requestSequenceRef: CommentRequestSequenceRef;
  includeDeleted: boolean | undefined;
  setThreads: (threads: StoryCommentThread[]) => void;
  setError: (error: string) => void;
  setLoadedStoryId: (storyId: string) => void;
  t: TFunction;
};

export async function loadCommentThreadList({
  storyId,
  sequence,
  requestSequenceRef,
  includeDeleted,
  setThreads,
  setError,
  setLoadedStoryId,
  t,
}: CommentLoadState) {
  try {
    const items =
      includeDeleted === undefined
        ? await api.listCommentThreads(storyId)
        : await api.listCommentThreads(storyId, includeDeleted);
    if (sequence !== requestSequenceRef.current) {
      return;
    }
    setThreads(items);
    setError('');
  } catch (caught) {
    if (sequence === requestSequenceRef.current) {
      setError(apiErrorMessage(caught, t, t('comments.loadFailed')));
    }
  } finally {
    if (sequence === requestSequenceRef.current) {
      setLoadedStoryId(storyId);
    }
  }
}

export async function loadDeletedCommentThreads({
  storyId,
  deletedLoadingStoryId,
  deletedLoadedStoryId,
  setDeletedLoadingStoryId,
  setDeletedLoadedStoryId,
  includeDeletedRef,
  requestSequenceRef,
  setThreads,
  setError,
  t,
}: {
  storyId: string;
  deletedLoadingStoryId: string | undefined;
  deletedLoadedStoryId: string | undefined;
  setDeletedLoadingStoryId: (storyId: string | undefined) => void;
  setDeletedLoadedStoryId: (storyId: string) => void;
  includeDeletedRef: IncludeDeletedRef;
  requestSequenceRef: CommentRequestSequenceRef;
  setThreads: (threads: StoryCommentThread[]) => void;
  setError: (error: string) => void;
  t: TFunction;
}) {
  if (deletedLoadedStoryId === storyId || deletedLoadingStoryId === storyId) {
    return;
  }
  includeDeletedRef.current = true;
  setDeletedLoadingStoryId(storyId);
  const sequence = ++requestSequenceRef.current;
  try {
    const items = await api.listCommentThreads(storyId, true);
    if (sequence !== requestSequenceRef.current) {
      return;
    }
    setThreads(items);
    setDeletedLoadedStoryId(storyId);
    setError('');
  } catch (caught) {
    if (sequence === requestSequenceRef.current) {
      includeDeletedRef.current = false;
      setError(apiErrorMessage(caught, t, t('comments.loadFailed')));
    }
  } finally {
    if (sequence === requestSequenceRef.current) {
      setDeletedLoadingStoryId(undefined);
    }
  }
}
