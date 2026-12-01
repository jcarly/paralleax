import { useEffect, useRef, type KeyboardEvent, type MouseEvent } from 'react';
import { Handle, Position, useUpdateNodeInternals, type Node, type NodeProps } from '@xyflow/react';
import { useTranslation } from 'react-i18next';
import { InteractionContext } from '../features/story/InteractionContext';
import { ChoiceLabelErrorIcon } from '../features/story/ChoiceLabelError';
import { InteractionLabel } from '../features/story/InteractionLabel';
export interface InteractionNodeData extends Record<string, unknown> {
  title: string;
  body: string;
  selected: boolean;
  occurrenceCount?: number;
  /** One of several choices without its own title: readers would see `Option N`. */
  needsChoiceLabel?: boolean;
  dimmed?: boolean;
  location?: { id: string; name: string };
  characters?: Array<{ id: string; name: string; imageUrl?: string }>;
  statEffectCount?: number;
  itemEffectCount?: number;
  rootTriggerId?: string;
  onboardingBranchAdd?: boolean;
  rootTriggerSelected?: boolean;
  rootTriggerCommentCount?: number;
  onCreateChild?: (interactionId: string) => void;
  onCreateParent?: (interactionId: string) => void;
  onSelectRootTrigger?: (interactionId: string, triggerId: string) => void;
  commentCount?: number;
  onOpenComments?: (targetType: 'interaction' | 'trigger', targetId: string) => void;
}

const routingHandles = [Position.Top, Position.Right, Position.Bottom, Position.Left];

/**
 * The '+' handles mount only once the editor is editable. React Flow registers
 * handle bounds when it measures a node and does not notice handles mounted
 * later without a size change, which leaves them unable to start a drag. The
 * initial mount is measured normally, so only later changes are reported.
 */
function useCreationHandleRegistration(id: string, hasChild: boolean, hasParent: boolean) {
  const updateNodeInternals = useUpdateNodeInternals();
  const handles = `${String(hasChild)}:${String(hasParent)}`;
  const measuredHandles = useRef(handles);
  useEffect(() => {
    if (measuredHandles.current === handles) {
      return;
    }
    measuredHandles.current = handles;
    updateNodeInternals(id);
  }, [handles, id, updateNodeInternals]);
}

type NodeActionEvent = Pick<MouseEvent<HTMLDivElement>, 'preventDefault' | 'stopPropagation'>;

function triggerKeyboardAction(
  callback: (event: NodeActionEvent) => void,
  event: KeyboardEvent<HTMLDivElement>,
) {
  if (event.key === 'Enter' || event.key === ' ') {
    callback(event);
  }
}

function RootTriggerMarker({
  id,
  triggerId,
  selected,
  onSelect,
}: {
  id: string;
  triggerId: string | undefined;
  selected: boolean;
  onSelect: InteractionNodeData['onSelectRootTrigger'];
}) {
  const { t } = useTranslation();
  if (triggerId === undefined || triggerId.length === 0) {
    return null;
  }
  return (
    <button
      className={`root-trigger-marker nodrag nopan ${selected ? 'selected' : ''}`}
      type="button"
      data-trigger-drop-target="true"
      data-interaction-id={id}
      data-trigger-id={triggerId}
      aria-label={t('graph.selectRootTrigger')}
      title={t('graph.rootTrigger')}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onSelect?.(id, triggerId);
      }}
    />
  );
}

function NodeCommentBadges({
  id,
  data,
  entityTitle,
}: {
  id: string;
  data: InteractionNodeData;
  entityTitle: string;
}) {
  const { t } = useTranslation();
  const rootTriggerId = data.rootTriggerId;
  const rootCommentCount = data.rootTriggerCommentCount ?? 0;
  const commentCount = data.commentCount ?? 0;
  return (
    <>
      {rootTriggerId !== undefined && rootTriggerId.length > 0 && rootCommentCount > 0 ? (
        <button
          className="root-trigger-comment-badge nodrag nopan"
          type="button"
          aria-label={t('comments.openForTrigger', { count: rootCommentCount })}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            data.onOpenComments?.('trigger', rootTriggerId);
          }}
        >
          <span aria-hidden="true">◆</span>
          {rootCommentCount}
        </button>
      ) : null}
      {commentCount > 0 ? (
        <button
          className="node-comment-badge nodrag nopan"
          type="button"
          aria-label={t('comments.openForEntity', { count: commentCount, entity: entityTitle })}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            data.onOpenComments?.('interaction', id);
          }}
        >
          <span aria-hidden="true">◆</span>
          {commentCount}
        </button>
      ) : null}
    </>
  );
}

function InteractionNodeTitle({
  title,
  authoredTitle,
  needsChoiceLabel,
  occurrenceCount,
}: {
  title: string;
  authoredTitle: string;
  needsChoiceLabel: boolean;
  occurrenceCount: number;
}) {
  const { t } = useTranslation();
  if (!title && !needsChoiceLabel) {
    return null;
  }
  return (
    <InteractionLabel
      label={title}
      className={`interaction-node-label${authoredTitle ? '' : ' interaction-label-fallback'}${
        needsChoiceLabel ? ' choice-label-error' : ''
      }`}
      leadingIcon="→"
      suffix={
        <>
          {needsChoiceLabel ? <ChoiceLabelErrorIcon /> : null}
          {occurrenceCount > 0 ? (
            <span
              className="interaction-occurrence-count"
              aria-label={t('graph.occurrences', { count: occurrenceCount })}
            >
              {occurrenceCount}
            </span>
          ) : null}
        </>
      }
    />
  );
}

function InteractionNodeEffects({ data }: { data: InteractionNodeData }) {
  const { t } = useTranslation();
  const statCount = data.statEffectCount ?? 0;
  const itemCount = data.itemEffectCount ?? 0;
  if (statCount === 0 && itemCount === 0) {
    return null;
  }
  return (
    <div
      className="interaction-node-effects"
      role="group"
      aria-label={t('interactionInspector.effects')}
    >
      {statCount > 0 ? (
        <div
          className="interaction-node-effect"
          role="img"
          aria-label={`${t('interactionInspector.statEffects')}: ${statCount}`}
          title={t('interactionInspector.statEffects')}
        >
          <i className="interaction-node-effect-icon" aria-hidden="true">
            Δ
          </i>
          {statCount}
        </div>
      ) : null}
      {itemCount > 0 ? (
        <div
          className="interaction-node-effect"
          role="img"
          aria-label={`${t('interactionInspector.itemEffects')}: ${itemCount}`}
          title={t('interactionInspector.itemEffects')}
        >
          <i className="interaction-node-effect-icon" aria-hidden="true">
            ◇
          </i>
          {itemCount}
        </div>
      ) : null}
    </div>
  );
}

function CreationHandle({
  id,
  data,
  kind,
}: {
  id: string;
  data: InteractionNodeData;
  kind: 'parent' | 'child';
}) {
  const { t } = useTranslation();
  const isParent = kind === 'parent';
  const onCreate = isParent ? data.onCreateParent : data.onCreateChild;
  if (onCreate === undefined) {
    return null;
  }
  const label = isParent ? t('graph.createSourceOrTrigger') : t('graph.createChild');
  const create = (event: NodeActionEvent) => {
    event.preventDefault();
    event.stopPropagation();
    onCreate(id);
  };
  return (
    <Handle
      type={isParent ? 'target' : 'source'}
      id={isParent ? 'create-source-input' : 'interaction-output'}
      position={isParent ? Position.Top : Position.Bottom}
      className={`node-create node-create-${kind} nodrag nopan`}
      data-onboarding-target={
        isParent ? undefined : data.onboardingBranchAdd === true ? 'branch-add' : undefined
      }
      role="button"
      tabIndex={0}
      aria-label={label}
      title={label}
      onClick={create}
      onKeyDown={(event) => {
        triggerKeyboardAction(create, event);
      }}
    >
      +
    </Handle>
  );
}

function RoutingHandles({ type }: { type: 'source' | 'target' }) {
  return (
    <>
      {routingHandles.map((position) => (
        <Handle
          key={`${type}-${position}`}
          type={type}
          id={`routing-${type === 'target' ? 'input' : 'output'}-${position}`}
          position={position}
          className="routing-handle"
          isConnectable={false}
        />
      ))}
    </>
  );
}

function useInteractionNodePresentation(data: InteractionNodeData) {
  const { t } = useTranslation();
  const rootTriggerId = data.rootTriggerId;
  const fallbackTitle = t(
    rootTriggerId !== undefined && rootTriggerId.length > 0
      ? 'interactionInspector.startTitlePlaceholder'
      : 'interactionInspector.newTitlePlaceholder',
  );
  const authoredTitle = data.title.trim();
  const needsChoiceLabel = data.needsChoiceLabel === true && !authoredTitle;
  const title =
    authoredTitle || (rootTriggerId !== undefined && rootTriggerId.length > 0 ? fallbackTitle : '');
  return {
    rootTriggerId,
    fallbackTitle,
    authoredTitle,
    needsChoiceLabel,
    title,
    commentEntityTitle: authoredTitle || fallbackTitle,
    characters: data.characters ?? [],
  };
}

export function InteractionNode({ id, data }: NodeProps<Node<InteractionNodeData>>) {
  const d = data;
  useCreationHandleRegistration(id, d.onCreateChild !== undefined, d.onCreateParent !== undefined);
  const { rootTriggerId, authoredTitle, needsChoiceLabel, title, commentEntityTitle, characters } =
    useInteractionNodePresentation(d);

  return (
    <div
      className={`interaction-node ${d.selected ? 'selected' : ''} ${d.dimmed === true ? 'dimmed' : ''}`}
      data-onboarding-target="interaction"
      data-testid="interaction-node"
    >
      <RootTriggerMarker
        id={id}
        triggerId={rootTriggerId}
        selected={d.rootTriggerSelected === true}
        onSelect={d.onSelectRootTrigger}
      />
      <NodeCommentBadges id={id} data={d} entityTitle={commentEntityTitle} />
      <CreationHandle id={id} data={d} kind="parent" />
      <RoutingHandles type="target" />
      <InteractionNodeTitle
        title={title}
        authoredTitle={authoredTitle}
        needsChoiceLabel={needsChoiceLabel}
        occurrenceCount={d.occurrenceCount ?? 0}
      />
      {d.location || characters.length > 0 ? (
        <InteractionContext location={d.location} characters={characters} variant="graph" />
      ) : null}
      <span className="interaction-excerpt">
        {d.body
          .replace(/<[^>]*>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()}
      </span>
      <InteractionNodeEffects data={d} />
      <CreationHandle id={id} data={d} kind="child" />
      <RoutingHandles type="source" />
    </div>
  );
}
