export function findOutsideQuotes(value: string, delimiter: string): number {
  let quote = '';
  let braces = 0;
  for (let index = 0; index < value.length; index += 1) {
    const character = value[index];
    const next = advanceQuotedCharacter(value, index, quote);
    if (next) {
      quote = next.quote;
      index += Number(next.skipNext);
      continue;
    }
    if (character === "'" || character === '"') {
      quote = character;
      continue;
    }
    braces = updateBraceDepth(character, braces);
    if (character === delimiter && braces === 0) {
      return index;
    }
  }
  return -1;
}

function advanceQuotedCharacter(value: string, index: number, quote: string) {
  if (!quote) {
    return undefined;
  }
  if (value[index] !== quote) {
    return { quote, skipNext: false };
  }
  if (value[index + 1] === quote) {
    return { quote, skipNext: true };
  }
  return { quote: '', skipNext: false };
}

function updateBraceDepth(character: string, depth: number) {
  if (character === '{') {
    return depth + 1;
  }
  if (character === '}') {
    return Math.max(0, depth - 1);
  }
  return depth;
}

export function normalizeQspName(value: string) {
  return value.trim().toLocaleLowerCase();
}
