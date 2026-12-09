import { QspDraftGraphConnector } from './control-flow.connector.js';
import { QspDraftGraphMapper } from './control-flow.mapper.js';
import { QspDraftCallResolver } from './control-flow.resolver.js';
import { createQspDraftGraphState } from './control-flow.state.js';
import type { AnalyzedQspLocation } from './models.js';
import type { QspImportReport } from './types.js';

export class QspDraftGraphBuilder {
  private readonly state: ReturnType<typeof createQspDraftGraphState>;
  private readonly resolver: QspDraftCallResolver;
  private readonly mapper: QspDraftGraphMapper;
  private readonly connector: QspDraftGraphConnector;

  constructor(
    locations: AnalyzedQspLocation[],
    report: QspImportReport,
    onMapped: (fileName: string) => void,
  ) {
    this.state = createQspDraftGraphState(locations, report, onMapped);
    this.resolver = new QspDraftCallResolver(this.state);
    this.mapper = new QspDraftGraphMapper(this.state, this.resolver);
    this.connector = new QspDraftGraphConnector(this.state);
  }

  build() {
    this.resolver.prepare();
    this.mapper.mapLocations();
    this.connector.complete();
    return {
      nodes: this.state.nodes,
      edges: this.state.edges,
      nodeFiles: this.state.nodeFiles,
      returnVariables: new Set(this.state.returnVariables.values()),
    };
  }
}
