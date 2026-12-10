import { useCallback, useEffect } from 'react';
import { apiErrorMessage } from '../../../apiErrorMessages';
import { i18n } from '../../../i18n';
import { loadStoryEditorProjection } from './storyEditorLoader';
import type { StoryLoadControllerDependencies } from './storyPersistenceLifecycle.types';

export function useStoryLoadController(dependencies: StoryLoadControllerDependencies) {
  const {
    storyId,
    refs,
    setStory,
    replaceStory,
    updateFeedback,
    recoverFromStoryAccessError,
    setLoadProgress,
  } = dependencies;
  const load = useCallback(
    () =>
      loadStoryProjection({
        storyId,
        refs,
        setStory,
        replaceStory,
        updateFeedback,
        recoverFromStoryAccessError,
        setLoadProgress,
      }),
    [
      recoverFromStoryAccessError,
      refs,
      replaceStory,
      setLoadProgress,
      setStory,
      storyId,
      updateFeedback,
    ],
  );
  const retry = useCallback(() => {
    setLoadProgress({ storyId, phase: 'bootstrap' });
    return load();
  }, [load, setLoadProgress, storyId]);
  useInitialStoryLoad(load, refs.loadAttemptRef);
  return { load, retry };
}

function useInitialStoryLoad(load: () => Promise<void>, loadAttemptRef: { current: number }) {
  useEffect(() => {
    const pendingLoad = window.setTimeout(() => void load(), 0);
    return () => {
      window.clearTimeout(pendingLoad);
      loadAttemptRef.current += 1;
    };
  }, [load, loadAttemptRef]);
}

async function loadStoryProjection(dependencies: StoryLoadControllerDependencies) {
  const attempt = ++dependencies.refs.loadAttemptRef.current;
  try {
    const next = await loadStoryEditorProjection(dependencies.storyId, (projection) => {
      if (attempt === dependencies.refs.loadAttemptRef.current) {
        dependencies.setStory(projection.story);
        dependencies.setLoadProgress({ storyId: dependencies.storyId, phase: projection.phase });
      }
    });
    if (attempt !== dependencies.refs.loadAttemptRef.current) {
      return;
    }
    dependencies.replaceStory(next);
    dependencies.setLoadProgress({ storyId: dependencies.storyId, phase: 'ready' });
    dependencies.updateFeedback({ error: '', saveStatus: 'idle' });
  } catch (caught) {
    handleStoryLoadFailure(dependencies, attempt, caught);
  }
}

function handleStoryLoadFailure(
  dependencies: StoryLoadControllerDependencies,
  attempt: number,
  caught: unknown,
) {
  if (attempt !== dependencies.refs.loadAttemptRef.current) {
    return;
  }
  if (dependencies.recoverFromStoryAccessError(caught)) {
    return;
  }
  dependencies.updateFeedback({
    error: apiErrorMessage(caught, i18n.t, i18n.t('player.loadFailed')),
    saveStatus: 'error',
  });
}
