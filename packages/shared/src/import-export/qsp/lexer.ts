/**
 * Removes non-executable QSP source while preserving physical lines. Keeping
 * one output entry per input entry lets later parser and report stages retain
 * their source positions without treating comments or multiline strings as
 * executable statements.
 */
export function lexQspLines(lines: readonly string[]): string[] {
  const state: QspLexState = { blockComment: false, stringQuote: undefined };
  return lines.map((line) => lexQspLine(line, state));
}

type QspLexState = {
  blockComment: boolean;
  stringQuote: "'" | '"' | undefined;
};

interface QspLexCharacterContext {
  line: string;
  index: number;
  character: string | undefined;
  state: QspLexState;
  continuesMultilineString: boolean;
  executable: string[];
}

function lexQspLine(line: string, state: QspLexState): string {
  const executable: string[] = [];
  const continuesMultilineString = Boolean(state.stringQuote);

  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    const action = lexQspCharacter({
      line,
      index,
      character,
      state,
      continuesMultilineString,
      executable,
    });
    if (action === 'stop') {
      break;
    }
    if (action === 'skip-next') {
      index += 1;
    }
  }

  return executable.join('');
}

function lexQspCharacter({
  line,
  index,
  character,
  state,
  continuesMultilineString,
  executable,
}: QspLexCharacterContext): 'continue' | 'skip-next' | 'stop' {
  if (state.blockComment) {
    return continueQspBlockComment(line, index, character, state);
  }
  if (state.stringQuote) {
    return lexQspStringCharacter({
      line,
      index,
      character,
      state,
      continuesMultilineString,
      executable,
    });
  }
  if (startsQspBlockComment(line, index, character)) {
    state.blockComment = true;
    return 'skip-next';
  }
  if (startsQspLineComment(line, index, character)) {
    return 'stop';
  }
  if (character !== undefined) {
    executable.push(character);
  }
  if (character === "'" || character === '"') {
    state.stringQuote = character;
  }
  return 'continue';
}

function continueQspBlockComment(
  line: string,
  index: number,
  character: string | undefined,
  state: QspLexState,
): 'continue' | 'skip-next' {
  if (!startsQspBlockCommentEnd(line, index, character)) {
    return 'continue';
  }
  state.blockComment = false;
  return 'skip-next';
}

function startsQspBlockComment(line: string, index: number, character: string | undefined) {
  return character === '!' && line[index + 1] === '{';
}

function startsQspBlockCommentEnd(line: string, index: number, character: string | undefined) {
  return character === '!' && line[index + 1] === '}';
}

function startsQspLineComment(line: string, index: number, character: string | undefined) {
  return character === '!' && !isQspNotEqualOperator(line, index);
}

function lexQspStringCharacter({
  line,
  index,
  character,
  state,
  continuesMultilineString,
  executable,
}: QspLexCharacterContext): 'continue' | 'skip-next' {
  if (isEscapedQspQuote(line, index, character, state.stringQuote)) {
    appendVisibleQspString(executable, continuesMultilineString, [
      character ?? '',
      character ?? '',
    ]);
    return 'skip-next';
  }
  if (state.stringQuote !== undefined && character === state.stringQuote) {
    appendVisibleQspString(executable, continuesMultilineString, [character]);
    state.stringQuote = undefined;
    return 'continue';
  }
  appendVisibleQspString(
    executable,
    continuesMultilineString,
    character !== undefined ? [character] : [],
  );
  return 'continue';
}

function isEscapedQspQuote(
  line: string,
  index: number,
  character: string | undefined,
  quote: QspLexState['stringQuote'],
) {
  return quote !== undefined && character === quote && line[index + 1] === quote;
}

function appendVisibleQspString(
  output: string[],
  continuesMultilineString: boolean,
  characters: string[],
) {
  if (!continuesMultilineString) {
    output.push(...characters);
  }
}

function isQspNotEqualOperator(line: string, index: number) {
  const statementStart =
    Math.max(line.lastIndexOf('&', index - 1), line.lastIndexOf(':', index - 1)) + 1;
  if (!/^\s*(?:if|elseif)\b/i.test(line.slice(statementStart, index))) {
    return false;
  }
  return line.slice(index + 1).includes(':');
}
