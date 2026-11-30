import { type CreateStatDefinitionInput, type StatDefinition, type Story } from '@paralleax/shared';
import type { TFunction } from 'i18next';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { apiErrorMessage } from '../apiErrorMessages';
import {
  type InspectorSemanticCommentProps,
  type InspectorTextCommentProps,
} from '../features/comments/InspectorCommentField';
import { getStatAssignmentOwners } from '../storyStats';
import { StatDefinitionEditor } from './StatDefinitionEditor';

function isStatDefinitionValueType(value: string): value is 'number' | 'boolean' | 'string' {
  return value === 'number' || value === 'boolean' || value === 'string';
}

function submitDefinition({
  event,
  name,
  valueType,
  onCreate,
  onError,
  t,
}: {
  event: FormEvent<HTMLFormElement>;
  name: string;
  valueType: 'number' | 'boolean' | 'string';
  onCreate: (input: CreateStatDefinitionInput) => Promise<string | undefined>;
  onError: (message: string) => void;
  t: TFunction;
}) {
  event.preventDefault();
  void onCreate({ name, valueType }).catch((caught: unknown) => {
    onError(apiErrorMessage(caught, t, t('attributes.operationFailed')));
  });
}

function DefinitionValueTypeSelect({
  valueType,
  onChange,
}: {
  valueType: 'number' | 'boolean' | 'string';
  onChange: (valueType: 'number' | 'boolean' | 'string') => void;
}) {
  const { t } = useTranslation();
  return (
    <label className="form-field form-field--compact">
      {t('attributes.valueType')}
      <select
        className="form-control form-control--compact"
        value={valueType}
        onChange={(event) => {
          if (isStatDefinitionValueType(event.target.value)) {
            onChange(event.target.value);
          }
        }}
      >
        <option value="number">{t('attributes.type.number')}</option>
        <option value="boolean">{t('attributes.type.boolean')}</option>
        <option value="string">{t('attributes.type.string')}</option>
      </select>
    </label>
  );
}

type StatDefinitionInspectorProps = {
  story: Story;
  statDefinition?: StatDefinition;
  creating?: boolean;
  categorySuggestions?: string[];
  onChange: (next: StatDefinition) => void;
  onPatch: (
    id: string,
    patch: { name?: string; category?: string; imageUrl?: string; changePerHour?: number },
  ) => Promise<void>;
  onCreate: (input: CreateStatDefinitionInput) => Promise<string | undefined>;
  onStory: (story: Story) => void;
  onClose: () => void;
} & InspectorTextCommentProps &
  InspectorSemanticCommentProps;

function CreateDefinitionForm({
  onCreate,
  onCancel,
  onError,
}: {
  onCreate: (input: CreateStatDefinitionInput) => Promise<string | undefined>;
  onCancel: () => void;
  onError: (message: string) => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [valueType, setValueType] = useState<'number' | 'boolean' | 'string'>('number');
  return (
    <form
      className="attribute-definition-create"
      onSubmit={(event) => {
        submitDefinition({ event, name, valueType, onCreate, onError, t });
      }}
    >
      <label className="form-field form-field--compact">
        {t('attributes.name')}
        <input
          className="form-control form-control--compact"
          required
          value={name}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
      </label>
      <DefinitionValueTypeSelect valueType={valueType} onChange={setValueType} />
      <div className="attribute-definition-create-actions">
        <button type="submit">{t('attributes.create')}</button>
        <button className="ghost" type="button" onClick={onCancel}>
          {t('attributes.cancel')}
        </button>
      </div>
    </form>
  );
}

function getDefinitionOwnerLists(story: Story, definition: StatDefinition) {
  const owners = getStatAssignmentOwners(story);
  const assignedOwners = owners.flatMap((owner) =>
    owner.assignments
      .filter(({ statDefinitionId }) => statDefinitionId === definition.id)
      .map((assignment) => ({ owner, assignment })),
  );
  const availableOwners = owners.filter(
    (owner) =>
      !owner.assignments.some(({ statDefinitionId }) => statDefinitionId === definition.id),
  );
  return { assignedOwners, availableOwners };
}

function NewStatDefinitionForm({
  onCreate,
  onClose,
  error,
  onError,
}: Pick<StatDefinitionInspectorProps, 'onCreate' | 'onClose'> & {
  error: string;
  onError: (message: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div>
      <h3>{t('attributes.addDefinition')}</h3>
      {error ? <p className="error">{error}</p> : null}
      <CreateDefinitionForm onCancel={onClose} onCreate={onCreate} onError={onError} />
    </div>
  );
}

type ExistingStatDefinitionProps = Omit<StatDefinitionInspectorProps, 'statDefinition'> & {
  definition: StatDefinition;
  error: string;
  onError: (message: string) => void;
};

function ExistingStatDefinitionEditor(props: ExistingStatDefinitionProps) {
  const { assignedOwners, availableOwners } = getDefinitionOwnerLists(
    props.story,
    props.definition,
  );
  return (
    <StatDefinitionEditor
      {...props}
      assignedOwners={assignedOwners}
      availableOwners={availableOwners}
      categorySuggestions={props.categorySuggestions ?? []}
    />
  );
}

export function StatDefinitionInspector(props: StatDefinitionInspectorProps) {
  const [error, setError] = useState('');
  if (props.creating === true) {
    return (
      <NewStatDefinitionForm
        error={error}
        onClose={props.onClose}
        onCreate={props.onCreate}
        onError={setError}
      />
    );
  }
  const definition = props.statDefinition;
  if (definition === undefined) {
    return null;
  }
  return (
    <ExistingStatDefinitionEditor
      {...props}
      definition={definition}
      error={error}
      onError={setError}
    />
  );
}
