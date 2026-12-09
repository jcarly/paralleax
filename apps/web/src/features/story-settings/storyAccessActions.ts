import type { Dispatch, SetStateAction } from 'react';
import type { TFunction } from 'i18next';
import {
  fitStoryEditPolicy,
  getAllowedStoryEditPolicies,
  type StoryAccessConfiguration,
  type StoryAccessSettings,
  type StoryCollaboratorRole,
} from '@paralleax/shared';
import { api } from '../../api';
import { apiErrorMessage } from '../../apiErrorMessages';
import { editOptions } from './storyAccessOptions';

type TranslationFunction = TFunction;
type AccessStatus = 'idle' | 'saving' | 'saved' | 'error';
type EditPolicyChange = 'narrowed' | 'openedForEditors';

type StoryAccessActionContext = {
  storyId: string;
  access: StoryAccessConfiguration | undefined;
  pending: boolean;
  setAccess: Dispatch<SetStateAction<StoryAccessConfiguration | undefined>>;
  setPending: Dispatch<SetStateAction<boolean>>;
  setError: Dispatch<SetStateAction<string>>;
  setAccessStatus: Dispatch<SetStateAction<AccessStatus>>;
  setEditPolicyChange: Dispatch<SetStateAction<EditPolicyChange | undefined>>;
  onInaccessible?: (error: unknown) => boolean;
  t: TranslationFunction;
};

type AccessOperation = (
  operation: () => Promise<StoryAccessConfiguration>,
  fallbackError: string,
) => Promise<StoryAccessConfiguration | undefined>;

function createAccessOperationRunner(context: StoryAccessActionContext): AccessOperation {
  return async (operation, fallbackError) => {
    try {
      context.setPending(true);
      context.setError('');
      const updated = await operation();
      context.setAccess(updated);
      return updated;
    } catch (caught) {
      if (context.onInaccessible?.(caught) !== true) {
        context.setError(apiErrorMessage(caught, context.t, fallbackError));
      }
      return undefined;
    } finally {
      context.setPending(false);
    }
  };
}

function createAccessSettingUpdater(
  context: StoryAccessActionContext,
  runAccessOperation: AccessOperation,
) {
  return async <Key extends keyof StoryAccessSettings>(
    key: Key,
    value: StoryAccessSettings[Key],
  ) => {
    if (!context.access || context.pending) {
      return;
    }
    const previous = context.access;
    const changed = { ...context.access, [key]: value };
    const next = {
      ...changed,
      editPolicy: fitStoryEditPolicy(changed.visibility, changed.editPolicy),
    };
    context.setEditPolicyChange(next.editPolicy === changed.editPolicy ? undefined : 'narrowed');
    context.setAccess(next);
    context.setAccessStatus('saving');
    const updated = await runAccessOperation(
      () => api.updateStoryAccess(context.storyId, next),
      context.t('access.saveFailed'),
    );
    if (updated) {
      context.setAccessStatus('saved');
      return;
    }
    context.setAccess(previous);
    context.setEditPolicyChange(undefined);
    context.setAccessStatus('error');
  };
}

function createCollaboratorSaver(
  context: StoryAccessActionContext,
  runAccessOperation: AccessOperation,
) {
  return async (
    email: string,
    role: StoryCollaboratorRole,
    errorMessage: string,
  ): Promise<boolean> => {
    const previousEditPolicy = context.access?.editPolicy;
    const updated = await runAccessOperation(
      () => api.setStoryCollaborator(context.storyId, email.trim(), role),
      errorMessage,
    );
    if (updated && previousEditPolicy === 'owner' && updated.editPolicy === 'collaborators') {
      context.setEditPolicyChange('openedForEditors');
    }
    return Boolean(updated);
  };
}

function createCollaboratorRemover(context: StoryAccessActionContext) {
  return async (userId: string) => {
    if (!context.access || context.pending) {
      return;
    }
    try {
      context.setPending(true);
      context.setError('');
      await api.removeStoryCollaborator(context.storyId, userId);
      context.setAccess({
        ...context.access,
        collaborators: context.access.collaborators.filter((item) => item.userId !== userId),
      });
    } catch (caught) {
      if (context.onInaccessible?.(caught) !== true) {
        context.setError(apiErrorMessage(caught, context.t, context.t('access.removeFailed')));
      }
    } finally {
      context.setPending(false);
    }
  };
}

export function createStoryAccessActions(context: StoryAccessActionContext) {
  const runAccessOperation = createAccessOperationRunner(context);
  const saveCollaborator = createCollaboratorSaver(context, runAccessOperation);
  return {
    updateAccessSetting: createAccessSettingUpdater(context, runAccessOperation),
    addUser: (email: string, role: StoryCollaboratorRole) =>
      saveCollaborator(email, role, context.t('access.inviteFailed')),
    changeRole: async (email: string, role: StoryCollaboratorRole) => {
      if (context.pending) {
        return;
      }
      await saveCollaborator(email, role, context.t('access.roleUpdateFailed'));
    },
    remove: createCollaboratorRemover(context),
  };
}

export function getEditPolicyNote(
  access: StoryAccessConfiguration,
  change: EditPolicyChange | undefined,
  t: TranslationFunction,
): string | undefined {
  if (change === 'narrowed') {
    return t('access.edit.adjusted', { policy: t(`access.edit.${access.editPolicy}`) });
  }
  if (change === 'openedForEditors') {
    return t('access.edit.openedForEditors');
  }
  return getAllowedStoryEditPolicies(access.visibility).length < editOptions.length
    ? t('access.edit.limitedByReading')
    : undefined;
}
