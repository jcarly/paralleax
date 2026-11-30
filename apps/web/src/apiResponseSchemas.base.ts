import {
  type ChoiceScriptImportReport,
  type NativeStoryImportResult,
  type NativeStoryImportSummary,
  type QspImportReport,
  type Story,
  type StoryAccessCapabilities,
  type StoryAccessConfiguration,
  type StoryAccessSettings,
  type StorySummary,
  type UserDisplayIdentity,
  storyContentResponseSchema,
} from '@paralleax/shared';
import { z } from 'zod';
import type {
  AuthUser,
  ChoiceScriptImportResponse,
  ManagedUser,
  QspImportResponse,
  RegistrationResult,
} from './api.types.js';

export const userDisplayIdentitySchema = z.object({
  id: z.string(),
  displayName: z.string(),
}) satisfies z.ZodType<UserDisplayIdentity>;

export const storyAccessSettingsSchema = z.object({
  visibility: z.enum(['private', 'authenticated', 'public', 'unlisted', 'invitation']),
  editPolicy: z.enum(['owner', 'collaborators', 'authenticated']),
  commentPolicy: z.enum(['readers', 'editors']),
}) satisfies z.ZodType<StoryAccessSettings>;

export const storyAccessCapabilitiesSchema = z.object({
  canRead: z.boolean(),
  canEdit: z.boolean(),
  canManage: z.boolean(),
  canComment: z.boolean(),
}) satisfies z.ZodType<StoryAccessCapabilities>;

export const storyAccessConfigurationSchema = z.object({
  ...storyAccessSettingsSchema.shape,
  owner: z.object({ id: z.string(), displayName: z.string(), email: z.string() }),
  collaborators: z.array(
    z.object({
      userId: z.string(),
      email: z.string(),
      displayName: z.string(),
      role: z.enum(['viewer', 'editor']),
    }),
  ),
}) satisfies z.ZodType<StoryAccessConfiguration>;

export const storySchema = z.object({
  ...storyContentResponseSchema.shape,
  id: z.string(),
  revision: z.number().optional(),
  access: storyAccessSettingsSchema.optional(),
  capabilities: storyAccessCapabilitiesSchema.optional(),
  owner: userDisplayIdentitySchema.optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
}) satisfies z.ZodType<Story>;

export const interactionSchema = storyContentResponseSchema.shape.interactions.element;
export const locationSchema = storyContentResponseSchema.shape.locations.unwrap().element;
export const characterSchema = storyContentResponseSchema.shape.characters.unwrap().element;
export const statAssignmentSchema = storyContentResponseSchema.shape.stats.unwrap().element;
export const statDefinitionSchema =
  storyContentResponseSchema.shape.statDefinitions.unwrap().element;
export const itemDefinitionSchema =
  storyContentResponseSchema.shape.itemDefinitions.unwrap().element;
export const itemInstanceSchema = characterSchema.shape.items.unwrap().element;
export const groupSchema = storyContentResponseSchema.shape.groups.unwrap().element;
export const graphDecorationSchema =
  storyContentResponseSchema.shape.graphDecorations.unwrap().element;
export const triggerSchema = interactionSchema.shape.triggers.element;

export const storySummarySchema = z.object({
  id: z.string(),
  revision: z.number().optional(),
  title: z.string(),
  interactionCount: z.number(),
  startDateTime: z.string().optional(),
  access: storyAccessSettingsSchema.optional(),
  capabilities: storyAccessCapabilitiesSchema.optional(),
  owner: userDisplayIdentitySchema.optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
}) satisfies z.ZodType<StorySummary>;

export const storySummaryPageSchema = z.object({
  items: z.array(storySummarySchema),
  page: z.number(),
  pageSize: z.number(),
  totalCount: z.number(),
  hasMore: z.boolean(),
});
export const storyArraySchema = z.array(storySchema);

export const authUserSchema = z.object({
  id: z.string(),
  email: z.string(),
  displayName: z.string(),
  role: z.enum(['user', 'admin']),
  createdAt: z.string(),
  emailVerifiedAt: z.string().optional(),
}) satisfies z.ZodType<AuthUser>;

export const managedUserSchema = z.object({
  id: z.string(),
  email: z.string(),
  displayName: z.string(),
  role: z.enum(['user', 'admin']),
  createdAt: z.string(),
}) satisfies z.ZodType<ManagedUser>;
export const managedUserArraySchema = z.array(managedUserSchema);

export const registrationResultSchema = z.discriminatedUnion('verificationRequired', [
  z.object({ email: z.string(), verificationRequired: z.literal(true) }),
  z.object({ user: authUserSchema, verificationRequired: z.literal(false) }),
]) satisfies z.ZodType<RegistrationResult>;

const importIssueSchema = z.object({
  severity: z.enum(['warning', 'error']),
  code: z.string(),
  message: z.string(),
  fileName: z.string().optional(),
  locationName: z.string().optional(),
  line: z.number().optional(),
  lineKind: z.enum(['text', 'location-code']).optional(),
});

const choiceScriptImportReportSchema = z.object({
  format: z.literal('choicescript'),
  sourceFileCount: z.number(),
  sceneCount: z.number(),
  interactionCount: z.number(),
  convertedCommandCount: z.number(),
  approximatedCommandCount: z.number(),
  ignoredCommandCount: z.number(),
  warningCount: z.number(),
  errorCount: z.number(),
  issues: z.array(importIssueSchema),
}) satisfies z.ZodType<ChoiceScriptImportReport>;

const qspImportReportSchema = z.object({
  format: z.literal('qsp'),
  sourceFileCount: z.number(),
  locationCount: z.number(),
  actionCount: z.number(),
  interactionCount: z.number(),
  convertedStatementCount: z.number(),
  approximatedStatementCount: z.number(),
  unsupportedStatementCount: z.number(),
  coverage: z.array(
    z.object({
      feature: z.enum([
        'locations',
        'text_output',
        'actions',
        'navigation',
        'variables',
        'conditions',
        'subroutines',
        'local_jumps',
        'loops',
        'dynamic_code',
        'inventory',
        'media_and_ui',
        'runtime_events',
        'saves_and_input',
        'libraries',
      ]),
      support: z.enum(['supported', 'partial', 'unsupported']),
      occurrences: z.number(),
    }),
  ),
  warningCount: z.number(),
  errorCount: z.number(),
  issues: z.array(importIssueSchema),
}) satisfies z.ZodType<QspImportReport>;

const importSummaryShape = {
  title: z.string(),
  interactionCount: z.number(),
  triggerCount: z.number(),
  characterCount: z.number(),
  locationCount: z.number(),
  itemDefinitionCount: z.number(),
  itemInstanceCount: z.number(),
  statDefinitionCount: z.number(),
  statAssignmentCount: z.number(),
  groupCount: z.number(),
  graphDecorationCount: z.number(),
};

export const nativeStoryImportSummarySchema = z.object(
  importSummaryShape,
) satisfies z.ZodType<NativeStoryImportSummary>;
export const nativeStoryImportResultSchema = z.object({
  ...importSummaryShape,
  id: z.string(),
}) satisfies z.ZodType<NativeStoryImportResult>;

export const choiceScriptImportResponseSchema = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('confirmation_required'),
    importId: z.string(),
    report: choiceScriptImportReportSchema,
  }),
  z.object({
    status: z.literal('imported'),
    importId: z.string(),
    story: storySummarySchema,
    report: choiceScriptImportReportSchema,
  }),
]) satisfies z.ZodType<ChoiceScriptImportResponse>;

export const qspImportResponseSchema = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('confirmation_required'),
    importId: z.string(),
    report: qspImportReportSchema,
  }),
  z.object({
    status: z.literal('imported'),
    importId: z.string(),
    story: storySummarySchema,
    report: qspImportReportSchema,
  }),
]) satisfies z.ZodType<QspImportResponse>;

export const emptyResponseSchema = z.undefined();
