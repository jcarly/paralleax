import { normalizeIdentifier } from './helpers.js';
import { readVariableAssignment, readVariableDeclaration } from './expressions.js';
import type { ParsedScene, SourceLine, Statement } from './models.js';
import { addChoiceScriptImportIssue, addChoiceScriptSourceIssue as addIssue } from './report.js';
import type { ChoiceScriptImportReport, ChoiceScriptSourceFile } from './types.js';
import { parseChoice } from './parser.choice.js';

export function parseChoiceScriptScenes(
  files: ChoiceScriptSourceFile[],
  report: ChoiceScriptImportReport,
): ParsedScene[] {
  const seenNames = new Set<string>();
  return files.flatMap((file) => {
    const scene = parseSceneFile(file, seenNames, report);
    return scene ? [scene] : [];
  });
}

function parseSceneFile(
  file: ChoiceScriptSourceFile,
  seenNames: Set<string>,
  report: ChoiceScriptImportReport,
): ParsedScene | undefined {
  const sceneName = normalizeIdentifier(file.name.replace(/\.txt$/i, ''));
  if (!sceneName) {
    addChoiceScriptImportIssue(report, {
      severity: 'error',
      code: 'invalid_scene_name',
      message: `The file name "${file.name}" does not define a valid scene name.`,
      fileName: file.name,
    });
    return undefined;
  }
  if (seenNames.has(sceneName)) {
    addChoiceScriptImportIssue(report, {
      severity: 'error',
      code: 'duplicate_scene',
      message: `More than one source file defines the scene "${sceneName}".`,
      fileName: file.name,
    });
    return undefined;
  }
  seenNames.add(sceneName);
  const lines = tokenize(file, sceneName);
  const metadata = readSceneMetadata(lines);
  return {
    name: sceneName,
    fileName: file.name,
    statements: parseStatements(lines, 0, lines.length, report),
    title: metadata.title,
    sceneList: metadata.sceneList,
  };
}

function tokenize(file: ChoiceScriptSourceFile, sceneName: string): SourceLine[] {
  return file.content
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((raw, index) => {
      const indentation = raw.match(/^[\t ]*/)?.[0] ?? '';
      const indent = [...indentation].reduce(
        (total, character) => total + (character === '\t' ? 4 : 1),
        0,
      );
      return {
        fileName: file.name,
        sceneName,
        number: index + 1,
        indent,
        text: raw.trim(),
      };
    });
}

function readSceneMetadata(lines: SourceLine[]) {
  return { title: readSceneTitle(lines), sceneList: readSceneList(lines) };
}

function readSceneTitle(lines: SourceLine[]): string | undefined {
  let title: string | undefined;
  for (const line of lines) {
    const titleMatch = line.text.match(/^\*title\s+(.+)$/i);
    if (titleMatch) {
      title = titleMatch[1].trim();
    }
  }
  return title;
}

function readSceneList(lines: SourceLine[]): string[] {
  const sceneList: string[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (!/^\*scene_list\b/i.test(line.text)) {
      continue;
    }
    sceneList.push(...readIndentedSceneNames(lines, index, line.indent));
  }
  return sceneList;
}

function readIndentedSceneNames(
  lines: SourceLine[],
  parentIndex: number,
  parentIndent: number,
): string[] {
  const names: string[] = [];
  for (let child = parentIndex + 1; child < lines.length; child += 1) {
    const candidate = lines[child];
    if (candidate.text && candidate.indent <= parentIndent) {
      break;
    }
    if (candidate.text) {
      const name = normalizeIdentifier(candidate.text.split(/\s+/)[0]);
      if (name) {
        names.push(name);
      }
    }
  }
  return names;
}

function parseStatements(
  lines: SourceLine[],
  start: number,
  end: number,
  report: ChoiceScriptImportReport,
): Statement[] {
  const statements: Statement[] = [];
  const text = { lines: [] as string[], source: undefined as SourceLine | undefined };
  const context: StatementParseContext = { lines, end, report, statements, text };
  for (let index = start; index < end; index += 1) {
    const choice = parseChoiceStatement(lines, index, end, report);
    if (choice) {
      appendTextStatement(statements, text);
      statements.push(choice.statement);
      report.convertedCommandCount += 1;
      index = choice.endIndex - 1;
      continue;
    }
    index = parseSourceLine(context, index);
  }
  appendTextStatement(statements, text);
  return statements;
}

interface StatementParseContext {
  lines: SourceLine[];
  end: number;
  report: ChoiceScriptImportReport;
  statements: Statement[];
  text: { lines: string[]; source: SourceLine | undefined };
}

function parseChoiceStatement(
  lines: SourceLine[],
  index: number,
  end: number,
  report: ChoiceScriptImportReport,
): { statement: Statement; endIndex: number } | undefined {
  const line = lines[index];
  const match = line.text.match(/^\*(choice|fake_choice)\b/i);
  if (!match) {
    return undefined;
  }
  const parsed = parseChoice({ lines, report, parseStatements }, index, end);
  return {
    statement: {
      kind: 'choice',
      fake: match[1].toLowerCase() === 'fake_choice',
      options: parsed.options,
      source: line,
    },
    endIndex: parsed.endIndex,
  };
}

function parseSourceLine(context: StatementParseContext, index: number): number {
  const { lines, end, report, statements, text } = context;
  const line = lines[index];
  if (!line.text) {
    if (text.lines.length > 0) {
      text.lines.push('');
    }
    return index;
  }
  if (!line.text.startsWith('*')) {
    appendNarrativeText(line, report, text);
    return index;
  }
  if (isLineBreakCommand(line)) {
    text.source ??= line;
    text.lines.push('');
    report.convertedCommandCount += 1;
    return index;
  }
  appendTextStatement(statements, text);
  const parsed = parseCommand(line, report);
  if (parsed.statement) {
    statements.push(parsed.statement);
  }
  if (parsed.skipBlock) {
    return skipIndentedBlock(lines, index, end);
  }
  return index;
}

function appendNarrativeText(
  line: SourceLine,
  report: ChoiceScriptImportReport,
  text: { lines: string[]; source: SourceLine | undefined },
): void {
  text.source ??= line;
  text.lines.push(line.text);
  if (/@\{|\[b\]|\[i\]|\$\{[^a-z_]/i.test(line.text)) {
    addIssue(
      report,
      line,
      'dynamic_text_preserved',
      'Dynamic ChoiceScript text is preserved literally and is not evaluated.',
    );
    report.approximatedCommandCount += 1;
  }
}

function appendTextStatement(
  statements: Statement[],
  text: { lines: string[]; source: SourceLine | undefined },
): void {
  const lines = text.lines;
  while (lines[0] === '') {
    lines.shift();
  }
  while (lines.at(-1) === '') {
    lines.pop();
  }
  if (lines.length > 0 && text.source) {
    statements.push({ kind: 'text', lines: [...lines], source: text.source });
  }
  text.lines = [];
  text.source = undefined;
}

function isLineBreakCommand(line: SourceLine): boolean {
  return /^\*line_break\b/i.test(line.text);
}

function parseCommand(
  line: SourceLine,
  report: ChoiceScriptImportReport,
): { statement?: Statement; skipBlock: boolean } {
  const command = line.text.match(/^\*([a-z_]+)/i)?.[1]?.toLowerCase() ?? '';
  const argument = line.text.replace(/^\*[a-z_]+\s*/i, '').trim();
  if (command === 'create' || command === 'temp') {
    return { statement: parseDeclaration(line, command, argument, report), skipBlock: false };
  }
  if (command === 'set') {
    return { statement: parseAssignment(line, argument, report), skipBlock: false };
  }
  return parseOtherCommand(line, command, argument, report);
}

function parseOtherCommand(
  line: SourceLine,
  command: string,
  argument: string,
  report: ChoiceScriptImportReport,
): { statement?: Statement; skipBlock: boolean } {
  if (['title', 'author', 'product', 'copyright', 'comment'].includes(command)) {
    report.ignoredCommandCount += 1;
    return { skipBlock: false };
  }
  if (['scene_list', 'achievement', 'stat_chart'].includes(command)) {
    report.ignoredCommandCount += 1;
    return { skipBlock: true };
  }
  const statement = simpleCommandStatement(line, command, argument);
  if (statement) {
    report.convertedCommandCount += 1;
    return { statement, skipBlock: false };
  }
  addIssue(
    report,
    line,
    `unsupported_${command || 'command'}`,
    `The *${command || 'unknown'} command is not represented by Paralleax and was ignored.`,
  );
  report.approximatedCommandCount += 1;
  return { skipBlock: false };
}

function simpleCommandStatement(
  line: SourceLine,
  command: string,
  argument: string,
): Statement | undefined {
  if (command === 'label') {
    return { kind: 'label', name: normalizeIdentifier(argument), source: line };
  }
  if (command === 'goto') {
    return { kind: 'goto', label: normalizeIdentifier(argument), source: line };
  }
  if (command === 'goto_scene') {
    const [scene, label] = argument.split(/\s+/);
    return {
      kind: 'gotoScene',
      scene: normalizeIdentifier(scene),
      ...(label ? { label: normalizeIdentifier(label) } : {}),
      source: line,
    };
  }
  if (command === 'finish') {
    return { kind: 'finish', source: line };
  }
  return command === 'ending' ? { kind: 'ending', source: line } : undefined;
}

function parseDeclaration(
  line: SourceLine,
  command: string,
  argument: string,
  report: ChoiceScriptImportReport,
): Statement | undefined {
  const declaration = readVariableDeclaration(argument);
  if (!declaration) {
    addIssue(
      report,
      line,
      'unsupported_variable_declaration',
      `The *${command} declaration could not be converted to a typed variable.`,
    );
    report.approximatedCommandCount += 1;
    return undefined;
  }
  report.convertedCommandCount += 1;
  return {
    kind: 'declare',
    name: declaration.name,
    value: declaration.value,
    temporary: command === 'temp',
    source: line,
  };
}

function parseAssignment(
  line: SourceLine,
  argument: string,
  report: ChoiceScriptImportReport,
): Statement | undefined {
  const assignment = readVariableAssignment(argument);
  if (!assignment) {
    addIssue(
      report,
      line,
      'unsupported_variable_assignment',
      'The *set expression could not be converted to a set/add stat effect.',
    );
    report.approximatedCommandCount += 1;
    return undefined;
  }
  report.convertedCommandCount += 1;
  return { kind: 'set', ...assignment, source: line };
}

function skipIndentedBlock(lines: SourceLine[], index: number, end: number): number {
  let cursor = index + 1;
  while (cursor < end && (!lines[cursor].text || lines[cursor].indent > lines[index].indent)) {
    cursor += 1;
  }
  return cursor - 1;
}
