const SPECIAL_INPUT_TYPES = new Set([
  'button',
  'checkbox',
  'color',
  'file',
  'hidden',
  'image',
  'radio',
  'range',
  'reset',
  'search',
  'submit',
]);

const ATTRIBUTE_NAMES = new Set(['className']);

function getVariableInitializer(identifier, scope) {
  for (let current = scope; current; current = current.upper) {
    const variable = current.set?.get(identifier.name);
    if (!variable) {
      continue;
    }

    const definition = variable.defs.find((candidate) => candidate.type === 'Variable');
    return definition?.node.init;
  }

  return undefined;
}

function emptyClassResult() {
  return { possible: new Set(), definite: new Set(), dynamicDensity: false };
}

function collectStaticClasses(node, scope, seen = new Set()) {
  if (!node) {
    return emptyClassResult();
  }
  const collect = STATIC_CLASS_COLLECTORS[node.type];
  return collect ? collect(node, scope, seen) : emptyClassResult();
}

function collectLiteralClasses(node) {
  if (typeof node.value !== 'string') {
    return emptyClassResult();
  }
  const classes = new Set(node.value.split(/\s+/).filter(Boolean));
  return { possible: classes, definite: classes, dynamicDensity: false };
}

function collectTemplateClasses(node, scope, seen) {
  const staticText = node.quasis.map(({ value }) => value.cooked ?? value.raw).join(' ');
  const classes = new Set(staticText.split(/\s+/).filter(Boolean));
  const dynamicDensity = node.quasis.some(({ value }) =>
    /(?:^|\s)form-control--\s*$/.test(value.cooked ?? value.raw),
  );
  for (const expression of node.expressions) {
    for (const className of collectStaticClasses(expression, scope, seen).possible) {
      classes.add(className);
    }
  }
  return { possible: classes, definite: classes, dynamicDensity };
}

function collectIdentifierClasses(node, scope, seen) {
  if (seen.has(node.name)) {
    return emptyClassResult();
  }
  const initializer = getVariableInitializer(node, scope);
  if (!initializer) {
    return emptyClassResult();
  }
  const nextSeen = new Set(seen);
  nextSeen.add(node.name);
  return collectStaticClasses(initializer, scope, nextSeen);
}

function collectWrappedExpressionClasses(node, scope, seen) {
  return collectStaticClasses(node.expression, scope, seen);
}

function collectConditionalClasses(node, scope, seen) {
  const consequent = collectStaticClasses(node.consequent, scope, seen);
  const alternate = collectStaticClasses(node.alternate, scope, seen);
  return {
    possible: union(consequent.possible, alternate.possible),
    definite: intersection(consequent.definite, alternate.definite),
    dynamicDensity: consequent.dynamicDensity || alternate.dynamicDensity,
  };
}

function collectLogicalClasses(node, scope, seen) {
  const left = collectStaticClasses(node.left, scope, seen);
  const right = collectStaticClasses(node.right, scope, seen);
  return {
    possible: union(left.possible, right.possible),
    definite: left.definite,
    dynamicDensity: left.dynamicDensity || right.dynamicDensity,
  };
}

function collectConcatenatedClasses(node, scope, seen) {
  const left = collectStaticClasses(node.left, scope, seen);
  const right = collectStaticClasses(node.right, scope, seen);
  return {
    possible: union(left.possible, right.possible),
    definite: union(left.definite, right.definite),
    dynamicDensity: left.dynamicDensity || right.dynamicDensity,
  };
}

function getObjectPropertyName(property) {
  const key = property.key;
  if (key.type === 'Identifier' && !property.computed) {
    return key.name;
  }
  return key.type === 'Literal' && typeof key.value === 'string' ? key.value : undefined;
}

function collectObjectClasses(node, scope, seen) {
  const result = emptyClassResult();
  for (const property of node.properties) {
    if (property.type !== 'Property') {
      continue;
    }
    addObjectPropertyClasses(result, property);
    const nested = collectStaticClasses(property.value, scope, seen);
    for (const name of nested.possible) {
      result.possible.add(name);
    }
    for (const name of nested.definite) {
      result.definite.add(name);
    }
    result.dynamicDensity ||= nested.dynamicDensity;
  }
  return result;
}

function addObjectPropertyClasses(result, property) {
  const className = getObjectPropertyName(property);
  if (!className) {
    return;
  }
  result.possible.add(className);
  if (property.value.type === 'Literal' && property.value.value === true) {
    result.definite.add(className);
  }
}

function getCallArguments(node) {
  if (node.type === 'ArrayExpression') {
    return node.elements;
  }
  return [
    ...(node.callee.type === 'MemberExpression' ? [node.callee.object] : []),
    ...node.arguments,
  ];
}

function collectArgumentClasses(node, scope, seen) {
  let result = emptyClassResult();
  for (const argument of getCallArguments(node)) {
    if (!argument || argument.type === 'SpreadElement') {
      continue;
    }
    const nested = collectStaticClasses(argument, scope, seen);
    result = {
      possible: union(result.possible, nested.possible),
      definite: union(result.definite, nested.definite),
      dynamicDensity: result.dynamicDensity || nested.dynamicDensity,
    };
  }
  return result;
}

function getMemberPropertyName(node) {
  if (node.computed) {
    return node.property.type === 'Literal' && typeof node.property.value === 'string'
      ? node.property.value
      : undefined;
  }
  return node.property.type === 'Identifier' ? node.property.name : undefined;
}

function collectMemberClasses(node, scope, seen) {
  if (node.object.type !== 'Identifier') {
    return emptyClassResult();
  }
  const initializer = getVariableInitializer(node.object, scope);
  const propertyName = getMemberPropertyName(node);
  if (initializer?.type !== 'ObjectExpression' || !propertyName) {
    return emptyClassResult();
  }
  const property = initializer.properties.find(
    (candidate) =>
      candidate.type === 'Property' &&
      ((candidate.key.type === 'Identifier' && candidate.key.name === propertyName) ||
        (candidate.key.type === 'Literal' && candidate.key.value === propertyName)),
  );
  return property ? collectStaticClasses(property.value, scope, seen) : emptyClassResult();
}

const STATIC_CLASS_COLLECTORS = {
  Literal: collectLiteralClasses,
  TemplateLiteral: collectTemplateClasses,
  Identifier: collectIdentifierClasses,
  TSAsExpression: collectWrappedExpressionClasses,
  TSTypeAssertion: collectWrappedExpressionClasses,
  TSNonNullExpression: collectWrappedExpressionClasses,
  ParenthesizedExpression: collectWrappedExpressionClasses,
  ChainExpression: collectWrappedExpressionClasses,
  JSXExpressionContainer: collectWrappedExpressionClasses,
  ConditionalExpression: collectConditionalClasses,
  LogicalExpression: collectLogicalClasses,
  BinaryExpression: (node, scope, seen) =>
    node.operator === '+' ? collectConcatenatedClasses(node, scope, seen) : emptyClassResult(),
  ObjectExpression: collectObjectClasses,
  CallExpression: collectArgumentClasses,
  ArrayExpression: collectArgumentClasses,
  MemberExpression: collectMemberClasses,
};

function union(first, second) {
  return new Set([...first, ...second]);
}

function intersection(first, second) {
  return new Set([...first].filter((value) => second.has(value)));
}

function hasDensity(classes, dynamicDensity) {
  return (
    classes.has('form-control--standard') || classes.has('form-control--compact') || dynamicDensity
  );
}

function isCompliant(classNameAttribute, scope) {
  if (!classNameAttribute?.value) {
    return false;
  }

  const result = collectStaticClasses(classNameAttribute.value, scope);
  const hasBase = result.definite.has('form-control');
  const hasFixedDensity = hasDensity(result.definite, false);
  const hasConditionalDensities =
    result.possible.has('form-control--standard') && result.possible.has('form-control--compact');

  return hasBase && (hasFixedDensity || hasConditionalDensities || result.dynamicDensity);
}

export default {
  meta: {
    type: 'problem',
    docs: {
      description: 'require shared classes on ordinary native form controls',
    },
    schema: [],
    messages: {
      requireSharedClasses:
        'Use .form-control with an explicit .form-control--standard or .form-control--compact density.',
    },
  },

  create(context) {
    return {
      JSXOpeningElement(node) {
        const tagName = node.name.type === 'JSXIdentifier' ? node.name.name : undefined;
        if (!['input', 'select', 'textarea'].includes(tagName)) {
          return;
        }

        const typeAttribute = node.attributes.find(
          (attribute) =>
            attribute.type === 'JSXAttribute' &&
            attribute.name.type === 'JSXIdentifier' &&
            attribute.name.name === 'type',
        );
        const inputType =
          typeAttribute?.value?.type === 'Literal' ? typeAttribute.value.value : undefined;
        if (tagName === 'input' && SPECIAL_INPUT_TYPES.has(inputType)) {
          return;
        }

        const classNameAttribute = node.attributes.find(
          (attribute) =>
            attribute.type === 'JSXAttribute' &&
            attribute.name.type === 'JSXIdentifier' &&
            ATTRIBUTE_NAMES.has(attribute.name.name),
        );

        if (isCompliant(classNameAttribute, context.sourceCode.getScope(node))) {
          return;
        }
        context.report({ node, messageId: 'requireSharedClasses' });
      },
    };
  },
};
