import type { Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { ReaderProgressStatus } from '../useReaderProgressPersistence';
import type { SimulationMutationStatus } from '../useSimulationMutationPersistence';
import type { StoryRealtimeStatus } from '../../realtime/storyRealtime';
import { SyncIndicator } from '../../story/SyncIndicator';

type SimulationMutationFeedback = {
  status: SimulationMutationStatus;
  error: string;
  canRetry: boolean;
  retry: () => void;
};

interface PlayerToolbarProps {
  storyId: string;
  storyTitle: string;
  canEditStory: boolean;
  isSimulationMode: boolean;
  storyRealtimeStatus: StoryRealtimeStatus;
  simulationMutations: SimulationMutationFeedback;
  onReloadAfterSimulationFailure: () => void | Promise<void>;
  authenticated: boolean;
  progressStatus: ReaderProgressStatus;
  savesDialogTrigger: Ref<HTMLButtonElement>;
  onOpenSaves: () => void;
  canStepBack: boolean;
  onStepBack: () => void;
  onRestart: () => void;
  canUseReaderComments: boolean;
  commentsOpen: boolean;
  openCommentCount: number;
  onToggleComments: () => void;
}

type PlayerToolbarContentProps = Omit<PlayerToolbarProps, 'savesDialogTrigger' | 'onOpenSaves'>;

export function PlayerToolbar({ savesDialogTrigger, onOpenSaves, ...props }: PlayerToolbarProps) {
  const { t } = useTranslation();
  return (
    <div className="player-top">
      <PlayerTitleAndMode props={props} />
      <PlayerSimulationError props={props} />
      <PlayerProgressStatus props={props} />
      {props.authenticated && (
        <button
          ref={savesDialogTrigger}
          className="player-toolbar-button"
          type="button"
          onClick={onOpenSaves}
        >
          {t('player.saves.open')}
        </button>
      )}
      <PlayerNavigationActions props={props} />
    </div>
  );
}

function PlayerTitleAndMode({ props }: { props: PlayerToolbarContentProps }) {
  const { t } = useTranslation();
  return (
    <>
      <div className="player-context">
        <span className="player-mark" aria-hidden="true">
          P
        </span>
        <span>
          <b>{props.storyTitle}</b>
        </span>
      </div>
      {props.isSimulationMode && <span className="mode-pill">{t('player.simulation')}</span>}
      {props.isSimulationMode && (
        <SyncIndicator
          saveStatus={props.simulationMutations.status}
          realtimeStatus={props.storyRealtimeStatus}
        />
      )}
    </>
  );
}

function PlayerSimulationError({ props }: { props: PlayerToolbarContentProps }) {
  const { t } = useTranslation();
  if (!props.isSimulationMode || props.simulationMutations.status !== 'error') {
    return null;
  }
  return (
    <div className="simulation-save-feedback error" role="alert" aria-live="polite">
      <span>{t('player.storyChangesSaveFailed')}</span>
      <small>{props.simulationMutations.error}</small>
      {props.simulationMutations.canRetry && (
        <button type="button" onClick={props.simulationMutations.retry}>
          {t('player.retryStoryChanges')}
        </button>
      )}
      <button type="button" onClick={() => void props.onReloadAfterSimulationFailure()}>
        {t('player.reloadStoryAfterSaveFailure')}
      </button>
    </div>
  );
}

function PlayerProgressStatus({ props }: { props: PlayerToolbarContentProps }) {
  const { t } = useTranslation();
  if (props.authenticated) {
    const labels = {
      saving: t('player.savingProgress'),
      saved: t('player.progressSaved'),
      error: t('player.progressSaveFailed'),
      idle: '',
    };
    return (
      <span className={`save-status ${props.progressStatus}`} role="status" aria-live="polite">
        {labels[props.progressStatus]}
      </span>
    );
  }
  return !props.isSimulationMode ? (
    <span className="save-status">{t('player.signInToSave')}</span>
  ) : null;
}

function PlayerNavigationActions({ props }: { props: PlayerToolbarContentProps }) {
  const { t } = useTranslation();
  return (
    <>
      {props.isSimulationMode && (
        <button
          className="player-toolbar-button"
          disabled={!props.canStepBack}
          onClick={props.onStepBack}
        >
          <span aria-hidden="true">←</span> {t('player.back')}
        </button>
      )}
      <button className="player-toolbar-button" onClick={props.onRestart}>
        <span aria-hidden="true">↻</span> {t('player.restart')}
      </button>
      {props.canUseReaderComments && <PlayerCommentsAction props={props} />}
      {props.canEditStory && (
        <Link className="player-exit" to={`/stories/${props.storyId}/edit`}>
          {t(props.isSimulationMode ? 'player.exitSimulation' : 'player.backToEditor')}
        </Link>
      )}
    </>
  );
}

function PlayerCommentsAction({ props }: { props: PlayerToolbarContentProps }) {
  const { t } = useTranslation();
  return (
    <button
      className={`player-toolbar-button comments-toolbar-button ${props.commentsOpen ? 'active' : ''}`}
      type="button"
      onClick={props.onToggleComments}
    >
      {t('comments.title')}
      {props.openCommentCount > 0 && <small>{props.openCommentCount}</small>}
    </button>
  );
}
