import type { DatabaseConnection } from '../database.connection';
import { databaseMigrations } from '../database.migrations';
import { DatabaseMigrator } from '../database.migrator';
import { clearPostgresTestSchema, resetPostgresTestDatabase } from '../postgres-test-database';

export async function generalizeTypedStats(database: DatabaseConnection) {
  await clearPostgresTestSchema(database.pool);
  const migrationIndex = databaseMigrations.findIndex(
    ({ id }) => id === '202608220031_typed_stats',
  );
  await applyAccountMigrationsBefore(database, migrationIndex);
  await seedLegacyTypedStats(database);
  await database.pool.query(databaseMigrations[migrationIndex].sql);
  await assertTypedStatsMigration(database);
  await removeStatDefinitionKeys(database);
}

async function applyAccountMigrationsBefore(database: DatabaseConnection, migrationIndex: number) {
  for (const migration of databaseMigrations.slice(0, migrationIndex)) {
    await database.pool.query(migration.sql);
  }
}

async function seedLegacyTypedStats(database: DatabaseConnection) {
  await insertStatsOwnerAndStory(database);
  await insertCharacterStat(database);
  await insertLegacyItemStat(database);
  await insertLegacyItemEffect(database);
}

async function insertStatsOwnerAndStory(database: DatabaseConnection) {
  await database.pool.query(
    `INSERT INTO users (id, email, password_hash, created_at)
     VALUES ('stats-owner', 'stats@paralleax.invalid', 'disabled', now())`,
  );
  await database.pool.query(
    `INSERT INTO stories
     (id, revision, title, start_date_time, created_at, updated_at, creator_user_id)
     VALUES ('stats-story', 1, 'Typed stats', '2000-01-03T08:00', now(), now(), 'stats-owner')`,
  );
}

async function insertCharacterStat(database: DatabaseConnection) {
  await database.pool.query(
    `INSERT INTO characters
     (id, story_id, name, description, image_url, is_playable, sort_order)
     VALUES ('mira', 'stats-story', 'Mira', '', '', true, 0)`,
  );
  await database.pool.query(
    `INSERT INTO stat_definitions
     (id, story_id, name, category, image_url, change_per_hour, sort_order)
     VALUES ('durability', 'stats-story', 'Durability', '', '', 0, 0)`,
  );
  await database.pool.query(
    `INSERT INTO character_stats
     (id, story_id, character_id, stat_definition_id, initial_value, sort_order)
     VALUES ('mira-durability', 'stats-story', 'mira', 'durability', 4, 0)`,
  );
}

async function insertLegacyItemStat(database: DatabaseConnection) {
  await database.pool.query(
    `INSERT INTO item_definitions
     (id, story_id, name, description, category, image_url, stats, sort_order)
     VALUES (
       'key', 'stats-story', 'Key', '', '', '',
       '[{"statDefinitionId":"durability","initialValue":10}]'::jsonb,
       0
     )`,
  );
  await database.pool.query(
    `INSERT INTO item_instances
     (id, story_id, item_definition_id, owner_character_id, sort_order)
     VALUES ('key-1', 'stats-story', 'key', 'mira', 0)`,
  );
}

async function insertLegacyItemEffect(database: DatabaseConnection) {
  await database.pool.query(
    `INSERT INTO interactions
     (id, story_id, title, body, position_x, position_y, location_id,
      duration_minutes, item_stat_effects, sort_order)
     VALUES (
       'damage-key', 'stats-story', 'Damage key', '', 0, 0, NULL, 0,
       '[{"itemId":"key-1","statDefinitionId":"durability","operation":"add","value":-2}]'::jsonb,
       0
     )`,
  );
}

async function assertTypedStatsMigration(database: DatabaseConnection) {
  await assertNumericStatsAndAssignments(database);
  await assertTypedStatEffect(database);
  await assertLegacyStatTablesRemoved(database);
}

async function assertNumericStatsAndAssignments(database: DatabaseConnection) {
  await expect(
    database.pool.query(
      `SELECT value_type FROM stat_definitions
       WHERE story_id = 'stats-story' AND id = 'durability'`,
    ),
  ).resolves.toMatchObject({ rows: [{ value_type: 'number' }], rowCount: 1 });
  await expect(
    database.pool.query(
      `SELECT owner_type, character_id, item_definition_id, initial_value
       FROM stat_assignments WHERE story_id = 'stats-story' ORDER BY owner_type`,
    ),
  ).resolves.toMatchObject({
    rows: [
      {
        owner_type: 'character',
        character_id: 'mira',
        item_definition_id: null,
        initial_value: 4,
      },
      {
        owner_type: 'item_definition',
        character_id: null,
        item_definition_id: 'key',
        initial_value: 10,
      },
    ],
    rowCount: 2,
  });
}

async function assertTypedStatEffect(database: DatabaseConnection) {
  await expect(
    database.pool.query(
      `SELECT effect.item_id, effect.operation, effect.value, assignment.item_definition_id
       FROM interaction_stat_effects effect
       JOIN stat_assignments assignment ON assignment.id = effect.stat_id
       WHERE effect.story_id = 'stats-story'`,
    ),
  ).resolves.toMatchObject({
    rows: [
      {
        item_id: 'key-1',
        operation: 'add',
        value: -2,
        item_definition_id: 'key',
      },
    ],
    rowCount: 1,
  });
}

async function assertLegacyStatTablesRemoved(database: DatabaseConnection) {
  await expect(
    database.pool.query(
      `SELECT
         to_regclass('public.attribute_definitions') AS attribute_definitions,
         to_regclass('public.attribute_assignments') AS attribute_assignments,
         to_regclass('public.character_stats') AS character_stats`,
    ),
  ).resolves.toMatchObject({
    rows: [{ attribute_definitions: null, attribute_assignments: null, character_stats: null }],
    rowCount: 1,
  });
}

async function removeStatDefinitionKeys(database: DatabaseConnection) {
  await database.pool.query(`
      ALTER TABLE stat_definitions
      ADD COLUMN key text;
      UPDATE stat_definitions SET key = 'legacy_' || id;
      ALTER TABLE stat_definitions
      ALTER COLUMN key SET NOT NULL,
      ADD CONSTRAINT stat_definitions_story_key_unique UNIQUE (story_id, key),
      ADD CONSTRAINT stat_definitions_key_not_blank CHECK (btrim(key) <> '');
    `);
  const cleanupMigration = databaseMigrations.find(
    ({ id }) => id === '202608240032_remove_stat_definition_keys',
  );
  if (!cleanupMigration) {
    throw new Error('Expected the stat definition key cleanup migration to exist.');
  }
  await database.pool.query(cleanupMigration.sql);
  await expect(
    database.pool.query(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'stat_definitions' AND column_name = 'key'`,
    ),
  ).resolves.toMatchObject({ rows: [], rowCount: 0 });
}

export async function addPrivateDisplayIdentities(database: DatabaseConnection) {
  await clearPostgresTestSchema(database.pool);
  const migrationIndex = databaseMigrations.findIndex(
    ({ id }) => id === '202609120038_user_display_names',
  );
  for (const migration of databaseMigrations.slice(0, migrationIndex)) {
    await database.pool.query(migration.sql);
  }
  await database.pool.query(
    `INSERT INTO users (id, email, password_hash, role, created_at)
       VALUES
         ('legacy-user-1234', 'private-address@example.test', 'disabled', 'user', now()),
         ('migration-user', 'migration@paralleax.invalid', 'disabled', 'user', now())`,
  );
  await database.pool.query(databaseMigrations[migrationIndex].sql);
  await expect(
    database.pool.query(
      `SELECT id, display_name
         FROM users
         WHERE id IN ('migration-user', 'legacy-user-1234')
         ORDER BY id`,
    ),
  ).resolves.toMatchObject({
    rows: [
      { id: 'legacy-user-1234', display_name: 'User LEGACYUS' },
      { id: 'migration-user', display_name: 'User MIGRATIO' },
    ],
    rowCount: 2,
  });
  await expect(
    database.pool.query("UPDATE users SET display_name = ' ' WHERE id = 'legacy-user-1234'"),
  ).rejects.toMatchObject({ code: '23514' });
}

export async function upgradeAccountActions(database: DatabaseConnection) {
  await clearPostgresTestSchema(database.pool);
  const accountSecurityMigrationIndex = databaseMigrations.findIndex(
    ({ id }) => id === '202609300040_account_security_actions',
  );
  for (const migration of databaseMigrations.slice(0, accountSecurityMigrationIndex)) {
    await database.pool.query(migration.sql);
  }
  await database.pool.query(`
      INSERT INTO users (id, email, password_hash, role, created_at)
      VALUES ('legacy-account', 'legacy@example.test', 'disabled', 'user', '2026-01-01T00:00:00.000Z')
    `);
  await database.pool.query(databaseMigrations[accountSecurityMigrationIndex].sql);
  await expect(
    database.pool.query(`SELECT email_verified_at FROM users WHERE id = 'legacy-account'`),
  ).resolves.toMatchObject({
    rows: [{ email_verified_at: new Date('2026-01-01T00:00:00.000Z') }],
    rowCount: 1,
  });
  await database.pool.query(`
      INSERT INTO users (id, email, password_hash, role, created_at)
      VALUES ('new-account', 'new@example.test', 'disabled', 'user', now())
    `);
  await expect(
    database.pool.query(`SELECT email_verified_at FROM users WHERE id = 'new-account'`),
  ).resolves.toMatchObject({ rows: [{ email_verified_at: null }], rowCount: 1 });
  await expect(
    database.pool.query(`
        INSERT INTO account_action_tokens
          (id, user_id, kind, token_hash, created_at, expires_at)
        VALUES ('invalid-action', 'new-account', 'unknown', 'invalid-hash', now(), now() + interval '1 hour')
      `),
  ).rejects.toThrow();
  await database.pool.query(`
      INSERT INTO account_action_tokens
        (id, user_id, kind, token_hash, created_at, expires_at)
      VALUES ('verification-action', 'new-account', 'verify_email', 'verification-hash', now(), now() + interval '1 hour')
    `);
  await expect(
    database.pool.query(`
        INSERT INTO account_action_tokens
          (id, user_id, kind, token_hash, created_at, expires_at)
        VALUES ('other-verification', 'new-account', 'verify_email', 'other-hash', now(), now() + interval '1 hour')
      `),
  ).rejects.toThrow();
}

export async function addCommentDeletionMetadata(database: DatabaseConnection) {
  await resetPostgresTestDatabase(database.pool, new DatabaseMigrator(database));
  await expect(
    database.pool.query(
      `SELECT column_name, is_nullable
         FROM information_schema.columns
         WHERE table_schema = 'public'
           AND table_name = 'story_comment_threads'
           AND column_name IN ('deleted_by', 'deleted_at')
         ORDER BY column_name`,
    ),
  ).resolves.toMatchObject({
    rows: [
      { column_name: 'deleted_at', is_nullable: 'YES' },
      { column_name: 'deleted_by', is_nullable: 'YES' },
    ],
    rowCount: 2,
  });
  await expect(
    database.pool.query(
      `SELECT indexname
         FROM pg_indexes
         WHERE schemaname = 'public'
           AND indexname = 'story_comment_threads_story_deleted_idx'`,
    ),
  ).resolves.toMatchObject({ rowCount: 1 });
}
