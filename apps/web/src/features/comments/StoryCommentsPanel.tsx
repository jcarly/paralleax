import { useMemo, useState, type FormEvent } from 'react';
import type { StoryCommentThread } from '@paralleax/shared';
import { StoryCommentsPanelView } from './StoryCommentsPanelSections';
import type { CommentFilter, StoryCommentsPanelProps } from './storyCommentsPanel.types';

export function StoryCommentsPanel(props: StoryCommentsPanelProps) {
  const [filter, setFilter] = useState<CommentFilter>('open');
  const [body, setBody] = useState('');
  const [pending, setPending] = useState(false);
  const visibleThreads = useVisibleCommentThreads(props.threads, filter);
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    void submitCommentMessage(event, { props, body, pending, setBody, setPending });
  };
  return (
    <StoryCommentsPanelView
      props={props}
      filter={filter}
      body={body}
      pending={pending}
      visibleThreads={visibleThreads}
      onFilterChange={setFilter}
      onBodyChange={setBody}
      onSubmit={onSubmit}
    />
  );
}

function useVisibleCommentThreads(threads: StoryCommentThread[], filter: CommentFilter) {
  return useMemo(() => filterCommentThreads(threads, filter), [filter, threads]);
}

function filterCommentThreads(threads: StoryCommentThread[], filter: CommentFilter) {
  return threads.filter((thread) =>
    filter === 'deleted'
      ? Boolean(thread.deletedAt)
      : (thread.deletedAt === undefined || thread.deletedAt === '') &&
        (filter === 'all' || thread.status === filter),
  );
}

async function submitCommentMessage(
  event: FormEvent<HTMLFormElement>,
  {
    props,
    body,
    pending,
    setBody,
    setPending,
  }: {
    props: StoryCommentsPanelProps;
    body: string;
    pending: boolean;
    setBody: (body: string) => void;
    setPending: (pending: boolean) => void;
  },
) {
  event.preventDefault();
  if (!body.trim() || pending) {
    return;
  }
  setPending(true);
  const result = props.draftAnchor
    ? await props.onCreate(body.trim())
    : props.selectedThread
      ? await props.onReply(props.selectedThread.id, body.trim())
      : undefined;
  if (result !== undefined) {
    setBody('');
  }
  setPending(false);
}
