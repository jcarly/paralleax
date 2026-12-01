import {
  getStatValueType,
  isNonEmptyString,
  type StatAssignment,
  type StatDefinition,
  type StatValue,
  type Story,
} from '@paralleax/shared';
import type { TFunction } from 'i18next';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../api';
import { apiErrorMessage } from '../apiErrorMessages';
import {
  InspectorCommentSlot,
  type InspectorSemanticCommentProps,
  type InspectorTextCommentProps,
} from '../features/comments/InspectorCommentField';
import type { StatAssignmentOwner } from '../storyStats';
import { StatDefinitionFields } from './StatDefinitionEditorFields';
import { StatValueField } from './StatValueField';

export type StatDefinitionEditorProps = {
  story: Story;
  definition: StatDefinition;
  assignedOwners: Array<{ owner: StatAssignmentOwner; assignment: StatAssignment }>;
  availableOwners: StatAssignmentOwner[];
  categorySuggestions: string[];
  error: string;
  onChange: (definition: StatDefinition) => void;
  onPatch: (id: string, patch: Partial<StatDefinition>) => Promise<void>;
  onStory: (story: Story) => void;
  onError: (message: string) => void;
  onClose: () => void;
} & InspectorTextCommentProps &
  InspectorSemanticCommentProps;

function ownerLabel(owner: StatAssignmentOwner, t: TFunction) {
  const typeLabel = t(`attributes.owner.${owner.ownerType}`);
  return isNonEmptyString(owner.ownerName) ? `${typeLabel} — ${owner.ownerName}` : typeLabel;
}

function reportAssignmentError(caught: unknown, onError: (message: string) => void, t: TFunction) {
  onError(apiErrorMessage(caught, t, t('attributes.operationFailed')));
}

function AssignmentRow({
  assignment,
  definition,
  label,
  storyId,
  onStory,
  onError,
}: {
  assignment: StatAssignment;
  definition: StatDefinition;
  label: string;
  storyId: string;
  onStory: (story: Story) => void;
  onError: (message: string) => void;
}) {
  const { t } = useTranslation();
  const [value, setValue] = useState<StatValue>(assignment.initialValue);
  const reportError = (caught: unknown) => {
    reportAssignmentError(caught, onError, t);
  };
  const saveValue = (initialValue: StatValue) => {
    void api
      .updateStatAssignment(storyId, assignment.id, { initialValue })
      .then(onStory)
      .catch(reportError);
  };
  const removeAssignment = () => {
    void api.deleteStatAssignment(storyId, assignment.id).then(onStory).catch(reportError);
  };

  return (
    <li className="attribute-assignment-row">
      <span>{label}</span>
      <StatValueField
        ariaLabel={t('attributes.initialValueFor', { owner: label })}
        valueType={getStatValueType(definition)}
        value={value}
        onChange={setValue}
        onBlur={saveValue}
      />
      <button
        aria-label={t('attributes.removeFrom', { owner: label })}
        className="ghost danger"
        type="button"
        onClick={removeAssignment}
      >
        x
      </button>
    </li>
  );
}

function AssignmentRows({
  assignedOwners,
  definition,
  story,
  onStory,
  onError,
}: Pick<
  StatDefinitionEditorProps,
  'assignedOwners' | 'definition' | 'story' | 'onStory' | 'onError'
>) {
  const { t } = useTranslation();
  if (assignedOwners.length === 0) {
    return <p className="hint">{t('attributes.noAssignments')}</p>;
  }
  return (
    <ul className="attribute-assignment-list">
      {assignedOwners.map(({ owner, assignment }) => (
        <AssignmentRow
          assignment={assignment}
          definition={definition}
          key={assignment.id}
          label={ownerLabel(owner, t)}
          onError={onError}
          onStory={onStory}
          storyId={story.id}
        />
      ))}
    </ul>
  );
}

function AssignmentOwnerSelect({
  availableOwners,
  ownerKey,
  setOwnerKey,
}: Pick<StatDefinitionEditorProps, 'availableOwners'> & {
  ownerKey: string;
  setOwnerKey: (ownerKey: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <label className="form-field form-field--compact">
      {t('attributes.ownerLabel')}
      <select
        className="form-control form-control--compact"
        value={ownerKey}
        onChange={(event) => {
          setOwnerKey(event.target.value);
        }}
      >
        {availableOwners.map((owner) => {
          const key = `${owner.ownerType}:${owner.ownerId ?? ''}`;
          return (
            <option key={key} value={key}>
              {ownerLabel(owner, t)}
            </option>
          );
        })}
      </select>
    </label>
  );
}

function AssignmentInitialValue({
  definition,
  initialValue,
  setInitialValue,
}: Pick<StatDefinitionEditorProps, 'definition'> & {
  initialValue: StatValue;
  setInitialValue: (value: StatValue) => void;
}) {
  const { t } = useTranslation();
  return (
    <label className="form-field form-field--compact">
      {t('attributes.initialValue')}
      <StatValueField
        ariaLabel={t('attributes.initialValue')}
        valueType={getStatValueType(definition)}
        value={initialValue}
        onChange={(nextValue) => {
          setInitialValue(nextValue);
        }}
      />
    </label>
  );
}

function CreateAssignmentButton({
  definition,
  selectedOwner,
  initialValue,
  story,
  onStory,
  onError,
}: Pick<StatDefinitionEditorProps, 'definition' | 'story' | 'onStory' | 'onError'> & {
  selectedOwner: StatAssignmentOwner;
  initialValue: StatValue;
}) {
  const { t } = useTranslation();
  const createAssignment = () => {
    void api
      .createStatAssignment(story.id, {
        statDefinitionId: definition.id,
        ownerType: selectedOwner.ownerType,
        ...(isNonEmptyString(selectedOwner.ownerId) ? { ownerId: selectedOwner.ownerId } : {}),
        initialValue,
      })
      .then(onStory)
      .catch((caught: unknown) => {
        onError(apiErrorMessage(caught, t, t('attributes.operationFailed')));
      });
  };
  return (
    <button className="secondary" type="button" onClick={createAssignment}>
      {t('attributes.assign')}
    </button>
  );
}

function AssignmentCreator({
  availableOwners,
  definition,
  story,
  onStory,
  onError,
}: Pick<
  StatDefinitionEditorProps,
  'availableOwners' | 'definition' | 'story' | 'onStory' | 'onError'
>) {
  const [ownerKey, setOwnerKey] = useState(() => {
    const firstOwner = availableOwners.at(0);
    return firstOwner === undefined ? '' : `${firstOwner.ownerType}:${firstOwner.ownerId ?? ''}`;
  });
  const [initialValue, setInitialValue] = useState<StatValue>(() => defaultValue(definition));
  const selectedOwner =
    availableOwners.find((owner) => `${owner.ownerType}:${owner.ownerId ?? ''}` === ownerKey) ??
    availableOwners.at(0);
  if (selectedOwner === undefined) {
    return null;
  }
  return (
    <div className="attribute-assignment-create">
      <AssignmentOwnerSelect
        availableOwners={availableOwners}
        ownerKey={ownerKey}
        setOwnerKey={setOwnerKey}
      />
      <AssignmentInitialValue
        definition={definition}
        initialValue={initialValue}
        setInitialValue={setInitialValue}
      />
      <CreateAssignmentButton
        definition={definition}
        initialValue={initialValue}
        onError={onError}
        onStory={onStory}
        selectedOwner={selectedOwner}
        story={story}
      />
    </div>
  );
}

function DefinitionAssignments({
  assignedOwners,
  availableOwners,
  definition,
  story,
  onStory,
  onError,
  semanticCommentCounts,
  onOpenSemanticComments,
}: Pick<
  StatDefinitionEditorProps,
  | 'assignedOwners'
  | 'availableOwners'
  | 'definition'
  | 'story'
  | 'onStory'
  | 'onError'
  | 'semanticCommentCounts'
  | 'onOpenSemanticComments'
>) {
  const { t } = useTranslation();
  return (
    <InspectorCommentSlot
      slot={{ kind: 'section', section: 'assignments' }}
      label={t('attributes.assignmentsTitle')}
      semanticCommentCounts={semanticCommentCounts}
      onOpenSemanticComments={onOpenSemanticComments}
    >
      <div className="inspector-section-header editor-heading-row">
        <h3>{t('attributes.assignmentsTitle')}</h3>
      </div>
      <AssignmentRows
        assignedOwners={assignedOwners}
        definition={definition}
        onError={onError}
        onStory={onStory}
        story={story}
      />
      <AssignmentCreator
        availableOwners={availableOwners}
        definition={definition}
        onError={onError}
        onStory={onStory}
        story={story}
      />
    </InspectorCommentSlot>
  );
}

function DeleteStatDefinitionButton({
  definition,
  story,
  onClose,
  onStory,
  onError,
}: Pick<StatDefinitionEditorProps, 'definition' | 'story' | 'onClose' | 'onStory' | 'onError'>) {
  const { t } = useTranslation();
  const deleteDefinition = () => {
    if (!window.confirm(t('attributes.deleteConfirm', { name: definition.name }))) {
      return;
    }
    void api
      .deleteStatDefinition(story.id, definition.id)
      .then((next) => {
        onStory(next);
        onClose();
      })
      .catch((caught: unknown) => {
        onError(apiErrorMessage(caught, t, t('attributes.operationFailed')));
      });
  };
  return (
    <button className="ghost danger" type="button" onClick={deleteDefinition}>
      {t('attributes.deleteDefinition')}
    </button>
  );
}

function defaultValue(definition: StatDefinition): StatValue {
  const valueType = getStatValueType(definition);
  if (valueType === 'number') {
    return 0;
  }
  if (valueType === 'boolean') {
    return false;
  }
  return '';
}

export function StatDefinitionEditor(props: StatDefinitionEditorProps) {
  const { t } = useTranslation();
  return (
    <div>
      <h3>{t('attributes.inspectorTitle')}</h3>
      <StatDefinitionFields {...props} />
      <DefinitionAssignments {...props} />
      <DeleteStatDefinitionButton {...props} />
    </div>
  );
}
