import type { FormEvent } from 'react';
import type { StoryCommentThread } from '@paralleax/shared';
import { useTranslation } from 'react-i18next';
import {
  CommentDraftAnchorSection,
  CommentThreadDetailSection,
} from './StoryCommentsPanelThreadSections';
import type { CommentFilter, StoryCommentsPanelProps } from './storyCommentsPanel.types';

export function StoryCommentsPanelView({
  props,
  filter,
  body,
  pending,
  visibleThreads,
  onFilterChange,
  onBodyChange,
  onSubmit,
}: {
  props: StoryCommentsPanelProps;
  filter: CommentFilter;
  body: string;
  pending: boolean;
  visibleThreads: StoryCommentThread[];
  onFilterChange: (filter: CommentFilter) => void;
  onBodyChange: (body: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const { t } = useTranslation();
  if (!props.open) {
    return null;
  }
  return (
    <aside
      className={`comments-panel ${props.placement === 'inspector' ? 'inspector-placement' : ''}`}
      aria-label={t('comments.panel')}
    >
      <CommentsPanelHeader props={props} />
      {props.error ? (
        <p className="comments-error" role="alert">
          {props.error}
        </p>
      ) : null}
      <CommentPanelContent
        props={props}
        filter={filter}
        visibleThreads={visibleThreads}
        onFilterChange={onFilterChange}
      />
      <CommentPanelReplyForm
        props={props}
        body={body}
        pending={pending}
        onBodyChange={onBodyChange}
        onSubmit={onSubmit}
      />
    </aside>
  );
}

function CommentsPanelHeader({ props }: { props: StoryCommentsPanelProps }) {
  const { t } = useTranslation();
  const status = props.realtimeStatus ?? 'unavailable';
  return (
    <header>
      <div>
        <span>{t('comments.eyebrow')}</span>
        <h2>{t('comments.title')}</h2>
        <small className={`comments-realtime-status ${status}`} role="status">
          <span className={`realtime-status-dot ${status}`} aria-hidden="true" />
          {t(`comments.realtime.${status}`)}
        </small>
      </div>
      <div className="comments-panel-header-actions">
        {props.headerActions}
        <button
          type="button"
          className="ghost"
          aria-label={t('comments.close')}
          onClick={props.onClose}
        >
          ×
        </button>
      </div>
    </header>
  );
}

function CommentPanelContent({
  props,
  filter,
  visibleThreads,
  onFilterChange,
}: {
  props: StoryCommentsPanelProps;
  filter: CommentFilter;
  visibleThreads: StoryCommentThread[];
  onFilterChange: (filter: CommentFilter) => void;
}) {
  if (props.draftAnchor) {
    return <CommentDraftAnchorSection props={props} anchor={props.draftAnchor} />;
  }
  if (props.selectedThread) {
    return <CommentThreadDetailSection props={props} thread={props.selectedThread} />;
  }
  return (
    <CommentThreadListSection
      props={props}
      filter={filter}
      visibleThreads={visibleThreads}
      onFilterChange={onFilterChange}
    />
  );
}

function CommentThreadListSection({
  props,
  filter,
  visibleThreads,
  onFilterChange,
}: {
  props: StoryCommentsPanelProps;
  filter: CommentFilter;
  visibleThreads: StoryCommentThread[];
  onFilterChange: (filter: CommentFilter) => void;
}) {
  return (
    <section className="comment-thread-list">
      <CommentThreadFilters
        filter={filter}
        onFilterChange={onFilterChange}
        onLoadDeleted={props.onLoadDeleted}
      />
      <CommentThreadRows
        loading={props.loading}
        filter={filter}
        deletedLoading={props.deletedLoading ?? false}
        visibleThreads={visibleThreads}
        onSelect={props.onSelect}
      />
    </section>
  );
}

function CommentThreadFilters({
  filter,
  onFilterChange,
  onLoadDeleted,
}: {
  filter: CommentFilter;
  onFilterChange: (filter: CommentFilter) => void;
  onLoadDeleted: StoryCommentsPanelProps['onLoadDeleted'];
}) {
  const { t } = useTranslation();
  return (
    <div className="comment-filters">
      {(['open', 'resolved', 'all', 'deleted'] as const).map((value) => (
        <button
          type="button"
          className={filter === value ? 'active' : ''}
          aria-pressed={filter === value}
          onClick={() => {
            onFilterChange(value);
            if (value === 'deleted') {
              void onLoadDeleted?.();
            }
          }}
          key={value}
        >
          {t(`comments.filters.${value}`)}
        </button>
      ))}
    </div>
  );
}

function CommentThreadRows({
  loading,
  filter,
  deletedLoading,
  visibleThreads,
  onSelect,
}: {
  loading: boolean;
  filter: CommentFilter;
  deletedLoading: boolean;
  visibleThreads: StoryCommentThread[];
  onSelect: StoryCommentsPanelProps['onSelect'];
}) {
  const { t } = useTranslation();
  if (loading || (filter === 'deleted' && deletedLoading)) {
    return <p>{t('comments.loading')}</p>;
  }
  if (visibleThreads.length === 0) {
    return <p className="comments-empty">{t('comments.empty')}</p>;
  }
  return (
    <div>
      {visibleThreads.map((thread) => (
        <button
          className="comment-thread-row"
          type="button"
          key={thread.id}
          onClick={() => {
            onSelect(thread.id);
          }}
        >
          <span className="comment-thread-pin" aria-hidden="true">
            ◆
          </span>
          <span>
            <b>{thread.anchorLabel}</b>
            <small>{thread.messages.at(-1)?.body}</small>
          </span>
          <small>{thread.messages.length}</small>
        </button>
      ))}
    </div>
  );
}

function CommentPanelReplyForm({
  props,
  body,
  pending,
  onBodyChange,
  onSubmit,
}: {
  props: StoryCommentsPanelProps;
  body: string;
  pending: boolean;
  onBodyChange: (body: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const { t } = useTranslation();
  const canReply =
    props.draftAnchor !== undefined ||
    (props.selectedThread !== undefined &&
      (props.selectedThread.deletedAt === undefined || props.selectedThread.deletedAt === ''));
  if (!canReply || !props.canComment) {
    return null;
  }
  return (
    <form className="comment-reply-form" onSubmit={onSubmit}>
      <label className="form-field form-field--compact">
        <span className="form-field-label">
          {t(props.draftAnchor ? 'comments.comment' : 'comments.reply')}
        </span>
        <textarea
          className="form-control form-control--compact form-control--multiline"
          value={body}
          maxLength={4000}
          rows={4}
          onChange={(event) => {
            onBodyChange(event.target.value);
          }}
        />
      </label>
      <button type="submit" disabled={pending || !body.trim()}>
        {t(pending ? 'comments.sending' : 'comments.send')}
      </button>
    </form>
  );
}
