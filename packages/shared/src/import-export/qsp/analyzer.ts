import type { QspCodeAnalysis, QspSourcePosition } from './models.js';
import { parseQspAssignment } from './expressions.js';
import { consumedLiteralLength, parseQspStringLiteral } from './parser.js';
import {
  classifyUnsupportedCommand,
  containsQspInterpolation,
  parseNavigationArgument,
  splitQspCommands,
} from './analyzer.commands.js';
import { addQspSourceIssue, touchQspFeature } from './report.js';
import type { QspFeatureId, QspImportReport } from './types.js';

interface AnalysisState {
  analysis: QspCodeAnalysis;
  source: QspSourcePosition;
  report: QspImportReport;
  unsupportedBlockDepth: number;
}

interface AnalysisLineContext {
  analysis: QspCodeAnalysis;
  report: QspImportReport;
  source: QspSourcePosition;
  lineIndex: number;
}

interface SourceReportContext {
  report: QspImportReport;
  source: QspSourcePosition;
}

export function analyzeQspCode(
  lines: readonly string[],
  source: QspSourcePosition,
  report: QspImportReport,
): QspCodeAnalysis {
  const state: AnalysisState = {
    analysis: { text: [], navigationTargets: [], effects: [], statements: [] },
    source,
    report,
    unsupportedBlockDepth: 0,
  };
  lines.forEach((line, lineIndex) => {
    analyzeSourceLine(line, lineIndex, state);
  });
  reportMultipleNavigationTargets(state);
  return state.analysis;
}

function analyzeSourceLine(line: string, lineIndex: number, state: AnalysisState) {
  const context: AnalysisLineContext = {
    analysis: state.analysis,
    report: state.report,
    source: { ...state.source, line: state.source.line + lineIndex },
    lineIndex,
  };
  const trimmed = line.trim();
  if (processUnsupportedBlockLine(trimmed, state, context)) {
    return;
  }
  if (processUnsupportedControlBlock(trimmed, state, context)) {
    return;
  }
  const commands = isControlHeader(trimmed) ? [trimmed] : splitQspCommands(line);
  for (const command of commands) {
    analyzeCommand(command, context);
  }
}

function processUnsupportedBlockLine(
  command: string,
  state: AnalysisState,
  context: AnalysisLineContext,
) {
  if (state.unsupportedBlockDepth === 0) {
    return false;
  }
  if (/^end\b/i.test(command)) {
    state.unsupportedBlockDepth -= 1;
    return true;
  }
  if (isQspBlockStart(command)) {
    state.unsupportedBlockDepth += 1;
  }
  const category = classifyUnsupportedCommand(command);
  const feature = category.feature === 'dynamic_code' ? 'conditions' : category.feature;
  const fallback = category.code === 'unsupported_statement';
  unsupported(
    context,
    feature,
    fallback ? 'unsupported_conditional_block_statement' : category.code,
    fallback
      ? 'A statement inside an unsupported QSP control block was not imported.'
      : category.message,
  );
  return true;
}

function processUnsupportedControlBlock(
  command: string,
  state: AnalysisState,
  context: AnalysisLineContext,
) {
  if (!/^(?:if|loop)\b.*:\s*$/i.test(command)) {
    return false;
  }
  state.analysis.statements.push({ kind: 'barrier', source: context.source });
  const category = classifyUnsupportedCommand(command);
  unsupported(context, category.feature, category.code, category.message);
  state.unsupportedBlockDepth = 1;
  return true;
}

function analyzeCommand(command: string, context: AnalysisLineContext) {
  const trimmed = command.trim();
  if (!trimmed || trimmed.startsWith('!')) {
    return;
  }
  if (handleAssignment(trimmed, context)) {
    return;
  }
  if (handleTextOutput(trimmed, context)) {
    return;
  }
  if (handleBareLiteral(trimmed, context)) {
    return;
  }
  if (handleSubroutineCall(trimmed, context)) {
    return;
  }
  if (handleNavigation(trimmed, context)) {
    return;
  }
  if (handleExitOrEnd(trimmed, context)) {
    return;
  }
  handleUnsupportedCommand(trimmed, context);
}

function handleAssignment(command: string, context: AnalysisLineContext) {
  const assignment = parseQspAssignment(command, context.source);
  if (assignment.kind === 'parsed') {
    context.analysis.effects.push(assignment.effect);
    context.analysis.statements.push({ kind: 'effect', effect: assignment.effect });
    context.report.convertedStatementCount += 1;
    touchQspFeature(context.report, 'variables');
    return true;
  }
  if (assignment.kind !== 'unsupported') {
    return false;
  }
  unsupported(context, 'variables', 'unsupported_variable_statement', assignment.message);
  return true;
}

function handleTextOutput(command: string, context: AnalysisLineContext) {
  const output = /^(\*?p(?:l)?|nl)\b\s*(.*)$/i.exec(command);
  if (!output) {
    return false;
  }
  if (output[1].toLocaleLowerCase() === 'nl' && !output[2]) {
    recordTextOutput('', context);
    return true;
  }
  const literal = parseQspStringLiteral(output[2]);
  if (literal !== undefined && consumedLiteralLength(output[2]) === output[2].trim().length) {
    recordTextOutput(literal, context);
  } else {
    unsupported(
      context,
      'text_output',
      'dynamic_text_expression',
      'A calculated QSP text expression was not imported.',
    );
  }
  return true;
}

function recordTextOutput(text: string, context: AnalysisLineContext) {
  context.analysis.text.push(text);
  context.analysis.statements.push({ kind: 'text', text });
  context.report.convertedStatementCount += 1;
  touchQspFeature(context.report, 'text_output');
}

function handleBareLiteral(command: string, context: AnalysisLineContext) {
  const literal = parseQspStringLiteral(command);
  if (literal === undefined || consumedLiteralLength(command) !== command.length) {
    return false;
  }
  recordTextOutput(literal, context);
  return true;
}

function handleSubroutineCall(command: string, context: AnalysisLineContext) {
  const call = /^(?:gs|gosub)\b\s*(.*)$/i.exec(command);
  if (!call) {
    return false;
  }
  touchQspFeature(context.report, 'subroutines');
  const expression = call[1].trim();
  const locationName = parseQspStringLiteral(expression);
  const length = consumedLiteralLength(expression);
  const argument = parseNavigationArgument(expression.slice(length).trim());
  if (locationName === undefined || locationName === '') {
    reportUnsupportedSubroutine(context, true);
    context.analysis.statements.push({ kind: 'call', source: context.source });
    return true;
  }
  if (containsQspInterpolation(expression.slice(0, length))) {
    reportUnsupportedSubroutine(context, true);
    context.analysis.statements.push({ kind: 'call', source: context.source });
    return true;
  }
  if (argument.ignored) {
    reportUnsupportedSubroutine(context, false);
    context.analysis.statements.push({ kind: 'call', source: context.source });
    return true;
  }
  context.analysis.statements.push({
    kind: 'call',
    target: { locationName, argument: argument.argument, source: context.source },
    source: context.source,
  });
  return true;
}

function reportUnsupportedSubroutine(context: AnalysisLineContext, dynamic: boolean) {
  addQspSourceIssue(
    context.report,
    context.source,
    dynamic ? 'dynamic_subroutine_target' : 'unsupported_subroutine_arguments',
    dynamic
      ? 'A calculated QSP subroutine target was not connected.'
      : 'This QSP subroutine call requires unsupported argument expressions or scope.',
  );
  context.report.unsupportedStatementCount += 1;
}

function handleNavigation(command: string, context: AnalysisLineContext) {
  const navigation = /^(?:goto|gt)\b\s*(.*)$/i.exec(command);
  if (!navigation) {
    return false;
  }
  const targetExpression = navigation[1];
  const target = parseQspStringLiteral(targetExpression);
  const targetLength = consumedLiteralLength(targetExpression);
  if (
    target === undefined ||
    target === '' ||
    containsQspInterpolation(targetExpression.slice(0, targetLength))
  ) {
    context.analysis.statements.push({ kind: 'navigation' });
    unsupported(
      context,
      'navigation',
      'dynamic_navigation_target',
      'A calculated QSP location target could not be connected.',
    );
    return true;
  }
  recordNavigationTarget(target, targetExpression.slice(targetLength).trim(), context);
  return true;
}

function recordNavigationTarget(target: string, remainder: string, context: AnalysisLineContext) {
  const argumentResult = parseNavigationArgument(remainder);
  const navigationTarget = {
    locationName: target,
    ...(argumentResult.argument !== undefined ? { argument: argumentResult.argument } : {}),
    source: context.source,
  };
  context.analysis.navigationTargets.push(navigationTarget);
  context.analysis.statements.push({ kind: 'navigation', target: navigationTarget });
  context.report.convertedStatementCount += 1;
  touchQspFeature(context.report, 'navigation');
  if (argumentResult.ignored) {
    reportIgnoredNavigationArguments(target, context);
  }
}

function reportIgnoredNavigationArguments(target: string, context: AnalysisLineContext) {
  addQspSourceIssue(
    context.report,
    context.source,
    'navigation_arguments_ignored',
    `Some arguments passed to the location "${target}" were not imported.`,
  );
  context.report.approximatedStatementCount += 1;
}

function handleExitOrEnd(command: string, context: AnalysisLineContext) {
  if (/^exit\s*$/i.test(command)) {
    context.analysis.statements.push({ kind: 'exit', source: context.source });
    return true;
  }
  return /^end\b/i.test(command);
}

function handleUnsupportedCommand(command: string, context: AnalysisLineContext) {
  if (isUnsupportedControlCommand(command)) {
    context.analysis.statements.push({ kind: 'barrier', source: context.source });
  }
  const category = classifyUnsupportedCommand(command);
  unsupported(context, category.feature, category.code, category.message);
  if (/^(?:if|elseif|else)\b.*:\s*(?:gs|gosub)\b/i.test(command)) {
    unsupported(
      context,
      'subroutines',
      'unsupported_subroutine',
      'A call in an unsupported QSP conditional was not connected.',
    );
  }
}

function isUnsupportedControlCommand(command: string) {
  return /^(?:if|elseif|else|loop|jump|dynamic|func|return)\b|^:/i.test(command);
}

function isControlHeader(command: string) {
  return /^(?:if|elseif|else|loop)\b/i.test(command);
}

function isQspBlockStart(command: string) {
  return /^(?:act|if|loop)\b.*:\s*$/i.test(command);
}

function unsupported(
  context: SourceReportContext,
  feature: QspFeatureId,
  code: string,
  message: string,
) {
  addQspSourceIssue(context.report, context.source, code, message);
  context.report.unsupportedStatementCount += 1;
  touchQspFeature(context.report, feature);
}

function reportMultipleNavigationTargets(state: AnalysisState) {
  if (state.analysis.navigationTargets.length <= 1) {
    return;
  }
  addQspSourceIssue(
    state.report,
    state.source,
    'multiple_linear_navigation_targets',
    'Several linear GOTO statements were found; all are shown as alternative graph paths.',
  );
  state.report.approximatedStatementCount += 1;
}
