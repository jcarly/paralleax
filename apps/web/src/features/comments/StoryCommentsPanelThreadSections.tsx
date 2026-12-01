import {
  commentAnchorSlotLabel,
  type CommentAnchor,
  type StoryCommentThread,
} from '@paralleax/shared';
import { useTranslation } from 'react-i18next';
import type { StoryCommentsPanelProps } from './storyCommentsPanel.types';

export function CommentDraftAnchorSection({
  props,
  anchor,
}: {
  props: StoryCommentsPanelProps;
  anchor: CommentAnchor;
}) {
  const { t } = useTranslation();
  return (
    <section className="comment-composer-anchor">
      <b>{t('comments.newThread')}</b>
      <span>{anchorDescription(anchor, t)}</span>
      <button className="ghost" type="button" onClick={props.onCancelDraft}>
        {t('comments.cancel')}
      </button>
    </section>
  );
}

export function CommentThreadDetailSection({
  props,
  thread,
}: {
  props: StoryCommentsPanelProps;
  thread: StoryCommentThread;
}) {
  const { t } = useTranslation();
  return (
    <section className="comment-thread-detail">
      <button
        className="ghost comments-back"
        type="button"
        onClick={() => {
          props.onSelect(undefined);
        }}
      >
        ← {t('comments.allThreads')}
      </button>
      <CommentThreadHeading props={props} thread={thread} />
      <CommentDetachedNotice thread={thread} onReattach={props.onReattach} />
      <CommentMessages messages={thread.messages} />
    </section>
  );
}

function CommentThreadHeading({
  props,
  thread,
}: {
  props: StoryCommentsPanelProps;
  thread: StoryCommentThread;
}) {
  const { t } = useTranslation();
  const isDeleted = thread.deletedAt !== undefined && thread.deletedAt !== '';
  return (
    <div className="comment-thread-heading">
      <div>
        <b>{thread.anchorLabel}</b>
        <small>
          {t(isDeleted ? 'comments.status.deleted' : `comments.status.${thread.status}`)}
        </small>
      </div>
      <CommentThreadActions props={props} thread={thread} isDeleted={isDeleted} />
    </div>
  );
}

function CommentThreadActions({
  props,
  thread,
  isDeleted,
}: {
  props: StoryCommentsPanelProps;
  thread: StoryCommentThread;
  isDeleted: boolean;
}) {
  const { t } = useTranslation();
  if (isDeleted) {
    return props.canDeleteThread === true && props.onRestore !== undefined ? (
      <button
        className="secondary"
        type="button"
        onClick={() => {
          void props.onRestore?.(thread.id);
        }}
      >
        {t('comments.restore')}
      </button>
    ) : null;
  }
  return (
    <>
      {props.canManageThread === true ? (
        <button
          className="secondary"
          type="button"
          onClick={() => {
            void props.onStatus(thread.id, thread.status === 'open' ? 'resolved' : 'open');
          }}
        >
          {t(thread.status === 'open' ? 'comments.resolve' : 'comments.reopen')}
        </button>
      ) : null}
      {props.canDeleteThread === true && props.onDelete !== undefined ? (
        <button
          className="secondary danger"
          type="button"
          onClick={() => {
            void props.onDelete?.(thread.id);
          }}
        >
          {t('comments.delete')}
        </button>
      ) : null}
    </>
  );
}

function CommentDetachedNotice({
  thread,
  onReattach,
}: {
  thread: StoryCommentThread;
  onReattach: StoryCommentsPanelProps['onReattach'];
}) {
  const { t } = useTranslation();
  if (thread.detached !== true || (thread.deletedAt !== undefined && thread.deletedAt !== '')) {
    return null;
  }
  return (
    <div className="comment-detached">
      <p>{t('comments.detached')}</p>
      {onReattach ? (
        <button
          className="secondary"
          type="button"
          title={t('comments.reattachHelp')}
          onMouseDown={(event) => {
            event.preventDefault();
          }}
          onClick={() => {
            void onReattach(thread.id);
          }}
        >
          {t('comments.reattach')}
        </button>
      ) : null}
    </div>
  );
}

function CommentMessages({ messages }: { messages: StoryCommentThread['messages'] }) {
  const { i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  return (
    <div className="comment-messages">
      {messages.map((message) => (
        <article key={message.id}>
          <header>
            <b>{message.author.displayName}</b>
            <time dateTime={message.createdAt}>
              {new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(
                new Date(message.createdAt),
              )}
            </time>
          </header>
          <p>{message.body}</p>
        </article>
      ))}
    </div>
  );
}

function anchorDescription(anchor: CommentAnchor, t: (key: string) => string) {
  if (anchor.kind === 'canvas') {
    return t('comments.anchor.canvas');
  }
  if (anchor.kind === 'text') {
    return `“${anchor.selector.exact}”`;
  }
  if (anchor.kind === 'field' || anchor.kind === 'section') {
    return `${t(`comments.anchor.${anchor.targetType}`)}: ${commentAnchorSlotLabel(anchor)}`;
  }
  return t(`comments.anchor.${anchor.targetType}`);
}
