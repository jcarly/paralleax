import type { DatabaseMigration } from './database.migration.types';

export const typedContentMigrations: DatabaseMigration[] = [
  {
    id: '202608220031_typed_stats',
    sql: `
      ALTER TABLE stat_definitions
      ADD COLUMN value_type text NOT NULL DEFAULT 'number';

      ALTER TABLE stat_definitions
      ADD CONSTRAINT stat_definitions_name_not_blank CHECK (btrim(name) <> ''),
      ADD CONSTRAINT stat_definitions_value_type_allowed
        CHECK (value_type IN ('number', 'boolean', 'string')),
      ADD CONSTRAINT stat_definitions_hourly_change_numeric
        CHECK (value_type = 'number' OR change_per_hour = 0);

      ALTER TABLE character_stats RENAME TO stat_assignments;
      ALTER TABLE stat_assignments
      ALTER COLUMN character_id DROP NOT NULL,
      ALTER COLUMN initial_value TYPE jsonb USING to_jsonb(initial_value),
      ADD COLUMN owner_type text NOT NULL DEFAULT 'character',
      ADD COLUMN location_id text,
      ADD COLUMN item_definition_id text;
      ALTER TABLE stat_assignments ALTER COLUMN owner_type DROP DEFAULT;

      ALTER TABLE stat_assignments
      ADD CONSTRAINT stat_assignments_location_fkey
        FOREIGN KEY (story_id, location_id)
        REFERENCES locations(story_id, id) ON DELETE CASCADE,
      ADD CONSTRAINT stat_assignments_item_definition_fkey
        FOREIGN KEY (story_id, item_definition_id)
        REFERENCES item_definitions(story_id, id) ON DELETE CASCADE,
      ADD CONSTRAINT stat_assignments_owner_shape CHECK (
        (owner_type = 'story' AND character_id IS NULL AND location_id IS NULL
          AND item_definition_id IS NULL)
        OR (owner_type = 'character' AND character_id IS NOT NULL AND location_id IS NULL
          AND item_definition_id IS NULL)
        OR (owner_type = 'location' AND character_id IS NULL AND location_id IS NOT NULL
          AND item_definition_id IS NULL)
        OR (owner_type = 'item_definition' AND character_id IS NULL AND location_id IS NULL
          AND item_definition_id IS NOT NULL)
      ),
      ADD CONSTRAINT stat_assignments_primitive_value
        CHECK (jsonb_typeof(initial_value) IN ('number', 'boolean', 'string'));

      INSERT INTO stat_assignments
        (id, story_id, character_id, stat_definition_id, initial_value, sort_order,
         owner_type, location_id, item_definition_id)
      SELECT
        COALESCE(
          stat.value->>'id',
          'item-stat-' || md5(definition.story_id || ':' || definition.id || ':' ||
            (stat.value->>'statDefinitionId'))
        ),
        definition.story_id,
        NULL,
        stat.value->>'statDefinitionId',
        stat.value->'initialValue',
        stat.ordinality - 1,
        'item_definition',
        NULL,
        definition.id
      FROM item_definitions definition
      CROSS JOIN LATERAL jsonb_array_elements(definition.stats)
        WITH ORDINALITY AS stat(value, ordinality);

      ALTER TABLE interaction_stat_effects
      DROP CONSTRAINT interaction_stat_effects_pkey,
      ALTER COLUMN value TYPE jsonb USING to_jsonb(value),
      ADD COLUMN id bigserial,
      ADD COLUMN item_id text,
      ADD CONSTRAINT interaction_stat_effects_pkey PRIMARY KEY (id),
      ADD CONSTRAINT interaction_stat_effects_item_fkey
        FOREIGN KEY (story_id, item_id)
        REFERENCES item_instances(story_id, id) ON DELETE CASCADE,
      ADD CONSTRAINT interaction_stat_effects_primitive_value
        CHECK (jsonb_typeof(value) IN ('number', 'boolean', 'string'));

      INSERT INTO interaction_stat_effects
        (story_id, interaction_id, stat_id, item_id, operation, value, sort_order)
      SELECT
        interaction.story_id,
        interaction.id,
        assignment.id,
        effect.value->>'itemId',
        effect.value->>'operation',
        effect.value->'value',
        COALESCE(existing.next_order, 0) + effect.ordinality - 1
      FROM interactions interaction
      CROSS JOIN LATERAL jsonb_array_elements(interaction.item_stat_effects)
        WITH ORDINALITY AS effect(value, ordinality)
      JOIN item_instances item
        ON item.story_id = interaction.story_id AND item.id = effect.value->>'itemId'
      JOIN stat_assignments assignment
        ON assignment.story_id = interaction.story_id
        AND assignment.owner_type = 'item_definition'
        AND assignment.item_definition_id = item.item_definition_id
        AND assignment.stat_definition_id = effect.value->>'statDefinitionId'
      LEFT JOIN LATERAL (
        SELECT MAX(sort_order) + 1 AS next_order
        FROM interaction_stat_effects current_effect
        WHERE current_effect.interaction_id = interaction.id
      ) existing ON true;

      ALTER TABLE item_definitions
      DROP CONSTRAINT item_definitions_stats_array,
      DROP COLUMN stats;
      ALTER TABLE interactions
      DROP CONSTRAINT interactions_item_stat_effects_array,
      DROP COLUMN item_stat_effects;

      CREATE INDEX stat_definitions_story_order_idx
        ON stat_definitions(story_id, sort_order);
      CREATE INDEX stat_assignments_story_owner_idx
        ON stat_assignments(story_id, owner_type, sort_order);
      CREATE UNIQUE INDEX stat_assignments_story_definition_unique_idx
        ON stat_assignments(story_id, stat_definition_id)
        WHERE owner_type = 'story';
      CREATE UNIQUE INDEX stat_assignments_character_definition_unique_idx
        ON stat_assignments(story_id, character_id, stat_definition_id)
        WHERE owner_type = 'character';
      CREATE UNIQUE INDEX stat_assignments_location_definition_unique_idx
        ON stat_assignments(story_id, location_id, stat_definition_id)
        WHERE owner_type = 'location';
      CREATE UNIQUE INDEX stat_assignments_item_definition_unique_idx
        ON stat_assignments(story_id, item_definition_id, stat_definition_id)
        WHERE owner_type = 'item_definition';
      CREATE INDEX interaction_stat_effects_assignment_idx
        ON interaction_stat_effects(story_id, stat_id);
    `,
  },
  {
    id: '202608240032_remove_stat_definition_keys',
    sql: `
      ALTER TABLE stat_definitions
      DROP CONSTRAINT IF EXISTS stat_definitions_story_key_unique,
      DROP CONSTRAINT IF EXISTS stat_definitions_key_not_blank,
      DROP COLUMN IF EXISTS key;
    `,
  },
  {
    id: '202608270033_reader_save_slots',
    sql: `
      ALTER TABLE story_reader_progress
      DROP CONSTRAINT story_reader_progress_pkey,
      ADD COLUMN slot_id text NOT NULL DEFAULT 'reader-autosave',
      ADD COLUMN name text,
      ADD COLUMN created_at timestamptz;

      UPDATE story_reader_progress
      SET created_at = updated_at
      WHERE created_at IS NULL;

      ALTER TABLE story_reader_progress
      ALTER COLUMN slot_id DROP DEFAULT,
      ALTER COLUMN created_at SET NOT NULL,
      ADD CONSTRAINT story_reader_progress_pkey
        PRIMARY KEY (user_id, story_id, slot_id),
      ADD CONSTRAINT story_reader_progress_slot_shape
        CHECK (
          (slot_id IN ('reader-autosave', 'simulation-autosave') AND name IS NULL)
          OR
          (slot_id NOT IN ('reader-autosave', 'simulation-autosave')
            AND name IS NOT NULL
            AND length(btrim(name)) BETWEEN 1 AND 100)
        );
    `,
  },
  {
    id: '202608280034_story_change_history',
    sql: `
      CREATE TABLE story_change_events (
        id bigserial PRIMARY KEY,
        story_id text NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
        actor_user_id text REFERENCES users(id) ON DELETE SET NULL,
        revision integer NOT NULL CHECK (revision > 1),
        kind text NOT NULL CHECK (kind IN ('change', 'undo', 'redo')),
        operation text NOT NULL CHECK (btrim(operation) <> ''),
        changes jsonb NOT NULL CHECK (jsonb_typeof(changes) = 'object'),
        reverts_event_id bigint UNIQUE
          REFERENCES story_change_events(id) ON DELETE RESTRICT,
        created_at timestamptz NOT NULL,
        UNIQUE (story_id, revision),
        CHECK (reverts_event_id IS NULL OR kind IN ('undo', 'redo'))
      );

      CREATE INDEX story_change_events_story_order_idx
        ON story_change_events(story_id, id DESC);
      CREATE INDEX story_change_events_actor_order_idx
        ON story_change_events(story_id, actor_user_id, id DESC);
    `,
  },
  {
    id: '202608300035_conditional_text_blocks',
    sql: `
      ALTER TABLE interactions
      ADD COLUMN conditional_text_blocks jsonb NOT NULL DEFAULT '[]'::jsonb,
      ADD CONSTRAINT interactions_conditional_text_blocks_array
        CHECK (jsonb_typeof(conditional_text_blocks) = 'array');
    `,
  },
  {
    id: '202608310036_trigger_condition_groups_and_probability',
    sql: `
      ALTER TABLE triggers
      RENAME COLUMN conditions TO condition_groups;

      ALTER TABLE triggers
      DROP CONSTRAINT IF EXISTS triggers_conditions_array;

      UPDATE triggers
      SET condition_groups = jsonb_build_array(
        jsonb_build_object('id', id, 'conditions', condition_groups)
      );

      ALTER TABLE triggers
      ADD COLUMN appearance_probability smallint NOT NULL DEFAULT 100,
      ADD CONSTRAINT triggers_condition_groups_array
        CHECK (
          jsonb_typeof(condition_groups) = 'array'
          AND jsonb_array_length(condition_groups) > 0
        ),
      ADD CONSTRAINT triggers_appearance_probability_range
        CHECK (appearance_probability BETWEEN 0 AND 100);

      CREATE TEMP TABLE trigger_group_merge_map ON COMMIT DROP AS
      SELECT
        candidate.id AS source_id,
        first_value(candidate.id) OVER (
          PARTITION BY candidate.story_id, candidate.output_interaction_id,
            candidate.input_signature
          ORDER BY candidate.sort_order, candidate.id
        ) AS retained_id
      FROM (
        SELECT
          trigger.id,
          trigger.story_id,
          trigger.output_interaction_id,
          trigger.sort_order,
          COALESCE(
            (
              SELECT jsonb_agg(input.input_interaction_id ORDER BY input.input_interaction_id)::text
              FROM trigger_inputs input
              WHERE input.trigger_id = trigger.id
            ),
            '[]'
          ) AS input_signature
        FROM triggers trigger
      ) candidate;

      WITH merged AS (
        SELECT
          mapping.retained_id,
          jsonb_agg(condition_group.value ORDER BY source.sort_order, condition_group.ordinality)
            AS condition_groups
        FROM trigger_group_merge_map mapping
        JOIN triggers source ON source.id = mapping.source_id
        CROSS JOIN LATERAL jsonb_array_elements(source.condition_groups)
          WITH ORDINALITY AS condition_group(value, ordinality)
        GROUP BY mapping.retained_id
      )
      UPDATE triggers retained
      SET condition_groups = merged.condition_groups
      FROM merged
      WHERE retained.id = merged.retained_id;

      UPDATE story_comment_threads thread
      SET anchor = jsonb_set(thread.anchor, '{targetId}', to_jsonb(mapping.retained_id))
      FROM trigger_group_merge_map mapping
      WHERE mapping.source_id <> mapping.retained_id
        AND thread.anchor->>'targetType' = 'trigger'
        AND thread.anchor->>'targetId' = mapping.source_id;

      DELETE FROM triggers trigger
      USING trigger_group_merge_map mapping
      WHERE trigger.id = mapping.source_id
        AND mapping.source_id <> mapping.retained_id;
    `,
  },
  {
    id: '202609010037_trigger_timers',
    sql: `
      ALTER TABLE triggers
      ADD COLUMN timer_seconds integer,
      ADD CONSTRAINT triggers_timer_seconds_non_negative
        CHECK (timer_seconds IS NULL OR timer_seconds >= 0);
    `,
  },
  {
    id: '202609120038_user_display_names',
    sql: `
      ALTER TABLE users
      ADD COLUMN display_name text NOT NULL DEFAULT 'User';

      UPDATE users
      SET display_name = 'User ' || upper(
        COALESCE(NULLIF(left(replace(id, '-', ''), 8), ''), 'ACCOUNT')
      );

      ALTER TABLE users
      ADD CONSTRAINT users_display_name_shape
        CHECK (
          char_length(display_name) BETWEEN 2 AND 50
          AND display_name = btrim(display_name)
          AND display_name !~ '[[:cntrl:]]'
        );
    `,
  },
  {
    id: '202609220039_soft_deleted_comment_threads',
    sql: `
      ALTER TABLE story_comment_threads
      ADD COLUMN deleted_by text REFERENCES users(id) ON DELETE SET NULL,
      ADD COLUMN deleted_at timestamptz,
      ADD CONSTRAINT story_comment_threads_deletion_consistent
        CHECK (deleted_at IS NOT NULL OR deleted_by IS NULL);

      CREATE INDEX story_comment_threads_story_deleted_idx
        ON story_comment_threads(story_id, deleted_at, updated_at DESC);
    `,
  },
  {
    id: '202609300040_account_security_actions',
    sql: `
      ALTER TABLE users
      ADD COLUMN email_verified_at timestamptz;

      -- Existing accounts predate verification. Preserve their access while
      -- requiring every account created after this migration to verify email.
      UPDATE users
      SET email_verified_at = created_at
      WHERE email_verified_at IS NULL;

      CREATE TABLE account_action_tokens (
        id text PRIMARY KEY,
        user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        kind text NOT NULL CHECK (kind IN ('verify_email', 'reset_password')),
        token_hash text NOT NULL UNIQUE,
        created_at timestamptz NOT NULL,
        expires_at timestamptz NOT NULL,
        consumed_at timestamptz,
        CHECK (expires_at > created_at),
        CHECK (consumed_at IS NULL OR consumed_at >= created_at),
        UNIQUE (user_id, kind)
      );

      CREATE INDEX account_action_tokens_expiry_idx
        ON account_action_tokens(expires_at);
    `,
  },
];
