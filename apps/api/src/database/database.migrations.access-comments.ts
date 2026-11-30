import type { DatabaseMigration } from './database.migration.types';

export const accessCommentsMigrations: DatabaseMigration[] = [
  {
    id: '202608130025_restore_location_item_roots',
    sql: `
      ALTER TABLE item_instances
      ADD COLUMN owner_location_id text,
      ADD CONSTRAINT item_instances_at_most_one_root_owner
        CHECK (num_nonnulls(owner_character_id, owner_location_id) <= 1),
      ADD CONSTRAINT item_instances_location_fkey
        FOREIGN KEY (story_id, owner_location_id)
        REFERENCES locations(story_id, id) ON DELETE CASCADE;

      CREATE INDEX item_instances_location_id_idx ON item_instances(owner_location_id);

      CREATE OR REPLACE FUNCTION validate_item_instance_relationship() RETURNS trigger AS $$
      DECLARE
        child_has_root boolean;
        creates_cycle boolean;
      BEGIN
        SELECT num_nonnulls(owner_character_id, owner_location_id) > 0
        INTO child_has_root
        FROM item_instances
        WHERE story_id = NEW.story_id AND id = NEW.child_item_id;
        IF child_has_root THEN
          RAISE EXCEPTION 'A related item cannot also have a root owner';
        END IF;

        WITH RECURSIVE ancestors(id) AS (
          SELECT NEW.parent_item_id
          UNION
          SELECT relationship.parent_item_id
          FROM item_instance_relationships AS relationship
          JOIN ancestors ON ancestors.id = relationship.child_item_id
          WHERE relationship.story_id = NEW.story_id
            AND relationship.child_item_id <> NEW.child_item_id
        )
        SELECT EXISTS (SELECT 1 FROM ancestors WHERE id = NEW.child_item_id)
        INTO creates_cycle;
        IF creates_cycle THEN
          RAISE EXCEPTION 'Item relationships cannot contain a cycle';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;

      CREATE OR REPLACE FUNCTION validate_item_instance_root_owner() RETURNS trigger AS $$
      BEGIN
        IF num_nonnulls(NEW.owner_character_id, NEW.owner_location_id) > 0
          AND EXISTS (
            SELECT 1 FROM item_instance_relationships
            WHERE story_id = NEW.story_id AND child_item_id = NEW.id
          )
        THEN
          RAISE EXCEPTION 'A rooted item cannot also have a structural parent';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;

      DROP TRIGGER item_instances_validate_root_owner ON item_instances;
      CREATE TRIGGER item_instances_validate_root_owner
      BEFORE INSERT OR UPDATE OF owner_character_id, owner_location_id ON item_instances
      FOR EACH ROW EXECUTE FUNCTION validate_item_instance_root_owner();

      CREATE OR REPLACE FUNCTION assert_item_instance_placement(
        target_story_id text,
        target_item_id text
      ) RETURNS void AS $$
      DECLARE
        root_owner_count integer;
        parent_count integer;
      BEGIN
        SELECT num_nonnulls(owner_character_id, owner_location_id)
        INTO root_owner_count
        FROM item_instances
        WHERE story_id = target_story_id AND id = target_item_id;
        IF NOT FOUND THEN
          RETURN;
        END IF;

        SELECT COUNT(*)::integer
        INTO parent_count
        FROM item_instance_relationships
        WHERE story_id = target_story_id AND child_item_id = target_item_id;

        IF root_owner_count + parent_count <> 1 THEN
          RAISE EXCEPTION 'An item must belong to exactly one character, location, or parent item';
        END IF;
      END;
      $$ LANGUAGE plpgsql;

      DROP TRIGGER item_instances_validate_placement ON item_instances;
      CREATE CONSTRAINT TRIGGER item_instances_validate_placement
      AFTER INSERT OR UPDATE OF owner_character_id, owner_location_id ON item_instances
      DEFERRABLE INITIALLY DEFERRED
      FOR EACH ROW EXECUTE FUNCTION validate_item_instance_placement();
    `,
  },
  {
    id: '202608130026_access_control',
    sql: `
      ALTER TABLE users
      ADD COLUMN role text NOT NULL DEFAULT 'user',
      ADD CONSTRAINT users_role_allowed CHECK (role IN ('user', 'admin'));

      UPDATE users
      SET role = 'admin'
      WHERE id = (
        SELECT id
        FROM users
        WHERE email <> 'migration@paralleax.invalid'
        ORDER BY created_at, id
        LIMIT 1
      );

      ALTER TABLE stories
      ADD COLUMN visibility text NOT NULL DEFAULT 'private',
      ADD COLUMN edit_policy text NOT NULL DEFAULT 'owner',
      ADD COLUMN comment_policy text NOT NULL DEFAULT 'disabled',
      ADD CONSTRAINT stories_visibility_allowed
        CHECK (visibility IN ('private', 'authenticated', 'public', 'invitation')),
      ADD CONSTRAINT stories_edit_policy_allowed
        CHECK (edit_policy IN ('owner', 'collaborators', 'authenticated')),
      ADD CONSTRAINT stories_comment_policy_allowed
        CHECK (comment_policy IN ('disabled', 'readers', 'editors', 'authenticated'));

      CREATE TABLE story_user_permissions (
        story_id text NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
        user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        role text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (story_id, user_id),
        CONSTRAINT story_user_permissions_role_allowed CHECK (role IN ('viewer', 'editor'))
      );

      CREATE INDEX story_user_permissions_user_id_idx
        ON story_user_permissions(user_id);
      CREATE INDEX stories_visibility_idx ON stories(visibility);
    `,
  },
  {
    id: '202608130027_story_comments',
    sql: `
      CREATE TABLE story_comment_threads (
        id text PRIMARY KEY,
        story_id text NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
        anchor jsonb NOT NULL,
        anchor_label text NOT NULL,
        status text NOT NULL DEFAULT 'open',
        created_by text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        created_at timestamptz NOT NULL,
        updated_at timestamptz NOT NULL,
        resolved_by text REFERENCES users(id) ON DELETE SET NULL,
        resolved_at timestamptz,
        revision integer NOT NULL DEFAULT 1,
        CONSTRAINT story_comment_threads_status_allowed
          CHECK (status IN ('open', 'resolved')),
        CONSTRAINT story_comment_threads_resolution_consistent
          CHECK (
            (status = 'open' AND resolved_at IS NULL)
            OR (status = 'resolved' AND resolved_at IS NOT NULL)
          )
      );

      CREATE TABLE story_comment_messages (
        id text PRIMARY KEY,
        thread_id text NOT NULL REFERENCES story_comment_threads(id) ON DELETE CASCADE,
        author_user_id text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        body text NOT NULL,
        created_at timestamptz NOT NULL,
        edited_at timestamptz,
        CONSTRAINT story_comment_messages_body_length
          CHECK (char_length(body) BETWEEN 1 AND 4000)
      );

      CREATE INDEX story_comment_threads_story_status_idx
        ON story_comment_threads(story_id, status, updated_at DESC);
      CREATE INDEX story_comment_messages_thread_created_idx
        ON story_comment_messages(thread_id, created_at);
    `,
  },
  {
    id: '202608140028_trigger_positions',
    sql: `
      ALTER TABLE triggers
      ADD COLUMN position_x double precision,
      ADD COLUMN position_y double precision,
      ADD CONSTRAINT triggers_position_pair
        CHECK ((position_x IS NULL) = (position_y IS NULL));
    `,
  },
  {
    id: '202608140029_graph_decorations',
    sql: `
      CREATE TABLE graph_decorations (
        id text PRIMARY KEY,
        story_id text NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
        kind text NOT NULL,
        position_x double precision NOT NULL,
        position_y double precision NOT NULL,
        width double precision,
        height double precision,
        text_content text,
        color text NOT NULL,
        font_size integer,
        font_family text,
        font_weight text,
        font_style text,
        sort_order integer NOT NULL,
        CONSTRAINT graph_decorations_kind_allowed CHECK (kind IN ('frame', 'text')),
        CONSTRAINT graph_decorations_color_hex CHECK (color ~ '^#[0-9A-Fa-f]{6}$'),
        CONSTRAINT graph_decorations_shape CHECK (
          (
            kind = 'frame'
            AND width >= 120 AND height >= 80
            AND text_content IS NULL AND font_size IS NULL AND font_family IS NULL
            AND font_weight IS NULL AND font_style IS NULL
          )
          OR
          (
            kind = 'text'
            AND width IS NULL AND height IS NULL
            AND text_content IS NOT NULL AND char_length(text_content) <= 2000
            AND font_size BETWEEN 10 AND 96
            AND font_family IN ('sans', 'serif', 'monospace', 'display')
            AND font_weight IN ('normal', 'bold')
            AND font_style IN ('normal', 'italic')
          )
        )
      );

      CREATE INDEX graph_decorations_story_order_idx
        ON graph_decorations(story_id, sort_order);
    `,
  },
  {
    id: '202608160030_reader_comments',
    sql: `
      ALTER TABLE stories
      DROP CONSTRAINT stories_comment_policy_allowed;

      UPDATE stories
      SET comment_policy = CASE comment_policy
        WHEN 'authenticated' THEN 'readers'
        WHEN 'disabled' THEN 'editors'
        ELSE comment_policy
      END;

      ALTER TABLE stories
      ALTER COLUMN comment_policy SET DEFAULT 'editors',
      ADD CONSTRAINT stories_comment_policy_allowed
        CHECK (comment_policy IN ('editors', 'readers'));
    `,
  },
];
