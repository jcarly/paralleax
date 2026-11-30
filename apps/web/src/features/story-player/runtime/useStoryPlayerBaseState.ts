import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useParams, useSearchParams } from 'react-router-dom';
import type { ReaderAutosaveMode, ReaderProgressState, Story } from '@paralleax/shared';
import { useOnboarding } from '../../onboarding/onboardingContext';
import { usePendingSaveGuard } from '../../../hooks/usePendingSaveGuard';
import { useStoryRouteAccessRecovery } from '../../story/useStoryRouteAccessRecovery';
import { useReaderNavigationGuards } from '../navigation/useReaderNavigationGuards';
import {
  useReaderProgressPersistence,
  type ReaderProgressStatus,
} from '../useReaderProgressPersistence';
import { useReaderSessionState } from '../useReaderSessionState';
import {
  useSimulationMutationPersistence,
  type SimulationMutationStatus,
} from '../useSimulationMutationPersistence';

export function useStoryPlayerBaseState({
  authenticated,
  currentUserId,
}: {
  authenticated: boolean;
  currentUserId?: string;
}) {
  const route = useStoryPlayerRouteState(authenticated, currentUserId);
  const reader = useStoryPlayerSessionState();
  useStoryPlayerOnboardingEffects({
    inaccessible: route.storyRouteInaccessible,
    storyId: route.storyId,
    isSimulationMode: route.isSimulationMode,
    startInteractionId: route.startInteractionId,
    journeyLength: reader.journey.length,
  });
  const ui = useStoryPlayerUiState();
  const progress = useReaderProgressPersistence({
    authenticated,
    storyId: route.storyId,
    mode: route.progressMode,
  });
  const navigation = useReaderNavigationGuards();
  const simulationMutations = useSimulationMutationPersistence({
    storyId: route.storyId,
    fallbackError: route.t('player.storyChangesSaveFailed'),
  });
  const saveControls = useStoryPlayerSaveControls({
    authenticated,
    isSimulationMode: route.isSimulationMode,
    progressStatus: progress.status,
    simulationStatus: simulationMutations.status,
    setSavesOpen: ui.setSavesOpen,
    savesDialogTrigger: ui.savesDialogTrigger,
  });

  return {
    ...route,
    authenticated,
    currentUserId,
    ...reader,
    ...ui,
    ...progress,
    ...navigation,
    simulationMutations,
    hasActiveSimulationMutations: simulationMutations.hasActiveMutations,
    ...saveControls,
  };
}

function useStoryPlayerRouteState(authenticated: boolean, currentUserId: string | undefined) {
  const { t } = useTranslation();
  const { storyId = '' } = useParams();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const recovery = useStoryRouteAccessRecovery(storyId);
  const routeRequest = getStoryPlayerRouteRequest(authenticated, storyId, searchParams);
  const [story, setStory] = useState<Story>();
  const playbackMode = getStoryPlayerPlaybackMode(
    routeRequest.simulationRequested,
    story,
    routeRequest.requestedStartInteractionId,
  );
  return {
    t,
    storyId,
    currentUserId,
    location,
    ...recovery,
    ...routeRequest,
    story,
    setStory,
    ...playbackMode,
  };
}

function getStoryPlayerRouteRequest(
  authenticated: boolean,
  storyId: string,
  searchParams: URLSearchParams,
) {
  const simulationRequested = authenticated && searchParams.get('mode') === 'simulation';
  const requestedStartInteractionId = simulationRequested
    ? searchParams.get('startInteractionId')
    : null;
  const loadKey = `${storyId}:${simulationRequested ? 'simulation-request' : 'reader'}:${requestedStartInteractionId ?? ''}`;
  return { simulationRequested, requestedStartInteractionId, loadKey };
}

function getStoryPlayerPlaybackMode(
  simulationRequested: boolean,
  story: Story | undefined,
  requestedStartInteractionId: string | null,
) {
  const isSimulationMode = simulationRequested && story?.capabilities?.canEdit === true;
  return {
    isSimulationMode,
    progressMode: getProgressMode(isSimulationMode),
    startInteractionId: isSimulationMode ? requestedStartInteractionId : null,
  };
}

function getProgressMode(isSimulationMode: boolean): ReaderAutosaveMode {
  return isSimulationMode ? 'simulation' : 'reader';
}

function useStoryPlayerSessionState() {
  const {
    session,
    replay: replayReaderSession,
    advance: advanceReaderSession,
  } = useReaderSessionState();
  const sessionRef = useRef<ReaderProgressState>(session);
  const getCurrentReaderSession = useCallback(() => sessionRef.current, []);
  const replaySession = useCallback(
    (...args: Parameters<typeof replayReaderSession>) => {
      const nextSession = replayReaderSession(...args);
      sessionRef.current = nextSession;
      return nextSession;
    },
    [replayReaderSession],
  );
  const advanceSession = useCallback(
    (...args: Parameters<typeof advanceReaderSession>) => {
      const nextSession = advanceReaderSession(...args);
      sessionRef.current = nextSession;
      return nextSession;
    },
    [advanceReaderSession],
  );
  return {
    session,
    journey: session.journeyInteractionIds,
    currentId: session.currentInteractionId,
    visited: session.visitedInteractionIds,
    currentDateTime: session.currentDateTime,
    currentLocationId: session.currentLocationId,
    statValues: session.statValues,
    ownedItemIds: session.ownedItemIds,
    itemStatValues: session.itemStatValues ?? {},
    randomSeed: session.randomSeed ?? '',
    stepStartedAt: session.stepStartedAt ?? [],
    sessionRef,
    getCurrentReaderSession,
    replaySession,
    advanceSession,
  };
}

function useStoryPlayerUiState() {
  const [playableCharacterId, setPlayableCharacterId] = useState<string>();
  const [savesOpen, setSavesOpen] = useState(false);
  const [forceUnavailableOptions, setForceUnavailableOptions] = useState(false);
  const [editingChoiceId, setEditingChoiceId] = useState<string>();
  const [commentsOpen, setCommentsOpen] = useState(false);
  const simulationEditActiveRef = useRef(false);
  const editingChoiceInputRef = useRef<HTMLInputElement>(null);
  const savesDialogTrigger = useRef<HTMLButtonElement>(null);
  const timer = useTimerState();
  const directStartAutosavedKey = useRef('');
  return {
    playableCharacterId,
    setPlayableCharacterId,
    savesOpen,
    setSavesOpen,
    forceUnavailableOptions,
    setForceUnavailableOptions,
    editingChoiceId,
    setEditingChoiceId,
    commentsOpen,
    setCommentsOpen,
    simulationEditActiveRef,
    editingChoiceInputRef,
    savesDialogTrigger,
    ...timer,
    directStartAutosavedKey,
  };
}

function useTimerState() {
  const [timerNow, setTimerNow] = useState(() => Date.now());
  return { timerNow, setTimerNow };
}

function useStoryPlayerOnboardingEffects({
  inaccessible,
  storyId,
  isSimulationMode,
  startInteractionId,
  journeyLength,
}: {
  inaccessible: boolean;
  storyId: string;
  isSimulationMode: boolean;
  startInteractionId: string | null;
  journeyLength: number;
}) {
  const { reportStoryDeleted, reportStepComplete } = useOnboarding();
  useStoryDeletionReport(inaccessible, storyId, reportStoryDeleted);
  useStoryStepCompleteReport({
    isSimulationMode,
    startInteractionId,
    journeyLength,
    storyId,
    reportStepComplete,
  });
}

function useStoryDeletionReport(
  inaccessible: boolean,
  storyId: string,
  reportStoryDeleted: (storyId: string) => void,
) {
  useEffect(() => {
    if (inaccessible) {
      reportStoryDeleted(storyId);
    }
  }, [inaccessible, reportStoryDeleted, storyId]);
}

function useStoryStepCompleteReport({
  isSimulationMode,
  startInteractionId,
  journeyLength,
  storyId,
  reportStepComplete,
}: {
  isSimulationMode: boolean;
  startInteractionId: string | null;
  journeyLength: number;
  storyId: string;
  reportStepComplete: ReturnType<typeof useOnboarding>['reportStepComplete'];
}) {
  const hasStartInteraction = startInteractionId !== null && startInteractionId !== '';
  useEffect(() => {
    if (isSimulationMode && !hasStartInteraction && journeyLength > 1) {
      reportStepComplete(storyId, 'test-story');
    }
  }, [hasStartInteraction, isSimulationMode, journeyLength, reportStepComplete, storyId]);
}

function shouldBlockForPendingSave({
  authenticated,
  isSimulationMode,
  progressStatus,
  simulationStatus,
}: {
  authenticated: boolean;
  isSimulationMode: boolean;
  progressStatus: ReaderProgressStatus;
  simulationStatus: SimulationMutationStatus;
}) {
  const progressIsPending = progressStatus === 'saving' || progressStatus === 'error';
  const simulationIsPending = simulationStatus === 'saving' || simulationStatus === 'error';
  return authenticated && (progressIsPending || (isSimulationMode && simulationIsPending));
}

function useStoryPlayerSaveControls({
  authenticated,
  isSimulationMode,
  progressStatus,
  simulationStatus,
  setSavesOpen,
  savesDialogTrigger,
}: {
  authenticated: boolean;
  isSimulationMode: boolean;
  progressStatus: ReaderProgressStatus;
  simulationStatus: SimulationMutationStatus;
  setSavesOpen: Dispatch<SetStateAction<boolean>>;
  savesDialogTrigger: RefObject<HTMLButtonElement | null>;
}) {
  const pendingSaveGuard = usePendingSaveGuard(
    shouldBlockForPendingSave({
      authenticated,
      isSimulationMode,
      progressStatus,
      simulationStatus,
    }),
    'player',
  );
  const closeSavesDialog = useCallback(() => {
    setSavesOpen(false);
    window.requestAnimationFrame(() => savesDialogTrigger.current?.focus());
  }, [savesDialogTrigger, setSavesOpen]);
  return { pendingSaveGuard, closeSavesDialog };
}
