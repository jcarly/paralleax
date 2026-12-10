import { frenchCore } from './locales/fr/core';
import { frenchLibrary } from './locales/fr/library';
import { frenchEditor } from './locales/fr/editor';
import { frenchReader } from './locales/fr/reader';
import { frenchRemaining } from './locales/fr/remaining';

export const frenchTranslation = {
  ...frenchCore,
  ...frenchLibrary,
  ...frenchEditor,
  ...frenchReader,
  ...frenchRemaining,
} as const;
