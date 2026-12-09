import { addEdge, addNode } from './control-flow.graph.js';
import { actionSource, isOrdered, renderQspBody, requireValue } from './control-flow.helpers.js';
import type { QspDraftGraphState } from './control-flow.state.js';
import type { QspDraftCallResolver } from './control-flow.resolver.js';
import type {
  AnalyzedQspLocation,
  QspAnalyzedStatement,
  QspDraftNode,
  QspNavigationTarget,
  QspSourcePosition,
} from './models.js';
import { addQspSourceIssue } from './report.js';
import type {
  Call,
  Exit,
  AnalyzedAction,
  BuildPathInput,
  OrderedPathState,
  OrderedStepResult,
  LocationMapping,
  ActionMapping,
} from './control-flow.types.js';

export class QspDraftGraphMapper {
  constructor(
    private readonly state: QspDraftGraphState,
    private readonly callResolver: QspDraftCallResolver,
  ) {}

  mapLocations() {
    for (const [owner, entry] of this.state.locations.entries()) {
      this.mapLocation(entry, owner);
    }
  }

  private mapLocation(entry: AnalyzedQspLocation, owner: number) {
    const title =
      entry.location.entryArgument === undefined
        ? entry.location.name
        : entry.location.name + ' · ' + entry.location.entryArgument;
    const end = this.buildPath({
      owner,
      key: 'location:' + owner,
      title,
      analysis: entry.analysis,
      description: entry.location.description,
      source: entry.location.source,
    });
    this.state.onMapped(entry.location.source.fileName);

    const mapping: LocationMapping = {
      entry,
      owner,
      end,
      ordered: isOrdered(owner, entry.analysis, this.state.returnVariables),
      exit: entry.analysis.statements.find(
        (statement): statement is Exit => statement.kind === 'exit',
      ),
      normalExits: end !== undefined && end !== '' ? [end] : [],
    };
    this.mapActions(mapping);
    this.state.exits.set(owner, mapping.normalExits);
    this.reportActionLifetime(mapping);
  }

  private mapActions(mapping: LocationMapping) {
    for (const [actionIndex, item] of mapping.entry.actions.entries()) {
      this.mapAction({
        ...mapping,
        action: item.action,
        actionAnalysis: item.analysis,
        actionIndex,
      });
    }
  }

  private mapAction(mapping: ActionMapping) {
    const key = 'action:' + mapping.owner + ':' + mapping.actionIndex;
    const actionEnd = this.buildPath({
      owner: mapping.owner,
      key,
      title: mapping.action.name,
      analysis: mapping.actionAnalysis,
      description: [],
      source: mapping.action.source,
      conditionGroups: mapping.action.conditionGroups,
    });
    const actionInput = actionSource(mapping);
    if (actionInput !== undefined && actionInput !== '') {
      addEdge(this.state, actionInput, key);
    }
    if (
      actionEnd !== undefined &&
      actionEnd !== '' &&
      actionInput !== undefined &&
      actionInput !== ''
    ) {
      mapping.normalExits.push(actionEnd);
    }
    if (mapping.action.image !== undefined && mapping.action.image !== '') {
      this.reportActionImage(mapping.action);
    }
    this.state.onMapped(mapping.action.source.fileName);
  }

  private reportActionImage(action: AnalyzedAction) {
    addQspSourceIssue(
      this.state.report,
      action.source,
      'action_image_ignored',
      'The image attached to the action "' + action.name + '" was not imported.',
    );
    this.state.report.approximatedStatementCount += 1;
  }

  private reportActionLifetime(mapping: LocationMapping) {
    if (!this.state.returnVariables.has(mapping.owner) || !mapping.entry.actions.length) {
      return;
    }
    addQspSourceIssue(
      this.state.report,
      mapping.entry.location.source,
      'subroutine_action_lifetime_approximation',
      'Subroutine actions are retained as choices before returning. QSP would keep composing these actions on the caller screen; that action lifetime is not reproduced.',
    );
    this.state.report.approximatedStatementCount += 1;
  }

  private buildPath(input: BuildPathInput): string | undefined {
    const node = addNode(this.state, input.key, input.title, input.source);
    node.conditionGroups = input.conditionGroups;
    if (!isOrdered(input.owner, input.analysis, this.state.returnVariables)) {
      return this.buildUnorderedPath(input, node);
    }
    return this.buildOrderedPath(input, node);
  }

  private buildUnorderedPath(input: BuildPathInput, node: QspDraftNode) {
    node.body = renderQspBody([...input.description, ...input.analysis.text]);
    node.effects = [...input.analysis.effects];
    for (const target of input.analysis.navigationTargets) {
      this.state.pendingNavigation.push({ from: input.key, target });
    }
    return input.analysis.navigationTargets.length ? undefined : input.key;
  }

  private buildOrderedPath(input: BuildPathInput, node: QspDraftNode) {
    const path: OrderedPathState = {
      owner: input.owner,
      key: input.key,
      title: input.title,
      source: input.source,
      node,
      text: [...input.description],
      segment: 0,
    };
    for (const statement of input.analysis.statements) {
      const result = this.processOrderedStatement(statement, path);
      if (result.kind === 'stop') {
        return undefined;
      }
      if (result.kind === 'complete') {
        return result.key;
      }
    }
    path.node.body = renderQspBody(path.text);
    return path.node.key;
  }

  private processOrderedStatement(
    statement: QspAnalyzedStatement,
    path: OrderedPathState,
  ): OrderedStepResult {
    if (statement.kind === 'text') {
      path.text.push(statement.text);
      return { kind: 'continue' };
    }
    if (statement.kind === 'effect') {
      path.node.effects.push(statement.effect);
      return { kind: 'continue' };
    }

    path.node.body = renderQspBody(path.text);
    if (statement.kind === 'barrier') {
      this.reportStoppedPath(statement.source);
      return { kind: 'stop' };
    }
    if (statement.kind === 'navigation') {
      this.clearActiveReturns(path, statement.target);
      return { kind: 'stop' };
    }
    if (statement.kind === 'exit') {
      return { kind: 'complete', key: path.node.key };
    }

    const call = this.state.calls.get(statement);
    if (!call) {
      return { kind: 'stop' };
    }
    this.connectCall(statement, call, path);
    return { kind: 'continue' };
  }

  private reportStoppedPath(source: QspSourcePosition) {
    addQspSourceIssue(
      this.state.report,
      source,
      'subroutine_control_flow_stopped',
      'An ordered call path stops at unsupported control flow; no speculative return or later statements were connected.',
    );
  }

  private clearActiveReturns(path: OrderedPathState, target: QspNavigationTarget | undefined) {
    for (const variable of this.callResolver.activeVariables(path.owner)) {
      this.setEffect(path.node, variable, '', path.source);
    }
    if (target) {
      this.state.pendingNavigation.push({ from: path.node.key, target });
    }
  }

  private connectCall(
    statement: Call,
    call: { owner: number; target: number },
    path: OrderedPathState,
  ) {
    this.state.translatedCalls.add(statement);
    const variable = requireValue(
      this.state.returnVariables.get(call.target),
      'QSP return variable',
    );
    path.segment += 1;
    const continuation = path.key + ':continue:' + path.segment;
    this.setEffect(path.node, variable, continuation, statement.source);
    addEdge(this.state, path.node.key, 'location:' + call.target);
    this.state.returns.push({
      target: call.target,
      continuation,
      variable,
      value: continuation,
      source: statement.source,
    });
    this.reportTranslatedCall(statement);
    path.node = addNode(
      this.state,
      continuation,
      path.title + ' — Continue' + (path.segment > 1 ? ' ' + path.segment : ''),
      path.source,
    );
    this.setEffect(path.node, variable, '', statement.source);
    path.text = [];
  }

  private reportTranslatedCall(statement: Call) {
    this.state.report.convertedStatementCount += 1;
    this.state.report.approximatedStatementCount += 1;
    addQspSourceIssue(
      this.state.report,
      statement.source,
      'subroutine_requires_traversal',
      'QSP GS/GOSUB adds content and actions to the current screen and resumes immediately. This import uses interactive traversal of shared content and a conditional return choice; screen composition and argument/local scope are not reproduced.',
    );
  }

  private setEffect(
    node: QspDraftNode,
    variableName: string,
    value: string,
    source: QspSourcePosition,
  ) {
    node.effects.push({ variableName, operation: 'set', value, source });
  }
}
