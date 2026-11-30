import type { CommentAnchor, StoryCommentThread } from '@paralleax/shared';
import type { Node, NodeProps } from '@xyflow/react';
import { useEffect, useRef, type KeyboardEvent, type MouseEvent, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { CommentDiscussionCard, CommentDraftCard } from './CommentDiscussionCard';

export interface CommentPinNodeData extends Record<string, unknown> {
  thread?: StoryCommentThread;
  draftAnchor?: Extract<CommentAnchor, { kind: 'canvas' }>;
  expanded: boolean;
  canComment: boolean;
  canManageThread: boolean;
  canDeleteThread: boolean;
  onOpen: (threadId: string) => void;
  onCreate: (body: string) => Promise<StoryCommentThread | undefined>;
  onCancelDraft: () => void;
  onReply: (threadId: string, body: string) => Promise<StoryCommentThread | undefined>;
  onStatus: (threadId: string, status: StoryCommentThread['status']) => Promise<unknown>;
  onDelete: (threadId: string) => Promise<unknown> | void;
}

export type CommentPinFlowNode = Node<CommentPinNodeData, 'commentPin'>;

function useCommentPinEventBoundary(contentRef: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const content = contentRef.current;
    const stopPropagation = (event: Event) => {
      event.stopPropagation();
    };
    content?.addEventListener('pointerdown', stopPropagation);
    return () => {
      content?.removeEventListener('pointerdown', stopPropagation);
    };
  }, [contentRef]);
}

function stopCommentPinClickPropagation(event: MouseEvent<HTMLDivElement>) {
  event.stopPropagation();
}

function stopCommentPinKeyPropagation(event: KeyboardEvent<HTMLDivElement>) {
  event.stopPropagation();
}

export function CommentPinNode({ data }: Pick<NodeProps<CommentPinFlowNode>, 'data'>) {
  const { t } = useTranslation();
  const comment = data;
  const thread = comment.thread;
  const contentRef = useRef<HTMLDivElement>(null);
  useCommentPinEventBoundary(contentRef);

  /* eslint-disable jsx-a11y-x/no-static-element-interactions -- This wrapper stops clicks reaching the canvas after nested comment controls have handled them. */
  return (
    <div
      className="comment-post-it"
      onClick={stopCommentPinClickPropagation}
      onKeyUp={stopCommentPinKeyPropagation}
    >
      {thread && comment.canManageThread ? (
        <div className="comment-post-it-drag-handle" title={t('comments.movePostIt')}>
          <span aria-hidden="true">⠿</span>
        </div>
      ) : null}
      <div ref={contentRef} className="comment-post-it-content nodrag nopan">
        {thread ? (
          <CommentDiscussionCard
            thread={thread}
            expanded={comment.expanded}
            canComment={comment.canComment}
            canManageThread={comment.canManageThread}
            canDeleteThread={comment.canDeleteThread}
            variant="post-it"
            onExpand={() => {
              comment.onOpen(thread.id);
            }}
            onReply={(body) => comment.onReply(thread.id, body)}
            onStatus={(status) => comment.onStatus(thread.id, status)}
            onDelete={() => comment.onDelete(thread.id)}
          />
        ) : comment.draftAnchor ? (
          <CommentDraftCard
            description={t('comments.anchor.canvas')}
            variant="post-it"
            onCreate={comment.onCreate}
            onCancel={comment.onCancelDraft}
          />
        ) : null}
      </div>
    </div>
  );
  /* eslint-enable jsx-a11y-x/no-static-element-interactions */
}
