import { defaultStoryAccess } from '../../access-control.js';
import type { Interaction } from '../../model/interactions.js';
import type { Story } from '../../model/stories.js';
import type { StatEffect, StatValueType } from '../../model/stats.js';
import { layoutImportedGraph } from '../layout.js';
import { truncateImportedText } from '../source-utils.js';
import {
  buildImportedTrigger,
  groupImportedTriggerRoutes,
  type ImportedTriggerRouteGroup,
} from '../story-builders.js';
import { requireMappedValue } from '../require-mapped-value.js';
import { analyzeQspCode } from './analyzer.js';
import { qspVariableInitialValue, qspVariableKey, qspVariableValueType } from './expressions.js';
import type {
  AnalyzedQspLocation,
  ParsedQspLocation,
  QspDraftEdge,
  QspDraftNode,
  QspSourceCondition,
  QspVariableEffect,
} from './models.js';
import { buildQspDraftGraph } from './control-flow.js';
import { addQspSourceIssue } from './report.js';
import type { QspImportOptions, QspImportReport } from './types.js';

const PROGRESS_REPORT_INTERVAL = 25;

type QspMappingProgress = {
  report: (currentFile: string) => void;
  setNodeCount: (count: number) => void;
};

type QspDraftGraph = ReturnType<typeof buildQspDraftGraph>;
type QspVariable = ReturnType<typeof collectQspVariables>[number];
type QspRouteCondition = Omit<QspSourceCondition, 'source'>;
type QspRouteGroup = ImportedTriggerRouteGroup<QspRouteCondition>;

interface QspMappingContext extends QspDraftGraph {
  variables: QspVariable[];
  variableIds: Map<string, { definitionId: string; assignmentId: string }>;
  incoming: Map<string, QspDraftEdge[]>;
  ids: Map<string, string>;
  positions: ReturnType<typeof layoutImportedGraph>;
}

export function mapQspLocationsToStory(
  locations: ParsedQspLocation[],
  sourceName: string,
  report: QspImportReport,
  options: QspImportOptions,
): Story {
  const progress = createQspMappingProgress(locations, options);
  const analyzedLocations = analyzeQspLocations(locations, report, progress.report);
  const draftGraph = buildQspDraftGraph(analyzedLocations, report, progress.report);
  progress.setNodeCount(draftGraph.nodes.length);
  const context = prepareQspMapping({ locations, analyzedLocations, report, options, draftGraph });
  const interactions = mapQspInteractions(context, sourceName, options, progress.report);
  report.interactionCount = interactions.length;
  return createQspStory({ sourceName, options, interactions, context });
}

function createQspMappingProgress(
  locations: ParsedQspLocation[],
  options: QspImportOptions,
): QspMappingProgress {
  let totalMappingWork =
    locations.reduce((total, location) => total + 1 + location.actions.length, 0) * 3;
  let completedMappingWork = 0;
  const report = (currentFile: string) => {
    completedMappingWork += 1;
    if (
      completedMappingWork === 1 ||
      completedMappingWork % PROGRESS_REPORT_INTERVAL === 0 ||
      completedMappingWork === totalMappingWork
    ) {
      options.onProgress?.({
        phase: 'mapping',
        completed: completedMappingWork,
        total: totalMappingWork,
        currentFile,
      });
    }
  };
  options.onProgress?.({ phase: 'mapping', completed: 0, total: totalMappingWork });
  return {
    report,
    setNodeCount: (count) => {
      totalMappingWork = completedMappingWork + count;
    },
  };
}

function analyzeQspLocations(
  locations: ParsedQspLocation[],
  report: QspImportReport,
  reportProgress: QspMappingProgress['report'],
): AnalyzedQspLocation[] {
  return locations.map((location) => {
    const analysis = analyzeQspCode(location.code, location.source, report);
    reportProgress(location.source.fileName);
    return {
      location,
      analysis,
      actions: location.actions.map((action) => {
        const actionAnalysis = analyzeQspCode(action.code, action.source, report);
        reportProgress(action.source.fileName);
        return { action, analysis: actionAnalysis };
      }),
    };
  });
}

function prepareQspMapping({
  locations,
  analyzedLocations,
  report,
  options,
  draftGraph,
}: {
  locations: ParsedQspLocation[];
  analyzedLocations: AnalyzedQspLocation[];
  report: QspImportReport;
  options: QspImportOptions;
  draftGraph: QspDraftGraph;
}): QspMappingContext {
  const { nodes, edges, returnVariables } = draftGraph;
  const variables = collectQspVariables(analyzedLocations);
  for (const name of returnVariables) {
    variables.push({ key: qspVariableKey(name), name, valueType: 'string' });
  }
  const variableIds = new Map(
    variables.map((variable) => [
      variable.key,
      { definitionId: options.createId(), assignmentId: options.createId() },
    ]),
  );
  const incoming = createIncomingEdges(nodes, edges);
  reportUnreachableQspLocations(locations, incoming, report);
  const ids = new Map(nodes.map((node) => [node.key, options.createId()]));
  const positions = layoutImportedGraph(nodes, edges);
  return { ...draftGraph, variables, variableIds, incoming, ids, positions };
}

function createIncomingEdges(nodes: QspDraftNode[], edges: QspDraftEdge[]) {
  const incoming = new Map(nodes.map(({ key }) => [key, [] as QspDraftEdge[]]));
  for (const edge of edges) {
    incoming.get(edge.to)?.push(edge);
  }
  return incoming;
}

function reportUnreachableQspLocations(
  locations: ParsedQspLocation[],
  incoming: Map<string, QspDraftEdge[]>,
  report: QspImportReport,
) {
  for (const [index, location] of locations.slice(1).entries()) {
    if ((incoming.get(`location:${index + 1}`) ?? []).length > 0) {
      continue;
    }
    addQspSourceIssue(
      report,
      location.source,
      'unreachable_location_imported_as_root',
      `The location "${location.name}${location.entryArgument === undefined ? '' : ` (${location.entryArgument})`}" has no supported incoming path and is exposed as a root interaction for graph inspection.`,
    );
    report.approximatedStatementCount += 1;
  }
}

function mapQspInteractions(
  context: QspMappingContext,
  sourceName: string,
  options: QspImportOptions,
  reportProgress: QspMappingProgress['report'],
): Interaction[] {
  return context.nodes.map((node) =>
    mapQspInteraction({ node, context, sourceName, options, reportProgress }),
  );
}

function mapQspInteraction({
  node,
  context,
  sourceName,
  options,
  reportProgress,
}: {
  node: QspDraftNode;
  context: QspMappingContext;
  sourceName: string;
  options: QspImportOptions;
  reportProgress: QspMappingProgress['report'];
}): Interaction {
  const routeGroups = mapQspNodeRoutes(
    node,
    context.incoming.get(node.key) ?? [],
    context.returnVariables,
  );
  const statEffects = mapQspEffects(node.effects, context.variableIds);
  const interaction: Interaction = {
    id: requireMappedValue(context.ids.get(node.key), `QSP interaction "${node.key}"`),
    title: node.title,
    body: node.body,
    position: requireMappedValue(
      context.positions.get(node.key),
      `QSP layout position for "${node.key}"`,
    ),
    ...(statEffects.length > 0 ? { statEffects } : {}),
    triggers: routeGroups.map((routeGroup) => mapQspTrigger(routeGroup, node, context, options)),
  };
  reportProgress(context.nodeFiles.get(node.key) ?? sourceName);
  return interaction;
}

function mapQspNodeRoutes(
  node: QspDraftNode,
  incomingEdges: QspDraftEdge[],
  returnVariables: Set<string>,
): QspRouteGroup[] {
  const routeGroups = groupImportedTriggerRoutes(
    incomingEdges.map((edge) => mapQspEdgeRoute(edge, node.conditionGroups)),
  );
  if (!routeGroups.length || (node.key === 'location:0' && returnVariables.size > 0)) {
    routeGroups.push({ inputInteractionIds: [], conditionGroups: [[]] });
  }
  return routeGroups;
}

function mapQspEdgeRoute(edge: QspDraftEdge, nodeGroups?: QspSourceCondition[][]) {
  const edgeGroups = edge.conditionGroups ?? [[]];
  const ownGroups = nodeGroups ?? [[]];
  return {
    inputInteractionId: edge.from,
    conditionGroups: edgeGroups.flatMap((group) =>
      ownGroups.map((own) => [...group, ...own].map(toQspRouteCondition)),
    ),
  };
}

function toQspRouteCondition({
  variableName,
  operator,
  value,
}: QspSourceCondition): QspRouteCondition {
  return { variableName, operator, value };
}

function mapQspTrigger(
  route: QspRouteGroup,
  node: QspDraftNode,
  context: QspMappingContext,
  options: QspImportOptions,
) {
  const trigger = buildImportedTrigger(
    options.createId(),
    route.inputInteractionIds.map((key) =>
      requireMappedValue(context.ids.get(key), `QSP interaction "${key}"`),
    ),
    route.conditionGroups.map((group) =>
      group.map((condition) => mapQspCondition(condition, context)),
    ),
  );
  // Disconnected generated nodes remain inspectable without becoming roots.
  if (!route.inputInteractionIds.length && !/^location:\d+$/.test(node.key)) {
    trigger.appearanceProbability = 0;
  }
  return trigger;
}

function mapQspCondition(condition: QspRouteCondition, context: QspMappingContext) {
  return {
    statId: requireMappedValue(
      context.variableIds.get(qspVariableKey(condition.variableName)),
      `QSP variable "${condition.variableName}"`,
    ).assignmentId,
    operator: condition.operator,
    value: condition.value,
  };
}

function createQspStory({
  sourceName,
  options,
  interactions,
  context,
}: {
  sourceName: string;
  options: QspImportOptions;
  interactions: Interaction[];
  context: QspMappingContext;
}): Story {
  return {
    id: options.storyId,
    revision: 1,
    title: importedStoryTitle(sourceName),
    startDateTime: options.timestamp.slice(0, 16),
    locations: [],
    characters: [],
    statDefinitions: mapQspStatDefinitions(context),
    stats: mapQspStats(context),
    itemDefinitions: [],
    graphDecorations: [],
    interactions,
    access: { ...defaultStoryAccess },
    createdAt: options.timestamp,
    updatedAt: options.timestamp,
  };
}

function mapQspStatDefinitions({ variables, variableIds, returnVariables }: QspMappingContext) {
  return variables.map((variable) => {
    const ids = requireMappedValue(variableIds.get(variable.key), `QSP variable "${variable.key}"`);
    return {
      id: ids.definitionId,
      name: returnVariables.has(variable.name)
        ? variable.name.slice(1)
        : displayQspVariableName(variable.name),
      valueType: variable.valueType,
      category: 'QSP',
    };
  });
}

function mapQspStats({ variables, variableIds }: QspMappingContext) {
  return variables.map((variable) => {
    const ids = requireMappedValue(variableIds.get(variable.key), `QSP variable "${variable.key}"`);
    return {
      id: ids.assignmentId,
      statDefinitionId: ids.definitionId,
      initialValue: qspVariableInitialValue(variable.name),
    };
  });
}

function collectQspVariables(locations: AnalyzedQspLocation[]) {
  const variables = new Map<
    string,
    { key: string; name: string; valueType: Extract<StatValueType, 'number' | 'string'> }
  >();
  const add = (name: string) => {
    const key = qspVariableKey(name);
    if (!variables.has(key)) {
      variables.set(key, { key, name, valueType: qspVariableValueType(name) });
    }
  };
  for (const location of locations) {
    collectEffects(location.analysis.effects, add);
    for (const action of location.actions) {
      collectEffects(action.analysis.effects, add);
      collectConditionVariables(action.action.conditionGroups ?? [], add);
    }
  }
  return [...variables.values()];
}

function collectEffects(effects: QspVariableEffect[], add: (name: string) => void) {
  for (const effect of effects) {
    add(effect.variableName);
  }
}

function collectConditionVariables(
  conditionGroups: QspSourceCondition[][],
  add: (name: string) => void,
) {
  for (const group of conditionGroups) {
    for (const condition of group) {
      add(condition.variableName);
    }
  }
}

function mapQspEffects(
  effects: QspVariableEffect[],
  variableIds: ReadonlyMap<string, { definitionId: string; assignmentId: string }>,
): StatEffect[] {
  const collapsed = new Map<string, Omit<StatEffect, 'statId'>>();
  for (const effect of effects) {
    const key = qspVariableKey(effect.variableName);
    const current = collapsed.get(key);
    if (effect.operation === 'set') {
      collapsed.set(key, { operation: 'set', value: effect.value });
      continue;
    }
    const currentValue = typeof current?.value === 'number' ? current.value : 0;
    collapsed.set(key, {
      operation: current?.operation === 'set' ? 'set' : 'add',
      value: currentValue + effect.value,
    });
  }
  return [...collapsed].map(([key, effect]) => ({
    statId: requireMappedValue(variableIds.get(key), `QSP variable "${key}"`).assignmentId,
    ...effect,
  }));
}

function displayQspVariableName(name: string) {
  const indexStart = name.indexOf('[');
  const sourceName = indexStart < 0 ? name : name.slice(0, indexStart);
  const value = sourceName
    .replace(/^\$/, '')
    .replace(/[_.-]+/g, ' ')
    .trim();
  const baseName = value ? value.charAt(0).toLocaleUpperCase() + value.slice(1) : 'QSP variable';
  if (indexStart < 0) {
    return baseName;
  }
  const serializedIndex = name.slice(indexStart + 1, -1);
  let displayIndex = serializedIndex;
  if (serializedIndex.startsWith('"')) {
    try {
      displayIndex = String(JSON.parse(serializedIndex));
    } catch {
      // Canonical imported references are valid JSON; retain the source if legacy data is not.
    }
  }
  return `${baseName} [${displayIndex}]`;
}

function importedStoryTitle(sourceName: string) {
  const withoutExtension = sourceName
    .replace(/\.(?:qsp|gam|qsps|qsp-txt|txt-qsp|qsrc)$/i, '')
    .trim();
  return truncateImportedText(withoutExtension || 'Imported QSP story', 200);
}
