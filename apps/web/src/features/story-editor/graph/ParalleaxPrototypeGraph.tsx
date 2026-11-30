import {
  Background,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  useEdgesState,
  useNodesState,
  type Connection,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import type { InspectorKind } from '../../../pages/ParalleaxPrototypeData.js';
import { isNonEmptyString } from '@paralleax/shared';

type GraphData = {
  title: string;
  text?: string;
  location?: string;
  people?: string[];
  start?: boolean;
};

type GraphNode = Node<GraphData>;

const graphNodeTypes = { interaction: GraphInteractionNode, trigger: GraphTriggerNode };

const initialGraphNodes: GraphNode[] = [
  {
    id: 'i1',
    type: 'interaction',
    position: { x: 390, y: 25 },
    data: {
      title: 'A room full of echoes',
      text: 'The rain taps against a thousand broken panes…',
      location: 'The Glasshouse',
      people: ['MV', 'IH'],
      start: true,
    },
  },
  { id: 't1', type: 'trigger', position: { x: 472, y: 180 }, data: { title: 'Trust is earned' } },
  {
    id: 'i2',
    type: 'interaction',
    position: { x: 390, y: 250 },
    data: {
      title: 'The hidden passage',
      text: 'A loose tile reveals a stairway beneath the garden.',
      location: 'The Glasshouse',
      people: ['MV'],
    },
  },
  { id: 't2', type: 'trigger', position: { x: 165, y: 420 }, data: { title: 'Return upstairs' } },
  {
    id: 't3',
    type: 'trigger',
    position: { x: 472, y: 420 },
    data: { title: 'Open the hidden door' },
  },
  { id: 't4', type: 'trigger', position: { x: 775, y: 420 }, data: { title: 'Call out to Ivo' } },
  {
    id: 'i3',
    type: 'interaction',
    position: { x: 80, y: 510 },
    data: {
      title: 'A quiet warning',
      text: 'Ivo catches Mara before she crosses the threshold.',
      location: 'Old quarter',
      people: ['MV', 'IH'],
    },
  },
  {
    id: 'i4',
    type: 'interaction',
    position: { x: 390, y: 510 },
    data: {
      title: 'Enter the passage',
      text: 'The old mechanism turns with a low metallic sigh.',
      location: 'Lower archive',
      people: ['MV'],
    },
  },
  {
    id: 'i5',
    type: 'interaction',
    position: { x: 690, y: 510 },
    data: {
      title: 'A voice in the dark',
      text: 'Only the echo answers from below.',
      location: 'Lower archive',
      people: ['MV', 'K'],
    },
  },
];

const initialGraphEdges: Edge[] = [
  { id: 'e1', source: 'i1', target: 't1', selectable: false, type: 'smoothstep' },
  { id: 'e2', source: 't1', target: 'i2', selectable: false, type: 'smoothstep' },
  { id: 'e3', source: 'i2', target: 't2', selectable: false, type: 'smoothstep' },
  { id: 'e4', source: 't2', target: 'i3', selectable: false, type: 'smoothstep' },
  { id: 'e5', source: 'i2', target: 't3', selectable: false, type: 'smoothstep' },
  { id: 'e6', source: 't3', target: 'i4', selectable: false, type: 'smoothstep' },
  { id: 'e7', source: 'i2', target: 't4', selectable: false, type: 'smoothstep' },
  { id: 'e8', source: 't4', target: 'i5', selectable: false, type: 'smoothstep' },
];

export function GraphInteractionNode({ data }: NodeProps<GraphNode>) {
  return (
    <div className="pp-flow-card">
      <Handle type="target" position={Position.Top} />
      {data.start === true && <small>● START</small>}
      <b>{data.title}</b>
      {isNonEmptyString(data.text) && <p>{data.text}</p>}
      <div className="pp-node-context">
        <span>⌖ {data.location}</span>
        <span className="pp-node-people">
          {data.people?.map((person) => (
            <em key={person}>{person}</em>
          ))}
        </span>
      </div>
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
}

export function GraphTriggerNode({ data }: NodeProps<GraphNode>) {
  return (
    <div className="pp-flow-trigger" title={data.title} aria-label={data.title}>
      <Handle type="target" position={Position.Top} />
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
}

export function StoryGraph({ select }: { select: (kind: InspectorKind) => void }) {
  const [nodes, setNodes, onNodesChange] = useNodesState<GraphNode>(initialGraphNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(initialGraphEdges);
  const addInteraction = () => {
    setNodes((current) => [...current, createInteractionNode()]);
  };
  const connect = (connection: Connection) => {
    connectGraphNodes(connection, nodes, setNodes, setEdges);
  };
  return (
    <div className="pp-canvas">
      <div className="pp-graph-actions">
        <button onClick={addInteraction}>＋ Interaction</button>
        <span>Drag cards · connect handles · scroll to zoom</span>
      </div>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={graphNodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={connect}
        onNodeClick={(_, node) => {
          select(node.type === 'trigger' ? 'trigger' : 'interaction');
        }}
        fitView
        minZoom={0.35}
        maxZoom={1.6}
        edgesFocusable={false}
      >
        <Background gap={20} size={1} />
        <Controls position="bottom-left" />
        <MiniMap position="bottom-right" pannable zoomable />
      </ReactFlow>
    </div>
  );
}

function createInteractionNode(): GraphNode {
  return {
    id: `i${Date.now()}`,
    type: 'interaction',
    position: { x: 420, y: 650 },
    data: {
      title: 'New interaction',
      text: 'Add story text…',
      location: 'The Glasshouse',
      people: ['MV'],
    },
  };
}

function connectGraphNodes(
  connection: Connection,
  nodes: GraphNode[],
  setNodes: (update: (current: GraphNode[]) => GraphNode[]) => void,
  setEdges: (update: (current: Edge[]) => Edge[]) => void,
) {
  const source = nodes.find((node) => node.id === connection.source);
  const target = nodes.find((node) => node.id === connection.target);
  if (!source || !target || source.type !== 'interaction' || target.type !== 'interaction') {
    return;
  }
  const id = `t${Date.now()}`;
  setNodes((current) => [...current, createTriggerNode(id, source, target)]);
  setEdges((current) => [...current, ...createTriggerEdges(id, source.id, target.id)]);
}

function createTriggerNode(id: string, source: GraphNode, target: GraphNode): GraphNode {
  return {
    id,
    type: 'trigger',
    position: {
      x: (source.position.x + target.position.x) / 2 + 82,
      y: (source.position.y + target.position.y) / 2 + 45,
    },
    data: { title: 'New trigger' },
  };
}

function createTriggerEdges(id: string, source: string, target: string): Edge[] {
  return [
    { id: `${id}-in`, source, target: id, selectable: false, type: 'smoothstep' },
    { id: `${id}-out`, source: id, target, selectable: false, type: 'smoothstep' },
  ];
}
