import { useState } from 'react';
import type { Story } from '@paralleax/shared';
import { emptyHistory, type StoryHistoryDependencies } from './storyHistoryTypes';
import { useStoryHistoryActions } from './useStoryHistoryActions';
import { useStoryHistoryData } from './useStoryHistoryData';

export function useStoryHistory({
  storyId,
  story,
  replaceStory,
  applyGraphPositions,
  trackSave,
}: StoryHistoryDependencies) {
  const [busy, setBusy] = useState(false);
  const data = useStoryHistoryData({ storyId, story });
  const actions = useStoryHistoryActions({
    storyId,
    applyGraphPositions,
    replaceStory,
    trackSave,
    operations: data.operations,
    setHistory: data.setHistory,
    setBusy,
    busy,
  });

  return {
    history: isEditableStory(story, storyId) ? data.history : emptyHistory,
    historyBusy: busy,
    markLocalChange: data.markLocalChange,
    refreshHistory: data.refreshHistory,
    ...actions,
  };
}

function isEditableStory(story: Story | undefined, storyId: string) {
  return story?.capabilities?.canEdit === true && story.id === storyId;
}
