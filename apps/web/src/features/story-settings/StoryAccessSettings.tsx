import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createStoryAccessActions, getEditPolicyNote } from './storyAccessActions';
import { useStoryAccessState } from './storyAccessState';
import { StoryAccessSettingsView } from './StoryAccessSettingsView';

interface StoryAccessSettingsProps {
  storyId: string;
  onInaccessible?: (error: unknown) => boolean;
}

type AccessStatus = 'idle' | 'saving' | 'saved' | 'error';
type EditPolicyChange = 'narrowed' | 'openedForEditors';

export function StoryAccessSettings({ storyId, onInaccessible }: StoryAccessSettingsProps) {
  const { t } = useTranslation();
  const { access, setAccess, error, setError } = useStoryAccessState(storyId, onInaccessible, t);
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<AccessStatus>('idle');
  const [policyChange, setPolicyChange] = useState<EditPolicyChange>();
  const actions = createStoryAccessActions({
    storyId,
    access,
    pending,
    setAccess,
    setPending,
    setError,
    setAccessStatus: setStatus,
    setEditPolicyChange: setPolicyChange,
    onInaccessible,
    t,
  });
  if (error && !access) {
    return (
      <p className="library-error" role="alert">
        {error}
      </p>
    );
  }
  if (!access) {
    return <p>{t('access.loading')}</p>;
  }
  return (
    <StoryAccessSettingsView
      access={access}
      pending={pending}
      error={error}
      status={status}
      policyNote={getEditPolicyNote(access, policyChange, t)}
      {...actions}
    />
  );
}
