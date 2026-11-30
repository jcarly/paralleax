import type { Story } from '../model/stories.js';

export type JsonPrimitive = null | boolean | number | string;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };
export type JsonObject = { [key: string]: JsonValue };
export type EntityJsonObject = JsonObject & { id: string };

export interface ValueDelta {
  kind: 'value';
  beforeExists: boolean;
  afterExists: boolean;
  before?: JsonValue;
  after?: JsonValue;
}

export interface ObjectDelta {
  kind: 'object';
  fields: Record<string, StoryChangeDelta>;
}

export interface EntityPlacement {
  index: number;
  previousId?: string;
  nextId?: string;
}

export interface EntityDeltaEntry {
  delta?: StoryChangeDelta;
  move?: boolean;
  before: EntityPlacement;
  after: EntityPlacement;
}

export interface EntityArrayDelta {
  kind: 'entities';
  entries: Record<string, EntityDeltaEntry>;
}

export type StoryChangeDelta = ValueDelta | ObjectDelta | EntityArrayDelta;

export interface StoryChangeConflict {
  path: string;
}

export type StoryChangeApplication =
  { applied: true; story: Story } | { applied: false; conflicts: StoryChangeConflict[] };
