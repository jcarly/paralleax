import type {
  ReaderProgress,
  ReaderProgressState,
  ReaderSave,
  ReaderSaveSummary,
  StoryEditorBootstrap,
  StoryEditorContextPage,
  StoryEditorInteractionContent,
  StoryEditorInteractionContentPage,
  StoryEditorInteractionPage,
  StoryEditorItemInstance,
  StoryEditorStatAssignment,
  StoryEditorTriggerContentPage,
  StoryEditorTriggerPage,
  StoryHistory,
  StoryHistoryEntry,
  StoryHistoryMutationResult,
  StoryGraphPositionPatch,
  StoryRuntimeSlice,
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
  storyAccessCapabilitiesSchema,
  storyAccessSettingsSchema,
  storySchema,
  statAssignmentSchema,
  statDefinitionSchema,
  triggerSchema,
  userDisplayIdentitySchema,
} from './apiResponseSchemas.base.js';

const pageMetadataSchema = z.object({
  revision: z.number(),
  page: z.number(),
  pageSize: z.number(),
  hasMore: z.boolean(),
});

const storyMetadataSchema = z.object({
  id: z.string(),
  revision: z.number().optional(),
  title: z.string(),
  startDateTime: z.string().optional(),
  access: storyAccessSettingsSchema.optional(),
  capabilities: storyAccessCapabilitiesSchema.optional(),
  owner: userDisplayIdentitySchema.optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const contextCountsSchema = z.object({
  locations: z.number(),
  characters: z.number(),
  statDefinitions: z.number(),
  statAssignments: z.number(),
  itemDefinitions: z.number(),
  itemInstances: z.number(),
  groups: z.number(),
  graphDecorations: z.number(),
});

export const storyEditorBootstrapSchema = z.object({
  ...storyMetadataSchema.shape,
  contextCounts: contextCountsSchema,
  interactionCount: z.number(),
  triggerCount: z.number(),
}) satisfies z.ZodType<StoryEditorBootstrap>;

export const storyEditorStatAssignmentSchema = z.object({
  ...statAssignmentSchema.shape,
  ownerType: z.enum(['story', 'character', 'location', 'itemDefinition']),
  ownerId: z.string().optional(),
}) satisfies z.ZodType<StoryEditorStatAssignment>;

export const storyEditorItemInstanceSchema = z.object({
  ...itemInstanceSchema.shape,
  ownerType: z.enum(['character', 'location']).optional(),
  ownerId: z.string().optional(),
}) satisfies z.ZodType<StoryEditorItemInstance>;

export const storyEditorContextPageSchema = z.object({
  ...pageMetadataSchema.shape,
  locations: z.array(locationSchema),
  characters: z.array(characterSchema),
  statDefinitions: z.array(statDefinitionSchema),
  statAssignments: z.array(storyEditorStatAssignmentSchema),
  itemDefinitions: z.array(itemDefinitionSchema),
  itemInstances: z.array(storyEditorItemInstanceSchema),
  groups: z.array(groupSchema),
  graphDecorations: z.array(graphDecorationSchema),
}) satisfies z.ZodType<StoryEditorContextPage>;

const interactionSummarySchema = interactionSchema.pick({
  id: true,
  title: true,
  position: true,
  locationId: true,
});

export const storyEditorInteractionPageSchema = z.object({
  ...pageMetadataSchema.shape,
  interactions: z.array(interactionSummarySchema),
}) satisfies z.ZodType<StoryEditorInteractionPage>;

const triggerStructureSchema = z.object({
  ...triggerSchema.pick({ id: true, inputInteractionIds: true, position: true }).shape,
  outputInteractionId: z.string(),
});

export const storyEditorTriggerPageSchema = z.object({
  ...pageMetadataSchema.shape,
  triggers: z.array(triggerStructureSchema),
}) satisfies z.ZodType<StoryEditorTriggerPage>;

const interactionContentSchema = z.object({
  interactionId: z.string(),
  body: z.string(),
  durationMinutes: z.number().optional(),
  characterIds: z.array(z.string()).optional(),
  statEffects: interactionSchema.shape.statEffects,
  itemEffects: interactionSchema.shape.itemEffects,
  conditionalTextBlocks: interactionSchema.shape.conditionalTextBlocks,
}) satisfies z.ZodType<StoryEditorInteractionContent>;

export const storyEditorInteractionContentPageSchema = z.object({
  ...pageMetadataSchema.shape,
  interactions: z.array(interactionContentSchema),
}) satisfies z.ZodType<StoryEditorInteractionContentPage>;

const triggerContentSchema = z.object({
  triggerId: z.string(),
  probabilityKey: z.string().optional(),
  conditionGroups: triggerSchema.shape.conditionGroups,
  appearanceProbability: z.number().optional(),
  timerSeconds: z.number().nullable().optional(),
});

export const storyEditorTriggerContentPageSchema = z.object({
  ...pageMetadataSchema.shape,
  triggers: z.array(triggerContentSchema),
}) satisfies z.ZodType<StoryEditorTriggerContentPage>;

export const storyRuntimeSliceSchema = z.object({
  revision: z.number(),
  page: z.number(),
  pageSize: z.number(),
  totalOptionCount: z.number(),
  hasMore: z.boolean(),
  optionInteractionIds: z.array(z.string()),
  interactionReferences: z.array(z.object({ id: z.string(), title: z.string() })),
  interactions: z.array(interactionSchema),
}) satisfies z.ZodType<StoryRuntimeSlice>;

const statValueSchema = z.union([z.number(), z.boolean(), z.string()]);
const itemStatValuesSchema = z.record(z.string(), z.record(z.string(), statValueSchema));

export const readerProgressStateSchema = z.object({
  version: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  randomSeed: z.string().optional(),
  stepStartedAt: z.array(z.string()).optional(),
  journeyInteractionIds: z.array(z.string()),
  currentInteractionId: z.string().nullable(),
  visitedInteractionIds: z.array(z.string()),
  currentDateTime: z.string(),
  currentLocationId: z.string().nullable(),
  statValues: z.record(z.string(), statValueSchema),
  ownedItemIds: z.array(z.string()),
  itemStatValues: itemStatValuesSchema.optional(),
}) satisfies z.ZodType<ReaderProgressState>;

export const readerProgressSchema = z.object({
  state: readerProgressStateSchema,
  updatedAt: z.string(),
}) satisfies z.ZodType<ReaderProgress>;
export const readerProgressEnvelopeSchema = z.object({
  progress: readerProgressSchema.nullable(),
});

export const readerSaveSchema = z.object({
  id: z.string(),
  kind: z.enum(['reader-autosave', 'simulation-autosave', 'manual']),
  name: z.string().optional(),
  state: readerProgressStateSchema,
  updatedAt: z.string(),
  createdAt: z.string(),
}) satisfies z.ZodType<ReaderSave>;

export const readerSaveSummarySchema = z.object({
  id: z.string(),
  kind: z.enum(['reader-autosave', 'simulation-autosave', 'manual']),
  name: z.string().optional(),
  currentInteractionId: z.string().nullable(),
  currentInteractionTitle: z.string().optional(),
  journeyLength: z.number(),
  createdAt: z.string(),
  updatedAt: z.string(),
}) satisfies z.ZodType<ReaderSaveSummary>;
export const readerSaveSummaryArraySchema = z.array(readerSaveSummarySchema);

export const storyHistoryEntrySchema = z.object({
  id: z.string(),
  revision: z.number(),
  kind: z.enum(['change', 'undo', 'redo']),
  operation: z.string(),
  actor: userDisplayIdentitySchema.optional(),
  createdAt: z.string(),
  reverted: z.boolean(),
}) satisfies z.ZodType<StoryHistoryEntry>;

export const storyHistorySchema = z.object({
  entries: z.array(storyHistoryEntrySchema),
  canUndo: z.boolean(),
  canRedo: z.boolean(),
}) satisfies z.ZodType<StoryHistory>;

const positionSchema = z.object({ x: z.number(), y: z.number() });
const graphPositionPatchSchema = z.object({
  interactionUpdates: z.array(
    z.object({ interactionId: z.string(), position: positionSchema }),
  ),
  triggerUpdates: z.array(
    z.object({
      interactionId: z.string(),
      triggerIds: z.array(z.string()),
      position: positionSchema.optional(),
    }),
  ),
}) satisfies z.ZodType<StoryGraphPositionPatch>;

export const storyHistoryMutationResultSchema = z.union([
  z.object({ story: storySchema, history: storyHistorySchema }),
  z.object({
    storyId: z.string(),
    graphPositions: graphPositionPatchSchema,
    revision: z.number(),
    updatedAt: z.string(),
    history: storyHistorySchema,
  }),
]) satisfies z.ZodType<StoryHistoryMutationResult>;
