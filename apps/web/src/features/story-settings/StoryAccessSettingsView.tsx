import { useTranslation } from 'react-i18next';
import {
  getAllowedStoryEditPolicies,
  type StoryAccessConfiguration,
  type StoryAccessSettings,
  type StoryCollaboratorRole,
} from '@paralleax/shared';
import { commentOptions, editOptions, visibilityOptions } from './storyAccessOptions';
import { FieldHelpTooltip } from '../../components/FieldHelpTooltip';
import { CollaboratorInviteForm } from './CollaboratorInviteForm';
import { AccessPolicyField } from './AccessPolicyField';

type AccessStatus = 'idle' | 'saving' | 'saved' | 'error';

type StoryAccessSettingsViewProps = {
  access: StoryAccessConfiguration;
  pending: boolean;
  error: string;
  status: AccessStatus;
  policyNote?: string;
  updateAccessSetting: <Key extends keyof StoryAccessSettings>(
    key: Key,
    value: StoryAccessSettings[Key],
  ) => Promise<void>;
  addUser: (email: string, role: StoryCollaboratorRole) => Promise<boolean>;
  changeRole: (email: string, role: StoryCollaboratorRole) => Promise<void>;
  remove: (userId: string) => Promise<void>;
};

export function StoryAccessSettingsView(props: StoryAccessSettingsViewProps) {
  return (
    <div className="settings-grid story-access-settings">
      <GeneralAccessCard
        access={props.access}
        pending={props.pending}
        status={props.status}
        policyNote={props.policyNote}
        onChange={props.updateAccessSetting}
      />
      <CollaboratorsCard
        access={props.access}
        pending={props.pending}
        error={props.error}
        onInvite={props.addUser}
        onChangeRole={props.changeRole}
        onRemove={props.remove}
      />
    </div>
  );
}

function GeneralAccessCard({
  access,
  pending,
  status,
  policyNote,
  onChange,
}: Pick<StoryAccessSettingsViewProps, 'access' | 'pending' | 'status' | 'policyNote'> & {
  onChange: StoryAccessSettingsViewProps['updateAccessSetting'];
}) {
  const { t } = useTranslation();
  return (
    <section className="settings-card">
      <h3>{t('access.general')}</h3>
      <p>{t('access.owner', { email: `${access.owner.displayName} · ${access.owner.email}` })}</p>
      <AccessPolicyFields
        access={access}
        pending={pending}
        policyNote={policyNote}
        onChange={onChange}
      />
      <AccessPolicyStatus status={status} />
    </section>
  );
}

function AccessPolicyFields({
  access,
  pending,
  policyNote,
  onChange,
}: Pick<StoryAccessSettingsViewProps, 'access' | 'pending' | 'policyNote'> & {
  onChange: StoryAccessSettingsViewProps['updateAccessSetting'];
}) {
  return (
    <>
      <AccessPolicyField
        id="story-access-visibility"
        policy="visibility"
        options={visibilityOptions}
        value={access.visibility}
        disabled={pending}
        onChange={(value) => void onChange('visibility', value)}
      />
      <AccessPolicyField
        id="story-access-edit"
        policy="edit"
        options={editOptions}
        value={access.editPolicy}
        disabled={pending}
        allowedOptions={getAllowedStoryEditOptions(access)}
        note={policyNote}
        onChange={(value) => void onChange('editPolicy', value)}
      />
      <AccessPolicyField
        id="story-access-comments"
        policy="comments"
        options={commentOptions}
        value={access.commentPolicy}
        disabled={pending}
        onChange={(value) => void onChange('commentPolicy', value)}
      />
    </>
  );
}

function getAllowedStoryEditOptions(access: StoryAccessConfiguration) {
  return getAllowedStoryEditPolicies(access.visibility);
}

function AccessPolicyStatus({ status }: { status: AccessStatus }) {
  const { t } = useTranslation();
  if (status === 'saving') {
    return (
      <p className="product-help" role="status">
        {t('access.saving')}
      </p>
    );
  }
  return status === 'saved' ? (
    <p className="form-success" role="status">
      {t('access.saved')}
    </p>
  ) : null;
}

function CollaboratorsCard({
  access,
  pending,
  error,
  onInvite,
  onChangeRole,
  onRemove,
}: Pick<StoryAccessSettingsViewProps, 'access' | 'pending' | 'error'> & {
  onInvite: StoryAccessSettingsViewProps['addUser'];
  onChangeRole: StoryAccessSettingsViewProps['changeRole'];
  onRemove: StoryAccessSettingsViewProps['remove'];
}) {
  const { t } = useTranslation();
  return (
    <section className="settings-card">
      <div className="field-heading-with-help">
        <h3>{t('access.collaborators')}</h3>
        <FieldHelpTooltip label={t('access.collaborators')} help={t('access.collaboratorsHelp')} />
      </div>
      <CollaboratorInviteForm
        collaborators={access.collaborators}
        pending={pending}
        onInvite={onInvite}
      />
      <ul className="access-list">
        {access.collaborators.map((collaborator) => (
          <CollaboratorEntry
            key={collaborator.userId}
            collaborator={collaborator}
            pending={pending}
            onChangeRole={onChangeRole}
            onRemove={onRemove}
          />
        ))}
      </ul>
      {error ? (
        <p className="library-error" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}

function CollaboratorEntry({
  collaborator,
  pending,
  onChangeRole,
  onRemove,
}: {
  collaborator: StoryAccessConfiguration['collaborators'][number];
  pending: boolean;
  onChangeRole: StoryAccessSettingsViewProps['changeRole'];
  onRemove: StoryAccessSettingsViewProps['remove'];
}) {
  const { t } = useTranslation();
  return (
    <li>
      <span className="access-collaborator-identity">
        <b>{collaborator.displayName}</b>
        <span>{collaborator.email}</span>
      </span>
      <CollaboratorRoleField
        collaborator={collaborator}
        pending={pending}
        onChangeRole={onChangeRole}
      />
      <button
        className="product-ghost danger-text compact"
        disabled={pending}
        onClick={() => void onRemove(collaborator.userId)}
      >
        {t('access.remove')}
      </button>
    </li>
  );
}

function CollaboratorRoleField({
  collaborator,
  pending,
  onChangeRole,
}: {
  collaborator: StoryAccessConfiguration['collaborators'][number];
  pending: boolean;
  onChangeRole: StoryAccessSettingsViewProps['changeRole'];
}) {
  const { t } = useTranslation();
  return (
    <label className="access-collaborator-role form-field form-field--compact">
      <span>{t('access.roleFor', { name: collaborator.displayName })}</span>
      <select
        className="form-control form-control--compact"
        value={collaborator.role}
        disabled={pending}
        onChange={(event) => {
          const role = getCollaboratorRole(event.currentTarget.value);
          if (role !== undefined) {
            void onChangeRole(collaborator.email, role);
          }
        }}
      >
        <option value="viewer">{t('access.role.viewer')}</option>
        <option value="editor">{t('access.role.editor')}</option>
      </select>
    </label>
  );
}

function getCollaboratorRole(value: string): StoryCollaboratorRole | undefined {
  return value === 'viewer' || value === 'editor' ? value : undefined;
}
