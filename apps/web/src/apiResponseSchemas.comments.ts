import type {
  CommentAnchor,
  CommentFieldAnchor,
  CommentSectionAnchor,
  CommentTargetType,
  StoryCommentThread,
} from '@paralleax/shared';
import { z } from 'zod';
import { userDisplayIdentitySchema } from './apiResponseSchemas.base.js';

const commentTargetTypeSchema = z.enum([
  'interaction',
  'trigger',
  'character',
  'location',
  'itemDefinition',
  'statDefinition',
]) satisfies z.ZodType<CommentTargetType>;

const commentFieldAnchorSchema = z.discriminatedUnion('targetType', [
  z.object({
    kind: z.literal('field'),
    targetType: z.literal('interaction'),
    targetId: z.string(),
    field: z.enum(['location', 'characters', 'duration']),
  }),
  z.object({
    kind: z.literal('field'),
    targetType: z.literal('trigger'),
    targetId: z.string(),
    field: z.enum(['appearanceProbability', 'timer']),
  }),
  z.object({
    kind: z.literal('field'),
    targetType: z.literal('character'),
    targetId: z.string(),
    field: z.enum(['category', 'imageUrl', 'isPlayable']),
  }),
  z.object({
    kind: z.literal('field'),
    targetType: z.literal('location'),
    targetId: z.string(),
    field: z.enum(['category', 'imageUrl']),
  }),
  z.object({
    kind: z.literal('field'),
    targetType: z.literal('itemDefinition'),
    targetId: z.string(),
    field: z.enum(['category', 'imageUrl']),
  }),
  z.object({
    kind: z.literal('field'),
    targetType: z.literal('statDefinition'),
    targetId: z.string(),
    field: z.enum(['category', 'imageUrl', 'valueType', 'changePerHour']),
  }),
]) satisfies z.ZodType<CommentFieldAnchor>;

const commentSectionAnchorSchema = z.discriminatedUnion('targetType', [
  z.object({
    kind: z.literal('section'),
    targetType: z.literal('interaction'),
    targetId: z.string(),
    section: z.enum(['contextAndTiming', 'effects']),
  }),
  z.object({
    kind: z.literal('section'),
    targetType: z.literal('trigger'),
    targetId: z.string(),
    section: z.literal('conditions'),
  }),
  z.object({
    kind: z.literal('section'),
    targetType: z.literal('character'),
    targetId: z.string(),
    section: z.enum(['stats', 'items']),
  }),
  z.object({
    kind: z.literal('section'),
    targetType: z.literal('location'),
    targetId: z.string(),
    section: z.literal('items'),
  }),
  z.object({
    kind: z.literal('section'),
    targetType: z.literal('itemDefinition'),
    targetId: z.string(),
    section: z.literal('stats'),
  }),
  z.object({
    kind: z.literal('section'),
    targetType: z.literal('statDefinition'),
    targetId: z.string(),
    section: z.literal('assignments'),
  }),
]) satisfies z.ZodType<CommentSectionAnchor>;

export const commentAnchorSchema = z.union([
  z.object({ kind: z.literal('canvas'), position: z.object({ x: z.number(), y: z.number() }) }),
  z.object({
    kind: z.literal('entity'),
    targetType: commentTargetTypeSchema,
    targetId: z.string(),
  }),
  commentFieldAnchorSchema,
  commentSectionAnchorSchema,
  z.object({
    kind: z.literal('text'),
    targetType: commentTargetTypeSchema,
    targetId: z.string(),
    field: z.enum(['title', 'name', 'body', 'description']),
    selector: z.object({
      exact: z.string(),
      prefix: z.string(),
      suffix: z.string(),
      start: z.number(),
      end: z.number(),
      sourceHash: z.string(),
    }),
  }),
]) satisfies z.ZodType<CommentAnchor>;

export const storyCommentThreadSchema = z.object({
  id: z.string(),
  storyId: z.string(),
  anchor: commentAnchorSchema,
  anchorLabel: z.string(),
  status: z.enum(['open', 'resolved']),
  createdBy: userDisplayIdentitySchema,
  createdAt: z.string(),
  updatedAt: z.string(),
  resolvedBy: userDisplayIdentitySchema.optional(),
  resolvedAt: z.string().optional(),
  deletedBy: userDisplayIdentitySchema.optional(),
  deletedAt: z.string().optional(),
  messages: z.array(
    z.object({
      id: z.string(),
      threadId: z.string(),
      author: userDisplayIdentitySchema,
      body: z.string(),
      createdAt: z.string(),
      editedAt: z.string().optional(),
    }),
  ),
  detached: z.boolean().optional(),
}) satisfies z.ZodType<StoryCommentThread>;
export const storyCommentThreadArraySchema = z.array(storyCommentThreadSchema);
