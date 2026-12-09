import type { DatabaseConnection } from '../database.connection';
import { databaseMigrations } from '../database.migrations';
import { DatabaseMigrator } from '../database.migrator';
import { clearPostgresTestSchema } from '../postgres-test-database';

export async function upgradeLiteralEffects(database: DatabaseConnection) {
  await clearPostgresTestSchema(database.pool);
  await database.pool.query(`CREATE TABLE interaction_stat_effects (
      value jsonb NOT NULL,
      CONSTRAINT interaction_stat_effects_primitive_value
        CHECK (jsonb_typeof(value) IN ('number', 'boolean', 'string'))
    )`);
  await database.pool.query(`INSERT INTO interaction_stat_effects(value) VALUES ('2'::jsonb)`);
  const migration = databaseMigrations.find(
    ({ id }) => id === '202610210044_stat_effect_expressions',
  );
  if (!migration) {
    throw new Error('Expected the stat effect expression migration to exist.');
  }
  await database.pool.query(migration.sql);
  expect(
    (await database.pool.query('SELECT value, expression FROM interaction_stat_effects')).rows,
  ).toEqual([{ value: 2, expression: null }]);
  await database.pool.query(`INSERT INTO interaction_stat_effects(expression) VALUES ('1 + 2')`);
  for (const [value, expression] of [
    [null, null],
    ['2', '1 + 2'],
    [null, ' '],
  ]) {
    await expect(
      database.pool.query(
        'INSERT INTO interaction_stat_effects(value, expression) VALUES ($1, $2)',
        [value, expression],
      ),
    ).rejects.toMatchObject({ code: '23514' });
  }
}

export async function upgradeFlatGroups(database: DatabaseConnection) {
  await clearPostgresTestSchema(database.pool);
  const groupUpgradeIndex = databaseMigrations.findIndex(
    ({ id }) => id === '202610190042_nested_story_groups',
  );
  for (const migration of databaseMigrations.slice(0, groupUpgradeIndex)) {
    await database.pool.query(migration.sql);
  }
  await database.pool.query(`INSERT INTO users (id, email, password_hash, role, created_at)
      VALUES ('group-owner', 'groups@example.test', 'test-only', 'user', now())`);
  await database.pool
    .query(`INSERT INTO stories (id, title, creator_user_id, created_at, updated_at)
      VALUES ('group-story', 'Existing', 'group-owner', now(), now())`);
  await database.pool
    .query(`INSERT INTO interactions (id, story_id, title, body, position_x, position_y, sort_order)
      VALUES ('group-interaction', 'group-story', 'Existing interaction', '', 1, 2, 0)`);
  await database.pool.query(`INSERT INTO story_groups (id, story_id, title, sort_order)
      VALUES ('old-group', 'group-story', 'Old group', 0)`);
  await database.pool
    .query(`INSERT INTO story_group_interactions (story_id, group_id, interaction_id, sort_order)
      VALUES ('group-story', 'old-group', 'group-interaction', 0)`);
  for (const migration of databaseMigrations.slice(groupUpgradeIndex)) {
    await database.pool.query(migration.sql);
  }
  expect(
    (await database.pool.query('SELECT id, title, parent_group_id FROM story_groups')).rows,
  ).toEqual([{ id: 'old-group', title: 'Old group', parent_group_id: null }]);
  expect(
    (await database.pool.query('SELECT interaction_id FROM story_group_interactions')).rows,
  ).toEqual([{ interaction_id: 'group-interaction' }]);
}

export async function keepFirstGroupMembership(database: DatabaseConnection) {
  await prepareLegacyGroupMembership(database);
  const interactionsBefore = await database.pool.query('SELECT * FROM interactions ORDER BY id');
  const groupsBefore = await database.pool.query('SELECT * FROM story_groups ORDER BY id');
  await new DatabaseMigrator(database).run();
  await expect(
    database.pool.query(`SELECT story_id, group_id, interaction_id, sort_order
      FROM story_group_interactions ORDER BY interaction_id`),
  ).resolves.toMatchObject({
    rows: [
      { story_id: 'first-story', group_id: 'z-root', interaction_id: 'one', sort_order: 7 },
      { story_id: 'second-story', group_id: 'tie-a', interaction_id: 'other', sort_order: 4 },
      { story_id: 'first-story', group_id: 'a-child', interaction_id: 'two', sort_order: 9 },
    ],
  });
  const interactionsAfter = await database.pool.query('SELECT * FROM interactions ORDER BY id');
  expect(interactionsAfter.rows).toEqual(interactionsBefore.rows);
  const groupsAfter = await database.pool.query('SELECT * FROM story_groups ORDER BY id');
  expect(groupsAfter.rows).toEqual(groupsBefore.rows);
  await expect(
    database.pool.query(`INSERT INTO story_group_interactions
      (story_id, group_id, interaction_id, sort_order)
      VALUES ('first-story', 'z-root', 'two', 8)`),
  ).rejects.toMatchObject({ code: '23505' });
}

async function prepareLegacyGroupMembership(database: DatabaseConnection) {
  await clearPostgresTestSchema(database.pool);
  await database.pool.query(`CREATE TABLE schema_migrations (
      id text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now()
    )`);
  const exclusiveIndex = databaseMigrations.findIndex(
    ({ id }) => id === '202610190043_exclusive_group_membership',
  );
  for (const migration of databaseMigrations.slice(0, exclusiveIndex)) {
    await database.pool.query(migration.sql);
    await database.pool.query('INSERT INTO schema_migrations (id) VALUES ($1)', [migration.id]);
  }
  await insertLegacyGroupMembershipRows(database);
}

async function insertLegacyGroupMembershipRows(database: DatabaseConnection) {
  await database.pool.query(`
      INSERT INTO users (id, email, password_hash, role, created_at)
        VALUES ('group-owner', 'groups@example.test', 'test-only', 'user', now());
      INSERT INTO stories (id, title, creator_user_id, created_at, updated_at)
        VALUES ('first-story', 'First', 'group-owner', now(), now()),
               ('second-story', 'Second', 'group-owner', now(), now());
      INSERT INTO interactions (id, story_id, title, body, position_x, position_y, sort_order)
        VALUES ('one', 'first-story', 'One', '', 1, 2, 0),
               ('two', 'first-story', 'Two', '', 3, 4, 1),
               ('ungrouped', 'first-story', 'Ungrouped', '', 5, 6, 2),
               ('other', 'second-story', 'Other', '', 7, 8, 0);
      INSERT INTO story_groups (id, story_id, title, sort_order, parent_group_id)
        VALUES ('a-child', 'first-story', 'Child', 1, 'z-root'),
               ('z-root', 'first-story', 'Root first in list', 0, NULL),
               ('later-root', 'first-story', 'Later root', 2, NULL),
               ('tie-b', 'second-story', 'Tie B', 0, NULL),
               ('tie-a', 'second-story', 'Tie A', 0, NULL);
      INSERT INTO story_group_interactions (story_id, group_id, interaction_id, sort_order)
        VALUES ('first-story', 'z-root', 'one', 7),
               ('first-story', 'a-child', 'one', 0),
               ('first-story', 'a-child', 'two', 9),
               ('first-story', 'later-root', 'two', 0),
               ('second-story', 'tie-b', 'other', 0),
               ('second-story', 'tie-a', 'other', 4);
    `);
}

export async function preserveLegacyJsonStory(database: DatabaseConnection) {
  await prepareLegacyStory(database);
  await new DatabaseMigrator(database).run();
  await assertLegacyStoryRecord(database);
  await assertLegacyInteractions(database);
  await assertLegacyTriggers(database);
  await assertLegacyTimerConstraint(database);
}

async function prepareLegacyStory(database: DatabaseConnection) {
  await clearPostgresTestSchema(database.pool);
  await database.pool.query(`
      CREATE TABLE schema_migrations (
        id text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);
  for (const migration of databaseMigrations.slice(0, 4)) {
    await database.pool.query(migration.sql);
    await database.pool.query('INSERT INTO schema_migrations (id) VALUES ($1)', [migration.id]);
  }
  await insertLegacyStory(database);
}

async function insertLegacyStory(database: DatabaseConnection) {
  await database.pool.query(
    `INSERT INTO stories (id, data, created_at, updated_at, creator_user_id)
     VALUES ($1, $2::jsonb, $3, $3, 'migration-user')`,
    ['legacy-story', JSON.stringify(legacyStoryData()), '2026-07-01T08:00:00.000Z'],
  );
}

function legacyStoryData() {
  return {
    id: 'legacy-story',
    title: 'Preserved legacy story',
    interactions: [legacyRootInteraction(), legacyChildInteraction()],
  };
}

function legacyRootInteraction() {
  return {
    id: 'legacy-root',
    title: 'Root',
    body: 'Legacy root body',
    position: { x: 80, y: 120 },
    triggers: [{ id: 'legacy-root-trigger', inputInteractionIds: [], conditions: [] }],
  };
}

function legacyChildInteraction() {
  return {
    id: 'legacy-child',
    title: 'Child',
    body: 'Legacy child body',
    position: { x: 80, y: 252 },
    triggers: [
      {
        id: 'legacy-child-trigger',
        inputInteractionIds: ['legacy-root', 'legacy-root'],
        conditions: [{ interactionId: 'legacy-root', hasBeenVisited: true }],
      },
      {
        id: 'legacy-child-trigger-alt',
        inputInteractionIds: ['legacy-root'],
        conditions: [{ interactionId: 'legacy-root', hasBeenVisited: false }],
      },
    ],
  };
}

async function assertLegacyStoryRecord(database: DatabaseConnection) {
  await expect(
    database.pool.query(
      `SELECT title, revision, creator_user_id, start_date_time
       FROM stories WHERE id = 'legacy-story'`,
    ),
  ).resolves.toMatchObject({
    rows: [
      {
        title: 'Preserved legacy story',
        revision: 1,
        creator_user_id: 'migration-user',
        start_date_time: '2000-01-03T08:00',
      },
    ],
    rowCount: 1,
  });
}

async function assertLegacyInteractions(database: DatabaseConnection) {
  await expect(
    database.pool.query(
      `SELECT id, title, body, position_x, position_y, duration_minutes
       FROM interactions WHERE story_id = 'legacy-story' ORDER BY sort_order`,
    ),
  ).resolves.toMatchObject({
    rows: [
      {
        id: 'legacy-root',
        title: 'Root',
        body: 'Legacy root body',
        position_x: 80,
        position_y: 120,
        duration_minutes: 0,
      },
      {
        id: 'legacy-child',
        title: 'Child',
        body: 'Legacy child body',
        position_x: 80,
        position_y: 252,
        duration_minutes: 0,
      },
    ],
    rowCount: 2,
  });
}

async function assertLegacyTriggers(database: DatabaseConnection) {
  await expect(
    database.pool.query(
      `SELECT trigger.condition_groups, trigger.appearance_probability,
              trigger.timer_seconds, trigger.position_x, trigger.position_y,
              input.input_interaction_id
       FROM triggers AS trigger
       JOIN trigger_inputs AS input
         ON input.story_id = trigger.story_id AND input.trigger_id = trigger.id
       WHERE trigger.id = 'legacy-child-trigger'`,
    ),
  ).resolves.toMatchObject({
    rows: [
      {
        condition_groups: [
          {
            id: 'legacy-child-trigger',
            conditions: [{ interactionId: 'legacy-root', hasBeenVisited: true }],
          },
          {
            id: 'legacy-child-trigger-alt',
            conditions: [{ interactionId: 'legacy-root', hasBeenVisited: false }],
          },
        ],
        appearance_probability: 100,
        timer_seconds: null,
        position_x: null,
        position_y: null,
        input_interaction_id: 'legacy-root',
      },
    ],
    rowCount: 1,
  });
}

async function assertLegacyTimerConstraint(database: DatabaseConnection) {
  await expect(
    database.pool.query(`UPDATE triggers SET timer_seconds = -1 WHERE id = 'legacy-child-trigger'`),
  ).rejects.toThrow(/triggers_timer_seconds_non_negative/i);
  await expect(
    database.pool.query(`UPDATE triggers SET timer_seconds = 0 WHERE id = 'legacy-child-trigger'`),
  ).resolves.toMatchObject({ rowCount: 1 });
  await expect(
    database.pool.query(`SELECT id FROM users WHERE id = 'migration-user'`),
  ).resolves.toMatchObject({
    rowCount: 1,
  });
}

export async function migrateCommentPolicies(database: DatabaseConnection) {
  await clearPostgresTestSchema(database.pool);
  const migrationIndex = databaseMigrations.findIndex(
    ({ id }) => id === '202608160030_reader_comments',
  );
  for (const migration of databaseMigrations.slice(0, migrationIndex)) {
    await database.pool.query(migration.sql);
  }
  await insertCommentPolicyFixtures(database);
  await database.pool.query(databaseMigrations[migrationIndex].sql);
  await assertCommentPolicyMigration(database);
  await insertDefaultCommentPolicyStory(database);
  await expect(
    database.pool.query(`SELECT comment_policy FROM stories WHERE id = 'comments-default'`),
  ).resolves.toMatchObject({ rows: [{ comment_policy: 'editors' }] });
  await expect(
    database.pool.query(
      `UPDATE stories SET comment_policy = 'disabled' WHERE id = 'comments-default'`,
    ),
  ).rejects.toThrow();
}

async function insertCommentPolicyFixtures(database: DatabaseConnection) {
  await database.pool.query(`
      INSERT INTO users (id, email, password_hash, created_at)
      VALUES ('comments-owner', 'comments@paralleax.invalid', 'disabled', now())
    `);
  await database.pool.query(`
      INSERT INTO stories
        (id, revision, title, start_date_time, created_at, updated_at, creator_user_id,
         visibility, edit_policy, comment_policy)
      VALUES
        ('comments-disabled', 1, 'Disabled', '2000-01-03T08:00', now(), now(),
         'comments-owner', 'private', 'owner', 'disabled'),
        ('comments-authenticated', 1, 'Authenticated', '2000-01-03T08:00', now(), now(),
         'comments-owner', 'private', 'owner', 'authenticated'),
        ('comments-editors', 1, 'Editors', '2000-01-03T08:00', now(), now(),
         'comments-owner', 'private', 'owner', 'editors'),
        ('comments-readers', 1, 'Readers', '2000-01-03T08:00', now(), now(),
         'comments-owner', 'private', 'owner', 'readers')
    `);
}

async function assertCommentPolicyMigration(database: DatabaseConnection) {
  await expect(
    database.pool.query(`SELECT id, comment_policy FROM stories ORDER BY id`),
  ).resolves.toMatchObject({
    rows: [
      { id: 'comments-authenticated', comment_policy: 'readers' },
      { id: 'comments-disabled', comment_policy: 'editors' },
      { id: 'comments-editors', comment_policy: 'editors' },
      { id: 'comments-readers', comment_policy: 'readers' },
    ],
  });
}

async function insertDefaultCommentPolicyStory(database: DatabaseConnection) {
  await database.pool.query(`
      INSERT INTO stories
        (id, revision, title, start_date_time, created_at, updated_at, creator_user_id)
      VALUES ('comments-default', 1, 'Default', '2000-01-03T08:00', now(), now(),
        'comments-owner')
    `);
}
