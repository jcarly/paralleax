import { useCallback, useState } from 'react';
import type { StoryCommentThread } from '@paralleax/shared';
import type { TFunction } from 'i18next';
import {
  loadDeletedCommentThreads,
  type CommentRequestSequenceRef,
  type IncludeDeletedRef,
} from './commentThreadLoader';

export function useStoryCommentDeletedLoading({
  storyId,
  includeDeletedRef,
  requestSequenceRef,
  setThreads,
  setError,
  t,
}: {
  storyId: string;
  includeDeletedRef: IncludeDeletedRef;
  requestSequenceRef: CommentRequestSequenceRef;
  setThreads: (threads: StoryCommentThread[]) => void;
  setError: (error: string) => void;
  t: TFunction;
}) {
  const [deletedLoadingStoryId, setDeletedLoadingStoryId] = useState<string>();
  const [deletedLoadedStoryId, setDeletedLoadedStoryId] = useState<string>();
  const loadDeleted = useCallback(
    () =>
      loadDeletedCommentThreads({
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
      }),
    [
      deletedLoadedStoryId,
      deletedLoadingStoryId,
      includeDeletedRef,
      requestSequenceRef,
      setError,
      setThreads,
      storyId,
      t,
    ],
  );
  return {
    loadDeleted,
    deletedLoading: deletedLoadingStoryId === storyId,
    deletedLoaded: deletedLoadedStoryId === storyId,
  };
}
