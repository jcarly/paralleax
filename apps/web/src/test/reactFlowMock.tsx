import React from 'react';
import { type Edge, type Node } from '@xyflow/react';
import { vi } from 'vitest';
import { TestHandle, TestNodeResizer, TestReactFlow } from './reactFlowMockComponents';
export { reactFlowFitViewMock } from './reactFlowMockState';

function useTestNodesState<NodeType extends Node>(initialNodes: NodeType[]) {
  const [nodes, setNodes] = React.useState(initialNodes);
  return [nodes, setNodes, vi.fn()] as const;
}

function useTestEdgesState<EdgeType extends Edge>(initialEdges: EdgeType[]) {
  const [edges, setEdges] = React.useState(initialEdges);
  return [edges, setEdges, vi.fn()] as const;
}

export function createReactFlowMock() {
  return {
    Background: () => <div data-testid="flow-background" />,
    Controls: () => <div data-testid="flow-controls" />,
    Handle: TestHandle,
    MarkerType: { ArrowClosed: 'arrowclosed' },
    MiniMap: () => <div data-testid="flow-minimap" />,
    NodeResizer: TestNodeResizer,
    Position: { Bottom: 'bottom', Left: 'left', Right: 'right', Top: 'top' },
    ReactFlow: TestReactFlow,
    SelectionMode: { Full: 'full', Partial: 'partial' },
    useNodesState: useTestNodesState,
    useEdgesState: useTestEdgesState,
    useUpdateNodeInternals: () => () => {},
  };
}
