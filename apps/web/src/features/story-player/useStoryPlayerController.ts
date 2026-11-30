import { useStoryPlayerBaseState } from './runtime/useStoryPlayerBaseState';
import { useStoryPlayerRuntimeState } from './runtime/useStoryPlayerRuntimeState';
import { useStoryPlayerRealtimeState } from './runtime/useStoryPlayerRealtimeState';
import { useStoryPlayerPresentationState } from './runtime/useStoryPlayerPresentationState';
import { useStoryPlayerPageActions } from './useStoryPlayerPageActions';

export function useStoryPlayerController({
  authenticated,
  currentUserId,
}: {
  authenticated: boolean;
  currentUserId?: string;
}) {
  const base = useStoryPlayerBaseState({ authenticated, currentUserId });
  const runtime = useStoryPlayerRuntimeState(base, authenticated);
  const realtime = useStoryPlayerRealtimeState(base, runtime);
  const presentation = useStoryPlayerPresentationState(base, runtime);
  const actions = useStoryPlayerPageActions(base, runtime, presentation, realtime);
  return { base, runtime, realtime, presentation, actions };
}
