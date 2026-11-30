import type {
  ChoiceScriptImportReport,
  QspImportReport,
  QspSourceFormat,
  StorySummary,
  UserRole,
} from '@paralleax/shared';

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  createdAt: string;
  emailVerifiedAt?: string;
}

export type RegistrationResult =
  | { email: string; verificationRequired: true }
  | { user: AuthUser; verificationRequired: false };

export interface ManagedUser {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  createdAt: string;
}

export type StoryImportResponse<TReport> =
  | { status: 'confirmation_required'; importId: string; report: TReport }
  | { status: 'imported'; importId: string; story: StorySummary; report: TReport };

export type ChoiceScriptImportResponse = StoryImportResponse<ChoiceScriptImportReport>;
export type QspImportResponse = StoryImportResponse<QspImportReport>;

export type UnlimitedQspImportInput = {
  file: { name: string; format: QspSourceFormat; content: Blob };
  onUploadProgress?: (percentage: number) => void;
  confirmWarnings?: boolean;
  progressId?: string;
  signal?: AbortSignal;
};
