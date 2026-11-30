import { useCallback, useRef, type RefObject } from 'react';
import type { Position, Story } from '@paralleax/shared';
import type { Connection, OnConnectEnd, OnConnectStart, ReactFlowInstance } from '@xyflow/react';
import {
  interactionNodeHeight,
  interactionNodeWidth,
  type StoryFlowNode,
  type TriggerFlowEdge,
} from '../../../storyGraph';
import { getPendingConnection, getPendingConnectionConflict } from '../../../storyConnection';

interface StoryConnectionControllerDependencies {
  story: Story | undefined;
  flowInstanceRef: RefObject<Pick<
    ReactFlowInstance<StoryFlowNode, TriggerFlowEdge>,
    'screenToFlowPosition'
  > | null>;
  connectInteractions: (connection: Connection) => Promise<void>;
  connectToExistingTrigger: (
    sourceId: string,
    targetId: string,
    triggerId: string,
  ) => Promise<void>;
  onConnectionConflict: (conflict: boolean) => void;
  onUnexpectedError: (error: unknown) => void;
  createChildFromInteraction: (sourceId: string, position?: Position) => Promise<void>;
  createParentForInteraction: (targetId: string, position?: Position) => Promise<void>;
}

export function useStoryConnectionController({
  story,
  flowInstanceRef,
  connectInteractions,
  connectToExistingTrigger,
  onConnectionConflict,
  onUnexpectedError,
  createChildFromInteraction,
  createParentForInteraction,
}: StoryConnectionControllerDependencies) {
  const { pendingConnectionStart, startCanvasConnection } = usePendingConnectionStart();
  const requestConnection = useStoryConnectionRequest({
    story,
    connectInteractions,
    onConnectionConflict,
    onUnexpectedError,
  });
  const endCanvasConnection = useStoryConnectionEnd({
    pendingConnectionStart,
    story,
    flowInstanceRef,
    connectToExistingTrigger,
    createChildFromInteraction,
    createParentForInteraction,
    onConnectionConflict,
    onUnexpectedError,
    requestConnection,
  });

  return { requestConnection, startCanvasConnection, endCanvasConnection };
}

type PendingConnectionStart = { nodeId: string; handleType: 'source' | 'target' };

function usePendingConnectionStart() {
  const pendingConnectionStart = useRef<PendingConnectionStart | null>(null);
  const startCanvasConnection = useCallback<OnConnectStart>((_, params) => {
    if (params.nodeId === null || params.nodeId === '' || params.handleType === null) {
      pendingConnectionStart.current = null;
      return;
    }
    pendingConnectionStart.current = {
      nodeId: params.nodeId,
      handleType: params.handleType,
    };
  }, []);
  return { pendingConnectionStart, startCanvasConnection };
}

function useStoryConnectionRequest({
  story,
  connectInteractions,
  onConnectionConflict,
  onUnexpectedError,
}: Pick<
  StoryConnectionControllerDependencies,
  'story' | 'connectInteractions' | 'onConnectionConflict' | 'onUnexpectedError'
>) {
  return useCallback(
    (connection: Connection) => {
      const conflict = getPendingConnectionConflict(story, connection);
      if (conflict) {
        onConnectionConflict(true);
        return;
      }
      onConnectionConflict(false);
      if (!getPendingConnection(story, connection)) {
        return;
      }
      runConnectionAction(() => connectInteractions(connection), onUnexpectedError);
    },
    [connectInteractions, onConnectionConflict, onUnexpectedError, story],
  );
}

function useStoryConnectionEnd(options: ConnectionEndHandlerOptions) {
  const {
    pendingConnectionStart,
    story,
    flowInstanceRef,
    connectToExistingTrigger,
    createChildFromInteraction,
    createParentForInteraction,
    onConnectionConflict,
    onUnexpectedError,
    requestConnection,
  } = options;
  return useCallback(
    (event: Parameters<OnConnectEnd>[0], connectionState: ConnectionDropState) => {
      handleConnectionEnd(event, connectionState, {
        pendingConnectionStart,
        story,
        flowInstanceRef,
        connectToExistingTrigger,
        createChildFromInteraction,
        createParentForInteraction,
        onConnectionConflict,
        onUnexpectedError,
        requestConnection,
      });
    },
    [
      connectToExistingTrigger,
      createChildFromInteraction,
      createParentForInteraction,
      flowInstanceRef,
      onConnectionConflict,
      onUnexpectedError,
      pendingConnectionStart,
      requestConnection,
      story,
    ],
  );
}

function runConnectionAction(
  action: () => Promise<void>,
  onUnexpectedError: (error: unknown) => void,
) {
  void action().catch(onUnexpectedError);
}

function getTriggerDropTarget(event: MouseEvent | TouchEvent) {
  const target = event.target instanceof Element ? event.target : null;
  const marker = target?.closest<HTMLElement>('[data-trigger-drop-target="true"]');
  if (!marker) {
    return undefined;
  }
  return {
    interactionId: marker.dataset.interactionId,
    triggerId: marker.dataset.triggerId,
  };
}

function getExistingTriggerConnection(
  start: { nodeId: string; handleType: 'source' | 'target' } | null,
  event: MouseEvent | TouchEvent,
) {
  if (start?.handleType !== 'source') {
    return undefined;
  }
  const target = getTriggerDropTarget(event);
  if (
    target?.interactionId === undefined ||
    target.interactionId === '' ||
    target.triggerId === undefined ||
    target.triggerId === ''
  ) {
    return undefined;
  }
  return {
    sourceId: start.nodeId,
    targetId: target.interactionId,
    triggerId: target.triggerId,
  };
}

/**
 * A drop on an interaction card counts as a drop on its matching '+' handle:
 * the input '+' when dragging from an output, the output '+' otherwise. A drop
 * on the starting card itself is absorbed without creating anything.
 */
function getInteractionCardDrop(
  start: { nodeId: string; handleType: 'source' | 'target' },
  event: MouseEvent | TouchEvent,
  story: Story | undefined,
): { connection?: Connection } | undefined {
  const element = event.target instanceof Element ? event.target : null;
  const cardId = element?.closest<HTMLElement>('.react-flow__node')?.dataset.id;
  if (cardId === undefined || story?.interactions.some(({ id }) => id === cardId) !== true) {
    return undefined;
  }
  if (cardId === start.nodeId) {
    return {};
  }
  const [source, target] =
    start.handleType === 'source' ? [start.nodeId, cardId] : [cardId, start.nodeId];
  return {
    connection: {
      source,
      target,
      sourceHandle: 'interaction-output',
      targetHandle: 'create-source-input',
    },
  };
}

type ConnectionDropState = Pick<Parameters<OnConnectEnd>[1], 'isValid' | 'toNode'>;

type ConnectionStart = { nodeId: string; handleType: 'source' | 'target' };

interface ConnectionEndHandlerOptions {
  pendingConnectionStart: { current: ConnectionStart | null };
  story: Story | undefined;
  flowInstanceRef: RefObject<Pick<
    ReactFlowInstance<StoryFlowNode, TriggerFlowEdge>,
    'screenToFlowPosition'
  > | null>;
  connectToExistingTrigger: (
    sourceId: string,
    targetId: string,
    triggerId: string,
  ) => Promise<void>;
  createChildFromInteraction: (sourceId: string, position?: Position) => Promise<void>;
  createParentForInteraction: (targetId: string, position?: Position) => Promise<void>;
  onConnectionConflict: (conflict: boolean) => void;
  onUnexpectedError: (error: unknown) => void;
  requestConnection: (connection: Connection) => void;
}

function handleConnectionEnd(
  event: Parameters<OnConnectEnd>[0],
  connectionState: ConnectionDropState,
  options: ConnectionEndHandlerOptions,
) {
  const start = options.pendingConnectionStart.current;
  options.pendingConnectionStart.current = null;
  if (handleExistingTriggerDrop(start, event, options)) {
    return;
  }
  if (!start || connectionState.isValid === true) {
    return;
  }
  if (handleInteractionCardDrop(start, event, options)) {
    return;
  }
  if (connectionState.toNode) {
    return;
  }
  createDroppedInteraction(start, event, options);
}

function handleExistingTriggerDrop(
  start: ConnectionStart | null,
  event: Parameters<OnConnectEnd>[0],
  options: ConnectionEndHandlerOptions,
) {
  const existingTriggerConnection = getExistingTriggerConnection(start, event);
  if (!existingTriggerConnection) {
    return false;
  }
  options.onConnectionConflict(false);
  runConnectionAction(
    () =>
      options.connectToExistingTrigger(
        existingTriggerConnection.sourceId,
        existingTriggerConnection.targetId,
        existingTriggerConnection.triggerId,
      ),
    options.onUnexpectedError,
  );
  return true;
}

function handleInteractionCardDrop(
  start: ConnectionStart,
  event: Parameters<OnConnectEnd>[0],
  options: ConnectionEndHandlerOptions,
) {
  const cardDrop = getInteractionCardDrop(start, event, options.story);
  if (!cardDrop) {
    return false;
  }
  if (cardDrop.connection) {
    options.requestConnection(cardDrop.connection);
  }
  return true;
}

function createDroppedInteraction(
  start: ConnectionStart,
  event: Parameters<OnConnectEnd>[0],
  options: ConnectionEndHandlerOptions,
) {
  const placement = start.handleType === 'source' ? 'child' : 'parent';
  const position = getDroppedInteractionPosition(event, options.flowInstanceRef.current, placement);
  const createInteraction =
    placement === 'child'
      ? () => options.createChildFromInteraction(start.nodeId, position)
      : () => options.createParentForInteraction(start.nodeId, position);
  runConnectionAction(createInteraction, options.onUnexpectedError);
}

function getDroppedInteractionPosition(
  event: MouseEvent | TouchEvent,
  flow: Pick<ReactFlowInstance<StoryFlowNode, TriggerFlowEdge>, 'screenToFlowPosition'> | null,
  placement: 'child' | 'parent',
): Position | undefined {
  if (!flow) {
    return undefined;
  }

  const pointer = 'changedTouches' in event ? event.changedTouches[0] : event;
  const drop = flow.screenToFlowPosition({
    x: pointer.clientX,
    y: pointer.clientY,
  });

  return {
    x: Math.round(drop.x - interactionNodeWidth / 2),
    y: placement === 'child' ? Math.round(drop.y) : Math.round(drop.y - interactionNodeHeight),
  };
}
