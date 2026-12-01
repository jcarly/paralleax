import type { ReactNode } from 'react';
import type { CommentAnchor, StoryCommentThread } from '@paralleax/shared';
import type { CommentRealtimeStatus } from './useStoryComments';

export type CommentFilter = 'open' | 'resolved' | 'deleted' | 'all';

export interface StoryCommentsPanelProps {
  open: boolean;
  loading: boolean;
  error: string;
  threads: StoryCommentThread[];
  selectedThread?: StoryCommentThread;
  draftAnchor?: CommentAnchor;
  canComment: boolean;
  canManageThread?: boolean;
  canDeleteThread?: boolean;
  deletedLoading?: boolean;
  realtimeStatus?: CommentRealtimeStatus;
  placement?: 'overlay' | 'inspector';
  headerActions?: ReactNode;
  onClose: () => void;
  onSelect: (threadId: string | undefined) => void;
  onCancelDraft: () => void;
  onCreate: (body: string) => Promise<StoryCommentThread | undefined>;
  onReply: (threadId: string, body: string) => Promise<StoryCommentThread | undefined>;
  onStatus: (threadId: string, status: StoryCommentThread['status']) => Promise<unknown>;
  onDelete?: (threadId: string) => Promise<unknown> | void;
  onRestore?: (threadId: string) => Promise<unknown> | void;
  onLoadDeleted?: () => Promise<unknown> | void;
  onReattach?: (threadId: string) => Promise<unknown>;
}
