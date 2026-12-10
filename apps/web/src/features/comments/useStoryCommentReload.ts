import { useCallback } from 'react';
import {
  loadCommentThreadList,
  type CommentRequestSequenceRef,
  type IncludeDeletedRef,
} from './commentThreadLoader';
import type { StoryCommentThread } from '@paralleax/shared';
import type { TFunction } from 'i18next';

export function useStoryCommentReload({
  storyId,
  includeDeletedRef,
  requestSequenceRef,
  setThreads,
  setError,
  setLoadedStoryId,
  t,
}: {
  storyId: string;
  includeDeletedRef: IncludeDeletedRef;
  requestSequenceRef: CommentRequestSequenceRef;
  setThreads: (threads: StoryCommentThread[]) => void;
  setError: (error: string) => void;
  setLoadedStoryId: (storyId: string) => void;
  t: TFunction;
}) {
  return useCallback(async () => {
    const sequence = ++requestSequenceRef.current;
    await loadCommentThreadList({
      storyId,
      sequence,
      requestSequenceRef,
      includeDeleted: includeDeletedRef.current,
      setThreads,
      setError,
      setLoadedStoryId,
      t,
    });
  }, [includeDeletedRef, requestSequenceRef, setError, setLoadedStoryId, setThreads, storyId, t]);
}
