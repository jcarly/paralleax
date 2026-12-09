import type { EntityJsonObject, JsonObject, JsonValue } from './story-history.types.js';

export function isEntityArray(value: JsonValue[]): value is EntityJsonObject[] {
  const ids = new Set<string>();
  return value.every((item) => {
    if (!isEntityJsonObject(item) || ids.has(item.id)) {
      return false;
    }
    ids.add(item.id);
    return true;
  });
}

export function isEntityJsonObject(value: JsonValue): value is EntityJsonObject {
  return isJsonObject(value) && typeof value.id === 'string';
}

export function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function toJsonValue(value: unknown): JsonValue {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (Array.isArray(value)) {
    return value.map(toJsonValue);
  }
  if (typeof value === 'object') {
    return toJsonObject(value);
  }
  throw new TypeError('Story history only supports JSON-compatible authored values.');
}

export function toJsonObject(value: object): JsonObject {
  const result: JsonObject = {};
  for (const [key, entry] of Object.entries(value)) {
    if (entry !== undefined) {
      result[key] = toJsonValue(entry);
    }
  }
  return result;
}

export function jsonEquals(left: JsonValue | undefined, right: JsonValue | undefined): boolean {
  if (left === right) {
    return true;
  }
  if (Array.isArray(left) || Array.isArray(right)) {
    return jsonArraysEqual(left, right);
  }
  if (isJsonObject(left) || isJsonObject(right)) {
    return jsonObjectsEqual(left, right);
  }
  return false;
}

function jsonArraysEqual(left: JsonValue | undefined, right: JsonValue | undefined): boolean {
  return (
    Array.isArray(left) &&
    Array.isArray(right) &&
    left.length === right.length &&
    left.every((value, index) => jsonEquals(value, right[index]))
  );
}

function jsonObjectsEqual(left: JsonValue | undefined, right: JsonValue | undefined): boolean {
  if (!isJsonObject(left) || !isJsonObject(right)) {
    return false;
  }
  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);
  return (
    leftKeys.length === rightKeys.length &&
    leftKeys.every((key) => Object.hasOwn(right, key) && jsonEquals(left[key], right[key]))
  );
}

export function cloneJson<T extends JsonValue | undefined>(value: T): T {
  return structuredClone(value);
}
