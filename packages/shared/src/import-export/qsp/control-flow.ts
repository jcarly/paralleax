import { QspDraftGraphBuilder } from './control-flow.builder.js';
import type { AnalyzedQspLocation } from './models.js';
import type { QspImportReport } from './types.js';

/** Lowers source into the existing draft graph, not a runtime call model. */
export function buildQspDraftGraph(
  locations: AnalyzedQspLocation[],
  report: QspImportReport,
  onMapped: (fileName: string) => void,
) {
  return new QspDraftGraphBuilder(locations, report, onMapped).build();
}
