import {
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type FormEvent,
  type ReactNode,
  type Ref,
} from 'react';
import type { StoryCommentThread } from '@paralleax/shared';
import { useTranslation } from 'react-i18next';

type CommentDiscussionCardProps = {
  thread: StoryCommentThread;
  expanded: boolean;
  canComment: boolean;
  canManageThread: boolean;
  canDeleteThread?: boolean;
  variant?: 'rail' | 'post-it';
  onExpand: () => void;
  onCollapse?: () => void;
  onReply: (body: string) => Promise<StoryCommentThread | undefined>;
  onStatus: (status: StoryCommentThread['status']) => Promise<unknown>;
  onDelete?: () => Promise<unknown> | void;
  onReattach?: () => Promise<unknown>;
};

export function CommentDiscussionCard(props: CommentDiscussionCardProps) {
  const { thread, expanded, canComment, variant = 'rail' } = props;
  const { i18n } = useTranslation();
  const composer = useCommentComposer(props.onReply);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (expanded && canComment) {
      textareaRef.current?.focus();
    }
  }, [canComment, expanded, textareaRef]);

  return (
    <article className={getDiscussionCardClassName(variant, expanded, thread)}>
      <CommentDiscussionSummary
        thread={thread}
        expanded={expanded}
        variant={variant}
        onExpand={props.onExpand}
      />
      <CommentDiscussionDetails
        {...props}
        variant={variant}
        composer={composer}
        textareaRef={textareaRef}
        onReplyBlur={(event) => {
          collapseReplyOnBlur(event, props.onCollapse);
        }}
        locale={i18n.resolvedLanguage ?? i18n.language}
      />
    </article>
  );
}

function getDiscussionCardClassName(
  variant: 'rail' | 'post-it',
  expanded: boolean,
  thread: StoryCommentThread,
) {
  return `comment-discussion-card ${variant} ${expanded ? 'expanded' : ''} ${
    thread.status === 'resolved' ? 'resolved' : ''
  } ${thread.detached === true ? 'detached' : ''}`;
}

type CommentComposerState = ReturnType<typeof useCommentComposer>;

function useCommentComposer(onSave: (body: string) => Promise<StoryCommentThread | undefined>) {
  const [body, setBody] = useState('');
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedBody = body.trim();
    if (!trimmedBody || pending) {
      return;
    }
    setPending(true);
    const result = await onSave(trimmedBody);
    if (result !== undefined) {
      setBody('');
    }
    setPending(false);
  }

  return { body, setBody, pending, submit };
}

function collapseReplyOnBlur(event: FocusEvent<HTMLFormElement>, onCollapse?: () => void) {
  const staysWithinCard =
    event.currentTarget.closest('.comment-discussion-card')?.contains(event.relatedTarget) === true;
  if (!staysWithinCard) {
    onCollapse?.();
  }
}

function CommentDiscussionSummary({
  thread,
  expanded,
  variant,
  onExpand,
}: {
  thread: StoryCommentThread;
  expanded: boolean;
  variant: 'rail' | 'post-it';
  onExpand: () => void;
}) {
  const { t } = useTranslation();
  const latestMessage = thread.messages.at(-1);
  return (
    <button
      className="comment-discussion-summary"
      type="button"
      aria-pressed={expanded}
      aria-label={t('comments.openThread', { label: thread.anchorLabel })}
      onClick={onExpand}
    >
      <span className="comment-discussion-heading">
        <b>{latestMessage?.author.displayName ?? thread.createdBy.displayName}</b>
        <small>{t('comments.messageCount', { count: thread.messages.length })}</small>
      </span>
      <CommentDiscussionAnchor thread={thread} variant={variant} />
      {variant === 'post-it' && !expanded ? (
        <span className="comment-discussion-preview">
          {latestMessage?.body ?? t('comments.emptyThread')}
        </span>
      ) : null}
    </button>
  );
}

function CommentDiscussionAnchor({
  thread,
  variant,
}: {
  thread: StoryCommentThread;
  variant: 'rail' | 'post-it';
}) {
  if (thread.anchor.kind === 'text') {
    return <q>{thread.anchor.selector.exact}</q>;
  }
  return variant === 'rail' ? (
    <small className="comment-discussion-anchor">{thread.anchorLabel}</small>
  ) : null;
}

type CommentDiscussionDetailsProps = CommentDiscussionCardProps & {
  variant: 'rail' | 'post-it';
  onReplyBlur: (event: FocusEvent<HTMLFormElement>) => void;
  composer: CommentComposerState;
  textareaRef: Ref<HTMLTextAreaElement>;
  locale: string;
};

function CommentDiscussionDetails(props: CommentDiscussionDetailsProps) {
  const { thread, variant, expanded } = props;
  if (variant !== 'rail' && !expanded) {
    return null;
  }
  return (
    <div className="comment-discussion-detail">
      <CommentDetachedNotice thread={thread} onReattach={props.onReattach} />
      <CommentMessages thread={thread} locale={props.locale} />
      <CommentDiscussionReply {...props} />
      <CommentDiscussionActions
        {...props}
        canDeleteThread={props.canDeleteThread ?? false}
        onDelete={props.onDelete}
      />
    </div>
  );
}

function CommentDetachedNotice({
  thread,
  onReattach,
}: {
  thread: StoryCommentThread;
  onReattach: CommentDiscussionCardProps['onReattach'];
}) {
  const { t } = useTranslation();
  if (thread.detached !== true) {
    return null;
  }
  return (
    <div className="comment-detached inline">
      <p>{t('comments.detached')}</p>
      {onReattach ? (
        <button
          className="secondary"
          type="button"
          title={t('comments.reattachHelp')}
          onMouseDown={(event) => {
            event.preventDefault();
          }}
          onClick={() => void onReattach()}
        >
          {t('comments.reattach')}
        </button>
      ) : null}
    </div>
  );
}

function CommentMessages({ thread, locale }: { thread: StoryCommentThread; locale: string }) {
  return (
    <div className="comment-discussion-messages">
      {thread.messages.map((message) => (
        <div key={message.id}>
          <header>
            <b>{message.author.displayName}</b>
            <time dateTime={message.createdAt}>
              {new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(
                new Date(message.createdAt),
              )}
            </time>
          </header>
          <p>{message.body}</p>
        </div>
      ))}
    </div>
  );
}

function CommentDiscussionReply(props: {
  expanded: boolean;
  canComment: boolean;
  onReplyBlur: (event: FocusEvent<HTMLFormElement>) => void;
  composer: CommentComposerState;
  textareaRef: Ref<HTMLTextAreaElement>;
}) {
  const { t } = useTranslation();
  if (!props.expanded || !props.canComment) {
    return null;
  }
  return (
    <CommentComposerForm
      label={t('comments.reply')}
      composer={props.composer}
      textareaRef={props.textareaRef}
      onBlur={props.onReplyBlur}
      submitLabel={t(props.composer.pending ? 'comments.sending' : 'comments.send')}
    />
  );
}

function CommentDiscussionActions(props: {
  thread: StoryCommentThread;
  expanded: boolean;
  canManageThread: boolean;
  canDeleteThread: boolean;
  onStatus: CommentDiscussionCardProps['onStatus'];
  onDelete: CommentDiscussionCardProps['onDelete'];
}) {
  const { t } = useTranslation();
  const { thread, expanded, canManageThread, canDeleteThread, onStatus, onDelete } = props;
  if (!expanded) {
    return null;
  }
  return (
    <>
      {canManageThread ? (
        <button
          className="ghost comment-inline-status"
          type="button"
          onClick={() => void onStatus(thread.status === 'open' ? 'resolved' : 'open')}
        >
          {t(thread.status === 'open' ? 'comments.resolve' : 'comments.reopen')}
        </button>
      ) : null}
      {canDeleteThread && onDelete ? (
        <button
          className="ghost danger comment-inline-delete"
          type="button"
          onClick={() => void onDelete()}
        >
          {t('comments.delete')}
        </button>
      ) : null}
    </>
  );
}

function CommentComposerForm({
  label,
  composer,
  textareaRef,
  onBlur,
  submitLabel,
  children,
}: {
  label: string;
  composer: CommentComposerState;
  textareaRef: Ref<HTMLTextAreaElement>;
  onBlur?: (event: FocusEvent<HTMLFormElement>) => void;
  submitLabel: string;
  children?: ReactNode;
}) {
  return (
    <form
      className="comment-inline-reply"
      onBlur={onBlur}
      onSubmit={(event) => void composer.submit(event)}
    >
      <label className="form-field form-field--compact">
        <span className="form-field-label">{label}</span>
        <textarea
          className="form-control form-control--compact form-control--multiline"
          ref={textareaRef}
          aria-label={label}
          value={composer.body}
          maxLength={4000}
          rows={3}
          onChange={(event) => {
            composer.setBody(event.target.value);
          }}
        />
      </label>
      {children ?? (
        <button type="submit" disabled={composer.pending || !composer.body.trim()}>
          {submitLabel}
        </button>
      )}
    </form>
  );
}

export function CommentDraftCard({
  description,
  variant = 'rail',
  onCreate,
  onCancel,
}: {
  description: string;
  variant?: 'rail' | 'post-it';
  onCreate: (body: string) => Promise<StoryCommentThread | undefined>;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const composer = useCommentComposer(onCreate);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    textareaRef.current?.focus();
  }, [textareaRef]);

  return (
    <article className={`comment-discussion-card comment-draft-card ${variant} expanded`}>
      <header>
        <b>{t('comments.newThread')}</b>
        <small>{description}</small>
      </header>
      <CommentComposerForm
        label={t('comments.comment')}
        composer={composer}
        textareaRef={textareaRef}
        submitLabel={t(composer.pending ? 'comments.sending' : 'comments.send')}
      >
        <div>
          <button className="ghost" type="button" onClick={onCancel}>
            {t('comments.cancel')}
          </button>
          <button type="submit" disabled={composer.pending || !composer.body.trim()}>
            {t(composer.pending ? 'comments.sending' : 'comments.send')}
          </button>
        </div>
      </CommentComposerForm>
    </article>
  );
}
