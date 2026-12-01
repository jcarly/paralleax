import { useCallback, type FocusEvent } from 'react';
import {
  isSimulationAuthoringTarget,
  shouldKeepSimulationEditingOnBlur,
} from './simulation/simulationAuthoringFocus';
import type { useStoryPlayerBaseState } from './runtime/useStoryPlayerBaseState';
import type { useStoryPlayerRealtimeState } from './runtime/useStoryPlayerRealtimeState';
import type { useStoryPlayerPageActions } from './useStoryPlayerPageActions';

type PlayerBaseState = ReturnType<typeof useStoryPlayerBaseState>;
type PlayerRealtimeState = ReturnType<typeof useStoryPlayerRealtimeState>;
type PlayerActions = ReturnType<typeof useStoryPlayerPageActions>;

export function useStoryPlayerSimulationFocus(
  base: PlayerBaseState,
  realtime: PlayerRealtimeState,
  actions: PlayerActions,
) {
  const { isSimulationMode, simulationEditActiveRef } = base;
  const { beginSimulationEdit, endSimulationEdit } = realtime;
  const isBodyEditing = actions.bodyEditor.editing;
  const handleFocusCapture = useCallback(
    (event: FocusEvent<HTMLElement>) => {
      beginSimulationEditing(event, isSimulationMode, simulationEditActiveRef, beginSimulationEdit);
    },
    [beginSimulationEdit, isSimulationMode, simulationEditActiveRef],
  );
  const handleBlurCapture = useCallback(
    (event: FocusEvent<HTMLElement>) => {
      endSimulationEditing(event, {
        isSimulationMode,
        simulationEditActiveRef,
        endSimulationEdit,
        isBodyEditing,
      });
    },
    [endSimulationEdit, isBodyEditing, isSimulationMode, simulationEditActiveRef],
  );
  return { handleFocusCapture, handleBlurCapture };
}

function beginSimulationEditing(
  event: FocusEvent<HTMLElement>,
  isSimulationMode: boolean,
  simulationEditActiveRef: PlayerBaseState['simulationEditActiveRef'],
  beginSimulationEdit: PlayerRealtimeState['beginSimulationEdit'],
) {
  if (
    !isSimulationMode ||
    !isSimulationAuthoringTarget(event.target) ||
    simulationEditActiveRef.current
  ) {
    return;
  }
  simulationEditActiveRef.current = true;
  beginSimulationEdit();
}

function endSimulationEditing(
  event: FocusEvent<HTMLElement>,
  {
    isSimulationMode,
    simulationEditActiveRef,
    endSimulationEdit,
    isBodyEditing,
  }: {
    isSimulationMode: boolean;
    simulationEditActiveRef: PlayerBaseState['simulationEditActiveRef'];
    endSimulationEdit: PlayerRealtimeState['endSimulationEdit'];
    isBodyEditing: boolean;
  },
) {
  if (!isSimulationMode || !isSimulationAuthoringTarget(event.target)) {
    return;
  }
  if (shouldKeepSimulationEditingOnBlur(event.target, event.relatedTarget, isBodyEditing)) {
    return;
  }
  if (simulationEditActiveRef.current) {
    simulationEditActiveRef.current = false;
    endSimulationEdit();
  }
}
