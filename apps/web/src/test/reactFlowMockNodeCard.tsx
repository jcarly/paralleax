import React, { type ComponentType, type ReactNode } from 'react';
import { type NodeProps } from '@xyflow/react';
import { type TestFlowNode, type TestReactFlowProps } from './reactFlowMockTypes';

function activateWithKeyboard(event: React.KeyboardEvent<HTMLElement>) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    event.currentTarget.click();
  }
}

function nodeInteractionState(node: TestFlowNode) {
  return {
    selected: node.selected ?? false,
    dragging: node.dragging ?? false,
    draggable: node.draggable ?? true,
    selectable: node.selectable ?? true,
    deletable: node.deletable ?? true,
    isConnectable: node.connectable ?? true,
  };
}

function nodeComponentProps(node: TestFlowNode): NodeProps<TestFlowNode> {
  return {
    id: node.id,
    data: node.data,
    type: node.type ?? 'default',
    ...nodeInteractionState(node),
    positionAbsoluteX: node.position.x,
    positionAbsoluteY: node.position.y,
    zIndex: node.zIndex ?? 0,
    parentId: node.parentId,
    dragHandle: node.dragHandle,
    width: node.measured?.width,
    height: node.measured?.height,
    sourcePosition: node.sourcePosition,
    targetPosition: node.targetPosition,
  };
}

export function TestFlowNodeCard({
  node,
  NodeComponent,
  onNodeClick,
  onNodeContextMenu,
  children,
}: {
  node: TestFlowNode;
  NodeComponent: ComponentType<NodeProps<TestFlowNode>>;
  onNodeClick: TestReactFlowProps['onNodeClick'];
  onNodeContextMenu: TestReactFlowProps['onNodeContextMenu'];
  children: ReactNode;
}) {
  return (
    <div
      data-testid={`flow-node-${node.id}`}
      data-z-index={node.zIndex}
      data-node-x={node.position.x}
      data-node-y={node.position.y}
      data-node-selected={node.selected === true ? 'true' : 'false'}
      style={node.style}
      onClick={(event) => onNodeClick?.(event, node)}
      onContextMenu={(event) => onNodeContextMenu?.(event, node)}
      role="button"
      tabIndex={0}
      onKeyDown={activateWithKeyboard}
    >
      <NodeComponent {...nodeComponentProps(node)} />
      {children}
    </div>
  );
}
