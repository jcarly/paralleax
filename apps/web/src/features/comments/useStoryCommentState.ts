import { useCallback, useMemo, useState } from 'react';
import type { CommentAnchor, StoryCommentThread } from '@paralleax/shared';

export type CommentDraftAnchor = CommentAnchor;

export function useStoryCommentState() {
  const [threads, setThreads] = useState<StoryCommentThread[]>([]);
  const [error, setError] = useState('');
  const [selectedThreadId, setSelectedThreadId] = useState<string>();
  const [draftAnchor, setDraftAnchor] = useState<CommentDraftAnchor>();
  const selectedThread = useMemo(
    () => threads.find(({ id }) => id === selectedThreadId),
    [selectedThreadId, threads],
  );
  const selectThread = useCallback((threadId: string | undefined) => {
    setSelectedThreadId(threadId);
    if (threadId !== undefined && threadId !== '') {
      setDraftAnchor(undefined);
    }
  }, []);
  const startThread = useCallback((anchor: CommentDraftAnchor) => {
    setDraftAnchor(anchor);
    setSelectedThreadId(undefined);
  }, []);
  const cancelDraft = useCallback(() => {
    setDraftAnchor(undefined);
  }, []);
  const upsert = useCallback((thread: StoryCommentThread) => {
    setThreads((items) => {
      const existing = items.some(({ id }) => id === thread.id);
      return existing
        ? items.map((item) => (item.id === thread.id ? thread : item))
        : [thread, ...items];
    });
    setSelectedThreadId(thread.id);
    setDraftAnchor(undefined);
    return thread;
  }, []);
  return {
    threads,
    setThreads,
    error,
    setError,
    selectedThread,
    selectedThreadId,
    setSelectedThreadId,
    selectThread,
    draftAnchor,
    startThread,
    cancelDraft,
    upsert,
  };
}
