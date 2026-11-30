import React from 'react';
import {
  type FinalConnectionState,
  type HandleProps,
  type NodeResizerProps,
  type ResizeParams,
  type XYPosition,
} from '@xyflow/react';
import { isNonEmptyString } from '@paralleax/shared';
import { reactFlowFitViewMock } from './reactFlowMockState';
import { TestFlowNodeCard } from './reactFlowMockNodeCard';
import {
  type NodeCallbacks,
  type TestFlowEdge,
  type TestFlowNode,
  type TestFlowNodeTypes,
  type TestReactFlowProps,
} from './reactFlowMockTypes';

const disconnectedState: FinalConnectionState = {
  isValid: null,
  from: null,
  fromHandle: null,
  fromPosition: null,
  fromNode: null,
  to: null,
  toHandle: null,
  toPosition: null,
  toNode: null,
  pointer: null,
};

export function TestHandle({
  children,
  type,
  id,
  position: _position,
  isConnectable: _isConnectable,
  isConnectableStart: _isConnectableStart,
  isConnectableEnd: _isConnectableEnd,
  isValidConnection: _isValidConnection,
  onConnect: _onConnect,
  ...domProps
}: HandleProps) {
  return (
    <div {...domProps} id={id ?? undefined} data-testid={`handle-${type}`}>
      {children}
    </div>
  );
}

function activateWithKeyboard(event: React.KeyboardEvent<HTMLElement>) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    event.currentTarget.click();
  }
}

type TestNodeResizerProps = Pick<NodeResizerProps, 'isVisible'> & {
  onResizeEnd?: (_event: undefined, params: ResizeParams) => void;
};

export function TestNodeResizer({ isVisible, onResizeEnd }: TestNodeResizerProps) {
  if (isVisible !== true) {
    return null;
  }

  return (
    <button
      data-testid="resize-decoration"
      onClick={() => onResizeEnd?.(undefined, { x: 0, y: 0, width: 500, height: 320 })}
    />
  );
}

function TestMeasurementControl({
  nodeId,
  onNodesChange,
}: {
  nodeId: string;
  onNodesChange: NodeCallbacks['onNodesChange'];
}) {
  return (
    <span
      data-testid={`measure-node-${nodeId}`}
      aria-label="Measure node"
      role="button"
      tabIndex={0}
      onKeyDown={activateWithKeyboard}
      onClick={(event) => {
        event.stopPropagation();
        onNodesChange?.([
          {
            type: 'dimensions',
            id: nodeId,
            dimensions: { width: 500, height: 320 },
          },
        ]);
      }}
    />
  );
}

function movedNodes(nodes: TestFlowNode[], distance: XYPosition) {
  return nodes.map((node) => ({
    ...node,
    position: {
      x: node.position.x + distance.x,
      y: node.position.y + distance.y,
    },
  }));
}

function selectedNodesFor(node: TestFlowNode, nodes: TestFlowNode[]) {
  return node.selected === true ? nodes.filter((candidate) => candidate.selected === true) : [node];
}

function TestPreviewDragControl({
  node,
  nodes,
  onNodeDrag,
}: {
  node: TestFlowNode;
  nodes: TestFlowNode[];
  onNodeDrag: NodeCallbacks['onNodeDrag'];
}) {
  return (
    <span
      data-testid={`preview-drag-node-${node.id}`}
      aria-label="Preview node drag"
      role="button"
      tabIndex={0}
      onKeyDown={activateWithKeyboard}
      onClick={(event) => {
        event.stopPropagation();
        const previewNodes = movedNodes(selectedNodesFor(node, nodes), { x: 100, y: 80 });
        const previewNode = previewNodes.find((candidate) => candidate.id === node.id);
        if (previewNode) {
          onNodeDrag?.(event.nativeEvent, previewNode, previewNodes);
        }
      }}
    />
  );
}

function TestDragControl({
  node,
  nodes,
  onNodeDragStart,
  onNodeDragStop,
}: {
  node: TestFlowNode;
  nodes: TestFlowNode[];
  onNodeDragStart: NodeCallbacks['onNodeDragStart'];
  onNodeDragStop: NodeCallbacks['onNodeDragStop'];
}) {
  return (
    <span
      data-testid={`drag-node-${node.id}`}
      aria-label="Drag node"
      role="button"
      tabIndex={0}
      onKeyDown={activateWithKeyboard}
      onClick={(event) => {
        event.stopPropagation();
        const selectedNodes = selectedNodesFor(node, nodes);
        const draggedNodes = movedNodes(selectedNodes, { x: 25, y: 15 });
        const draggedNode = draggedNodes.find((candidate) => candidate.id === node.id);
        if (draggedNode) {
          onNodeDragStart?.(event.nativeEvent, node, selectedNodes);
          onNodeDragStop?.(event.nativeEvent, draggedNode, draggedNodes);
        }
      }}
    />
  );
}

function TestConnectFromControl({
  nodeId,
  onConnectEnd,
  onConnectStart,
}: Pick<NodeCallbacks, 'onConnectEnd' | 'onConnectStart'> & { nodeId: string }) {
  return (
    <span
      data-testid={`drop-source-${nodeId}`}
      aria-label="Connect from node"
      role="button"
      tabIndex={0}
      onKeyDown={activateWithKeyboard}
      onClick={(event) => {
        event.stopPropagation();
        onConnectStart?.(event.nativeEvent, {
          nodeId,
          handleId: null,
          handleType: 'source',
        });
        onConnectEnd?.(event.nativeEvent, disconnectedState);
      }}
    />
  );
}

function TestBeginConnectionControl({
  nodeId,
  onConnectStart,
}: Pick<NodeCallbacks, 'onConnectStart'> & { nodeId: string }) {
  return (
    <span
      data-testid={`begin-source-${nodeId}`}
      aria-label="Begin connection from node"
      role="button"
      tabIndex={0}
      onKeyDown={activateWithKeyboard}
      onClick={(event) => {
        event.stopPropagation();
        onConnectStart?.(event.nativeEvent, {
          nodeId,
          handleId: null,
          handleType: 'source',
        });
      }}
    />
  );
}

function TestConnectToControl({
  nodeId,
  onConnectEnd,
  onConnectStart,
}: Pick<NodeCallbacks, 'onConnectEnd' | 'onConnectStart'> & { nodeId: string }) {
  return (
    <span
      data-testid={`drop-target-${nodeId}`}
      aria-label="Connect to node"
      role="button"
      tabIndex={0}
      onKeyDown={activateWithKeyboard}
      onClick={(event) => {
        event.stopPropagation();
        onConnectStart?.(event.nativeEvent, {
          nodeId,
          handleId: null,
          handleType: 'target',
        });
        onConnectEnd?.(event.nativeEvent, disconnectedState);
      }}
    />
  );
}

function TestFlowNodeControls({
  node,
  nodes,
  ...callbacks
}: NodeCallbacks & { node: TestFlowNode; nodes: TestFlowNode[] }) {
  return (
    <>
      <TestMeasurementControl nodeId={node.id} onNodesChange={callbacks.onNodesChange} />
      <TestPreviewDragControl node={node} nodes={nodes} onNodeDrag={callbacks.onNodeDrag} />
      <TestDragControl
        node={node}
        nodes={nodes}
        onNodeDragStart={callbacks.onNodeDragStart}
        onNodeDragStop={callbacks.onNodeDragStop}
      />
      <TestConnectFromControl
        nodeId={node.id}
        onConnectEnd={callbacks.onConnectEnd}
        onConnectStart={callbacks.onConnectStart}
      />
      <TestBeginConnectionControl nodeId={node.id} onConnectStart={callbacks.onConnectStart} />
      <TestConnectToControl
        nodeId={node.id}
        onConnectEnd={callbacks.onConnectEnd}
        onConnectStart={callbacks.onConnectStart}
      />
    </>
  );
}

function TestSelectionControl({
  nodes,
  onSelectionChange,
  onSelectionEnd,
  onSelectionStart,
}: Pick<
  TestReactFlowProps,
  'onSelectionChange' | 'onSelectionEnd' | 'onSelectionStart'
> & { nodes: TestFlowNode[] }) {
  return (
    <button
      data-testid="box-select-first-branch"
      onClick={(event) => {
        const selectedNodes = nodes.filter((node) =>
          ['interaction-1', 'interaction-2', 'trigger:interaction-2:trigger-2'].includes(node.id),
        );
        onSelectionStart?.(event);
        onSelectionChange?.({ nodes: selectedNodes, edges: [] });
        onSelectionEnd?.(event);
      }}
    />
  );
}

function TestFlowNodes({
  nodes,
  nodeTypes,
  ...callbacks
}: NodeCallbacks & { nodes: TestFlowNode[]; nodeTypes: TestFlowNodeTypes }) {
  return (
    <>
      {nodes.map((node) => {
        const NodeComponent = nodeTypes[node.type ?? 'default'];
        return NodeComponent ? (
          <TestFlowNodeCard
            key={node.id}
            node={node}
            NodeComponent={NodeComponent}
            onNodeClick={callbacks.onNodeClick}
            onNodeContextMenu={callbacks.onNodeContextMenu}
          >
            <TestFlowNodeControls node={node} nodes={nodes} {...callbacks} />
          </TestFlowNodeCard>
        ) : null;
      })}
    </>
  );
}

function TestPane({
  onPaneClick,
  onPaneContextMenu,
}: Pick<TestReactFlowProps, 'onPaneClick' | 'onPaneContextMenu'>) {
  return (
    <button
      data-testid="flow-pane"
      onClick={(event) => onPaneClick?.(event)}
      onContextMenu={(event) => onPaneContextMenu?.(event)}
    />
  );
}

function TestConnectionButton({
  source,
  target,
  onConnect,
}: {
  source: TestFlowNode;
  target: TestFlowNode;
  onConnect: TestReactFlowProps['onConnect'];
}) {
  return (
    <button
      data-testid={`connect-${source.id}-${target.id}`}
      onClick={() =>
        onConnect?.({
          source: source.id,
          sourceHandle: null,
          target: target.id,
          targetHandle: 'create-source-input',
        })
      }
    />
  );
}

function TestConnectionButtons({
  nodes,
  onConnect,
}: Pick<TestReactFlowProps, 'onConnect'> & { nodes: TestFlowNode[] }) {
  return nodes.flatMap((source) =>
    nodes
      .filter((target) => target.id !== source.id)
      .map((target) => (
        <TestConnectionButton
          key={`${source.id}-${target.id}`}
          source={source}
          target={target}
          onConnect={onConnect}
        />
      )),
  );
}

function TestFlowEdge({ edge }: { edge: TestFlowEdge }) {
  const inputInteractionId = edge.data?.inputInteractionId;
  const interactionId = edge.data?.interactionId;
  const hasTriggerInput =
    isNonEmptyString(inputInteractionId) && isNonEmptyString(interactionId);

  return (
    <div>
      <button
        className={edge.className}
        data-testid={
          hasTriggerInput
            ? `flow-edge-${inputInteractionId}-${interactionId}`
            : `flow-edge-${edge.source}-${edge.target}`
        }
      />
      {hasTriggerInput ? (
        <button
          data-testid={`delete-link-${inputInteractionId}-${interactionId}`}
          onClick={() => {
            (edge.data?.triggerIds ?? [edge.data?.triggerId]).forEach((triggerId) => {
              if (isNonEmptyString(triggerId)) {
                edge.data?.onDeleteTriggerInput?.(
                  interactionId,
                  triggerId,
                  inputInteractionId,
                );
              }
            });
          }}
        />
      ) : null}
    </div>
  );
}

function TestFlowEdges({ edges }: { edges: TestFlowEdge[] }) {
  return edges.map((edge) => (
    <TestFlowEdge key={edge.id} edge={edge} />
  ));
}

type TriggerDropCallbacks = Pick<TestReactFlowProps, 'onConnectEnd' | 'onConnectStart'>;

function TestTriggerDropButton({
  testId,
  source,
  interactionId,
  triggerId,
  ...callbacks
}: TriggerDropCallbacks & {
  source: TestFlowNode;
  testId: string;
  interactionId: string | undefined;
  triggerId: string | undefined;
}) {
  return (
    <button
      data-testid={testId}
      data-trigger-drop-target="true"
      data-interaction-id={interactionId}
      data-trigger-id={triggerId}
      onClick={(event) => {
        callbacks.onConnectStart?.(event.nativeEvent, {
          nodeId: source.id,
          handleId: null,
          handleType: 'source',
        });
        callbacks.onConnectEnd?.(event.nativeEvent, disconnectedState);
      }}
    />
  );
}

function TestTriggerDropTargets({
  nodes,
  ...callbacks
}: TriggerDropCallbacks & { nodes: TestFlowNode[] }) {
  const interactions = nodes.filter((node) => node.type === 'interaction');
  const triggerTargets = nodes.filter((node) => node.type === 'trigger');
  const rootTriggerTargets = interactions.filter(
    (node) => node.data.rootTriggerId !== undefined,
  );

  return (
    <>
      {triggerTargets.flatMap((triggerNode) =>
        interactions
          .filter((node) => node.id !== triggerNode.data.interactionId)
          .map((node) => (
            <TestTriggerDropButton
              key={`${node.id}-${triggerNode.id}`}
              testId={`drop-source-${node.id}-on-trigger-${triggerNode.data.interactionId}`}
              source={node}
              interactionId={triggerNode.data.interactionId}
              triggerId={triggerNode.data.triggerId}
              {...callbacks}
            />
          )),
      )}
      {rootTriggerTargets.flatMap((targetNode) =>
        interactions
          .filter((sourceNode) => sourceNode.id !== targetNode.id)
          .map((sourceNode) => (
            <TestTriggerDropButton
              key={`${sourceNode.id}-${targetNode.id}-${targetNode.data.rootTriggerId}`}
              testId={`drop-source-${sourceNode.id}-on-root-trigger-${targetNode.id}`}
              source={sourceNode}
              interactionId={targetNode.id}
              triggerId={targetNode.data.rootTriggerId}
              {...callbacks}
            />
          )),
      )}
    </>
  );
}

function TestFlowInitialization({ onInit }: { onInit: TestReactFlowProps['onInit'] }) {
  const onInitRef = React.useRef(onInit);
  React.useEffect(() => {
    onInitRef.current?.({
      screenToFlowPosition: ({ x, y }) => ({ x: x - 50, y: y - 40 }),
      fitView: reactFlowFitViewMock,
    });
  }, []);

  return null;
}

export function TestReactFlow({
  nodes = [],
  edges = [],
  nodeTypes = {},
  onInit,
  panOnDrag,
  panActivationKeyCode,
  selectionOnDrag,
  selectionMode,
  minZoom,
  children,
  ...callbacks
}: TestReactFlowProps) {
  return (
    <div
      data-testid="react-flow"
      data-min-zoom={minZoom}
      data-pan-on-drag={JSON.stringify(panOnDrag)}
      data-pan-activation-key={
        typeof panActivationKeyCode === 'string' ? panActivationKeyCode : undefined
      }
      data-selection-on-drag={selectionOnDrag}
      data-selection-mode={selectionMode}
    >
      <TestFlowInitialization onInit={onInit} />
      <TestPane
        onPaneClick={callbacks.onPaneClick}
        onPaneContextMenu={callbacks.onPaneContextMenu}
      />
      <div className="react-flow__renderer">
        <TestSelectionControl
          nodes={nodes}
          onSelectionStart={callbacks.onSelectionStart}
          onSelectionChange={callbacks.onSelectionChange}
          onSelectionEnd={callbacks.onSelectionEnd}
        />
        <TestFlowNodes nodes={nodes} nodeTypes={nodeTypes} {...callbacks} />
      </div>
      <TestConnectionButtons nodes={nodes} onConnect={callbacks.onConnect} />
      <TestFlowEdges edges={edges} />
      <TestTriggerDropTargets
        nodes={nodes}
        onConnectStart={callbacks.onConnectStart}
        onConnectEnd={callbacks.onConnectEnd}
      />
      {children}
    </div>
  );
}
