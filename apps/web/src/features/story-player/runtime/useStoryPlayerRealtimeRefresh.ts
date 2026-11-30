import { useCallback, useEffect, useRef } from 'react';
import type { ReaderProgressState, Story } from '@paralleax/shared';
import { api } from '../../../api';
import {
  prioritizeStoryRealtimeInvalidation,
  type StoryRealtimeInvalidation,
} from '../../realtime/storyRealtime';
import type { SimulationMutationStatus } from '../useSimulationMutationPersistence';
import { loadStoryRuntimeContext } from '../storyRuntimeLoader';
import { loadLatestRuntimeSliceForSession } from './loadLatestRuntimeSliceForSession';

type RefreshCallback = (invalidation: StoryRealtimeInvalidation) => void;
type MutableRef<Value> = { current: Value };

type RealtimeRefreshOptions = {
  storyId: string;
  getCurrentSession: () => ReaderProgressState;
  getNavigationVersion: () => number;
  hasActiveMutations: () => boolean;
  mutationStatus: SimulationMutationStatus;
  applyReloadedStory: (story: Story) => void;
  onRefreshFailure: (caught: unknown, invalidation: StoryRealtimeInvalidation) => void;
};

type RealtimeRefreshState = {
  realtimeLoadAttemptRef: MutableRef<number>;
  simulationEditDepthRef: MutableRef<number>;
  pendingRealtimeInvalidationRef: MutableRef<StoryRealtimeInvalidation | undefined>;
  realtimeRefreshRef: MutableRef<RefreshCallback>;
  updateRealtimeRefresh: (refresh: RefreshCallback) => void;
  editControls: {
    beginSimulationEdit: () => void;
    endSimulationEdit: () => void;
  };
};

type RealtimeRefreshRequest = Pick<
  RealtimeRefreshOptions,
  | 'storyId'
  | 'getCurrentSession'
  | 'getNavigationVersion'
  | 'hasActiveMutations'
  | 'applyReloadedStory'
  | 'onRefreshFailure'
> &
  Pick<
    RealtimeRefreshState,
    | 'realtimeLoadAttemptRef'
    | 'simulationEditDepthRef'
    | 'pendingRealtimeInvalidationRef'
    | 'realtimeRefreshRef'
  >;

export function useStoryPlayerRealtimeRefresh(options: RealtimeRefreshOptions) {
  const state = useRealtimeRefreshState(options);
  const refreshFromRealtime = useRealtimeRefreshCallback({ ...options, ...state });
  const { editControls, updateRealtimeRefresh } = state;

  useEffect(() => {
    updateRealtimeRefresh(refreshFromRealtime);
  }, [refreshFromRealtime, updateRealtimeRefresh]);

  return { refreshFromRealtime, ...editControls };
}

function useRealtimeRefreshState({ hasActiveMutations, mutationStatus }: RealtimeRefreshOptions) {
  const realtimeLoadAttemptRef = useRef(0);
  const simulationEditDepthRef = useRef(0);
  const pendingRealtimeInvalidationRef = useRef<StoryRealtimeInvalidation | undefined>(undefined);
  const realtimeRefreshRef = useRef<RefreshCallback>(() => {});
  const updateRealtimeRefresh = useCallback((refresh: RefreshCallback) => {
    realtimeRefreshRef.current = refresh;
  }, []);
  const flushPendingRealtimeRefresh = useCallback(() => {
    if (shouldHoldRealtimeRefresh(hasActiveMutations, simulationEditDepthRef.current)) {
      return;
    }
    const pending = pendingRealtimeInvalidationRef.current;
    if (!pending) {
      return;
    }
    pendingRealtimeInvalidationRef.current = undefined;
    realtimeRefreshRef.current(pending);
  }, [hasActiveMutations]);
  const editControls = useSimulationEditControls(
    simulationEditDepthRef,
    flushPendingRealtimeRefresh,
  );

  useEffect(() => {
    if (mutationStatus !== 'saving') {
      flushPendingRealtimeRefresh();
    }
  }, [flushPendingRealtimeRefresh, mutationStatus]);

  return {
    realtimeLoadAttemptRef,
    simulationEditDepthRef,
    pendingRealtimeInvalidationRef,
    realtimeRefreshRef,
    updateRealtimeRefresh,
    editControls,
  };
}

function useSimulationEditControls(
  simulationEditDepthRef: MutableRef<number>,
  flushPendingRealtimeRefresh: () => void,
) {
  const beginSimulationEdit = useCallback(() => {
    simulationEditDepthRef.current += 1;
  }, [simulationEditDepthRef]);
  const endSimulationEdit = useCallback(() => {
    simulationEditDepthRef.current = Math.max(0, simulationEditDepthRef.current - 1);
    setTimeout(flushPendingRealtimeRefresh, 0);
  }, [flushPendingRealtimeRefresh, simulationEditDepthRef]);
  return { beginSimulationEdit, endSimulationEdit };
}

function useRealtimeRefreshCallback(options: RealtimeRefreshOptions & RealtimeRefreshState) {
  const {
    applyReloadedStory,
    getCurrentSession,
    getNavigationVersion,
    hasActiveMutations,
    onRefreshFailure,
    pendingRealtimeInvalidationRef,
    realtimeLoadAttemptRef,
    realtimeRefreshRef,
    simulationEditDepthRef,
    storyId,
  } = options;

  return useCallback(
    (invalidation: StoryRealtimeInvalidation) => {
      requestRealtimeRefresh(
        {
          applyReloadedStory,
          getCurrentSession,
          getNavigationVersion,
          hasActiveMutations,
          onRefreshFailure,
          pendingRealtimeInvalidationRef,
          realtimeLoadAttemptRef,
          realtimeRefreshRef,
          simulationEditDepthRef,
          storyId,
        },
        invalidation,
      );
    },
    [
      applyReloadedStory,
      getCurrentSession,
      getNavigationVersion,
      hasActiveMutations,
      onRefreshFailure,
      pendingRealtimeInvalidationRef,
      realtimeLoadAttemptRef,
      realtimeRefreshRef,
      simulationEditDepthRef,
      storyId,
    ],
  );
}

function requestRealtimeRefresh(
  options: RealtimeRefreshRequest,
  invalidation: StoryRealtimeInvalidation,
) {
  const { hasActiveMutations, pendingRealtimeInvalidationRef, simulationEditDepthRef } = options;
  if (shouldHoldRealtimeRefresh(hasActiveMutations, simulationEditDepthRef.current)) {
    deferRealtimeRefresh(pendingRealtimeInvalidationRef, invalidation);
    return;
  }
  const attempt = ++options.realtimeLoadAttemptRef.current;
  const navigationVersion = options.getNavigationVersion();
  void loadRealtimeStory(options.storyId, options.getCurrentSession)
    .then((nextStory) => {
      applyRealtimeStoryIfCurrent({
        ...options,
        attempt,
        navigationVersion,
        invalidation,
        nextStory,
      });
    })
    .catch((caught: unknown) => {
      if (attempt === options.realtimeLoadAttemptRef.current) {
        options.onRefreshFailure(caught, invalidation);
      }
    });
}

async function loadRealtimeStory(storyId: string, getCurrentSession: () => ReaderProgressState) {
  const bootstrap = await api.getStoryRuntimeBootstrap(storyId);
  const runtimeStory = await loadStoryRuntimeContext(storyId, bootstrap);
  return loadLatestRuntimeSliceForSession(runtimeStory, getCurrentSession);
}

function applyRealtimeStoryIfCurrent({
  attempt,
  navigationVersion,
  invalidation,
  nextStory,
  ...options
}: RealtimeRefreshRequest & {
  attempt: number;
  navigationVersion: number;
  invalidation: StoryRealtimeInvalidation;
  nextStory: Story;
}) {
  if (attempt !== options.realtimeLoadAttemptRef.current) {
    return;
  }
  if (navigationVersion !== options.getNavigationVersion()) {
    options.realtimeRefreshRef.current(invalidation);
    return;
  }
  if (
    shouldHoldRealtimeRefresh(options.hasActiveMutations, options.simulationEditDepthRef.current)
  ) {
    deferRealtimeRefresh(options.pendingRealtimeInvalidationRef, invalidation);
    return;
  }
  options.applyReloadedStory(nextStory);
}

function shouldHoldRealtimeRefresh(hasActiveMutations: () => boolean, editDepth: number) {
  return hasActiveMutations() || editDepth > 0;
}

function deferRealtimeRefresh(
  pendingInvalidationRef: MutableRef<StoryRealtimeInvalidation | undefined>,
  invalidation: StoryRealtimeInvalidation,
) {
  pendingInvalidationRef.current = prioritizeStoryRealtimeInvalidation(
    pendingInvalidationRef.current,
    invalidation,
  );
}
