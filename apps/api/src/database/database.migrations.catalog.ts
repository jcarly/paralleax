import type { DatabaseMigration } from './database.migration.types';

export const catalogMigrations: DatabaseMigration[] = [
  {
    id: '202607240008_characters',
    sql: `
      CREATE TABLE characters (
        id text PRIMARY KEY,
        story_id text NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
        name text NOT NULL,
        description text NOT NULL DEFAULT '',
        sort_order integer NOT NULL,
        CONSTRAINT characters_story_id_id_unique UNIQUE (story_id, id)
      );

      CREATE TABLE interaction_characters (
        story_id text NOT NULL,
        interaction_id text NOT NULL,
        character_id text NOT NULL,
        sort_order integer NOT NULL,
        PRIMARY KEY (interaction_id, character_id),
        CONSTRAINT interaction_characters_interaction_fkey
          FOREIGN KEY (story_id, interaction_id)
          REFERENCES interactions(story_id, id) ON DELETE CASCADE,
        CONSTRAINT interaction_characters_character_fkey
          FOREIGN KEY (story_id, character_id)
          REFERENCES characters(story_id, id) ON DELETE CASCADE
      );

      CREATE INDEX characters_story_id_idx ON characters(story_id);
      CREATE INDEX interaction_characters_story_id_idx ON interaction_characters(story_id);
      CREATE INDEX interaction_characters_character_id_idx
        ON interaction_characters(character_id);
    `,
  },
  {
    id: '202607240009_character_stats',
    sql: `
      CREATE TABLE character_stats (
        id text PRIMARY KEY,
        story_id text NOT NULL,
        character_id text NOT NULL,
        name text NOT NULL,
        initial_value double precision NOT NULL,
        sort_order integer NOT NULL,
        CONSTRAINT character_stats_story_id_id_unique UNIQUE (story_id, id),
        CONSTRAINT character_stats_character_fkey
          FOREIGN KEY (story_id, character_id)
          REFERENCES characters(story_id, id) ON DELETE CASCADE
      );

      CREATE TABLE interaction_stat_effects (
        story_id text NOT NULL,
        interaction_id text NOT NULL,
        stat_id text NOT NULL,
        operation text NOT NULL CHECK (operation IN ('add', 'set')),
        value double precision NOT NULL,
        sort_order integer NOT NULL,
        PRIMARY KEY (interaction_id, stat_id),
        CONSTRAINT interaction_stat_effects_interaction_fkey
          FOREIGN KEY (story_id, interaction_id)
          REFERENCES interactions(story_id, id) ON DELETE CASCADE,
        CONSTRAINT interaction_stat_effects_stat_fkey
          FOREIGN KEY (story_id, stat_id)
          REFERENCES character_stats(story_id, id) ON DELETE CASCADE
      );

      CREATE INDEX character_stats_character_id_idx ON character_stats(character_id);
      CREATE INDEX interaction_stat_effects_stat_id_idx ON interaction_stat_effects(stat_id);
    `,
  },
  {
    id: '202607260010_reusable_stat_definitions',
    sql: `
      CREATE TABLE stat_definitions (
        id text PRIMARY KEY,
        story_id text NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
        name text NOT NULL,
        sort_order integer NOT NULL,
        CONSTRAINT stat_definitions_story_id_id_unique UNIQUE (story_id, id)
      );

      INSERT INTO stat_definitions (id, story_id, name, sort_order)
      SELECT id, story_id, name, sort_order FROM character_stats;

      ALTER TABLE character_stats
      ADD COLUMN stat_definition_id text;

      UPDATE character_stats SET stat_definition_id = id;

      ALTER TABLE character_stats
      ALTER COLUMN stat_definition_id SET NOT NULL,
      DROP COLUMN name,
      ADD CONSTRAINT character_stats_definition_fkey
        FOREIGN KEY (story_id, stat_definition_id)
        REFERENCES stat_definitions(story_id, id) ON DELETE CASCADE;

      CREATE INDEX stat_definitions_story_id_idx ON stat_definitions(story_id);
      CREATE INDEX character_stats_definition_id_idx ON character_stats(stat_definition_id);
    `,
  },
  {
    id: '202607260011_item_definitions_and_character_items',
    sql: `
      CREATE TABLE item_definitions (
        id text PRIMARY KEY,
        story_id text NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
        name text NOT NULL,
        description text NOT NULL DEFAULT '',
        sort_order integer NOT NULL,
        CONSTRAINT item_definitions_story_id_id_unique UNIQUE (story_id, id)
      );

      CREATE TABLE character_items (
        id text PRIMARY KEY,
        story_id text NOT NULL,
        character_id text NOT NULL,
        item_definition_id text NOT NULL,
        sort_order integer NOT NULL,
        CONSTRAINT character_items_story_id_id_unique UNIQUE (story_id, id),
        CONSTRAINT character_items_character_fkey
          FOREIGN KEY (story_id, character_id)
          REFERENCES characters(story_id, id) ON DELETE CASCADE,
        CONSTRAINT character_items_definition_fkey
          FOREIGN KEY (story_id, item_definition_id)
          REFERENCES item_definitions(story_id, id) ON DELETE CASCADE
      );

      CREATE INDEX item_definitions_story_id_idx ON item_definitions(story_id);
      CREATE INDEX character_items_character_id_idx ON character_items(character_id);
      CREATE INDEX character_items_definition_id_idx ON character_items(item_definition_id);
    `,
  },
  {
    id: '202607260012_story_time',
    sql: `
      ALTER TABLE stories
      ADD COLUMN start_date_time text NOT NULL DEFAULT '2000-01-03T08:00',
      ADD CONSTRAINT stories_start_date_time_format
        CHECK (
          start_date_time ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T([01][0-9]|2[0-3]):[0-5][0-9]$'
        );

      ALTER TABLE interactions
      ADD COLUMN duration_minutes integer NOT NULL DEFAULT 0,
      ADD CONSTRAINT interactions_duration_minutes_nonnegative
        CHECK (duration_minutes >= 0);
    `,
  },
  {
    id: '202607260013_reader_progress',
    sql: `
      CREATE TABLE story_reader_progress (
        user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        story_id text NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
        state jsonb NOT NULL,
        updated_at timestamptz NOT NULL,
        PRIMARY KEY (user_id, story_id),
        CONSTRAINT story_reader_progress_state_object
          CHECK (jsonb_typeof(state) = 'object')
      );

      CREATE INDEX story_reader_progress_story_id_idx
        ON story_reader_progress(story_id);
    `,
  },
  {
    id: '202607260014_context_images',
    sql: `
      ALTER TABLE locations ADD COLUMN image_url text NOT NULL DEFAULT '';
      ALTER TABLE characters ADD COLUMN image_url text NOT NULL DEFAULT '';
      ALTER TABLE stat_definitions ADD COLUMN image_url text NOT NULL DEFAULT '';
      ALTER TABLE item_definitions ADD COLUMN image_url text NOT NULL DEFAULT '';
    `,
  },
  {
    id: '202607260015_interaction_item_effects',
    sql: `
      CREATE TABLE interaction_item_effects (
        story_id text NOT NULL,
        interaction_id text NOT NULL,
        item_id text NOT NULL,
        operation text NOT NULL CHECK (operation IN ('obtain', 'lose')),
        sort_order integer NOT NULL,
        PRIMARY KEY (interaction_id, item_id),
        CONSTRAINT interaction_item_effects_interaction_fkey
          FOREIGN KEY (story_id, interaction_id)
          REFERENCES interactions(story_id, id) ON DELETE CASCADE,
        CONSTRAINT interaction_item_effects_item_fkey
          FOREIGN KEY (story_id, item_id)
          REFERENCES character_items(story_id, id) ON DELETE CASCADE
      );

      CREATE INDEX interaction_item_effects_item_id_idx
        ON interaction_item_effects(item_id);
    `,
  },
  {
    id: '202607270016_time_based_stat_changes',
    sql: `
      ALTER TABLE stat_definitions
      ADD COLUMN change_per_hour double precision NOT NULL DEFAULT 0;
    `,
  },
  {
    id: '202607270017_item_stats',
    sql: `
      ALTER TABLE item_definitions
      ADD COLUMN stats jsonb NOT NULL DEFAULT '[]'::jsonb,
      ADD CONSTRAINT item_definitions_stats_array
        CHECK (jsonb_typeof(stats) = 'array');

      ALTER TABLE interactions
      ADD COLUMN item_stat_effects jsonb NOT NULL DEFAULT '[]'::jsonb,
      ADD CONSTRAINT interactions_item_stat_effects_array
        CHECK (jsonb_typeof(item_stat_effects) = 'array');

      UPDATE story_reader_progress
      SET state = jsonb_set(
        state,
        '{itemStatValues}',
        '{}'::jsonb,
        true
      );
    `,
  },
  {
    id: '202607270018_item_definition_effects',
    sql: `
      ALTER TABLE interaction_item_effects
      DROP CONSTRAINT interaction_item_effects_pkey,
      ALTER COLUMN item_id DROP NOT NULL,
      ADD COLUMN id bigserial,
      ADD COLUMN item_definition_id text,
      ADD CONSTRAINT interaction_item_effects_pkey PRIMARY KEY (id),
      ADD CONSTRAINT interaction_item_effects_one_target
        CHECK (num_nonnulls(item_id, item_definition_id) = 1),
      ADD CONSTRAINT interaction_item_effects_definition_fkey
        FOREIGN KEY (story_id, item_definition_id)
        REFERENCES item_definitions(story_id, id) ON DELETE CASCADE;

      CREATE INDEX interaction_item_effects_definition_id_idx
        ON interaction_item_effects(item_definition_id);
    `,
  },
  {
    id: '202607270019_item_effect_characters',
    sql: `
      ALTER TABLE interaction_item_effects
      ADD COLUMN character_id text,
      ADD CONSTRAINT interaction_item_effects_character_fkey
        FOREIGN KEY (story_id, character_id)
        REFERENCES characters(story_id, id) ON DELETE CASCADE;

      CREATE INDEX interaction_item_effects_character_id_idx
        ON interaction_item_effects(character_id);
    `,
  },
  {
    id: '202607270020_playable_character',
    sql: `
      ALTER TABLE characters
      ADD COLUMN is_playable boolean NOT NULL DEFAULT false;

      CREATE UNIQUE INDEX characters_one_playable_per_story_idx
        ON characters(story_id)
        WHERE is_playable;
    `,
  },
  {
    id: '202608020021_item_instances',
    sql: `
      CREATE TABLE item_instances (
        id text PRIMARY KEY,
        story_id text NOT NULL,
        item_definition_id text NOT NULL,
        owner_character_id text,
        owner_location_id text,
        quantity integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
        sort_order integer NOT NULL,
        CONSTRAINT item_instances_story_id_id_unique UNIQUE (story_id, id),
        CONSTRAINT item_instances_one_root_owner
          CHECK (num_nonnulls(owner_character_id, owner_location_id) = 1),
        CONSTRAINT item_instances_character_fkey
          FOREIGN KEY (story_id, owner_character_id)
          REFERENCES characters(story_id, id) ON DELETE CASCADE,
        CONSTRAINT item_instances_location_fkey
          FOREIGN KEY (story_id, owner_location_id)
          REFERENCES locations(story_id, id) ON DELETE CASCADE,
        CONSTRAINT item_instances_definition_fkey
          FOREIGN KEY (story_id, item_definition_id)
          REFERENCES item_definitions(story_id, id) ON DELETE CASCADE
      );

      INSERT INTO item_instances
        (id, story_id, item_definition_id, owner_character_id, sort_order)
      SELECT id, story_id, item_definition_id, character_id, sort_order
      FROM character_items;

      CREATE INDEX item_instances_story_id_idx ON item_instances(story_id);
      CREATE INDEX item_instances_character_id_idx ON item_instances(owner_character_id);
      CREATE INDEX item_instances_location_id_idx ON item_instances(owner_location_id);
      CREATE INDEX item_instances_definition_id_idx ON item_instances(item_definition_id);

      ALTER TABLE interaction_item_effects
      DROP CONSTRAINT interaction_item_effects_item_fkey,
      ADD CONSTRAINT interaction_item_effects_item_fkey
        FOREIGN KEY (story_id, item_id)
        REFERENCES item_instances(story_id, id) ON DELETE CASCADE;

      ALTER TABLE character_items RENAME TO character_items_legacy;
    `,
  },
];
