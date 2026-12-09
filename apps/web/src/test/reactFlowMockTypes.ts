import { type ComponentType } from 'react';
import {
  type Edge,
  type Node,
  type NodeProps,
  type ReactFlowInstance,
  type ReactFlowProps,
} from '@xyflow/react';

type TestNodeData = Record<string, unknown> & {
  interactionId?: string;
  rootTriggerId?: string;
  triggerId?: string;
};

type TestEdgeData = Record<string, unknown> & {
  inputInteractionId?: string;
  interactionId?: string;
  onDeleteTriggerInput?: (
    interactionId: string,
    triggerId: string,
    inputInteractionId: string,
  ) => void;
  triggerId?: string;
  triggerIds?: string[];
};

export type TestFlowNode = Node<TestNodeData>;
export type TestFlowEdge = Edge<TestEdgeData>;
export type TestFlowNodeTypes = Partial<Record<string, ComponentType<NodeProps<TestFlowNode>>>>;
type TestFlowInitInstance = Pick<
  ReactFlowInstance<TestFlowNode, TestFlowEdge>,
  'fitView' | 'screenToFlowPosition'
>;
export type TestReactFlowProps = Omit<
  ReactFlowProps<TestFlowNode, TestFlowEdge>,
  'nodeTypes' | 'onInit'
> & {
  nodeTypes?: TestFlowNodeTypes;
  onInit?: (instance: TestFlowInitInstance) => void;
};

export type NodeCallbacks = Pick<
  TestReactFlowProps,
  | 'onConnectEnd'
  | 'onConnectStart'
  | 'onNodeClick'
  | 'onNodeContextMenu'
  | 'onNodeDrag'
  | 'onNodeDragStart'
  | 'onNodeDragStop'
  | 'onNodesChange'
>;
