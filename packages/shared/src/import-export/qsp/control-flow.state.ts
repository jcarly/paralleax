import type { AnalyzedQspLocation, QspDraftEdge, QspDraftNode } from './models.js';
import type { QspImportReport } from './types.js';
import { targetKey } from './control-flow.helpers.js';
import type { Call, PendingNavigation, PendingReturn } from './control-flow.types.js';

export interface QspDraftGraphState {
  readonly locations: AnalyzedQspLocation[];
  readonly report: QspImportReport;
  readonly onMapped: (fileName: string) => void;
  nodes: QspDraftNode[];
  edges: QspDraftEdge[];
  nodeFiles: Map<string, string>;
  targets: Map<string, number>;
  calls: Map<Call, { owner: number; target: number }>;
  returnVariables: Map<number, string>;
  ancestors: Set<number>[];
  activeVariableCache: Map<number, string[]>;
  exits: Map<number, string[]>;
  returns: PendingReturn[];
  translatedCalls: Set<Call>;
  pendingNavigation: PendingNavigation[];
  reservedVariables: Set<string>;
}

export function createQspDraftGraphState(
  locations: AnalyzedQspLocation[],
  report: QspImportReport,
  onMapped: (fileName: string) => void,
): QspDraftGraphState {
  const targets = new Map<string, number>();
  for (const [index, entry] of locations.entries()) {
    targets.set(targetKey(entry.location.name, entry.location.entryArgument), index);
  }
  return {
    locations,
    report,
    onMapped,
    nodes: [],
    edges: [],
    nodeFiles: new Map(),
    targets,
    calls: new Map(),
    returnVariables: new Map(),
    ancestors: locations.map(() => new Set<number>()),
    activeVariableCache: new Map(),
    exits: new Map(),
    returns: [],
    translatedCalls: new Set(),
    pendingNavigation: [],
    reservedVariables: new Set(),
  };
}
