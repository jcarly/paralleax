import {
  isNonEmptyString,
  STORY_EDITOR_PAGE_SIZE,
  STORY_LIST_PAGE_SIZE,
  type ChoiceScriptSourceFile,
  type QspSourceFormat,
  type NativeStoryImportSummary,
  type NativeStoryImportResult,
  type CommentAnchor,
  type CreateReaderSaveInput,
  type PaginatedResult,
  type ReaderProgress,
  type ReaderAutosaveMode,
  type ReaderSave,
  type ReaderSaveSummary,
  type SaveReaderProgressInput,
  type StoryEditorBootstrap,
  type StoryEditorContextPage,
  type StoryEditorInteractionContentPage,
  type StoryEditorInteractionPage,
  type StoryEditorTriggerContentPage,
  type StoryEditorTriggerPage,
  type StoryHistory,
  type StoryHistoryMutationResult,
  type StoryGraphPositionUpdates,
  type StoryMutationMetadata,
  type StoryRuntimeBootstrap,
  type StoryRuntimeContextPage,
  type StoryRuntimeSlice,
  type StoryRuntimeSliceRequest,
  type StoryCommentThread,
  type Story,
  type StorySummary,
  type StoryListOptions,
  type UpdateStoryInput,
  type StoryAccessConfiguration,
  type StoryAccessSettings,
  type StoryCollaboratorRole,
  type UserRole,
} from '@paralleax/shared';
import type {
  AuthUser,
  ChoiceScriptImportResponse,
  ManagedUser,
  QspImportResponse,
  RegistrationResult,
  UnlimitedQspImportInput,
} from './api.types.js';
export type {
  AuthUser,
  ChoiceScriptImportResponse,
  ManagedUser,
  QspImportResponse,
  RegistrationResult,
  StoryImportResponse,
  UnlimitedQspImportInput,
} from './api.types.js';

export { ApiError } from './apiTransport';
import * as apiResponseSchemas from './apiResponseSchemas.js';
import { request, uploadBinary } from './apiTransport';

function readerProgressPath(storyId: string, mode: ReaderAutosaveMode): string {
  return `/stories/${storyId}/progress${mode === 'simulation' ? '/simulation' : ''}`;
}

function paginationPath(path: string, page: number, pageSize: number): string {
  const search = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  return `${path}?${search.toString()}`;
}

function storyListPath(path: string, options: Partial<StoryListOptions>): string {
  const search = new URLSearchParams({
    page: String(options.page ?? 1),
    pageSize: String(options.pageSize ?? STORY_LIST_PAGE_SIZE),
    filter: options.filter ?? 'all',
    sort: options.sort ?? 'updated',
  });
  const query = options.query?.trim();
  if (isNonEmptyString(query)) {
    search.set('query', query);
  }
  return `${path}?${search.toString()}`;
}

import { storyMutationApi } from './apiStoryMutations';

export const api = {
  me: () => request<AuthUser>('/auth/me', undefined, apiResponseSchemas.authUserSchema),
  register: (email: string, password: string, displayName: string) =>
    request<RegistrationResult>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, displayName }),
    }, apiResponseSchemas.registrationResultSchema),
  login: (email: string, password: string) =>
    request<AuthUser>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }, apiResponseSchemas.authUserSchema),
  verifyEmail: (token: string) =>
    request<AuthUser>('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    }, apiResponseSchemas.authUserSchema),
  resendVerification: (email: string) =>
    request<void>('/auth/resend-verification', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }, apiResponseSchemas.emptyResponseSchema),
  requestPasswordReset: (email: string) =>
    request<void>('/auth/password-reset', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }, apiResponseSchemas.emptyResponseSchema),
  resetPassword: (token: string, password: string) =>
    request<AuthUser>('/auth/password-reset/confirm', {
      method: 'POST',
      body: JSON.stringify({ token, password }),
    }, apiResponseSchemas.authUserSchema),
  logout: () => request<void>('/auth/logout', { method: 'POST' }, apiResponseSchemas.emptyResponseSchema),
  updateCurrentUser: (displayName: string) =>
    request<AuthUser>('/auth/me', {
      method: 'PATCH',
      body: JSON.stringify({ displayName }),
    }, apiResponseSchemas.authUserSchema),
  changePassword: (currentPassword: string, password: string) =>
    request<AuthUser>('/auth/me/password', {
      method: 'PATCH',
      body: JSON.stringify({ currentPassword, password }),
    }, apiResponseSchemas.authUserSchema),
  revokeOtherSessions: () => request<void>('/auth/sessions/revoke-others', { method: 'POST' }, apiResponseSchemas.emptyResponseSchema),
  listUsers: () => request<ManagedUser[]>('/admin/users', undefined, apiResponseSchemas.managedUserArraySchema),
  updateUserRole: (id: string, role: UserRole) =>
    request<ManagedUser>(`/admin/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }, apiResponseSchemas.managedUserSchema),
  listStories: (options: Partial<StoryListOptions> = {}) =>
    request<PaginatedResult<StorySummary>>(storyListPath('/stories', options), undefined, apiResponseSchemas.storySummaryPageSchema),
  listPublicStories: (options: Partial<StoryListOptions> = {}) =>
    request<PaginatedResult<StorySummary>>(storyListPath('/stories/public', options), undefined, apiResponseSchemas.storySummaryPageSchema),
  getStory: (id: string) => request<Story>(`/stories/${id}`, undefined, apiResponseSchemas.storySchema),
  getStoryRuntimeBootstrap: (id: string) =>
    request<StoryRuntimeBootstrap>(`/stories/${id}/runtime`, undefined, apiResponseSchemas.storyEditorBootstrapSchema),
  getStoryRuntimeContextPage: (id: string, page: number, pageSize = STORY_EDITOR_PAGE_SIZE) =>
    request<StoryRuntimeContextPage>(
      paginationPath(`/stories/${id}/runtime/context`, page, pageSize), undefined, apiResponseSchemas.storyEditorContextPageSchema,
    ),
  getStoryRuntimeSlice: (id: string, input: Partial<StoryRuntimeSliceRequest> = {}) =>
    request<StoryRuntimeSlice>(`/stories/${id}/runtime/slice`, {
      method: 'POST',
      body: JSON.stringify({
        ...(isNonEmptyString(input.currentInteractionId)
          ? { currentInteractionId: input.currentInteractionId }
          : {}),
        ...(input.interactionIds ? { interactionIds: input.interactionIds } : {}),
        ...(input.includeOptions !== undefined ? { includeOptions: input.includeOptions } : {}),
        page: input.page ?? 1,
        pageSize: input.pageSize ?? STORY_EDITOR_PAGE_SIZE,
      }),
    }, apiResponseSchemas.storyRuntimeSliceSchema),
  getStoryEditorBootstrap: (id: string) => request<StoryEditorBootstrap>(`/stories/${id}/editor`, undefined, apiResponseSchemas.storyEditorBootstrapSchema),
  getStoryEditorContextPage: (id: string, page: number, pageSize = STORY_EDITOR_PAGE_SIZE) =>
    request<StoryEditorContextPage>(
      paginationPath(`/stories/${id}/editor/context`, page, pageSize), undefined, apiResponseSchemas.storyEditorContextPageSchema,
    ),
  getStoryEditorInteractionPage: (id: string, page: number, pageSize = STORY_EDITOR_PAGE_SIZE) =>
    request<StoryEditorInteractionPage>(
      paginationPath(`/stories/${id}/editor/interactions`, page, pageSize), undefined, apiResponseSchemas.storyEditorInteractionPageSchema,
    ),
  getStoryEditorTriggerPage: (id: string, page: number, pageSize = STORY_EDITOR_PAGE_SIZE) =>
    request<StoryEditorTriggerPage>(
      paginationPath(`/stories/${id}/editor/triggers`, page, pageSize), undefined, apiResponseSchemas.storyEditorTriggerPageSchema,
    ),
  getStoryEditorInteractionContentPage: (
    id: string,
    page: number,
    pageSize = STORY_EDITOR_PAGE_SIZE,
  ) =>
    request<StoryEditorInteractionContentPage>(
      paginationPath(`/stories/${id}/editor/content/interactions`, page, pageSize), undefined, apiResponseSchemas.storyEditorInteractionContentPageSchema,
    ),
  getStoryEditorTriggerContentPage: (id: string, page: number, pageSize = STORY_EDITOR_PAGE_SIZE) =>
    request<StoryEditorTriggerContentPage>(
      paginationPath(`/stories/${id}/editor/content/triggers`, page, pageSize), undefined, apiResponseSchemas.storyEditorTriggerContentPageSchema,
    ),
  getStoryHistory: (id: string) => request<StoryHistory>(`/stories/${id}/history`, undefined, apiResponseSchemas.storyHistorySchema),
  undoStoryChange: (id: string) =>
    request<StoryHistoryMutationResult>(`/stories/${id}/history/undo`, { method: 'POST' }, apiResponseSchemas.storyHistoryMutationResultSchema),
  redoStoryChange: (id: string) =>
    request<StoryHistoryMutationResult>(`/stories/${id}/history/redo`, { method: 'POST' }, apiResponseSchemas.storyHistoryMutationResultSchema),
  getStoryAccess: (id: string) => request<StoryAccessConfiguration>(`/stories/${id}/access`, undefined, apiResponseSchemas.storyAccessConfigurationSchema),
  updateStoryAccess: (id: string, settings: StoryAccessSettings) =>
    request<StoryAccessConfiguration>(`/stories/${id}/access`, {
      method: 'PATCH',
      body: JSON.stringify({
        visibility: settings.visibility,
        editPolicy: settings.editPolicy,
        commentPolicy: settings.commentPolicy,
      }),
    }, apiResponseSchemas.storyAccessConfigurationSchema),
  setStoryCollaborator: (id: string, email: string, role: StoryCollaboratorRole) =>
    request<StoryAccessConfiguration>(`/stories/${id}/access/collaborators`, {
      method: 'POST',
      body: JSON.stringify({ email, role }),
    }, apiResponseSchemas.storyAccessConfigurationSchema),
  removeStoryCollaborator: (id: string, userId: string) =>
    request<void>(`/stories/${id}/access/collaborators/${userId}`, { method: 'DELETE' }, apiResponseSchemas.emptyResponseSchema),
  getReaderProgress: (storyId: string, mode: ReaderAutosaveMode = 'reader') =>
    request<{ progress: ReaderProgress | null }>(readerProgressPath(storyId, mode), undefined, apiResponseSchemas.readerProgressEnvelopeSchema).then(
      ({ progress }) => progress,
    ),
  saveReaderProgress: (
    storyId: string,
    input: SaveReaderProgressInput,
    mode: ReaderAutosaveMode = 'reader',
  ) =>
    request<ReaderProgress>(readerProgressPath(storyId, mode), {
      method: 'PATCH',
      body: JSON.stringify(input),
    }, apiResponseSchemas.readerProgressSchema),
  deleteReaderProgress: (storyId: string, mode: ReaderAutosaveMode = 'reader') =>
    request<void>(readerProgressPath(storyId, mode), { method: 'DELETE' }, apiResponseSchemas.emptyResponseSchema),
  listReaderSaves: (storyId: string) =>
    request<ReaderSaveSummary[]>(`/stories/${storyId}/progress/saves`, undefined, apiResponseSchemas.readerSaveSummaryArraySchema),
  getReaderSave: (storyId: string, saveId: string) =>
    request<ReaderSave>(`/stories/${storyId}/progress/saves/${saveId}`, undefined, apiResponseSchemas.readerSaveSchema),
  createReaderSave: (storyId: string, input: CreateReaderSaveInput) =>
    request<ReaderSave>(`/stories/${storyId}/progress/saves`, {
      method: 'POST',
      body: JSON.stringify(input),
    }, apiResponseSchemas.readerSaveSchema),
  updateReaderSave: (storyId: string, saveId: string, input: CreateReaderSaveInput) =>
    request<ReaderSave>(`/stories/${storyId}/progress/saves/${saveId}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }, apiResponseSchemas.readerSaveSchema),
  deleteReaderSave: (storyId: string, saveId: string) =>
    request<void>(`/stories/${storyId}/progress/saves/${saveId}`, { method: 'DELETE' }, apiResponseSchemas.emptyResponseSchema),
  createStory: (title: string) =>
    request<Story>('/stories', { method: 'POST', body: JSON.stringify({ title }) }, apiResponseSchemas.storySchema),
  createDemoStories: () =>
    request<Story[]>('/stories/demo', { method: 'POST', body: JSON.stringify({}) }, apiResponseSchemas.storyArraySchema),
  importChoiceScript: (
    files: ChoiceScriptSourceFile[],
    confirmWarnings = false,
    signal?: AbortSignal,
  ) =>
    request<ChoiceScriptImportResponse>('/stories/imports/choicescript', {
      method: 'POST',
      body: JSON.stringify({ files, ...(confirmWarnings ? { confirmWarnings: true } : {}) }),
      ...(signal ? { signal } : {}),
    }, apiResponseSchemas.choiceScriptImportResponseSchema),
  previewNativeStory: (file: Blob, signal?: AbortSignal) =>
    uploadBinary<NativeStoryImportSummary>(
      '/stories/imports/native/preview',
      file, apiResponseSchemas.nativeStoryImportSummarySchema,
      undefined,
      signal,
    ),
  importNativeStory: (file: Blob, signal?: AbortSignal) =>
    uploadBinary<NativeStoryImportResult>('/stories/imports/native', file, apiResponseSchemas.nativeStoryImportResultSchema, undefined, signal),
  importQsp: (
    file: { name: string; format: QspSourceFormat; contentBase64: string },
    confirmWarnings = false,
    progressId?: string,
    signal?: AbortSignal,
  ) =>
    request<QspImportResponse>('/stories/imports/qsp', {
      method: 'POST',
      body: JSON.stringify({
        file,
        ...(confirmWarnings ? { confirmWarnings: true } : {}),
        ...(isNonEmptyString(progressId) ? { progressId } : {}),
      }),
      signal,
    }, apiResponseSchemas.qspImportResponseSchema),
  importUnlimitedQsp: ({
    file,
    onUploadProgress,
    confirmWarnings = false,
    progressId,
    signal,
  }: UnlimitedQspImportInput) =>
    uploadBinary<QspImportResponse>(
      `/stories/imports/qsp/admin?name=${encodeURIComponent(file.name)}&format=${file.format}${confirmWarnings ? '&confirmWarnings=true' : ''}${isNonEmptyString(progressId) ? `&progressId=${encodeURIComponent(progressId)}` : ''}`,
      file.content, apiResponseSchemas.qspImportResponseSchema,
      onUploadProgress,
      signal,
    ),
  renameStory: (id: string, title: string) =>
    request<Story>(`/stories/${id}`, { method: 'PATCH', body: JSON.stringify({ title }) }, apiResponseSchemas.storySchema),
  updateStory: (id: string, input: UpdateStoryInput) =>
    request<Story>(`/stories/${id}`, { method: 'PATCH', body: JSON.stringify(input) }, apiResponseSchemas.storySchema),
  deleteStory: (id: string) => request<void>(`/stories/${id}`, { method: 'DELETE' }, apiResponseSchemas.emptyResponseSchema),
  updateStoryGraphPositions: (id: string, input: StoryGraphPositionUpdates) =>
    request<StoryMutationMetadata>(`/stories/${id}/graph/positions`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }, apiResponseSchemas.storyMutationMetadataSchema),
  listCommentThreads: (storyId: string, includeDeleted = false) =>
    request<StoryCommentThread[]>(
      `/stories/${storyId}/comment-threads${includeDeleted ? '?includeDeleted=true' : ''}`, undefined, apiResponseSchemas.storyCommentThreadArraySchema,
    ),
  createCommentThread: (storyId: string, anchor: CommentAnchor, body: string) =>
    request<StoryCommentThread>(`/stories/${storyId}/comment-threads`, {
      method: 'POST',
      body: JSON.stringify({ anchor, body }),
    }, apiResponseSchemas.storyCommentThreadSchema),
  addCommentMessage: (storyId: string, threadId: string, body: string) =>
    request<StoryCommentThread>(`/stories/${storyId}/comment-threads/${threadId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    }, apiResponseSchemas.storyCommentThreadSchema),
  updateCommentThreadStatus: (
    storyId: string,
    threadId: string,
    status: StoryCommentThread['status'],
  ) =>
    request<StoryCommentThread>(`/stories/${storyId}/comment-threads/${threadId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }, apiResponseSchemas.storyCommentThreadSchema),
  updateCommentThreadAnchor: (storyId: string, threadId: string, anchor: CommentAnchor) =>
    request<StoryCommentThread>(`/stories/${storyId}/comment-threads/${threadId}/anchor`, {
      method: 'PATCH',
      body: JSON.stringify({ anchor }),
    }, apiResponseSchemas.storyCommentThreadSchema),
  deleteCommentThread: (storyId: string, threadId: string) =>
    request<StoryCommentThread>(`/stories/${storyId}/comment-threads/${threadId}`, {
      method: 'DELETE',
    }, apiResponseSchemas.storyCommentThreadSchema),
  restoreCommentThread: (storyId: string, threadId: string) =>
    request<StoryCommentThread>(`/stories/${storyId}/comment-threads/${threadId}/restore`, {
      method: 'PATCH',
    }, apiResponseSchemas.storyCommentThreadSchema),
  ...storyMutationApi,
};
