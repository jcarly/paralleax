import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { useTranslation } from 'react-i18next';
import type { StoryCommentThread } from '@paralleax/shared';
import { loadCommentThreadList } from './commentThreadLoader';
import { useStoryCommentDeletedLoading } from './useStoryCommentDeletedLoading';
import { useStoryCommentReload } from './useStoryCommentReload';

export type CommentRealtimeStatus = 'live' | 'reconnecting' | 'unavailable';

export function useStoryCommentLoading(
  storyId: string,
  enabled: boolean,
  setThreads: (threads: StoryCommentThread[]) => void,
  setError: (error: string) => void,
) {
  const { t } = useTranslation();
  const [loadedStoryId, setLoadedStoryId] = useState<string>();
  const [liveStoryId, setLiveStoryId] = useState<string>();
  const includeDeletedRef = useRef(false);
  const requestSequenceRef = useRef(0);
  const reload = useStoryCommentReload({
    storyId,
    includeDeletedRef,
    requestSequenceRef,
    setThreads,
    setError,
    setLoadedStoryId,
    t,
  });
  useInitialStoryCommentLoad({
    enabled,
    storyId,
    includeDeletedRef,
    requestSequenceRef,
    setThreads,
    setError,
    setLoadedStoryId,
    t,
  });
  useStoryCommentEvents({ enabled, storyId, reload, setLiveStoryId });
  const deleted = useStoryCommentDeletedLoading({
    storyId,
    includeDeletedRef,
    requestSequenceRef,
    setThreads,
    setError,
    t,
  });
  return {
    loading: enabled && loadedStoryId !== storyId,
    realtimeStatus: getCommentRealtimeStatus(liveStoryId, storyId),
    reload,
    ...deleted,
  };
}

function useInitialStoryCommentLoad({
  enabled,
  storyId,
  includeDeletedRef,
  requestSequenceRef,
  setThreads,
  setError,
  setLoadedStoryId,
  t,
}: {
  enabled: boolean;
  storyId: string;
  includeDeletedRef: { current: boolean };
  requestSequenceRef: { current: number };
  setThreads: (threads: StoryCommentThread[]) => void;
  setError: (error: string) => void;
  setLoadedStoryId: (storyId: string) => void;
  t: ReturnType<typeof useTranslation>['t'];
}) {
  useEffect(() => {
    if (!enabled) {
      return;
    }
    includeDeletedRef.current = false;
    const sequence = ++requestSequenceRef.current;
    void loadCommentThreadList({
      storyId,
      sequence,
      requestSequenceRef,
      includeDeleted: undefined,
      setThreads,
      setError,
      setLoadedStoryId,
      t,
    });
  }, [
    enabled,
    includeDeletedRef,
    requestSequenceRef,
    setError,
    setLoadedStoryId,
    setThreads,
    storyId,
    t,
  ]);
}

function useStoryCommentEvents({
  enabled,
  storyId,
  reload,
  setLiveStoryId,
}: {
  enabled: boolean;
  storyId: string;
  reload: () => Promise<void>;
  setLiveStoryId: Dispatch<SetStateAction<string | undefined>>;
}) {
  useEffect(() => {
    if (!enabled || typeof EventSource === 'undefined') {
      return;
    }
    const source = createCommentEventSource({ storyId, reload, setLiveStoryId });
    return () => {
      source.close();
    };
  }, [enabled, reload, storyId, setLiveStoryId]);
}

function createCommentEventSource({
  storyId,
  reload,
  setLiveStoryId,
}: {
  storyId: string;
  reload: () => Promise<void>;
  setLiveStoryId: Dispatch<SetStateAction<string | undefined>>;
}) {
  const source = new EventSource(
    `/api/stories/${encodeURIComponent(storyId)}/comment-threads/events`,
  );
  const refresh = () => {
    void reload();
  };
  source.addEventListener('ready', refresh);
  source.addEventListener('comments-changed', refresh);
  source.onopen = () => {
    setLiveStoryId(storyId);
  };
  source.onerror = () => {
    setLiveStoryId((connectedStoryId) =>
      connectedStoryId === storyId ? undefined : connectedStoryId,
    );
  };
  return source;
}

function getCommentRealtimeStatus(
  liveStoryId: string | undefined,
  storyId: string,
): CommentRealtimeStatus {
  if (typeof EventSource === 'undefined') {
    return 'unavailable';
  }
  return liveStoryId === storyId ? 'live' : 'reconnecting';
}
