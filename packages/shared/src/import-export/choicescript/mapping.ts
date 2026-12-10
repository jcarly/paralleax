import { defaultStoryAccess } from '../../access-control.js';
import type { Interaction } from '../../model/interactions.js';
import type { Story } from '../../model/stories.js';
import type { StatValue, StatValueType } from '../../model/stats.js';
import { buildImportedTrigger, groupImportedTriggerRoutes } from '../story-builders.js';
import { requireMappedValue } from '../require-mapped-value.js';
import { layoutChoiceScriptGraph } from './graph-builder.js';
import { escapeHtml, humanizeIdentifier, normalizeIdentifier, truncate } from './helpers.js';
import type {
  DirectEdge,
  DraftNode,
  ParsedScene,
  SourceCondition,
  SourceEffect,
  SourceLine,
  Statement,
  VariableDeclaration,
} from './models.js';
import { addChoiceScriptSourceIssue as addIssue } from './report.js';
import type { ChoiceScriptImportOptions, ChoiceScriptImportReport } from './types.js';
import { isNonEmptyString } from '../../strings.js';

export interface ChoiceScriptGraphMappingInput {
  graph: { nodes: DraftNode[]; edges: DirectEdge[] };
  orderedScenes: ParsedScene[];
  declarations: VariableDeclaration[];
  report: ChoiceScriptImportReport;
  options: ChoiceScriptImportOptions;
}

interface ChoiceScriptGraphMappingContext {
  declarations: VariableDeclaration[];
  report: ChoiceScriptImportReport;
  options: ChoiceScriptImportOptions;
  variableIds: Map<string, { definitionId: string; assignmentId: string }>;
  interactionIds: Map<string, string>;
  incoming: Map<string, DirectEdge[]>;
  positions: Map<string, { x: number; y: number }>;
}

export function mapChoiceScriptGraphToStory(input: ChoiceScriptGraphMappingInput): Story {
  const context = createGraphMappingContext(input);
  const interactions = input.graph.nodes.map((node) => mapGraphNode(node, context));
  input.report.interactionCount = interactions.length;
  return buildMappedStory(input, context, interactions);
}

function createGraphMappingContext(
  input: ChoiceScriptGraphMappingInput,
): ChoiceScriptGraphMappingContext {
  const variableIds = new Map(
    input.declarations.map((declaration) => [
      declaration.sourceKey,
      { definitionId: input.options.createId(), assignmentId: input.options.createId() },
    ]),
  );
  const interactionIds = new Map(
    input.graph.nodes.map((node) => [node.key, input.options.createId()]),
  );
  const incoming = new Map(input.graph.nodes.map((node) => [node.key, [] as DirectEdge[]]));
  for (const edge of input.graph.edges) {
    incoming.get(edge.to)?.push(edge);
  }
  const positions = layoutChoiceScriptGraph(input.graph.nodes, input.graph.edges);
  return {
    declarations: input.declarations,
    report: input.report,
    options: input.options,
    variableIds,
    interactionIds,
    incoming,
    positions,
  };
}

function mapGraphNode(node: DraftNode, context: ChoiceScriptGraphMappingContext): Interaction {
  const triggers = mapNodeTriggers(node, context);
  const statEffects = mapNodeEffects(node.effects, context);
  return {
    id: requireMappedValue(
      context.interactionIds.get(node.key),
      `ChoiceScript interaction "${node.key}"`,
    ),
    title: node.title,
    body: renderVariableInterpolations(
      node.body,
      node.sceneName,
      context.declarations,
      context.variableIds,
    ),
    position: requireMappedValue(
      context.positions.get(node.key),
      `ChoiceScript layout position for "${node.key}"`,
    ),
    ...(statEffects.length > 0 ? { statEffects } : {}),
    triggers,
  };
}

function mapNodeEffects(
  effects: SourceEffect[],
  context: ChoiceScriptGraphMappingContext,
): NonNullable<Interaction['statEffects']> {
  return effects.flatMap((effect) => {
    const declaration = resolveVariableDeclaration(
      context.declarations,
      effect.sceneName,
      effect.name,
    );
    const ids = declaration ? context.variableIds.get(declaration.sourceKey) : undefined;
    if (!declaration || !ids) {
      reportMappingIssue(
        context,
        effect.source,
        'unknown_variable_effect',
        `The variable "${effect.name}" is assigned but has no supported declaration.`,
      );
      return [];
    }
    if (typeof effect.value !== declaration.valueType) {
      reportMappingIssue(
        context,
        effect.source,
        'variable_type_mismatch',
        `The assignment to "${effect.name}" does not match its declared type.`,
      );
      return [];
    }
    return [{ statId: ids.assignmentId, operation: effect.operation, value: effect.value }];
  });
}

function mapNodeTriggers(node: DraftNode, context: ChoiceScriptGraphMappingContext) {
  const incomingEdges = context.incoming.get(node.key) ?? [];
  if (incomingEdges.length === 0) {
    return [buildImportedTrigger(context.options.createId(), [], [[]])];
  }
  const routeGroups = groupImportedTriggerRoutes(
    incomingEdges.map((edge) => mapImportedRoute(edge, context)),
  );
  return routeGroups.map((group) =>
    buildImportedTrigger(
      context.options.createId(),
      group.inputInteractionIds.map((key) =>
        requireMappedValue(context.interactionIds.get(key), `ChoiceScript interaction "${key}"`),
      ),
      group.conditionGroups,
    ),
  );
}

function mapImportedRoute(edge: DirectEdge, context: ChoiceScriptGraphMappingContext) {
  const condition = edge.condition
    ? mapSourceCondition(edge.condition, context.declarations, context.variableIds, context.report)
    : undefined;
  return {
    inputInteractionId: edge.from,
    conditionGroups: [condition ? [condition] : []],
  };
}

function reportMappingIssue(
  context: ChoiceScriptGraphMappingContext,
  source: SourceLine,
  code: string,
  message: string,
): void {
  addIssue(context.report, source, code, message);
  context.report.approximatedCommandCount += 1;
}

function buildMappedStory(
  input: ChoiceScriptGraphMappingInput,
  context: ChoiceScriptGraphMappingContext,
  interactions: Interaction[],
): Story {
  const { options } = context;
  return {
    id: options.storyId,
    revision: 1,
    title: truncate(
      resolveStoryTitle(input.orderedScenes).trim() || 'Imported ChoiceScript story',
      200,
    ),
    startDateTime: options.timestamp.slice(0, 16),
    locations: [],
    characters: [],
    statDefinitions: createStatDefinitions(context.declarations, context.variableIds),
    stats: createStatAssignments(context.declarations, context.variableIds),
    itemDefinitions: [],
    graphDecorations: [],
    interactions,
    access: { ...defaultStoryAccess },
    createdAt: options.timestamp,
    updatedAt: options.timestamp,
  };
}

function resolveStoryTitle(scenes: ParsedScene[]): string {
  return (
    scenes.find(({ name }) => name === 'startup')?.title ??
    scenes.find(({ title }) => isNonEmptyString(title))?.title ??
    humanizeIdentifier(scenes[0].name)
  );
}

function createStatDefinitions(
  declarations: VariableDeclaration[],
  variableIds: ReadonlyMap<string, { definitionId: string; assignmentId: string }>,
): NonNullable<Story['statDefinitions']> {
  return declarations.map((declaration) => {
    const ids = requireMappedValue(
      variableIds.get(declaration.sourceKey),
      `ChoiceScript variable "${declaration.sourceKey}"`,
    );
    return {
      id: ids.definitionId,
      name: declaration.temporary
        ? `${humanizeIdentifier(declaration.name)} (${humanizeIdentifier(declaration.sceneName ?? '')})`
        : humanizeIdentifier(declaration.name),
      valueType: declaration.valueType,
      category: declaration.temporary ? 'ChoiceScript temp' : 'ChoiceScript',
    };
  });
}

function createStatAssignments(
  declarations: VariableDeclaration[],
  variableIds: ReadonlyMap<string, { definitionId: string; assignmentId: string }>,
): NonNullable<Story['stats']> {
  return declarations.map((declaration) => {
    const ids = requireMappedValue(
      variableIds.get(declaration.sourceKey),
      `ChoiceScript variable "${declaration.sourceKey}"`,
    );
    return {
      id: ids.assignmentId,
      statDefinitionId: ids.definitionId,
      initialValue: declaration.value,
    };
  });
}

export function collectChoiceScriptVariableDeclarations(
  scenes: ParsedScene[],
  report: ChoiceScriptImportReport,
): VariableDeclaration[] {
  const context = { declarations: [] as VariableDeclaration[], report };
  for (const scene of scenes) {
    collectVariableDeclarations(scene.statements, context);
  }
  return context.declarations;
}

function collectVariableDeclarations(
  statements: Statement[],
  context: { declarations: VariableDeclaration[]; report: ChoiceScriptImportReport },
): void {
  for (const statement of statements) {
    if (statement.kind === 'choice') {
      for (const option of statement.options) {
        collectVariableDeclarations(option.statements, context);
      }
    } else if (statement.kind === 'declare') {
      collectVariableDeclaration(statement, context);
    }
  }
}

function collectVariableDeclaration(
  statement: Extract<Statement, { kind: 'declare' }>,
  context: { declarations: VariableDeclaration[]; report: ChoiceScriptImportReport },
): void {
  const sourceKey = statement.temporary
    ? temporaryVariableKey(statement.source.sceneName, statement.name)
    : globalVariableKey(statement.name);
  if (context.declarations.some((declaration) => declaration.sourceKey === sourceKey)) {
    addIssue(
      context.report,
      statement.source,
      'duplicate_variable_declaration',
      `The variable "${statement.name}" is declared more than once in the same scope.`,
      'error',
    );
    return;
  }
  context.declarations.push({
    sourceKey,
    name: statement.name,
    ...(statement.temporary ? { sceneName: statement.source.sceneName } : {}),
    value: statement.value,
    valueType: inferStatValueType(statement.value),
    temporary: statement.temporary,
    source: statement.source,
  });
}

function resolveVariableDeclaration(
  declarations: VariableDeclaration[],
  sceneName: string,
  name: string,
) {
  const normalizedName = normalizeIdentifier(name);
  return (
    declarations.find(
      ({ sourceKey }) => sourceKey === temporaryVariableKey(sceneName, normalizedName),
    ) ?? declarations.find(({ sourceKey }) => sourceKey === globalVariableKey(normalizedName))
  );
}

function mapSourceCondition(
  condition: SourceCondition,
  declarations: VariableDeclaration[],
  variableIds: ReadonlyMap<string, { definitionId: string; assignmentId: string }>,
  report: ChoiceScriptImportReport,
) {
  const declaration = resolveVariableDeclaration(
    declarations,
    condition.source.sceneName,
    condition.name,
  );
  const ids = declaration ? variableIds.get(declaration.sourceKey) : undefined;
  const failure = getConditionMappingFailure(condition, declaration, ids);
  if (failure) {
    addIssue(report, condition.source, failure.code, failure.message);
    report.approximatedCommandCount += 1;
    return undefined;
  }
  if (!ids) {
    return undefined;
  }
  return {
    statId: ids.assignmentId,
    operator: condition.operator,
    value: condition.value,
  };
}

function getConditionMappingFailure(
  condition: SourceCondition,
  declaration: VariableDeclaration | undefined,
  ids: { definitionId: string; assignmentId: string } | undefined,
): { code: string; message: string } | undefined {
  if (isConditionValueUnsupported(condition, declaration, ids)) {
    return {
      code: 'unsupported_variable_condition',
      message: `The condition on "${condition.name}" could not be mapped to a typed stat.`,
    };
  }
  if (declaration && isConditionOperatorUnsupported(condition, declaration)) {
    return {
      code: 'unsupported_variable_operator',
      message: `The condition on "${condition.name}" uses a numeric operator on a non-numeric value.`,
    };
  }
  return undefined;
}

function isConditionValueUnsupported(
  condition: SourceCondition,
  declaration: VariableDeclaration | undefined,
  ids: { definitionId: string; assignmentId: string } | undefined,
): boolean {
  return !declaration || !ids || typeof condition.value !== declaration.valueType;
}

function isConditionOperatorUnsupported(
  condition: SourceCondition,
  declaration: VariableDeclaration,
): boolean {
  return declaration.valueType !== 'number' && !['eq', 'neq'].includes(condition.operator);
}

function renderVariableInterpolations(
  body: string,
  sceneName: string,
  declarations: VariableDeclaration[],
  variableIds: ReadonlyMap<string, { definitionId: string; assignmentId: string }>,
) {
  return body.replace(
    /<span data-cs-variable="([a-z_][a-z0-9_]*)"><\/span>/gi,
    (_match, name: string) => {
      const declaration = resolveVariableDeclaration(declarations, sceneName, name);
      const ids = declaration ? variableIds.get(declaration.sourceKey) : undefined;
      return ids
        ? `<span data-stat-value="${escapeHtml(ids.assignmentId)}"></span>`
        : `\${${name}}`;
    },
  );
}

function globalVariableKey(name: string) {
  return `global:${normalizeIdentifier(name)}`;
}

function inferStatValueType(value: StatValue): StatValueType {
  if (typeof value === 'number') {
    return 'number';
  }
  if (typeof value === 'boolean') {
    return 'boolean';
  }
  return 'string';
}

function temporaryVariableKey(sceneName: string, name: string) {
  return `temp:${normalizeIdentifier(sceneName)}:${normalizeIdentifier(name)}`;
}
