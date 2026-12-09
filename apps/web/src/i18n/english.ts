import { englishCore } from './locales/en/core';
import { englishLibrary } from './locales/en/library';
import { englishEditor } from './locales/en/editor';
import { englishReader } from './locales/en/reader';
import { englishRemaining } from './locales/en/remaining';

export const englishTranslation = {
  ...englishCore,
  ...englishLibrary,
  ...englishEditor,
  ...englishReader,
  ...englishRemaining,
} as const;
