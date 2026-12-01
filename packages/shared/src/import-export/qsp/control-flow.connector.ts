import { addEdge, addNode, reportQspUnsupported } from './control-flow.graph.js';
import { requiresSharedExit, requireValue, targetKey } from './control-flow.helpers.js';
import type { QspDraftGraphState } from './control-flow.state.js';
import type { PendingNavigation, PendingReturn } from './control-flow.types.js';
import { addQspSourceIssue } from './report.js';

export class QspDraftGraphConnector {
  constructor(private readonly state: QspDraftGraphState) {}

  complete() {
    this.reportUntranslatedCalls();
    this.connectReturns();
    this.connectNavigations();
  }
  reportUntranslatedCalls() {
    for (const call of this.state.calls.keys()) {
      if (!this.state.translatedCalls.has(call)) {
        reportQspUnsupported(
          this.state,
          call.source,
          'subroutine_after_control_flow',
          'This static call follows an earlier termination, unresolved call, or unsupported control-flow boundary; it was not connected.',
        );
      }
    }
  }

  connectReturns() {
    const returnsByTarget = new Map<number, PendingReturn[]>();
    for (const pending of this.state.returns) {
      const group = returnsByTarget.get(pending.target) ?? [];
      group.push(pending);
      returnsByTarget.set(pending.target, group);
    }
    for (const [target, continuations] of returnsByTarget) {
      this.connectReturnGroup(target, continuations);
    }
  }

  private connectReturnGroup(target: number, continuations: PendingReturn[]) {
    let sources = this.state.exits.get(target) ?? [];
    if (requiresSharedExit(sources.length, continuations.length)) {
      sources = this.createSharedExit(target, sources);
    }
    for (const pending of continuations) {
      for (const from of sources) {
        addEdge(this.state, from, pending.continuation, [
          [
            {
              variableName: pending.variable,
              operator: 'eq',
              value: pending.value,
              source: pending.source,
            },
          ],
        ]);
      }
    }
  }

  private createSharedExit(target: number, sources: string[]) {
    const entry = requireValue(this.state.locations[target], 'QSP return target');
    const exit = addNode(
      this.state,
      'location:' + target + ':return',
      entry.location.name + ' — Return',
      entry.location.source,
    );
    for (const source of sources) {
      addEdge(this.state, source, exit.key);
    }
    return [exit.key];
  }

  connectNavigations() {
    for (const pending of this.state.pendingNavigation) {
      this.connectNavigation(pending);
    }
  }

  private connectNavigation(pending: PendingNavigation) {
    const base = this.state.targets.get(targetKey(pending.target.locationName));
    if (base === undefined) {
      addQspSourceIssue(
        this.state.report,
        pending.target.source,
        'missing_location_target',
        'The target QSP location "' + pending.target.locationName + '" was not found.',
        'error',
      );
      return;
    }

    const variant =
      pending.target.argument === undefined
        ? undefined
        : this.state.targets.get(targetKey(pending.target.locationName, pending.target.argument));
    if (pending.target.argument !== undefined && variant === undefined) {
      addQspSourceIssue(
        this.state.report,
        pending.target.source,
        'navigation_argument_variant_not_found',
        'The location "' +
          pending.target.locationName +
          '" has no importable ARGS[0] variant for "' +
          pending.target.argument +
          '"; navigation was connected to its base interaction.',
      );
      this.state.report.approximatedStatementCount += 1;
    }

    addEdge(this.state, pending.from, 'location:' + (variant ?? base));
    addQspSourceIssue(
      this.state.report,
      pending.target.source,
      'automatic_navigation_requires_choice',
      'QSP executes GOTO immediately; the imported graph exposes the destination as an additional reader choice.',
    );
    this.state.report.approximatedStatementCount += 1;
  }
}
