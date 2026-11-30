import { useState, type MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { BaseEdge, EdgeLabelRenderer, getSmoothStepPath, type EdgeProps } from '@xyflow/react';
import type { TriggerEdgeData, TriggerFlowEdge } from '../storyGraph';
import { getTriggerEdgeStepPosition } from '../triggerEdgeRouting';

type TriggerEdgeProps = EdgeProps<TriggerFlowEdge>;
type TriggerEdgeGeometryInput = Pick<
  TriggerEdgeProps,
  | 'id'
  | 'sourceX'
  | 'sourceY'
  | 'targetX'
  | 'targetY'
  | 'sourcePosition'
  | 'targetPosition'
  | 'markerEnd'
  | 'data'
>;
type TriggerEdgeInputData = TriggerEdgeData & { inputInteractionId: string };

function hasInputInteraction(data: TriggerEdgeData | undefined): data is TriggerEdgeInputData {
  return typeof data?.inputInteractionId === 'string' && data.inputInteractionId !== '';
}

export function TriggerEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  markerEnd,
  data,
}: TriggerEdgeProps) {
  const geometry = getTriggerEdgeGeometry({
    id,
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    markerEnd,
    data,
  });
  const edgeWithInput = getTriggerEdgeInput(data);
  return (
    <>
      <BaseEdge id={id} path={geometry.path} markerEnd={markerEnd} />
      {edgeWithInput ? (
        <TriggerEdgeDeleteControl
          edgePath={geometry.path}
          labelX={geometry.label.x}
          labelY={geometry.label.y}
          data={edgeWithInput}
        />
      ) : null}
    </>
  );
}

function getTriggerEdgeGeometry(input: TriggerEdgeGeometryInput) {
  const fallback = getSmoothStepPath({
    sourceX: input.sourceX,
    sourceY: input.sourceY,
    sourcePosition: input.sourcePosition,
    targetX: input.targetX,
    targetY: input.targetY,
    targetPosition: input.targetPosition,
    borderRadius: 14,
    stepPosition: getTriggerEdgeStepPosition(
      input.data?.routingLaneIndex,
      input.data?.routingLaneCount,
      input.data?.inputInteractionId !== undefined,
    ),
  });
  const route = input.data?.elkRoute;
  const path = route === undefined ? fallback[0] : toPolylinePath(route);
  const label =
    route === undefined ? { x: fallback[1], y: fallback[2] } : getPolylineMidpoint(route);
  return { path, label };
}

function getTriggerEdgeInput(data: TriggerEdgeData | undefined) {
  return hasInputInteraction(data) ? data : undefined;
}

function TriggerEdgeDeleteControl({
  edgePath,
  labelX,
  labelY,
  data,
}: {
  edgePath: string;
  labelX: number;
  labelY: number;
  data: TriggerEdgeInputData;
}) {
  const { t } = useTranslation();
  const [isHovered, setIsHovered] = useState(false);
  return (
    <>
      <TriggerEdgeHitbox edgePath={edgePath} setHovered={setIsHovered} />
      <EdgeLabelRenderer>
        <TriggerEdgeDeleteButton
          data={data}
          isHovered={isHovered}
          labelX={labelX}
          labelY={labelY}
          label={t('graph.removeTriggerInput')}
          title={t('graph.removeLink')}
          setHovered={setIsHovered}
        />
      </EdgeLabelRenderer>
    </>
  );
}

function TriggerEdgeHitbox({
  edgePath,
  setHovered,
}: {
  edgePath: string;
  setHovered: (hovered: boolean) => void;
}) {
  return (
    <path
      className="trigger-edge-hitbox"
      d={edgePath}
      fill="none"
      stroke="transparent"
      strokeWidth={18}
      pointerEvents="stroke"
      onMouseEnter={() => {
        setHovered(true);
      }}
      onMouseLeave={() => {
        setHovered(false);
      }}
    />
  );
}

function TriggerEdgeDeleteButton({
  data,
  isHovered,
  labelX,
  labelY,
  label,
  title,
  setHovered,
}: {
  data: TriggerEdgeInputData;
  isHovered: boolean;
  labelX: number;
  labelY: number;
  label: string;
  title: string;
  setHovered: (hovered: boolean) => void;
}) {
  return (
    <button
      type="button"
      className={`trigger-link-delete nodrag nopan ${isHovered ? 'visible' : ''}`}
      style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
      aria-label={label}
      title={title}
      onMouseEnter={() => {
        setHovered(true);
      }}
      onMouseLeave={() => {
        setHovered(false);
      }}
      onClick={(event) => {
        handleDeleteClick(event, data);
      }}
    >
      x
    </button>
  );
}

function handleDeleteClick(event: MouseEvent<HTMLButtonElement>, data: TriggerEdgeInputData) {
  event.preventDefault();
  event.stopPropagation();
  (data.triggerIds ?? [data.triggerId]).forEach((triggerId) => {
    data.onDeleteTriggerInput?.(data.interactionId, triggerId, data.inputInteractionId);
  });
}

function toPolylinePath(points: readonly { x: number; y: number }[]) {
  return points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');
}

function getPolylineMidpoint(points: readonly { x: number; y: number }[]) {
  if (points.length < 2) {
    return points[0] ?? { x: 0, y: 0 };
  }
  const segments = points.slice(0, -1).map((start, index) => ({
    start,
    end: points[index + 1] ?? start,
    length: Math.hypot(
      (points[index + 1] ?? start).x - start.x,
      (points[index + 1] ?? start).y - start.y,
    ),
  }));
  return findPolylineMidpoint(segments, points);
}

function findPolylineMidpoint(
  segments: Array<{
    start: { x: number; y: number };
    end: { x: number; y: number };
    length: number;
  }>,
  points: readonly { x: number; y: number }[],
) {
  const midpoint = segments.reduce((total, { length }) => total + length, 0) / 2;
  let travelled = 0;
  for (const segment of segments) {
    if (travelled + segment.length >= midpoint) {
      return getSegmentMidpoint(segment, midpoint - travelled);
    }
    travelled += segment.length;
  }
  return points.at(-1) ?? { x: 0, y: 0 };
}

function getSegmentMidpoint(
  segment: { start: { x: number; y: number }; end: { x: number; y: number }; length: number },
  distance: number,
) {
  if (segment.length === 0) {
    return segment.start;
  }
  const ratio = distance / segment.length;
  return {
    x: segment.start.x + (segment.end.x - segment.start.x) * ratio,
    y: segment.start.y + (segment.end.y - segment.start.y) * ratio,
  };
}
