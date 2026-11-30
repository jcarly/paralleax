import { MAX_INTERACTION_BODY_LENGTH } from '../../model/interactions.js';
import { layoutImportedGraph } from '../layout.js';
import {
  displayAnchor,
  escapeHtml,
  fallbackSource,
  humanizeIdentifier,
  labelAnchor,
  normalizeIdentifier,
  sceneAnchor,
  truncate,
  unique,
} from './helpers.js';
import type {
  DeferredEdge,
  DirectEdge,
  DraftNode,
  ParsedScene,
  SourceCondition,
  SourceEffect,
  SourceLine,
  Statement,
} from './models.js';
import { addChoiceScriptSourceIssue as addIssue } from './report.js';
import type { ChoiceScriptImportReport } from './types.js';
import { isNonEmptyString } from '../../strings.js';

const MAX_IMPORTED_PASSAGE_TEXT_LENGTH = 12_000;

interface StatementFlowState {
  active: string[];
  pendingAnchors: string[];
  pendingTitle: string;
  terminated: boolean;
  pendingEffects: SourceEffect[];
}

export class ChoiceScriptGraphBuilder {
  readonly nodes: DraftNode[] = [];
  readonly edges: DirectEdge[] = [];
  private readonly deferredEdges: DeferredEdge[] = [];
  private readonly anchors = new Map<string, string>();
  private nodeSequence = 0;

  constructor(
    private readonly finishSceneNames: string[],
    private readonly report: ChoiceScriptImportReport,
  ) {}

  compileScene(scene: ParsedScene) {
    if (scene.statements.length === 0) {
      return;
    }
    this.compileStatements(scene, scene.statements, {
      active: [],
      pendingAnchors: [sceneAnchor(scene.name)],
      pendingTitle: humanizeIdentifier(scene.name),
      terminated: false,
      pendingEffects: [],
    });
  }

  finish() {
    for (const edge of this.deferredEdges) {
      const target = this.anchors.get(edge.anchor);
      if (!isNonEmptyString(target)) {
        addIssue(
          this.report,
          edge.source,
          'missing_jump_target',
          `The jump target "${displayAnchor(edge.anchor)}" was not found.`,
          'error',
        );
        continue;
      }
      this.connect(edge.from, target);
    }
    return { nodes: this.nodes, edges: this.edges };
  }

  private compileStatements(
    scene: ParsedScene,
    statements: Statement[],
    initialState: StatementFlowState,
  ): string[] {
    const state: StatementFlowState = {
      ...initialState,
      active: [...initialState.active],
      pendingAnchors: [...initialState.pendingAnchors],
      pendingEffects: [...initialState.pendingEffects],
    };
    for (const statement of statements) {
      this.compileStatement(scene, statement, state);
    }
    if (state.pendingAnchors.length > 0) {
      this.createFlowNode(scene, state, {
        title: state.pendingTitle,
        body: '',
        source: statements.at(-1)?.source ?? fallbackSource(scene),
      });
    }
    return state.active;
  }

  private compileStatement(
    scene: ParsedScene,
    statement: Statement,
    state: StatementFlowState,
  ): void {
    if (statement.kind === 'declare' || statement.kind === 'set') {
      this.compileEffectStatement(scene, statement, state);
      return;
    }
    if (statement.kind === 'label') {
      state.pendingAnchors.push(labelAnchor(scene.name, statement.name));
      state.pendingTitle = humanizeIdentifier(statement.name || 'label');
      state.terminated = false;
      return;
    }
    if (statement.kind === 'text') {
      this.compileTextStatement(scene, statement, state);
      return;
    }
    if (statement.kind === 'choice') {
      this.compileChoiceStatement(scene, statement, state);
      return;
    }
    this.compileTerminalStatement(scene, statement, state);
  }

  private compileTerminalStatement(
    scene: ParsedScene,
    statement: Extract<Statement, { kind: 'goto' | 'gotoScene' | 'finish' | 'ending' }>,
    state: StatementFlowState,
  ): void {
    if (statement.kind === 'goto') {
      this.deferActiveEdges(state, labelAnchor(scene.name, statement.label), statement.source);
    } else if (statement.kind === 'gotoScene') {
      const anchor = isNonEmptyString(statement.label)
        ? labelAnchor(statement.scene, statement.label)
        : sceneAnchor(statement.scene);
      this.deferActiveEdges(state, anchor, statement.source);
    } else if (statement.kind === 'finish') {
      this.compileFinish(scene, statement.source, state);
      return;
    }
    this.terminateFlow(state);
  }

  private compileEffectStatement(
    scene: ParsedScene,
    statement: Extract<Statement, { kind: 'declare' | 'set' }>,
    state: StatementFlowState,
  ): void {
    if (statement.kind === 'declare' && !statement.temporary) {
      return;
    }
    const effect: SourceEffect = {
      name: statement.name,
      sceneName: scene.name,
      operation: statement.kind === 'set' ? statement.operation : 'set',
      value: statement.value,
      source: statement.source,
    };
    const activeNodes = state.active.flatMap((key) => {
      const node = this.nodes.find((candidate) => candidate.key === key);
      return node ? [node] : [];
    });
    if (activeNodes.length === 0) {
      state.pendingEffects.push(effect);
      return;
    }
    for (const node of activeNodes) {
      node.effects.push(effect);
    }
  }

  private compileTextStatement(
    scene: ParsedScene,
    statement: Extract<Statement, { kind: 'text' }>,
    state: StatementFlowState,
  ): void {
    if (state.terminated && state.pendingAnchors.length === 0) {
      return;
    }
    const text = passageText(statement.lines, this.report, statement.source);
    if (text) {
      this.createFlowNode(scene, state, {
        title: state.pendingTitle,
        body: text,
        source: statement.source,
      });
    }
  }

  private compileChoiceStatement(
    scene: ParsedScene,
    statement: Extract<Statement, { kind: 'choice' }>,
    state: StatementFlowState,
  ): void {
    if (state.terminated && state.pendingAnchors.length === 0) {
      return;
    }
    if (state.active.length === 0 || state.pendingAnchors.length > 0) {
      this.createFlowNode(scene, state, {
        title: state.pendingTitle,
        body: '',
        source: statement.source,
      });
    }
    const branchSource = [...state.active];
    const branchExits = statement.options.flatMap((option) =>
      this.compileChoiceOption(scene, option, branchSource),
    );
    state.active = unique(branchExits);
    state.terminated = state.active.length === 0;
  }

  private compileChoiceOption(
    scene: ParsedScene,
    option: Extract<Statement, { kind: 'choice' }>['options'][number],
    branchSource: string[],
  ): string[] {
    const optionStatements = [...option.statements];
    const firstText = optionStatements[0]?.kind === 'text' ? optionStatements.shift() : undefined;
    const body =
      firstText?.kind === 'text' ? passageText(firstText.lines, this.report, firstText.source) : '';
    const optionNode = this.addNode(scene, option.title, body, option.source);
    for (const predecessor of branchSource) {
      this.connect(predecessor, optionNode.key, option.condition);
    }
    return this.compileStatements(scene, optionStatements, {
      active: [optionNode.key],
      pendingAnchors: [],
      pendingTitle: option.title,
      terminated: false,
      pendingEffects: [],
    });
  }

  private compileFinish(scene: ParsedScene, source: SourceLine, state: StatementFlowState): void {
    const sceneIndex = this.finishSceneNames.indexOf(scene.name);
    const nextSceneName = this.finishSceneNames[sceneIndex + 1];
    if (nextSceneName) {
      this.deferActiveEdges(state, sceneAnchor(nextSceneName), source);
    }
    this.terminateFlow(state);
  }

  private deferActiveEdges(state: StatementFlowState, anchor: string, source: SourceLine): void {
    for (const from of state.active) {
      this.deferredEdges.push({ from, anchor, source });
    }
  }

  private terminateFlow(state: StatementFlowState): void {
    state.active = [];
    state.terminated = true;
  }

  private createFlowNode(
    scene: ParsedScene,
    state: StatementFlowState,
    content: { title: string; body: string; source: SourceLine },
  ): DraftNode {
    const node = this.addNode(scene, content.title, content.body, content.source);
    node.effects.push(...state.pendingEffects);
    state.pendingEffects = [];
    for (const predecessor of state.active) {
      this.connect(predecessor, node.key);
    }
    for (const anchor of state.pendingAnchors) {
      this.defineAnchor(anchor, node.key, content.source);
    }
    state.active = [node.key];
    state.pendingAnchors = [];
    state.pendingTitle = humanizeIdentifier(scene.name);
    state.terminated = false;
    return node;
  }

  private addNode(scene: ParsedScene, title: string, body: string, source: SourceLine): DraftNode {
    const node: DraftNode = {
      key: `node:${this.nodeSequence++}`,
      title: truncate(title.trim() || 'Untitled interaction', 200),
      body,
      sceneName: scene.name,
      sourceLine: source.number,
      effects: [],
    };
    this.nodes.push(node);
    return node;
  }

  private connect(from: string, to: string, condition?: SourceCondition) {
    if (
      from === to ||
      this.edges.some(
        (edge) =>
          edge.from === from &&
          edge.to === to &&
          JSON.stringify(edge.condition) === JSON.stringify(condition),
      )
    ) {
      return;
    }
    this.edges.push({ from, to, ...(condition ? { condition } : {}) });
  }

  private defineAnchor(anchor: string, nodeKey: string, source: SourceLine) {
    if (this.anchors.has(anchor)) {
      addIssue(
        this.report,
        source,
        'duplicate_label',
        `The label "${displayAnchor(anchor)}" is defined more than once.`,
        'error',
      );
      return;
    }
    this.anchors.set(anchor, nodeKey);
  }
}

function passageText(
  lines: string[],
  report: ChoiceScriptImportReport,
  source: SourceLine,
): string {
  const paragraphs: string[] = [];
  let current: string[] = [];
  const flush = () => {
    if (current.length > 0) {
      paragraphs.push(current.join(' '));
    }
    current = [];
  };
  for (const line of lines) {
    if (line) {
      current.push(line);
    } else {
      flush();
    }
  }
  flush();
  let text = paragraphs.join('\n\n');
  if (text.length > MAX_IMPORTED_PASSAGE_TEXT_LENGTH) {
    addIssue(
      report,
      source,
      'passage_truncated',
      `A passage exceeded ${MAX_IMPORTED_PASSAGE_TEXT_LENGTH} characters and was truncated.`,
    );
    text = truncate(text, MAX_IMPORTED_PASSAGE_TEXT_LENGTH);
    report.approximatedCommandCount += 1;
  }
  const html = paragraphsFromText(text);
  return html.length <= MAX_INTERACTION_BODY_LENGTH
    ? html
    : paragraphsFromText(truncate(text, 8_000));
}

function paragraphsFromText(text: string) {
  return text
    .split(/\n{2,}/)
    .filter(Boolean)
    .map((paragraph) => {
      const escaped = escapeHtml(paragraph).replace(
        /\$\{([a-z_][a-z0-9_]*)\}/gi,
        (_match, name: string) =>
          `<span data-cs-variable="${escapeHtml(normalizeIdentifier(name))}"></span>`,
      );
      return `<p>${escaped}</p>`;
    })
    .join('');
}

export function layoutChoiceScriptGraph(nodes: DraftNode[], edges: DirectEdge[]) {
  return layoutImportedGraph(nodes, edges);
}
