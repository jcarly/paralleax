import {
  commentAnchorSlotLabel,
  type CommentAnchor,
  type StoryCommentThread,
} from '@paralleax/shared';
import { useTranslation } from 'react-i18next';
import { CommentDiscussionCard, CommentDraftCard } from './CommentDiscussionCard';

type ContextualCommentsRailProps = {
  threads: StoryCommentThread[];
  selectedThreadId?: string;
  draftAnchor?: Exclude<CommentAnchor, { kind: 'canvas' }>;
  error: string;
  canComment: boolean;
  canManageThread: (thread: StoryCommentThread) => boolean;
  canDeleteThread?: (thread: StoryCommentThread) => boolean;
  onSelect: (threadId: string | undefined) => void;
  onCreate: (body: string) => Promise<StoryCommentThread | undefined>;
  onCancelDraft: () => void;
  onReply: (threadId: string, body: string) => Promise<StoryCommentThread | undefined>;
  onStatus: (threadId: string, status: StoryCommentThread['status']) => Promise<unknown>;
  onDelete?: (threadId: string) => Promise<unknown> | void;
  onReattach?: (threadId: string) => Promise<unknown>;
  onClose: () => void;
};

export function ContextualCommentsRail({
  threads,
  selectedThreadId,
  draftAnchor,
  error,
  canComment,
  canManageThread,
  canDeleteThread = () => false,
  onSelect,
  onCreate,
  onCancelDraft,
  onReply,
  onStatus,
  onDelete,
  onReattach,
}: ContextualCommentsRailProps) {
  const { t } = useTranslation();

  return (
    <aside className="contextual-comments-rail" aria-label={t('comments.contextualPanel')}>
      {error ? (
        <p className="comments-error" role="alert">
          {error}
        </p>
      ) : null}
      {draftAnchor ? (
        <CommentDraftCard
          description={anchorDescription(draftAnchor, t)}
          onCreate={onCreate}
          onCancel={onCancelDraft}
        />
      ) : null}
      <ContextualCommentThreads
        props={{
          threads,
          selectedThreadId,
          canComment,
          canManageThread,
          canDeleteThread,
          onSelect,
          onReply,
          onStatus,
          onDelete,
          onReattach,
        }}
      />
    </aside>
  );
}

function ContextualCommentThreads({
  props,
}: {
  props: Pick<
    ContextualCommentsRailProps,
    | 'threads'
    | 'selectedThreadId'
    | 'canComment'
    | 'canManageThread'
    | 'canDeleteThread'
    | 'onSelect'
    | 'onReply'
    | 'onStatus'
    | 'onDelete'
    | 'onReattach'
  >;
}) {
  return props.threads.map((thread) => (
    <CommentDiscussionCard
      key={thread.id}
      thread={thread}
      expanded={thread.id === props.selectedThreadId}
      canComment={props.canComment}
      canManageThread={props.canManageThread(thread)}
      canDeleteThread={props.canDeleteThread?.(thread) ?? false}
      onExpand={() => {
        props.onSelect(thread.id);
      }}
      onCollapse={() => {
        props.onSelect(undefined);
      }}
      onReply={(body) => props.onReply(thread.id, body)}
      onStatus={(status) => props.onStatus(thread.id, status)}
      onDelete={props.onDelete ? () => props.onDelete?.(thread.id) : undefined}
      onReattach={getReattachHandler(thread, props.onReattach)}
    />
  ));
}

function getReattachHandler(
  thread: StoryCommentThread,
  onReattach: ContextualCommentsRailProps['onReattach'],
) {
  if (thread.detached !== true || !onReattach) {
    return undefined;
  }
  return () => onReattach(thread.id);
}

function anchorDescription(
  anchor: Exclude<CommentAnchor, { kind: 'canvas' }>,
  t: (key: string) => string,
) {
  if (anchor.kind === 'text') {
    return `“${anchor.selector.exact}”`;
  }
  if (anchor.kind === 'field' || anchor.kind === 'section') {
    return `${t(`comments.anchor.${anchor.targetType}`)}: ${commentAnchorSlotLabel(anchor)}`;
  }
  return t(`comments.anchor.${anchor.targetType}`);
}
