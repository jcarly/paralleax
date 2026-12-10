import type { Projection } from './storyGraphLayoutTypes';
import { compareVertexOrder, getMinimumOrder, requireDefined } from './storyGraphLayoutUtils';

export function getRanks(component: string[], projection: Projection): Map<string, number> {
  const strongComponents = getStrongComponents(component, projection);
  const componentByVertex = getComponentMembership(strongComponents);
  const graph = buildCondensedComponentGraph(
    component,
    projection,
    componentByVertex,
    strongComponents.length,
  );
  const order = orderCondensedComponents(strongComponents, graph, projection);
  return assignComponentRanks(strongComponents, order, projection);
}

interface CondensedComponentGraph {
  predecessors: Set<number>[];
  successors: Set<number>[];
}

interface CondensedComponentOrder {
  indices: number[];
  bases: number[];
}

function getComponentMembership(strongComponents: string[][]): Map<string, number> {
  const componentByVertex = new Map<string, number>();
  strongComponents.forEach((members, index) => {
    members.forEach((key) => componentByVertex.set(key, index));
  });
  return componentByVertex;
}

function buildCondensedComponentGraph(
  component: string[],
  projection: Projection,
  componentByVertex: Map<string, number>,
  componentCount: number,
): CondensedComponentGraph {
  const predecessors = Array.from({ length: componentCount }, () => new Set<number>());
  const successors = Array.from({ length: componentCount }, () => new Set<number>());
  for (const source of component) {
    for (const target of projection.outgoing.get(source) ?? []) {
      const sourceComponent = requireDefined(componentByVertex.get(source));
      const targetComponent = requireDefined(componentByVertex.get(target));
      if (sourceComponent === targetComponent) {
        continue;
      }
      successors[sourceComponent].add(targetComponent);
      predecessors[targetComponent].add(sourceComponent);
    }
  }
  return { predecessors, successors };
}

function orderCondensedComponents(
  strongComponents: string[][],
  graph: CondensedComponentGraph,
  projection: Projection,
): CondensedComponentOrder {
  const componentOrder = strongComponents.map((members) => getMinimumOrder(members, projection));
  const indegrees = graph.predecessors.map((items) => items.size);
  const pending = indegrees
    .map((indegree, index) => ({ indegree, index }))
    .filter(({ indegree }) => indegree === 0)
    .map(({ index }) => index)
    .sort((left, right) => componentOrder[left] - componentOrder[right]);
  const bases = strongComponents.map(() => 0);
  const indices: number[] = [];
  while (pending.length > 0) {
    const componentIndex = requireDefined(pending.shift());
    indices.push(componentIndex);
    for (const successor of graph.successors[componentIndex]) {
      updateComponentBase(successor, componentIndex, bases, strongComponents);
      indegrees[successor] -= 1;
      if (indegrees[successor] === 0) {
        insertComponentInOrder(pending, successor, componentOrder);
      }
    }
  }
  return { indices, bases };
}

function updateComponentBase(
  successor: number,
  source: number,
  bases: number[],
  strongComponents: string[][],
): void {
  bases[successor] = Math.max(bases[successor], bases[source] + strongComponents[source].length);
}

function insertComponentInOrder(pending: number[], componentIndex: number, order: number[]): void {
  pending.push(componentIndex);
  pending.sort((left, right) => order[left] - order[right]);
}

function assignComponentRanks(
  strongComponents: string[][],
  order: CondensedComponentOrder,
  projection: Projection,
): Map<string, number> {
  const ranks = new Map<string, number>();
  for (const componentIndex of order.indices) {
    const members = [...strongComponents[componentIndex]].sort((left, right) => {
      const leftVertex = requireDefined(projection.byKey.get(left));
      const rightVertex = requireDefined(projection.byKey.get(right));
      return (
        leftVertex.currentPosition.y - rightVertex.currentPosition.y ||
        leftVertex.currentPosition.x - rightVertex.currentPosition.x ||
        compareVertexOrder(leftVertex, rightVertex)
      );
    });
    members.forEach((key, memberIndex) =>
      ranks.set(key, order.bases[componentIndex] + memberIndex),
    );
  }
  return ranks;
}

interface StrongComponentFrame {
  key: string;
  parent?: string;
  targets: string[];
  nextTargetIndex: number;
}

interface StrongComponentSearchState {
  projection: Projection;
  allowed: Set<string>;
  indices: Map<string, number>;
  lowLinks: Map<string, number>;
  componentStack: string[];
  onStack: Set<string>;
  traversalStack: StrongComponentFrame[];
  result: string[][];
  nextIndex: number;
}

function getStrongComponents(component: string[], projection: Projection): string[][] {
  const state = createStrongComponentSearchState(component, projection);
  for (const key of getOrderedComponentKeys(component, projection)) {
    if (!state.indices.has(key)) {
      visitStrongComponentRoot(key, state);
    }
  }
  return state.result;
}

function createStrongComponentSearchState(
  component: string[],
  projection: Projection,
): StrongComponentSearchState {
  return {
    projection,
    allowed: new Set(component),
    indices: new Map(),
    lowLinks: new Map(),
    componentStack: [],
    onStack: new Set(),
    traversalStack: [],
    result: [],
    nextIndex: 0,
  };
}

function getOrderedComponentKeys(component: string[], projection: Projection): string[] {
  return [...component].sort((left, right) =>
    compareVertexOrder(
      requireDefined(projection.byKey.get(left)),
      requireDefined(projection.byKey.get(right)),
    ),
  );
}

function visitStrongComponentRoot(key: string, state: StrongComponentSearchState): void {
  openStrongComponentVertex(key, state);
  state.traversalStack.push(createStrongComponentFrame(key, state));
  while (state.traversalStack.length > 0) {
    advanceStrongComponentTraversal(state);
  }
}

function openStrongComponentVertex(key: string, state: StrongComponentSearchState): void {
  state.indices.set(key, state.nextIndex);
  state.lowLinks.set(key, state.nextIndex);
  state.nextIndex += 1;
  state.componentStack.push(key);
  state.onStack.add(key);
}

function createStrongComponentFrame(
  key: string,
  state: StrongComponentSearchState,
): StrongComponentFrame {
  return { key, targets: getStrongComponentTargets(key, state), nextTargetIndex: 0 };
}

function getStrongComponentTargets(key: string, state: StrongComponentSearchState): string[] {
  return [...(state.projection.outgoing.get(key) ?? [])]
    .filter((target) => state.allowed.has(target))
    .sort((left, right) =>
      compareVertexOrder(
        requireDefined(state.projection.byKey.get(left)),
        requireDefined(state.projection.byKey.get(right)),
      ),
    );
}

function advanceStrongComponentTraversal(state: StrongComponentSearchState): void {
  const frame = requireDefined(state.traversalStack.at(-1));
  const target = frame.targets.at(frame.nextTargetIndex);
  if (target !== undefined) {
    visitStrongComponentTarget(frame, target, state);
    return;
  }
  finishStrongComponentFrame(frame, state);
}

function visitStrongComponentTarget(
  frame: StrongComponentFrame,
  target: string,
  state: StrongComponentSearchState,
): void {
  frame.nextTargetIndex += 1;
  if (!state.indices.has(target)) {
    openStrongComponentVertex(target, state);
    state.traversalStack.push({
      ...createStrongComponentFrame(target, state),
      parent: frame.key,
    });
    return;
  }
  if (state.onStack.has(target)) {
    updateLowLinkFromIndex(frame.key, target, state);
  }
}

function finishStrongComponentFrame(
  frame: StrongComponentFrame,
  state: StrongComponentSearchState,
): void {
  state.traversalStack.pop();
  if (frame.parent !== undefined) {
    updateLowLinkFromChild(frame.parent, frame.key, state);
  }
  if (state.lowLinks.get(frame.key) !== state.indices.get(frame.key)) {
    return;
  }
  state.result.push(collectStrongComponent(frame.key, state));
}

function updateLowLinkFromIndex(
  source: string,
  target: string,
  state: StrongComponentSearchState,
): void {
  state.lowLinks.set(
    source,
    Math.min(requireDefined(state.lowLinks.get(source)), requireDefined(state.indices.get(target))),
  );
}

function updateLowLinkFromChild(
  source: string,
  child: string,
  state: StrongComponentSearchState,
): void {
  state.lowLinks.set(
    source,
    Math.min(requireDefined(state.lowLinks.get(source)), requireDefined(state.lowLinks.get(child))),
  );
}

function collectStrongComponent(root: string, state: StrongComponentSearchState): string[] {
  const members: string[] = [];
  let member: string;
  do {
    member = requireDefined(state.componentStack.pop());
    state.onStack.delete(member);
    members.push(member);
  } while (member !== root);
  return members;
}
