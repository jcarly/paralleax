import {
  readerSaveKind,
  resolveStoryAccess,
  type PaginatedResult,
  type ReaderSave,
  type StoryAccessSettings,
  type StoryEditorBootstrap,
  type StoryListOptions,
  type StorySummary,
} from '@paralleax/shared';
import { storyCommentableSql, storyEditableSql } from './persistence/story-access-sql';
import type {
  ReaderProgressRow,
  StoryEditorBootstrapRow,
  StoryRow,
  StorySummaryRow,
  PublicStorySummaryRow,
} from './stories.repository.types';

export function editorBootstrap(
  row: StoryEditorBootstrapRow,
  userId: string,
): StoryEditorBootstrap {
  return {
    id: row.id,
    revision: row.revision,
    title: row.title,
    startDateTime: row.start_date_time,
    access: accessSettings(row),
    capabilities: capabilities(row, userId),
    owner: { id: row.creator_user_id, displayName: row.owner_display_name },
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
    contextCounts: {
      locations: Number(row.location_count),
      characters: Number(row.character_count),
      statDefinitions: Number(row.stat_definition_count),
      statAssignments: Number(row.stat_assignment_count),
      itemDefinitions: Number(row.item_definition_count),
      itemInstances: Number(row.item_instance_count),
      groups: Number(row.group_count),
      graphDecorations: Number(row.graph_decoration_count),
    },
    interactionCount: Number(row.interaction_count),
    triggerCount: Number(row.trigger_count),
  };
}

export function iso(value: Date | string) {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

export function readerSave(
  row: ReaderProgressRow,
): ReaderSave & { currentInteractionTitle?: string } {
  return {
    id: row.slot_id,
    kind: readerSaveKind(row.slot_id),
    ...(typeof row.name === 'string' && row.name.length > 0 ? { name: row.name } : {}),
    state: row.state,
    ...(typeof row.current_interaction_title === 'string' &&
    row.current_interaction_title.length > 0
      ? { currentInteractionTitle: row.current_interaction_title }
      : {}),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

export function accessSettings(
  row: Pick<StoryRow, 'visibility' | 'edit_policy' | 'comment_policy'>,
): StoryAccessSettings {
  return {
    visibility: row.visibility,
    editPolicy: row.edit_policy,
    commentPolicy: row.comment_policy,
  };
}

export function capabilities(
  row: Pick<
    StoryRow,
    | 'visibility'
    | 'edit_policy'
    | 'comment_policy'
    | 'actor_id'
    | 'actor_role'
    | 'creator_user_id'
    | 'collaborator_role'
  >,
  actorId?: string,
) {
  return resolveStoryAccess(accessSettings(row), {
    authenticated: row.actor_id !== null,
    role: row.actor_role ?? undefined,
    isOwner: (actorId ?? row.actor_id) === row.creator_user_id,
    collaboratorRole: row.collaborator_role ?? undefined,
  });
}

export function storySummary(
  row: StorySummaryRow | PublicStorySummaryRow,
  actorId?: string,
): StorySummary {
  return {
    id: row.id,
    revision: row.revision,
    title: row.title,
    interactionCount: Number(row.interaction_count),
    startDateTime: row.start_date_time,
    access: accessSettings(row),
    capabilities: capabilities(row, actorId),
    owner: { id: row.creator_user_id, displayName: row.owner_display_name },
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

export function pageResult<T>(
  items: T[],
  totalCount: number,
  options: Pick<StoryListOptions, 'page' | 'pageSize'>,
): PaginatedResult<T> {
  return {
    items,
    page: options.page,
    pageSize: options.pageSize,
    totalCount,
    hasMore: options.page * options.pageSize < totalCount,
  };
}

export function authenticatedStoryFilter(filter: StoryListOptions['filter']) {
  if (filter === 'editable') {
    return storyEditableSql('$1');
  }
  if (filter === 'commentable') {
    return storyCommentableSql('$1');
  }
  if (filter === 'owned') {
    return `(stories.creator_user_id = $1)`;
  }
  return 'TRUE';
}

export function storySummaryOrder(sort: StoryListOptions['sort']) {
  return sort === 'title'
    ? 'LOWER(stories.title), stories.id'
    : 'stories.updated_at DESC, stories.created_at DESC, stories.id';
}
