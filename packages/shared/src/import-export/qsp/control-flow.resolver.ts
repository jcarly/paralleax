import { qspVariableKey } from './expressions.js';
import type { QspDraftGraphState } from './control-flow.state.js';
import { cyclicVertices, reportQspUnsupported } from './control-flow.graph.js';
import { hasSharedBaseState, analyses, requireValue, targetKey } from './control-flow.helpers.js';
import { normalizeQspName } from './parser.js';
import type { AnalyzedQspLocation, QspCodeAnalysis } from './models.js';
import type { Call } from './control-flow.types.js';

export class QspDraftCallResolver {
  constructor(private readonly state: QspDraftGraphState) {}

  prepare() {
    this.resolveCalls();
    this.removeRecursiveCalls();
    this.reserveSourceVariables();
    this.createReturnVariables();
    this.buildAncestorIndex();
  }
  private resolveCalls() {
    for (const [owner, entry] of this.state.locations.entries()) {
      this.resolveEntryCalls(owner, entry);
    }
  }

  private resolveEntryCalls(owner: number, entry: AnalyzedQspLocation) {
    for (const analysis of analyses(entry)) {
      this.resolveAnalysisCalls(owner, analysis);
    }
  }

  private resolveAnalysisCalls(owner: number, analysis: QspCodeAnalysis) {
    for (const statement of analysis.statements) {
      if (statement.kind === 'call' && statement.target) {
        this.resolveCall(owner, statement);
      }
    }
  }

  private resolveCall(owner: number, statement: Call) {
    const navigationTarget = statement.target;
    if (!navigationTarget) {
      return;
    }
    const target = this.state.targets.get(
      targetKey(navigationTarget.locationName, navigationTarget.argument),
    );
    if (target === undefined) {
      reportQspUnsupported(
        this.state,
        statement.source,
        'missing_subroutine_target',
        'No importable QSP subroutine or ARGS[0] variant matches "' +
          navigationTarget.locationName +
          '". The call path stops here.',
      );
      return;
    }

    const baseIndex = this.state.targets.get(targetKey(navigationTarget.locationName));
    if (
      navigationTarget.argument !== undefined &&
      hasSharedBaseState(this.state.locations, baseIndex)
    ) {
      reportQspUnsupported(
        this.state,
        statement.source,
        'unsupported_subroutine_argument_scope',
        'This ARGS[0] call also requires shared base code or actions; it was not connected because argument scope cannot be preserved.',
      );
      return;
    }

    this.state.calls.set(statement, { owner, target });
  }

  private removeRecursiveCalls() {
    const adjacency = this.state.locations.map(() => new Set<number>());
    for (const { owner, target } of this.state.calls.values()) {
      adjacency[owner]?.add(target);
    }

    const cyclic = cyclicVertices(adjacency);
    for (const [call, { target }] of this.state.calls) {
      if (!cyclic.has(target)) {
        continue;
      }
      reportQspUnsupported(
        this.state,
        call.source,
        'recursive_subroutine_call',
        'This call can enter a recursive or re-entrant QSP call cycle. A single return stat cannot preserve its pending returns; the call was not connected.',
      );
      this.state.calls.delete(call);
    }
  }

  private reserveSourceVariables() {
    for (const { location } of this.state.locations) {
      const lines = [...location.code, ...location.actions.flatMap((action) => action.code)];
      for (const line of lines) {
        for (const match of line.matchAll(/[$%]?__qsp_return_[a-z0-9_.]*/gi)) {
          this.state.reservedVariables.add(qspVariableKey(match[0]));
        }
      }
    }
  }

  private createReturnVariables() {
    for (const { target } of this.state.calls.values()) {
      if (this.state.returnVariables.has(target)) {
        continue;
      }
      const entry = requireValue(this.state.locations[target], 'QSP call target');
      const slug = normalizeQspName(entry.location.name).replace(/[^a-z0-9_]/g, '_') || 'location';
      const base = '$__qsp_return_' + slug;
      let name = base;
      let suffix = 1;
      while (
        this.state.reservedVariables.has(qspVariableKey(name)) ||
        this.state.reservedVariables.has(qspVariableKey(name.slice(1)))
      ) {
        name = base + '_' + suffix;
        suffix += 1;
      }
      this.state.reservedVariables.add(qspVariableKey(name));
      this.state.returnVariables.set(target, name);
    }
  }

  private buildAncestorIndex() {
    for (const { owner, target } of this.state.calls.values()) {
      this.state.ancestors[target]?.add(owner);
    }
  }

  activeVariables(owner: number) {
    const cached = this.state.activeVariableCache.get(owner);
    if (cached) {
      return cached;
    }

    const found = new Set<number>([owner]);
    const queue = [owner];
    for (let index = 0; index < queue.length; index += 1) {
      const current = queue[index];
      for (const parent of this.state.ancestors[current] ?? []) {
        if (!found.has(parent)) {
          found.add(parent);
          queue.push(parent);
        }
      }
    }

    const variables = [...found].flatMap((index) => {
      const variable = this.state.returnVariables.get(index);
      return variable !== undefined && variable !== '' ? [variable] : [];
    });
    this.state.activeVariableCache.set(owner, variables);
    return variables;
  }

}
