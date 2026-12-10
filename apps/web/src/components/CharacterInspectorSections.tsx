import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  isNonEmptyString,
  type Character,
  type StatDefinition,
  getStatValueType,
} from '@paralleax/shared';
import {
  InspectorCommentField,
  InspectorCommentSlot,
} from '../features/comments/InspectorCommentField';
import { RemoveRowButton } from './RemoveRowButton';
import { StatValueField } from './StatValueField';
import {
  InspectorCategoryField,
  InspectorImageField,
  InspectorNameField,
} from './InspectorEntityFields';
import type { CharacterInspectorProps } from './characterInspector.types';

type IdentityProps = Pick<
  CharacterInspectorProps,
  | 'character'
  | 'categorySuggestions'
  | 'onChange'
  | 'onPatch'
  | 'textCommentCounts'
  | 'onOpenTextComments'
  | 'semanticCommentCounts'
  | 'onOpenSemanticComments'
>;

export function CharacterIdentityFields({
  character,
  categorySuggestions = [],
  onChange,
  onPatch,
  ...comments
}: IdentityProps) {
  return (
    <>
      <InspectorImageField
        imageUrl={character.imageUrl}
        semanticCommentCounts={comments.semanticCommentCounts}
        onOpenSemanticComments={comments.onOpenSemanticComments}
        onChange={(imageUrl) => {
          onChange({ imageUrl });
        }}
        onCommit={(imageUrl) => void onPatch(character.id, { imageUrl })}
      />
      <InspectorNameField
        value={character.name}
        textCommentCounts={comments.textCommentCounts}
        onOpenTextComments={comments.onOpenTextComments}
        onChange={(name) => {
          onChange({ name });
        }}
        onCommit={(name) => onPatch(character.id, { name })}
      />
      <InspectorCategoryField
        category={character.category}
        suggestions={categorySuggestions}
        semanticCommentCounts={comments.semanticCommentCounts}
        onOpenSemanticComments={comments.onOpenSemanticComments}
        onChange={(category) => {
          onChange({ category });
        }}
        onCommit={(category) => void onPatch(character.id, { category })}
      />
      <CharacterPlayableField
        character={character}
        onChange={onChange}
        onPatch={onPatch}
        semanticCommentCounts={comments.semanticCommentCounts}
        onOpenSemanticComments={comments.onOpenSemanticComments}
      />
    </>
  );
}

function CharacterPlayableField({
  character,
  onChange,
  onPatch,
  semanticCommentCounts,
  onOpenSemanticComments,
}: Pick<
  CharacterInspectorProps,
  'character' | 'onChange' | 'onPatch' | 'semanticCommentCounts' | 'onOpenSemanticComments'
>) {
  const { t } = useTranslation();
  return (
    <InspectorCommentSlot
      slot={{ kind: 'field', field: 'isPlayable' }}
      label={t('inspector.playableCharacter')}
      semanticCommentCounts={semanticCommentCounts}
      onOpenSemanticComments={onOpenSemanticComments}
    >
      <label>
        <input
          type="checkbox"
          checked={character.isPlayable ?? false}
          onChange={(event) => {
            const isPlayable = event.target.checked;
            onChange({ isPlayable });
            void onPatch(character.id, { isPlayable });
          }}
        />
        {t('inspector.playableCharacter')}
      </label>
    </InspectorCommentSlot>
  );
}

type CharacterStatsProps = Pick<
  CharacterInspectorProps,
  | 'character'
  | 'statDefinitions'
  | 'onChange'
  | 'onCreateStat'
  | 'onPatchStat'
  | 'onDeleteStat'
  | 'semanticCommentCounts'
  | 'onOpenSemanticComments'
>;

export function CharacterStatsSection(props: CharacterStatsProps) {
  const { t } = useTranslation();
  const { character, statDefinitions } = props;
  const assignedStats = character.stats ?? [];
  const availableDefinitions = statDefinitions.filter(
    ({ id }) => !assignedStats.some((stat) => stat.statDefinitionId === id),
  );
  const [selectedDefinitionId, setSelectedDefinitionId] = useState('');
  const selectedId = availableDefinitions.some(({ id }) => id === selectedDefinitionId)
    ? selectedDefinitionId
    : (availableDefinitions[0]?.id ?? '');
  return (
    <InspectorCommentSlot
      slot={{ kind: 'section', section: 'stats' }}
      label={t('inspector.stats')}
      semanticCommentCounts={props.semanticCommentCounts}
      onOpenSemanticComments={props.onOpenSemanticComments}
    >
      <CharacterStatsHeading />
      <CharacterStatAssignment
        characterId={character.id}
        selectedId={selectedId}
        availableDefinitions={availableDefinitions}
        hasDefinitions={statDefinitions.length > 0}
        onSelect={setSelectedDefinitionId}
        onCreate={props.onCreateStat}
      />
      {assignedStats.map((stat) => (
        <CharacterStatRow
          key={stat.id}
          character={character}
          stat={stat}
          statDefinitions={statDefinitions}
          onChange={props.onChange}
          onPatch={props.onPatchStat}
          onDelete={props.onDeleteStat}
        />
      ))}
    </InspectorCommentSlot>
  );
}

function CharacterStatsHeading() {
  const { t } = useTranslation();
  return (
    <div className="inspector-section-header editor-heading-row">
      <h3>{t('inspector.stats')}</h3>
    </div>
  );
}

function CharacterStatAssignment({
  characterId,
  selectedId,
  availableDefinitions,
  hasDefinitions,
  onSelect,
  onCreate,
}: {
  characterId: string;
  selectedId: string;
  availableDefinitions: StatDefinition[];
  hasDefinitions: boolean;
  onSelect: (id: string) => void;
  onCreate: CharacterInspectorProps['onCreateStat'];
}) {
  const { t } = useTranslation();
  if (availableDefinitions.length === 0) {
    return (
      <p className="hint">
        {t(hasDefinitions ? 'inspector.allStatsAssigned' : 'inspector.createStatFirst')}
      </p>
    );
  }
  return (
    <div className="stat-assignment">
      <select
        className="form-control form-control--compact"
        aria-label={t('inspector.statToAdd')}
        value={selectedId}
        onChange={(event) => {
          onSelect(event.target.value);
        }}
      >
        {availableDefinitions.map((definition) => (
          <option key={definition.id} value={definition.id}>
            {definition.name}
          </option>
        ))}
      </select>
      <button
        className="secondary"
        type="button"
        aria-label={t('inspector.addStat')}
        onClick={() => void onCreate(characterId, selectedId)}
      >
        {t('inspector.add')}
      </button>
    </div>
  );
}

function CharacterStatRow({
  character,
  stat,
  statDefinitions,
  onChange,
  onPatch,
  onDelete,
}: {
  character: Character;
  stat: NonNullable<Character['stats']>[number];
  statDefinitions: StatDefinition[];
  onChange: CharacterInspectorProps['onChange'];
  onPatch: CharacterInspectorProps['onPatchStat'];
  onDelete: CharacterInspectorProps['onDeleteStat'];
}) {
  const { t } = useTranslation();
  const definition = statDefinitions.find(({ id }) => id === stat.statDefinitionId);
  return (
    <div className="stat-row" key={stat.id}>
      <span className="stat-name">
        {isNonEmptyString(definition?.imageUrl) ? (
          <img className="context-picto" src={definition.imageUrl} alt="" />
        ) : null}
        {definition?.name ?? t('inspector.unknownStat')}
      </span>
      <label className="form-field form-field--compact">
        {t('inspector.initialValue')}
        <StatValueField
          ariaLabel={t('inspector.initialValue')}
          value={stat.initialValue}
          valueType={getStatValueType(
            definition ?? { id: stat.statDefinitionId, name: stat.statDefinitionId },
          )}
          onChange={(initialValue) => {
            onChange({
              stats: (character.stats ?? []).map((item) =>
                item.id === stat.id ? { ...item, initialValue } : item,
              ),
            });
          }}
          onBlur={(initialValue) => void onPatch(character.id, stat.id, { initialValue })}
        />
      </label>
      <RemoveRowButton
        label={t('inspector.deleteCharacterStat')}
        onRemove={() => void onDelete(character.id, stat.id)}
      />
    </div>
  );
}

export function CharacterDescriptionField({
  character,
  onChange,
  onPatch,
  ...comments
}: Pick<
  CharacterInspectorProps,
  'character' | 'onChange' | 'onPatch' | 'textCommentCounts' | 'onOpenTextComments'
>) {
  const { t } = useTranslation();
  return (
    <InspectorCommentField field="description" label={t('inspector.description')} {...comments}>
      <label className="form-field form-field--compact">
        {t('inspector.description')}
        <textarea
          className="form-control form-control--compact form-control--multiline"
          data-comment-field="description"
          rows={7}
          value={character.description}
          onChange={(event) => {
            onChange({ description: event.target.value });
          }}
          onBlur={(event) => void onPatch(character.id, { description: event.target.value })}
        />
      </label>
    </InspectorCommentField>
  );
}
