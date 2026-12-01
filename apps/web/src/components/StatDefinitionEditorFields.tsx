import { getStatValueType, type StatDefinition } from '@paralleax/shared';
import { useTranslation } from 'react-i18next';
import {
  InspectorCommentField,
  InspectorCommentSlot,
  type InspectorSemanticCommentProps,
  type InspectorTextCommentProps,
} from '../features/comments/InspectorCommentField';
import { EntityNameInput } from './EntityNameInput';
import { CategoryField } from './CategoryField';
import { ImageUrlField } from './ImageUrlField';

type StatDefinitionEditorFieldsProps = {
  definition: StatDefinition;
  categorySuggestions: string[];
  error: string;
  onChange: (definition: StatDefinition) => void;
  onPatch: (id: string, patch: Partial<StatDefinition>) => Promise<void>;
} & InspectorTextCommentProps &
  InspectorSemanticCommentProps;

function StatDefinitionImageField({
  definition,
  onChange,
  onPatch,
  semanticCommentCounts,
  onOpenSemanticComments,
}: Pick<
  StatDefinitionEditorFieldsProps,
  'definition' | 'onChange' | 'onPatch' | 'semanticCommentCounts' | 'onOpenSemanticComments'
>) {
  const { t } = useTranslation();
  return (
    <InspectorCommentSlot
      slot={{ kind: 'field', field: 'imageUrl' }}
      label={t('inspector.imageUrl')}
      semanticCommentCounts={semanticCommentCounts}
      onOpenSemanticComments={onOpenSemanticComments}
    >
      <ImageUrlField
        imageUrl={definition.imageUrl}
        onChange={(imageUrl) => {
          onChange({ ...definition, imageUrl });
        }}
        onBlur={(imageUrl) => {
          void onPatch(definition.id, { imageUrl });
        }}
      />
    </InspectorCommentSlot>
  );
}

function StatDefinitionNameField({
  definition,
  onChange,
  onPatch,
  textCommentCounts,
  onOpenTextComments,
}: Pick<
  StatDefinitionEditorFieldsProps,
  'definition' | 'onChange' | 'onPatch' | 'textCommentCounts' | 'onOpenTextComments'
>) {
  const { t } = useTranslation();
  return (
    <InspectorCommentField
      field="name"
      label={t('attributes.definitionName')}
      textCommentCounts={textCommentCounts}
      onOpenTextComments={onOpenTextComments}
    >
      <label className="form-field form-field--compact">
        {t('attributes.definitionName')}
        <EntityNameInput
          data-comment-field="name"
          value={definition.name}
          onChange={(name) => {
            onChange({ ...definition, name });
          }}
          onCommit={(name) => onPatch(definition.id, { name })}
        />
      </label>
    </InspectorCommentField>
  );
}

function StatDefinitionCategoryField({
  definition,
  categorySuggestions,
  onChange,
  onPatch,
  semanticCommentCounts,
  onOpenSemanticComments,
}: Pick<
  StatDefinitionEditorFieldsProps,
  | 'definition'
  | 'categorySuggestions'
  | 'onChange'
  | 'onPatch'
  | 'semanticCommentCounts'
  | 'onOpenSemanticComments'
>) {
  const { t } = useTranslation();
  return (
    <InspectorCommentSlot
      slot={{ kind: 'field', field: 'category' }}
      label={t('inspector.category')}
      semanticCommentCounts={semanticCommentCounts}
      onOpenSemanticComments={onOpenSemanticComments}
    >
      <CategoryField
        category={definition.category}
        suggestions={categorySuggestions}
        onChange={(category) => {
          onChange({ ...definition, category });
        }}
        onBlur={(category) => {
          void onPatch(definition.id, { category });
        }}
      />
    </InspectorCommentSlot>
  );
}

function StatDefinitionValueTypeField({
  definition,
  semanticCommentCounts,
  onOpenSemanticComments,
}: Pick<
  StatDefinitionEditorFieldsProps,
  'definition' | 'semanticCommentCounts' | 'onOpenSemanticComments'
>) {
  const { t } = useTranslation();
  return (
    <InspectorCommentSlot
      slot={{ kind: 'field', field: 'valueType' }}
      label={t('attributes.valueType')}
      semanticCommentCounts={semanticCommentCounts}
      onOpenSemanticComments={onOpenSemanticComments}
    >
      <label className="form-field form-field--compact">
        {t('attributes.valueType')}
        <input
          className="form-control form-control--compact"
          readOnly
          value={t(`attributes.type.${getStatValueType(definition)}`)}
        />
      </label>
    </InspectorCommentSlot>
  );
}

function StatDefinitionHourlyChangeField({
  definition,
  onChange,
  onPatch,
  semanticCommentCounts,
  onOpenSemanticComments,
}: Pick<
  StatDefinitionEditorFieldsProps,
  'definition' | 'onChange' | 'onPatch' | 'semanticCommentCounts' | 'onOpenSemanticComments'
>) {
  const { t } = useTranslation();
  if (getStatValueType(definition) !== 'number') {
    return null;
  }
  return (
    <InspectorCommentSlot
      slot={{ kind: 'field', field: 'changePerHour' }}
      label={t('attributes.changePerHour')}
      semanticCommentCounts={semanticCommentCounts}
      onOpenSemanticComments={onOpenSemanticComments}
    >
      <label className="form-field form-field--compact">
        {t('attributes.changePerHour')}
        <input
          className="form-control form-control--compact"
          step="any"
          type="number"
          value={definition.changePerHour ?? 0}
          onChange={(event) => {
            onChange({ ...definition, changePerHour: Number(event.target.value) });
          }}
          onBlur={(event) =>
            void onPatch(definition.id, { changePerHour: Number(event.target.value) })
          }
        />
      </label>
    </InspectorCommentSlot>
  );
}

export function StatDefinitionFields(props: StatDefinitionEditorFieldsProps) {
  return (
    <>
      <StatDefinitionImageField {...props} />
      {props.error ? <p className="error">{props.error}</p> : null}
      <StatDefinitionNameField {...props} />
      <StatDefinitionCategoryField {...props} />
      <StatDefinitionValueTypeField {...props} />
      <StatDefinitionHourlyChangeField {...props} />
    </>
  );
}
