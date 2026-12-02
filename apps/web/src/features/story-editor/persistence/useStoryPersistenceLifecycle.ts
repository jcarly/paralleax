import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { mergeServerStory, type InteractionContentPatch, type Story } from '@paralleax/shared';
import { apiErrorMessage } from '../../../apiErrorMessages';
import { i18n } from '../../../i18n';
import { useStoryRouteAccessRecovery } from '../../story/useStoryRouteAccessRecovery';
import type { StoryRealtimeInvalidation } from '../../realtime/storyRealtime';
import { useRealtimePersistenceController } from './storyPersistenceLifecycleRealtime';
import {
  type StoryLoadProgress,
  type StoryPersistenceFeedback,
  type StoryPersistenceRefs,
} from './storyPersistenceLifecycle.types';
import { useStoryLoadController } from './storyPersistenceLifecycleLoading';
import type { MergeIncomingStory, StoryStateSetter, TrackStorySave } from './storyPersistenceTypes';

interface StoryPersistenceLifecycleDependencies {
  storyId: string;
  story: Story | undefined;
  setStory: StoryStateSetter;
}

interface StoryPersistenceTombstones {
  deletedTriggerIdsRef: { current: Set<string> };
  deletedTriggerInputKeysRef: { current: Set<string> };
  clear: () => void;
  mergeIncomingStory: MergeIncomingStory;
}

export function useStoryPersistenceLifecycle({
  storyId,
  story,
  setStory,
}: StoryPersistenceLifecycleDependencies) {
  const access = useStoryRouteAccessRecovery(storyId);
  const refs = useStoryPersistenceRefs(storyId);
  const tombstones = useStoryPersistenceTombstones();
  const feedback = useStoryPersistenceFeedback(storyId, refs);
  const progress = useStoryLoadProgress(storyId);
  const replaceStory = useStoryReplacement(setStory, tombstones.clear);
  const controllers = useStoryPersistenceControllers({
    storyId,
    story,
    setStory,
    refs,
    loadPhase: progress.loadPhase,
    replaceStory,
    markStoryInaccessible: access.markStoryInaccessible,
    recoverFromStoryAccessError: access.recoverFromStoryAccessError,
    updateFeedback: feedback.updateFeedback,
    setLoadProgress: progress.setLoadProgress,
  });
  return {
    storyRouteInaccessible: access.storyRouteInaccessible,
    error: feedback.error,
    loadPhase: progress.loadPhase,
    saveStatus: feedback.saveStatus,
    realtimeStatus: controllers.realtime.realtimeStatus,
    beginLocalEdit: controllers.realtime.beginLocalEdit,
    endLocalEdit: controllers.realtime.endLocalEdit,
    retry: controllers.loading.retry,
    reportSaveError: feedback.reportSaveError,
    trackSave: controllers.saveTracking.trackSave,
    mergeIncomingStory: tombstones.mergeIncomingStory,
    replaceStory,
    deletedTriggerIdsRef: tombstones.deletedTriggerIdsRef,
    deletedTriggerInputKeysRef: tombstones.deletedTriggerInputKeysRef,
  };
}

function useStoryPersistenceControllers(dependencies: {
  storyId: string;
  story: Story | undefined;
  setStory: StoryStateSetter;
  refs: StoryPersistenceRefs;
  loadPhase: StoryLoadProgress['phase'];
  replaceStory: (story: Story) => void;
  markStoryInaccessible: () => void;
  recoverFromStoryAccessError: (caught: unknown) => boolean;
  updateFeedback: (patch: Partial<Omit<StoryPersistenceFeedback, 'storyId'>>) => void;
  setLoadProgress: Dispatch<SetStateAction<StoryLoadProgress>>;
}) {
  const realtime = useRealtimePersistenceController(dependencies);
  const saveTracking = useStorySaveTracking(
    dependencies.refs,
    dependencies.updateFeedback,
    realtime.flushPendingRealtimeRefresh,
  );
  const loading = useStoryLoadController(dependencies);
  return { realtime, saveTracking, loading };
}

function useStoryPersistenceFeedback(storyId: string, refs: StoryPersistenceRefs) {
  const { saveBatchErrorRef } = refs;
  const [feedback, setFeedback] = useState<StoryPersistenceFeedback>({
    storyId,
    error: '',
    saveStatus: 'idle',
  });
  const error = feedback.storyId === storyId ? feedback.error : '';
  const saveStatus = feedback.storyId === storyId ? feedback.saveStatus : 'idle';
  const updateFeedback = useCallback(
    (patch: Partial<Omit<StoryPersistenceFeedback, 'storyId'>>) => {
      setFeedback((current) => ({
        ...(current.storyId === storyId
          ? current
          : { storyId, error: '', saveStatus: 'idle' as const }),
        ...patch,
        storyId,
      }));
    },
    [storyId],
  );
  const reportSaveError = useCallback(
    (caught: unknown) => {
      const message = apiErrorMessage(caught, i18n.t, i18n.t('editor.saveFailed'));
      saveBatchErrorRef.current = message;
      updateFeedback({ error: message, saveStatus: 'error' });
    },
    [saveBatchErrorRef, updateFeedback],
  );
  return { error, saveStatus, updateFeedback, reportSaveError };
}

function useStoryLoadProgress(storyId: string) {
  const [loadProgress, setLoadProgress] = useState<StoryLoadProgress>({
    storyId,
    phase: 'bootstrap',
  });
  const loadPhase = loadProgress.storyId === storyId ? loadProgress.phase : 'bootstrap';
  return { loadPhase, setLoadProgress };
}

function useStoryPersistenceRefs(storyId: string): StoryPersistenceRefs {
  const saveBatchErrorRef = useRef('');
  const loadAttemptRef = useRef(0);
  const activeSaveCountRef = useRef(0);
  const localEditDepthRef = useRef(0);
  const lifecycleVersionRef = useRef(0);
  const pendingRealtimeInvalidationRef = useRef<StoryRealtimeInvalidation | undefined>(undefined);
  const realtimeRefreshRef = useRef<(invalidation: StoryRealtimeInvalidation) => void>(() => {});
  const refs = useMemo(
    () => ({
      saveBatchErrorRef,
      loadAttemptRef,
      activeSaveCountRef,
      localEditDepthRef,
      lifecycleVersionRef,
      pendingRealtimeInvalidationRef,
      realtimeRefreshRef,
    }),
    [
      activeSaveCountRef,
      lifecycleVersionRef,
      loadAttemptRef,
      localEditDepthRef,
      pendingRealtimeInvalidationRef,
      realtimeRefreshRef,
      saveBatchErrorRef,
    ],
  );
  useResetStoryLifecycleRefs(refs, storyId);
  return refs;
}

function useResetStoryLifecycleRefs(refs: StoryPersistenceRefs, storyId: string) {
  const {
    lifecycleVersionRef,
    activeSaveCountRef,
    saveBatchErrorRef,
    localEditDepthRef,
    pendingRealtimeInvalidationRef,
  } = refs;
  useEffect(() => {
    lifecycleVersionRef.current += 1;
    activeSaveCountRef.current = 0;
    saveBatchErrorRef.current = '';
    localEditDepthRef.current = 0;
    pendingRealtimeInvalidationRef.current = undefined;
    return () => {
      lifecycleVersionRef.current += 1;
    };
  }, [
    activeSaveCountRef,
    lifecycleVersionRef,
    localEditDepthRef,
    pendingRealtimeInvalidationRef,
    saveBatchErrorRef,
    storyId,
  ]);
}

function useStoryPersistenceTombstones(): StoryPersistenceTombstones {
  const deletedTriggerIdsRef = useRef(new Set<string>());
  const deletedTriggerInputKeysRef = useRef(new Set<string>());
  const clear = useCallback(() => {
    deletedTriggerIdsRef.current.clear();
    deletedTriggerInputKeysRef.current.clear();
  }, []);
  const mergeIncomingStory: MergeIncomingStory = useCallback(
    (
      current: Story,
      incoming: Story,
      edited?: { interactionId: string; patch: InteractionContentPatch },
      options: { preserveCurrentTriggers?: boolean } = {},
    ) =>
      mergeServerStory(current, incoming, edited, {
        ...options,
        deletedTriggerIds: deletedTriggerIdsRef.current,
        deletedTriggerInputKeys: deletedTriggerInputKeysRef.current,
      }),
    [],
  );
  return { deletedTriggerIdsRef, deletedTriggerInputKeysRef, clear, mergeIncomingStory };
}

function useStoryReplacement(setStory: StoryStateSetter, clearTombstones: () => void) {
  return useCallback(
    (next: Story) => {
      setStory((current) => {
        if (
          current?.id === next.id &&
          current.revision !== undefined &&
          next.revision !== undefined &&
          next.revision < current.revision
        ) {
          return current;
        }
        clearTombstones();
        return next;
      });
    },
    [clearTombstones, setStory],
  );
}

function useStorySaveTracking(
  refs: StoryPersistenceRefs,
  updateFeedback: (patch: Partial<Omit<StoryPersistenceFeedback, 'storyId'>>) => void,
  flushPendingRealtimeRefresh: () => void,
) {
  const { lifecycleVersionRef, activeSaveCountRef, saveBatchErrorRef } = refs;
  const trackSave: TrackStorySave = useCallback(
    async <T>(operation: () => Promise<T>): Promise<T | undefined> => {
      const version = lifecycleVersionRef.current;
      if (activeSaveCountRef.current === 0) {
        saveBatchErrorRef.current = '';
        updateFeedback({ error: '' });
      }
      activeSaveCountRef.current += 1;
      updateFeedback({ saveStatus: 'saving' });
      try {
        const result = await operation();
        return version === lifecycleVersionRef.current ? result : undefined;
      } catch (caught) {
        if (version !== lifecycleVersionRef.current) {
          return undefined;
        }
        const message = apiErrorMessage(caught, i18n.t, i18n.t('editor.saveFailed'));
        saveBatchErrorRef.current = message;
        updateFeedback({ error: message, saveStatus: 'error' });
        return undefined;
      } finally {
        if (version === lifecycleVersionRef.current) {
          finishTrackedSave(
            activeSaveCountRef,
            saveBatchErrorRef,
            updateFeedback,
            flushPendingRealtimeRefresh,
          );
        }
      }
    },
    [
      activeSaveCountRef,
      flushPendingRealtimeRefresh,
      lifecycleVersionRef,
      saveBatchErrorRef,
      updateFeedback,
    ],
  );
  return { trackSave };
}

function finishTrackedSave(
  activeSaveCountRef: StoryPersistenceRefs['activeSaveCountRef'],
  saveBatchErrorRef: StoryPersistenceRefs['saveBatchErrorRef'],
  updateFeedback: (patch: Partial<Omit<StoryPersistenceFeedback, 'storyId'>>) => void,
  flushPendingRealtimeRefresh: () => void,
) {
  activeSaveCountRef.current = Math.max(0, activeSaveCountRef.current - 1);
  if (activeSaveCountRef.current === 0) {
    updateFeedback({ saveStatus: saveBatchErrorRef.current ? 'error' : 'saved' });
  } else if (!saveBatchErrorRef.current) {
    updateFeedback({ saveStatus: 'saving' });
  }
  flushPendingRealtimeRefresh();
}
