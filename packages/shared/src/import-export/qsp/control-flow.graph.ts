import { truncateImportedText } from '../source-utils.js';
import type { QspDraftNode, QspSourceCondition, QspSourcePosition } from './models.js';
import type { QspDraftGraphState } from './control-flow.state.js';
import { addQspSourceIssue } from './report.js';

/**
 * Iterative Kosaraju: large source graphs must not consume the JS call stack.
 */

/** Iterative Kosaraju: large source graphs must not consume the JS call stack. */
export function cyclicVertices(graph: Set<number>[]) {
  const reverse = reverseGraph(graph);
  const seen = new Set<number>();
  const cyclic = new Set<number>();
  for (const start of finishOrder(graph).reverse()) {
    if (seen.has(start)) {
      continue;
    }
    const component = collectComponent(start, reverse, seen);
    if (component.length > 1 || graph[start]?.has(start)) {
      for (const node of component) {
        cyclic.add(node);
      }
    }
  }
  return cyclic;
}

function reverseGraph(graph: Set<number>[]) {
  const reverse = graph.map(() => new Set<number>());
  graph.forEach((targets, owner) => {
    for (const target of targets) {
      reverse[target]?.add(owner);
    }
  });
  return reverse;
}

function finishOrder(graph: Set<number>[]) {
  const seen = new Set<number>();
  const order: number[] = [];
  for (let start = 0; start < graph.length; start += 1) {
    if (!seen.has(start)) {
      appendFinishOrder(graph, start, seen, order);
    }
  }
  return order;
}

type FinishOrderFrame = [node: number, expanded: boolean];

type FinishOrderContext = {
  graph: Set<number>[];
  seen: Set<number>;
  order: number[];
  stack: FinishOrderFrame[];
};

function appendFinishOrder(
  graph: Set<number>[],
  start: number,
  seen: Set<number>,
  order: number[],
) {
  const stack: FinishOrderFrame[] = [[start, false]];
  const context = { graph, seen, order, stack };
  while (stack.length) {
    const entry = stack.pop();
    if (!entry) {
      continue;
    }
    processFinishOrderFrame(entry, context);
  }
}

function processFinishOrderFrame([node, expanded]: FinishOrderFrame, context: FinishOrderContext) {
  const { graph, seen, order, stack } = context;
  if (expanded) {
    order.push(node);
    return;
  }
  if (seen.has(node)) {
    return;
  }
  seen.add(node);
  stack.push([node, true]);
  for (const target of graph[node] ?? []) {
    if (!seen.has(target)) {
      stack.push([target, false]);
    }
  }
}

function collectComponent(start: number, reverse: Set<number>[], seen: Set<number>) {
  const component: number[] = [];
  const queue = [start];
  seen.add(start);
  for (let index = 0; index < queue.length; index += 1) {
    const node = queue[index];
    component.push(node);
    for (const target of reverse[node] ?? []) {
      if (!seen.has(target)) {
        seen.add(target);
        queue.push(target);
      }
    }
  }
  return component;
}

export function addNode(
  state: QspDraftGraphState,
  key: string,
  title: string,
  source: QspSourcePosition,
) {
  const node: QspDraftNode = {
    key,
    title: truncateImportedText(title, 200),
    body: '',
    effects: [],
  };
  state.nodes.push(node);
  state.nodeFiles.set(key, source.fileName);
  return node;
}

export function addEdge(
  state: QspDraftGraphState,
  from: string,
  to: string,
  conditionGroups?: QspSourceCondition[][],
) {
  state.edges.push({ from, to, ...(conditionGroups ? { conditionGroups } : {}) });
}

export function reportQspUnsupported(
  state: QspDraftGraphState,
  source: QspSourcePosition,
  code: string,
  message: string,
) {
  addQspSourceIssue(state.report, source, code, message);
  state.report.unsupportedStatementCount += 1;
}
