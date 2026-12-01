import { italianCore } from './locales/it/core';
import { italianLibrary } from './locales/it/library';
import { italianEditor } from './locales/it/editor';
import { italianReader } from './locales/it/reader';
import { italianRemaining } from './locales/it/remaining';

export const italianTranslation = {
  ...italianCore,
  ...italianLibrary,
  ...italianEditor,
  ...italianReader,
  ...italianRemaining,
} as const;
