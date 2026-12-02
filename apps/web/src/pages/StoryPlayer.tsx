import { lazy } from 'react';
import { useStoryPlayerController } from '../features/story-player/useStoryPlayerController';
import { StoryPlayerView } from './StoryPlayerView';

const StoryUnavailablePage = lazy(() =>
  import('../features/story/StoryUnavailablePage').then((module) => ({
    default: module.StoryUnavailablePage,
  })),
);

export function StoryPlayer({
  authenticated = true,
  currentUserId,
}: {
  authenticated?: boolean;
  currentUserId?: string;
}) {
  const player = useStoryPlayerController({ authenticated, currentUserId });
  if (player.base.storyRouteInaccessible) {
    return (
      <StoryUnavailablePage
        authenticated={authenticated}
        returnTo={`${player.base.location.pathname}${player.base.location.search}`}
      />
    );
  }
  if (!player.base.story || player.runtime.loadedKey !== player.base.loadKey) {
    return <StoryPlayerLoadState player={player} />;
  }
  return <StoryPlayerView player={player} />;
}

type PlayerController = ReturnType<typeof useStoryPlayerController>;

function StoryPlayerLoadState({ player }: { player: PlayerController }) {
  const activeLoadError =
    player.runtime.loadError?.key === player.base.loadKey ? player.runtime.loadError.message : '';
  if (activeLoadError) {
    return (
      <main className="page">
        <p className="error" role="alert">
          {activeLoadError}
        </p>
        <button
          onClick={() => {
            player.runtime.clearError();
            player.runtime.retry();
          }}
        >
          {player.base.t('player.retry')}
        </button>
      </main>
    );
  }
  return (
    <main className="page">
      <p>{player.base.t('player.loading')}</p>
    </main>
  );
}
