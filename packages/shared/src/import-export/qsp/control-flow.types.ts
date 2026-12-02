import type {
  AnalyzedQspLocation,
  QspAnalyzedStatement,
  QspCodeAnalysis,
  QspDraftNode,
  QspNavigationTarget,
  QspSourceCondition,
  QspSourcePosition,
} from './models.js';

export type Call = Extract<QspAnalyzedStatement, { kind: 'call' }>;
export type Exit = Extract<QspAnalyzedStatement, { kind: 'exit' }>;
export type AnalyzedAction = AnalyzedQspLocation['actions'][number]['action'];

export type PendingReturn = {
  target: number;
  continuation: string;
  variable: string;
  value: string;
  source: QspSourcePosition;
};

export type PendingNavigation = { from: string; target: QspNavigationTarget };

export type BuildPathInput = {
  owner: number;
  key: string;
  title: string;
  analysis: QspCodeAnalysis;
  description: readonly string[];
  source: QspSourcePosition;
  conditionGroups?: QspSourceCondition[][];
};

export type OrderedPathState = {
  owner: number;
  key: string;
  title: string;
  source: QspSourcePosition;
  node: QspDraftNode;
  text: string[];
  segment: number;
};

export type OrderedStepResult =
  { kind: 'continue' } | { kind: 'stop' } | { kind: 'complete'; key: string };

export type LocationMapping = {
  entry: AnalyzedQspLocation;
  owner: number;
  end: string | undefined;
  ordered: boolean;
  exit: Exit | undefined;
  normalExits: string[];
};

export type ActionMapping = LocationMapping & {
  action: AnalyzedAction;
  actionAnalysis: QspCodeAnalysis;
  actionIndex: number;
};
