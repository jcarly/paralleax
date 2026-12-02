import { useTranslation } from 'react-i18next';
import { useStoryCommentActions } from './useStoryCommentActions';
import { useStoryCommentLoading } from './useStoryCommentLoading';
import { useStoryCommentState } from './useStoryCommentState';

export type { CommentRealtimeStatus } from './useStoryCommentLoading';

export function useStoryComments(storyId: string, enabled: boolean) {
  const { t } = useTranslation();
  const state = useStoryCommentState();
  const loading = useStoryCommentLoading(storyId, enabled, state.setThreads, state.setError);
  const actions = useStoryCommentActions({
    storyId,
    draftAnchor: state.draftAnchor,
    setError: state.setError,
    setSelectedThreadId: state.setSelectedThreadId,
    upsert: state.upsert,
    t,
  });
  return {
    threads: state.threads,
    loading: loading.loading,
    error: state.error,
    selectedThread: state.selectedThread,
    selectedThreadId: state.selectedThreadId,
    selectThread: state.selectThread,
    draftAnchor: state.draftAnchor,
    startThread: state.startThread,
    cancelDraft: state.cancelDraft,
    ...actions,
    loadDeleted: loading.loadDeleted,
    deletedLoading: loading.deletedLoading,
    deletedLoaded: loading.deletedLoaded,
    reload: loading.reload,
    realtimeStatus: loading.realtimeStatus,
  };
}
