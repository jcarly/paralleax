import type { DatabaseMigration } from './database.migration.types';

export const groupsProposalsMigrations: DatabaseMigration[] = [
  {
    id: '202610060041_flat_story_groups',
    sql: `
      CREATE TABLE story_groups (
        id text PRIMARY KEY,
        story_id text NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
        title text NOT NULL,
        sort_order integer NOT NULL,
        CONSTRAINT story_groups_story_id_id_unique UNIQUE (story_id, id),
        CONSTRAINT story_groups_title_non_blank CHECK (char_length(btrim(title)) BETWEEN 1 AND 200)
      );

      CREATE TABLE story_group_interactions (
        story_id text NOT NULL,
        group_id text NOT NULL,
        interaction_id text NOT NULL,
        sort_order integer NOT NULL,
        PRIMARY KEY (group_id, interaction_id),
        CONSTRAINT story_group_interactions_group_fkey
          FOREIGN KEY (story_id, group_id)
          REFERENCES story_groups(story_id, id) ON DELETE CASCADE,
        CONSTRAINT story_group_interactions_interaction_fkey
          FOREIGN KEY (story_id, interaction_id)
          REFERENCES interactions(story_id, id) ON DELETE CASCADE
      );

      CREATE INDEX story_groups_story_order_idx ON story_groups(story_id, sort_order);
      CREATE INDEX story_group_interactions_story_interaction_idx
        ON story_group_interactions(story_id, interaction_id);
    `,
  },
  {
    id: '202610190042_nested_story_groups',
    sql: `
      ALTER TABLE story_groups ADD COLUMN parent_group_id text;
      ALTER TABLE story_groups ADD CONSTRAINT story_groups_parent_fkey
        FOREIGN KEY (story_id, parent_group_id) REFERENCES story_groups(story_id, id)
        DEFERRABLE INITIALLY DEFERRED;
      ALTER TABLE story_groups ADD CONSTRAINT story_groups_not_own_parent
        CHECK (parent_group_id IS NULL OR parent_group_id <> id);
      CREATE INDEX story_groups_parent_idx ON story_groups(story_id, parent_group_id);
    `,
  },
  {
    id: '202610190043_exclusive_group_membership',
    sql: `
      -- Retain the first Group in persisted list order, regardless of depth.
      -- Stable ids break ties only for historical rows with equal sort_order.
      WITH ranked_memberships AS (
        SELECT membership.story_id, membership.group_id, membership.interaction_id,
          row_number() OVER (
            PARTITION BY membership.story_id, membership.interaction_id
            ORDER BY groups.sort_order, groups.id COLLATE "C"
          ) AS membership_rank
        FROM story_group_interactions AS membership
        JOIN story_groups AS groups
          ON groups.story_id = membership.story_id AND groups.id = membership.group_id
      )
      DELETE FROM story_group_interactions AS membership
      USING ranked_memberships AS ranked
      WHERE ranked.membership_rank > 1
        AND membership.story_id = ranked.story_id
        AND membership.group_id = ranked.group_id
        AND membership.interaction_id = ranked.interaction_id;

      -- Defer checks so a transfer may insert into an earlier Group before
      -- removing the old membership later in the same Story transaction.
      ALTER TABLE story_group_interactions
        ADD CONSTRAINT story_group_interactions_one_direct_group
        UNIQUE (story_id, interaction_id) DEFERRABLE INITIALLY DEFERRED;
    `,
  },
  {
    id: '202610210044_stat_effect_expressions',
    sql: `
      ALTER TABLE interaction_stat_effects
        ALTER COLUMN value DROP NOT NULL,
        ADD COLUMN expression text,
        DROP CONSTRAINT interaction_stat_effects_primitive_value,
        ADD CONSTRAINT interaction_stat_effects_value_source
          CHECK ((value IS NULL) <> (expression IS NULL)),
        ADD CONSTRAINT interaction_stat_effects_primitive_value
          CHECK (value IS NULL OR jsonb_typeof(value) IN ('number', 'boolean', 'string')),
        ADD CONSTRAINT interaction_stat_effects_expression_non_blank
          CHECK (expression IS NULL OR char_length(btrim(expression)) BETWEEN 1 AND 4000);
    `,
  },
  {
    id: '202610240045_unlisted_story_visibility',
    sql: `
      ALTER TABLE stories DROP CONSTRAINT stories_visibility_allowed;
      ALTER TABLE stories ADD CONSTRAINT stories_visibility_allowed
        CHECK (visibility IN ('private', 'authenticated', 'public', 'unlisted', 'invitation'));
    `,
  },
  {
    id: '202611200046_coherent_story_access',
    sql: `
      -- Editing must not be open to more people than reading (shared
      -- getAllowedStoryEditPolicies): narrow incoherent Stories to the broadest
      -- editing policy their reading policy allows. Decided 2026-11-20 (PAR-7).
      UPDATE stories SET edit_policy = 'owner'
        WHERE visibility = 'private' AND edit_policy <> 'owner';
      UPDATE stories SET edit_policy = 'collaborators'
        WHERE visibility = 'invitation' AND edit_policy = 'authenticated';
    `,
  },
  {
    id: '202611210047_trigger_probability_key',
    sql: `
      ALTER TABLE triggers ADD COLUMN probability_key text;
    `,
  },
  {
    id: '202611210048_story_change_proposals',
    sql: `
      -- A committed change batch (ADR-050) records its proposal digest and the
      -- IDs it created on its single history event, so a retried commit is
      -- recognized and answered without writing again.
      ALTER TABLE story_change_events
        ADD COLUMN proposal_digest text,
        ADD COLUMN proposal_result jsonb,
        ADD CONSTRAINT story_change_events_proposal_kind
          CHECK (proposal_digest IS NULL OR kind = 'change'),
        ADD CONSTRAINT story_change_events_proposal_result
          CHECK ((proposal_digest IS NULL) = (proposal_result IS NULL));
      CREATE UNIQUE INDEX story_change_events_proposal_idx
        ON story_change_events(story_id, proposal_digest)
        WHERE proposal_digest IS NOT NULL;
    `,
  },
  {
    id: '202611220049_stored_story_change_proposals',
    sql: `
      -- ADR-050, revised before release: a preview stores the exact batch it
      -- validated, for its user, Story and revision, until it is committed or
      -- expires, so a commit can only apply a proposal the server issued.
      -- Proposals are not authored Story content.
      CREATE TABLE story_change_proposals (
        id text PRIMARY KEY,
        story_id text NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
        user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        base_revision integer NOT NULL,
        operations jsonb NOT NULL,
        created_at timestamptz NOT NULL,
        expires_at timestamptz NOT NULL,
        CONSTRAINT story_change_proposals_expiry CHECK (expires_at > created_at)
      );
      CREATE INDEX story_change_proposals_user_idx
        ON story_change_proposals(user_id, created_at);
      CREATE INDEX story_change_proposals_expiry_idx ON story_change_proposals(expires_at);

      -- History events now name the server-issued proposal, not a digest.
      ALTER TABLE story_change_events RENAME COLUMN proposal_digest TO proposal_id;
      ALTER TABLE story_change_events
        RENAME CONSTRAINT story_change_events_proposal_kind TO story_change_events_proposal_id_kind;
      ALTER TABLE story_change_events
        RENAME CONSTRAINT story_change_events_proposal_result TO story_change_events_proposal_id_result;
      ALTER INDEX story_change_events_proposal_idx RENAME TO story_change_events_proposal_id_idx;
    `,
  },
];
