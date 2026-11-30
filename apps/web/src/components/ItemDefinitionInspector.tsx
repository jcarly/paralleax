import type { ItemDefinition, StatDefinition } from '@paralleax/shared';
import { useTranslation } from 'react-i18next';
import type {
  InspectorSemanticCommentProps,
  InspectorTextCommentProps,
} from '../features/comments/InspectorCommentField';
import { FieldHelpTooltip } from './FieldHelpTooltip';
import {
  ItemDefinitionInspectorFields,
  ItemDefinitionStatsSection,
} from './ItemDefinitionInspectorSections';

export function ItemDefinitionInspector({
  itemDefinition,
  categorySuggestions = [],
  statDefinitions,
  onChange,
  onPatch,
  textCommentCounts,
  onOpenTextComments,
  semanticCommentCounts,
  onOpenSemanticComments,
}: {
  itemDefinition: ItemDefinition;
  categorySuggestions?: string[];
  statDefinitions: StatDefinition[];
  onChange: (next: ItemDefinition) => void;
  onPatch: (
    id: string,
    patch: Partial<
      Pick<ItemDefinition, 'name' | 'description' | 'category' | 'imageUrl' | 'stats'>
    >,
  ) => Promise<void>;
} & InspectorTextCommentProps &
  InspectorSemanticCommentProps) {
  return (
    <div>
      <ItemDefinitionHeading />
      <ItemDefinitionInspectorFields
        itemDefinition={itemDefinition}
        categorySuggestions={categorySuggestions}
        onChange={onChange}
        onPatch={onPatch}
        textCommentCounts={textCommentCounts}
        onOpenTextComments={onOpenTextComments}
        semanticCommentCounts={semanticCommentCounts}
        onOpenSemanticComments={onOpenSemanticComments}
      />
      <ItemDefinitionStatsSection
        itemDefinition={itemDefinition}
        statDefinitions={statDefinitions}
        onChange={onChange}
        onPatch={onPatch}
        semanticCommentCounts={semanticCommentCounts}
        onOpenSemanticComments={onOpenSemanticComments}
      />
    </div>
  );
}

function ItemDefinitionHeading() {
  const { t } = useTranslation();
  return (
    <div className="field-heading-with-help">
      <h3>{t('inspector.item')}</h3>
      <FieldHelpTooltip label={t('inspector.item')} help={t('inspector.itemInstanceHelp')} />
    </div>
  );
}
