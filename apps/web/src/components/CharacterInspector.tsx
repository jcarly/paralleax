import { useTranslation } from 'react-i18next';
import type { CharacterInspectorProps } from './characterInspector.types';
export type { CharacterInspectorProps } from './characterInspector.types';
import {
  CharacterDescriptionField,
  CharacterIdentityFields,
  CharacterStatsSection,
} from './CharacterInspectorSections';
import { CharacterItemsSection } from './CharacterInspectorItems';

export function CharacterInspector(props: CharacterInspectorProps) {
  return (
    <div>
      <CharacterInspectorHeading />
      <CharacterIdentityFields {...props} />
      <CharacterStatsSection {...props} />
      <CharacterItemsSection {...props} />
      <CharacterDescriptionField {...props} />
    </div>
  );
}

function CharacterInspectorHeading() {
  const { t } = useTranslation();
  return <h3>{t('inspector.character')}</h3>;
}
