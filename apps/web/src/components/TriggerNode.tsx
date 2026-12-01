import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { useTranslation } from 'react-i18next';

export interface TriggerNodeData extends Record<string, unknown> {
  interactionId: string;
  triggerId: string;
  triggerIds: string[];
  conditionCount: number;
  conditionSummary?: string;
  inputCount: number;
  orGroupCount: number;
  selected: boolean;
  onSelectTrigger?: (interactionId: string, triggerId: string) => void;
  commentCount?: number;
  commentTargetId?: string;
  onOpenComments?: (targetType: 'trigger', targetId: string) => void;
}

const routingHandles = [Position.Top, Position.Right, Position.Bottom, Position.Left];
type TriggerNodeProps = NodeProps<Node<TriggerNodeData, 'trigger'>>;

export function TriggerNode({ data }: TriggerNodeProps) {
  return (
    <div className="trigger-node">
      <TriggerNodeTargetHandles />
      <TriggerMarker data={data} />
      <TriggerCommentBadge data={data} />
      <TriggerNodeSourceHandles />
    </div>
  );
}

function TriggerNodeTargetHandles() {
  return (
    <>
      <Handle
        type="target"
        id="trigger-input"
        position={Position.Top}
        className="trigger-node-handle trigger-node-input"
      />
      <TriggerRoutingHandles type="target" idPrefix="input" />
    </>
  );
}

function TriggerNodeSourceHandles() {
  return (
    <>
      <Handle
        type="source"
        id="trigger-output"
        position={Position.Bottom}
        className="trigger-node-handle trigger-node-output"
      />
      <TriggerRoutingHandles type="source" idPrefix="output" />
    </>
  );
}

function TriggerRoutingHandles({
  type,
  idPrefix,
}: {
  type: 'target' | 'source';
  idPrefix: 'input' | 'output';
}) {
  return routingHandles.map((position) => (
    <Handle
      key={`${idPrefix}-${position}`}
      type={type}
      id={`routing-${idPrefix}-${position}`}
      position={position}
      className="routing-handle"
      isConnectable={false}
    />
  ));
}

function TriggerMarker({ data }: { data: TriggerNodeData }) {
  const { t } = useTranslation();
  const conditionLabel = data.conditionCount
    ? t('graph.conditions', { count: data.conditionCount })
    : t('graph.noConditions');
  const inputLabel = t('graph.inputs', { count: data.inputCount });
  const orLabel = t('graph.variants', { count: data.orGroupCount });

  return (
    <button
      type="button"
      className={`trigger-marker nopan ${data.selected ? 'selected' : ''}`}
      data-trigger-drop-target="true"
      data-interaction-id={data.interactionId}
      data-trigger-id={data.triggerId}
      data-testid={`flow-trigger-${data.interactionId}-${data.triggerId}`}
      aria-label={`${t('graph.trigger', {
        input: inputLabel,
        condition: conditionLabel,
        variant: orLabel,
      })}${
        typeof data.conditionSummary === 'string' && data.conditionSummary !== ''
          ? `, ${data.conditionSummary}`
          : ''
      }`}
      title={`${inputLabel}, ${data.conditionSummary ?? conditionLabel}, ${orLabel}`}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        data.onSelectTrigger?.(data.interactionId, data.triggerId);
      }}
    />
  );
}

function TriggerCommentBadge({ data }: { data: TriggerNodeData }) {
  const { t } = useTranslation();
  if (
    typeof data.commentCount !== 'number' ||
    data.commentCount === 0 ||
    Number.isNaN(data.commentCount)
  ) {
    return null;
  }
  return (
    <button
      className="trigger-comment-badge nodrag nopan"
      type="button"
      aria-label={t('comments.openForTrigger', { count: data.commentCount })}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        data.onOpenComments?.('trigger', data.commentTargetId ?? data.triggerId);
      }}
    >
      <span aria-hidden="true">◆</span>
      {data.commentCount}
    </button>
  );
}
