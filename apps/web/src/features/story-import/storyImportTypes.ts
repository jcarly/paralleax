import type {
  ChoiceScriptImportReport,
  QspImportProgress,
  QspImportReport,
  StorySummary,
} from '@paralleax/shared';
import type { Dispatch, FormEvent, SetStateAction } from 'react';
import type { TFunction } from 'i18next';
import type { StoryImportResponse } from '../../api';

export type StoryImportFormat = 'choicescript' | 'qsp' | 'native';
export type StoryImportReport = ChoiceScriptImportReport | QspImportReport;
export type StoryImportOutcome = StoryImportResponse<StoryImportReport>;
export type StoryImportProgress =
  | { phase: 'uploading'; percentage: number }
  | { phase: 'processing' }
  | { phase: 'qsp-analysis'; progress: QspImportProgress };
export type StoryImportRequestError = {
  summary: string;
  report?: StoryImportReport;
};

export interface StoryImportDialogProps {
  isAdministrator: boolean;
  onClose: () => void;
  onImported: (story: StorySummary) => void;
  onImportOutcomeUnknown: () => void;
}

export interface StoryImportController {
  isAdministrator: boolean;
  onClose: () => void;
  onImportOutcomeUnknown: () => void;
  format: StoryImportFormat;
  setFormat: Dispatch<SetStateAction<StoryImportFormat>>;
  files: File[];
  setFiles: Dispatch<SetStateAction<File[]>>;
  sourceSize: number;
  selectionError: string;
  requestError?: StoryImportRequestError;
  setRequestError: Dispatch<SetStateAction<StoryImportRequestError | undefined>>;
  pending: boolean;
  setPending: Dispatch<SetStateAction<boolean>>;
  progress?: StoryImportProgress;
  outcome?: StoryImportOutcome;
  runImport: (event: FormEvent) => Promise<void>;
  requestImport: (confirmWarnings: boolean) => Promise<void>;
  cancelImport: () => void;
}

export interface StoryImportRequestOptions {
  format: StoryImportFormat;
  files: File[];
  isAdministrator: boolean;
  confirmWarnings: boolean;
  setProgress: Dispatch<SetStateAction<StoryImportProgress | undefined>>;
  setRequestError: Dispatch<SetStateAction<StoryImportRequestError | undefined>>;
  setPending: Dispatch<SetStateAction<boolean>>;
  setOutcome: Dispatch<SetStateAction<StoryImportOutcome | undefined>>;
  setActiveImport: (controller: AbortController) => void;
  clearActiveImport: (controller: AbortController) => void;
  onImported: (story: StorySummary) => void;
  t: TFunction;
}
