import type { QspFeatureId } from './types.js';
import { consumedLiteralLength, findOutsideQuotes, parseQspStringLiteral } from './parser.js';

interface UnsupportedCommandCategory {
  feature: QspFeatureId;
  code: string;
  message: string;
}

interface UnsupportedCommandRule extends UnsupportedCommandCategory {
  pattern: RegExp;
}

const unsupportedCommandRules: readonly UnsupportedCommandRule[] = [
  {
    pattern: /^(?:if|elseif|else)\b/i,
    feature: 'conditions',
    code: 'unsupported_condition',
    message: 'This QSP conditional cannot be reduced to supported Trigger condition groups.',
  },
  {
    pattern: /^(?:gosub|gs|func|return)\b/i,
    feature: 'subroutines',
    code: 'unsupported_subroutine',
    message: 'This QSP call context, function return value, or call-stack behavior is unsupported.',
  },
  {
    pattern: /^(?:jump)\b|^:/i,
    feature: 'local_jumps',
    code: 'unsupported_local_jump',
    message: 'QSP local labels and JUMP control flow are not yet imported.',
  },
  {
    pattern: /^(?:loop)\b/i,
    feature: 'loops',
    code: 'unsupported_loop',
    message: 'QSP loops are not executed during import.',
  },
  {
    pattern: /^(?:dynamic)\b/i,
    feature: 'dynamic_code',
    code: 'unsupported_dynamic_code',
    message: 'Dynamically evaluated QSP code cannot be statically imported.',
  },
  {
    pattern: /^(?:addobj|delobj|killobj|unselect)\b/i,
    feature: 'inventory',
    code: 'unsupported_inventory_or_action_state',
    message:
      'QSP inventory and mutable action state are not yet mapped to Paralleax items or triggers.',
  },
  {
    pattern: /^(?:delact|cla)\b/i,
    feature: 'actions',
    code: 'unsupported_mutable_action_state',
    message: 'QSP action removal and clearing are not yet mapped to Trigger availability.',
  },
  {
    pattern: /^(?:settimer)\b/i,
    feature: 'runtime_events',
    code: 'unsupported_runtime_timer',
    message: 'The QSP runtime timer and counter event are not yet imported.',
  },
  {
    pattern: /^(?:play|close|view|msg|menu|showacts|showinput|showobjs|showstat|wait)\b/i,
    feature: 'media_and_ui',
    code: 'unsupported_media_or_ui',
    message: 'QSP media, menus, windows, and UI commands are not yet imported.',
  },
  {
    pattern: /^(?:savegame|opengame|input|user_text)\b/i,
    feature: 'saves_and_input',
    code: 'unsupported_save_or_input',
    message: 'QSP save, load, and interactive input semantics are not yet imported.',
  },
  {
    pattern: /^(?:inclib|freelib)\b/i,
    feature: 'libraries',
    code: 'unsupported_library',
    message: 'QSP libraries are not resolved by the single-game-file importer.',
  },
  {
    pattern: /^(?:act)\b/i,
    feature: 'actions',
    code: 'unsupported_dynamic_action',
    message: 'This QSP action declaration could not be reduced to a static option.',
  },
];

const unsupportedVariableCategory: UnsupportedCommandCategory = {
  feature: 'variables',
  code: 'unsupported_variable_statement',
  message:
    'Only scalar or literal-index array assignments with literal values are currently mapped to typed Story stats.',
};

export function parseNavigationArgument(remainder: string): {
  argument?: string;
  ignored: boolean;
} {
  if (!remainder) {
    return { ignored: false };
  }
  if (!remainder.startsWith(',')) {
    return { ignored: true };
  }
  const expression = remainder.slice(1).trim();
  const argument = parseQspStringLiteral(expression);
  if (argument === undefined || containsQspInterpolation(expression)) {
    return { ignored: true };
  }
  return {
    argument,
    ignored: Boolean(expression.slice(consumedLiteralLength(expression)).trim()),
  };
}

export function containsQspInterpolation(value: string) {
  return /<<[\s\S]*?>>/.test(value);
}

export function splitQspCommands(line: string): string[] {
  // QSP also uses `&` as an expression operator. Until calculated expressions are
  // supported, keep an entire assignment together so it is reported instead of
  // silently importing only the literal prefix as the assigned value.
  const assignment =
    /^\s*(?:(?:set|let)\s+)?[$%]?[a-z_][a-z0-9_.]*(?:\s*\[[^\]]*\])?\s*(?:=|\+=|-=|\*=|\/=)/i;
  const commands: string[] = [];
  let remaining = line;
  while (remaining) {
    const delimiter = findOutsideQuotes(remaining, '&');
    if (delimiter < 0) {
      break;
    }
    const next = remaining.slice(delimiter + 1);
    if (assignment.test(remaining) && !/^\s*(?:gs|gosub|gt|goto|exit)\b/i.test(next)) {
      break;
    }
    commands.push(remaining.slice(0, delimiter));
    remaining = remaining.slice(delimiter + 1);
  }
  commands.push(remaining);
  return commands;
}

export function classifyUnsupportedCommand(command: string): UnsupportedCommandCategory {
  const matchedRule = unsupportedCommandRules.find(({ pattern }) => pattern.test(command));
  if (matchedRule) {
    return matchedRule;
  }
  if (
    /^(?:set\b|let\b|local\b|killvar\b|[a-z_$%][a-z0-9_$%]*(?:\[[^\]]+\])?\s*(?:=|\+=|-=|\*=|\/=))/i.test(
      command,
    )
  ) {
    return unsupportedVariableCategory;
  }
  return {
    feature: 'dynamic_code',
    code: 'unsupported_statement',
    message: `The QSP statement "${command.slice(0, 80)}" was not imported.`,
  };
}
