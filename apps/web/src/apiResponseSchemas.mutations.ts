import type {
  CharacterItemDeletionResult,
  CharacterItemMutationResult,
  CharacterMutationResult,
  CharacterStatDeletionResult,
  CharacterStatMutationResult,
  GraphDecorationDeletionResult,
  GraphDecorationMutationResult,
  GroupDeletionResult,
  GroupMutationResult,
  InteractionDeletionResult,
  InteractionMutationResult,
  ItemDefinitionMutationResult,
  LocationMutationResult,
  StatDefinitionMutationResult,
  StoryMutationMetadata,
  TriggerDeletionResult,
  TriggerMutationResult,
} from '@paralleax/shared';
import { z } from 'zod';
import {
  characterSchema,
  graphDecorationSchema,
  groupSchema,
  interactionSchema,
  itemDefinitionSchema,
  itemInstanceSchema,
  locationSchema,
  statAssignmentSchema,
  statDefinitionSchema,
  storySchema,
  triggerSchema,
} from './apiResponseSchemas.base.js';

export const storyMutationMetadataSchema = z.object({
  revision: z.number(),
  updatedAt: z.string(),
}) satisfies z.ZodType<StoryMutationMetadata>;

export const interactionMutationResultSchema = z.object({
  ...storyMutationMetadataSchema.shape,
  interaction: interactionSchema,
}) satisfies z.ZodType<InteractionMutationResult>;

export const interactionSaveResponseSchema = z.union([
  storySchema,
  interactionMutationResultSchema,
]);

export const interactionDeletionResultSchema = z.object({
  ...storyMutationMetadataSchema.shape,
  interactionId: z.string(),
}) satisfies z.ZodType<InteractionDeletionResult>;

export const triggerMutationResultSchema = z.object({
  ...storyMutationMetadataSchema.shape,
  interactionId: z.string(),
  trigger: triggerSchema,
}) satisfies z.ZodType<TriggerMutationResult>;

export const triggerSaveResponseSchema = z.union([storySchema, triggerMutationResultSchema]);

export const triggerDeletionResultSchema = z.object({
  ...storyMutationMetadataSchema.shape,
  interactionId: z.string(),
  triggerId: z.string(),
  triggerRemoved: z.boolean(),
}) satisfies z.ZodType<TriggerDeletionResult>;

export const graphDecorationMutationResultSchema = z.object({
  ...storyMutationMetadataSchema.shape,
  decoration: graphDecorationSchema,
}) satisfies z.ZodType<GraphDecorationMutationResult>;

export const graphDecorationDeletionResultSchema = z.object({
  ...storyMutationMetadataSchema.shape,
  decorationId: z.string(),
}) satisfies z.ZodType<GraphDecorationDeletionResult>;

export const groupMutationResultSchema = z.object({
  ...storyMutationMetadataSchema.shape,
  group: groupSchema,
  groupOrder: z.array(z.string()).optional(),
}) satisfies z.ZodType<GroupMutationResult>;

export const groupDeletionResultSchema = z.object({
  ...storyMutationMetadataSchema.shape,
  groupId: z.string(),
}) satisfies z.ZodType<GroupDeletionResult>;

export const locationMutationResultSchema = z.object({
  ...storyMutationMetadataSchema.shape,
  location: locationSchema,
}) satisfies z.ZodType<LocationMutationResult>;

export const characterMutationResultSchema = z.object({
  ...storyMutationMetadataSchema.shape,
  character: characterSchema,
}) satisfies z.ZodType<CharacterMutationResult>;

export const statDefinitionMutationResultSchema = z.object({
  ...storyMutationMetadataSchema.shape,
  statDefinition: statDefinitionSchema,
}) satisfies z.ZodType<StatDefinitionMutationResult>;

export const itemDefinitionMutationResultSchema = z.object({
  ...storyMutationMetadataSchema.shape,
  itemDefinition: itemDefinitionSchema,
}) satisfies z.ZodType<ItemDefinitionMutationResult>;

export const characterStatMutationResultSchema = z.object({
  ...storyMutationMetadataSchema.shape,
  characterId: z.string(),
  stat: statAssignmentSchema,
}) satisfies z.ZodType<CharacterStatMutationResult>;

export const characterStatDeletionResultSchema = z.object({
  ...storyMutationMetadataSchema.shape,
  characterId: z.string(),
  statId: z.string(),
}) satisfies z.ZodType<CharacterStatDeletionResult>;

export const characterItemMutationResultSchema = z.object({
  ...storyMutationMetadataSchema.shape,
  characterId: z.string(),
  item: itemInstanceSchema,
}) satisfies z.ZodType<CharacterItemMutationResult>;

export const characterItemDeletionResultSchema = z.object({
  ...storyMutationMetadataSchema.shape,
  characterId: z.string(),
  itemId: z.string(),
}) satisfies z.ZodType<CharacterItemDeletionResult>;
