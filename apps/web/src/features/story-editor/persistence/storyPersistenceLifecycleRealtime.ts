import { useCallback, useEffect, type Dispatch, type SetStateAction } from 'react';
import type { Story } from '@paralleax/shared';
import { useStoryRealtime } from '../../../hooks/useStoryRealtime';
import { loadStoryEditorProjection } from './storyEditorLoader';
import {
  prioritizeStoryRealtimeInvalidation,
  type StoryRealtimeInvalidation,
} from '../../realtime/storyRealtime';
import type {
  StoryLoadProgress,
  StoryPersistenceFeedback,
  StoryPersistenceRefs,
} from './storyPersistenceLifecycle.types';
import type { StoryStateSetter } from './storyPersistenceTypes';

interface RealtimePersistenceDependencies {
  storyId: string;
  story: Story | undefined;
  setStory: StoryStateSetter;
  loadPhase: StoryLoadProgress['phase'];
  refs: StoryPersistenceRefs;
  replaceStory: (story: Story) => void;
  updateFeedback: (patch: Partial<Omit<StoryPersistenceFeedback, 'storyId'>>) => void;
  markStoryInaccessible: () => void;
  recoverFromStoryAccessError: (caught: unknown) => boolean;
  setLoadProgress: Dispatch<SetStateAction<StoryLoadProgress>>;
}

type StoryRefreshDependencies = Omit<RealtimePersistenceDependencies, 'story' | 'loadPhase'>;

export function useRealtimePersistenceController(dependencies: RealtimePersistenceDependencies) {
  const { refs, storyId, story, loadPhase } = dependencies;
  const flushPendingRealtimeRefresh = useFlushPendingRealtimeRefresh(refs);
  const refreshFromRealtime = useRealtimeRefresh(dependencies);
  useUpdateRealtimeRefreshRef(refs, refreshFromRealtime);
  const realtimeStatus = useStoryRealtime(
    storyId,
    loadPhase === 'ready' && story?.capabilities?.canEdit === true,
    refreshFromRealtime,
    story?.revision,
  );
  const localEdit = useLocalEditTracking(refs, flushPendingRealtimeRefresh);
  return { realtimeStatus, ...localEdit, flushPendingRealtimeRefresh };
}

function useFlushPendingRealtimeRefresh(refs: StoryPersistenceRefs) {
  const {
    activeSaveCountRef,
    localEditDepthRef,
    pendingRealtimeInvalidationRef,
    realtimeRefreshRef,
  } = refs;
  return useCallback(() => {
    if (activeSaveCountRef.current > 0 || localEditDepthRef.current > 0) {
      return;
    }
    const pending = pendingRealtimeInvalidationRef.current;
    if (pending === undefined) {
      return;
    }
    pendingRealtimeInvalidationRef.current = undefined;
    realtimeRefreshRef.current(pending);
  }, [activeSaveCountRef, localEditDepthRef, pendingRealtimeInvalidationRef, realtimeRefreshRef]);
}

function useUpdateRealtimeRefreshRef(
  refs: StoryPersistenceRefs,
  refreshFromRealtime: (invalidation: StoryRealtimeInvalidation) => void,
) {
  const { realtimeRefreshRef } = refs;
  useEffect(() => {
    realtimeRefreshRef.current = refreshFromRealtime;
  }, [realtimeRefreshRef, refreshFromRealtime]);
}

function useLocalEditTracking(refs: StoryPersistenceRefs, flushPendingRealtimeRefresh: () => void) {
  const { localEditDepthRef } = refs;
  const beginLocalEdit = useCallback(() => {
    localEditDepthRef.current += 1;
  }, [localEditDepthRef]);
  const endLocalEdit = useCallback(() => {
    localEditDepthRef.current = Math.max(0, localEditDepthRef.current - 1);
    setTimeout(flushPendingRealtimeRefresh, 0);
  }, [flushPendingRealtimeRefresh, localEditDepthRef]);
  return { beginLocalEdit, endLocalEdit };
}

function useRealtimeRefresh(dependencies: RealtimePersistenceDependencies) {
  const {
    storyId,
    refs,
    setStory,
    replaceStory,
    updateFeedback,
    markStoryInaccessible,
    recoverFromStoryAccessError,
    setLoadProgress,
  } = dependencies;
  const { activeSaveCountRef, localEditDepthRef, loadAttemptRef } = refs;
  return useCallback(
    (invalidation: StoryRealtimeInvalidation) => {
      if (shouldDeferRealtimeRefresh(activeSaveCountRef.current, localEditDepthRef.current)) {
        queueRealtimeRefresh(refs.pendingRealtimeInvalidationRef, invalidation);
        return;
      }
      const attempt = ++loadAttemptRef.current;
      void refreshStoryProjection(
        {
          storyId,
          refs,
          setStory,
          replaceStory,
          updateFeedback,
          markStoryInaccessible,
          recoverFromStoryAccessError,
          setLoadProgress,
        },
        invalidation,
        attempt,
      );
    },
    [
      activeSaveCountRef,
      loadAttemptRef,
      localEditDepthRef,
      markStoryInaccessible,
      recoverFromStoryAccessError,
      refs,
      replaceStory,
      setLoadProgress,
      setStory,
      storyId,
      updateFeedback,
    ],
  );
}

function shouldDeferRealtimeRefresh(activeSaveCount: number, localEditDepth: number) {
  return activeSaveCount > 0 || localEditDepth > 0;
}

function queueRealtimeRefresh(
  pendingInvalidationRef: StoryPersistenceRefs['pendingRealtimeInvalidationRef'],
  invalidation: StoryRealtimeInvalidation,
) {
  pendingInvalidationRef.current = prioritizeStoryRealtimeInvalidation(
    pendingInvalidationRef.current,
    invalidation,
  );
}

async function refreshStoryProjection(
  dependencies: StoryRefreshDependencies,
  invalidation: StoryRealtimeInvalidation,
  attempt: number,
) {
  try {
    const next = await loadStoryEditorProjection(dependencies.storyId);
    if (attempt !== dependencies.refs.loadAttemptRef.current) {
      return;
    }
    if (
      shouldDeferRealtimeRefresh(
        dependencies.refs.activeSaveCountRef.current,
        dependencies.refs.localEditDepthRef.current,
      )
    ) {
      queueRealtimeRefresh(dependencies.refs.pendingRealtimeInvalidationRef, invalidation);
      return;
    }
    applyRealtimeStoryProjection(dependencies, next);
  } catch (caught) {
    handleRealtimeRefreshFailure(dependencies, invalidation, attempt, caught);
  }
}

function applyRealtimeStoryProjection(dependencies: StoryRefreshDependencies, story: Story) {
  dependencies.replaceStory(story);
  dependencies.setLoadProgress({ storyId: dependencies.storyId, phase: 'ready' });
  dependencies.updateFeedback({ error: '' });
}

function handleRealtimeRefreshFailure(
  dependencies: StoryRefreshDependencies,
  invalidation: StoryRealtimeInvalidation,
  attempt: number,
  caught: unknown,
) {
  if (attempt !== dependencies.refs.loadAttemptRef.current) {
    return;
  }
  if (invalidation === 'deleted') {
    dependencies.setStory(undefined);
    dependencies.markStoryInaccessible();
    return;
  }
  if (dependencies.recoverFromStoryAccessError(caught)) {
    dependencies.setStory(undefined);
  }
}
