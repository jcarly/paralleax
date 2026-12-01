import type { DatabaseConnection } from '../database.connection';
import { databaseMigrations } from '../database.migrations';
import { clearPostgresTestSchema } from '../postgres-test-database';

export async function upgradeCharacterItems(database: DatabaseConnection) {
  await clearPostgresTestSchema(database.pool);
  const migrationIndex = databaseMigrations.findIndex(
    ({ id }) => id === '202608020021_item_instances',
  );
  await applyMigrationsBefore(database, migrationIndex);
  await seedCharacterItemFixture(database);
  await database.pool.query(databaseMigrations[migrationIndex].sql);
  await assertMigratedCharacterItem(database);
}

async function applyMigrationsBefore(database: DatabaseConnection, migrationIndex: number) {
  for (const migration of databaseMigrations.slice(0, migrationIndex)) {
    await database.pool.query(migration.sql);
  }
}

async function seedCharacterItemFixture(database: DatabaseConnection) {
  await database.pool.query(
    `INSERT INTO users (id, email, password_hash, created_at)
     VALUES ('item-owner', 'items@paralleax.invalid', 'disabled', now())`,
  );
  await database.pool.query(
    `INSERT INTO stories
     (id, revision, title, start_date_time, created_at, updated_at, creator_user_id)
     VALUES ('item-story', 1, 'Items', '2000-01-03T08:00', now(), now(), 'item-owner')`,
  );
  await database.pool.query(
    `INSERT INTO characters
     (id, story_id, name, description, image_url, is_playable, sort_order)
     VALUES ('character-1', 'item-story', 'Camille', '', '', true, 0)`,
  );
  await database.pool.query(
    `INSERT INTO locations
     (id, story_id, name, description, image_url, sort_order)
     VALUES ('park', 'item-story', 'Park', '', '', 0)`,
  );
  await database.pool.query(
    `INSERT INTO item_definitions
     (id, story_id, name, description, image_url, stats, sort_order)
     VALUES ('backpack', 'item-story', 'Backpack', '', '', '[]'::jsonb, 0)`,
  );
  await database.pool.query(
    `INSERT INTO character_items
     (id, story_id, character_id, item_definition_id, sort_order)
     VALUES ('backpack-1', 'item-story', 'character-1', 'backpack', 0)`,
  );
  await database.pool.query(
    `INSERT INTO interactions
     (id, story_id, title, body, position_x, position_y, location_id,
      duration_minutes, item_stat_effects, sort_order)
     VALUES ('lose-bag', 'item-story', 'Lose bag', '', 0, 0, NULL, 0, '[]'::jsonb, 0)`,
  );
  await database.pool.query(
    `INSERT INTO interaction_item_effects
     (story_id, interaction_id, item_id, item_definition_id, character_id, operation, sort_order)
     VALUES ('item-story', 'lose-bag', 'backpack-1', NULL, 'character-1', 'lose', 0)`,
  );
}

async function assertMigratedCharacterItem(database: DatabaseConnection) {
  await expect(
    database.pool.query(
      `SELECT id, story_id, item_definition_id, owner_character_id,
              owner_location_id, quantity, sort_order
       FROM item_instances WHERE id = 'backpack-1'`,
    ),
  ).resolves.toMatchObject({
    rows: [
      {
        id: 'backpack-1',
        story_id: 'item-story',
        item_definition_id: 'backpack',
        owner_character_id: 'character-1',
        owner_location_id: null,
        quantity: 1,
        sort_order: 0,
      },
    ],
    rowCount: 1,
  });
  await expect(
    database.pool.query(
      `INSERT INTO item_instances
       (id, story_id, item_definition_id, owner_location_id, sort_order)
       VALUES ('park-bag', 'item-story', 'backpack', 'park', 1)
       RETURNING owner_location_id`,
    ),
  ).resolves.toMatchObject({ rows: [{ owner_location_id: 'park' }], rowCount: 1 });
  await database.pool.query(`DELETE FROM item_instances WHERE id = 'backpack-1'`);
  await expect(
    database.pool.query(
      `SELECT item_id FROM interaction_item_effects WHERE item_id = 'backpack-1'`,
    ),
  ).resolves.toMatchObject({ rows: [], rowCount: 0 });
  await expect(
    database.pool.query(`SELECT to_regclass('public.character_items_legacy') AS legacy_table`),
  ).resolves.toMatchObject({
    rows: [{ legacy_table: 'character_items_legacy' }],
    rowCount: 1,
  });
}

export async function removeLocationItemTrees(database: DatabaseConnection) {
  await clearPostgresTestSchema(database.pool);
  const migrationIndex = databaseMigrations.findIndex(
    ({ id }) => id === '202608090023_remove_location_item_roots',
  );
  await applyMigrationsBefore(database, migrationIndex);
  await seedItemTreeRemovalFixture(database);
  await database.pool.query(databaseMigrations[migrationIndex].sql);
  await assertLocationTreesRemoved(database);
  await assertRemainingItemTreeConstraints(database);
  await insertNestedItemAfterMigration(database);
  await expect(
    database.pool.query(
      `SELECT owner_character_id FROM item_instances
       WHERE story_id = 'tree-story' AND id = 'nested-after-migration'`,
    ),
  ).resolves.toMatchObject({ rows: [{ owner_character_id: null }], rowCount: 1 });
}

async function seedItemTreeRemovalFixture(database: DatabaseConnection) {
  await insertItemTreeOwnerAndStory(database);
  await insertItemTreeContext(database);
  await insertItemTreeDefinitionsAndScene(database);
  await insertItemTreeInstancesAndEffects(database);
  await insertItemTreeReaderProgress(database);
}

async function insertItemTreeOwnerAndStory(database: DatabaseConnection) {
  await database.pool.query(
    `INSERT INTO users (id, email, password_hash, created_at)
     VALUES ('tree-owner', 'trees@paralleax.invalid', 'disabled', now())`,
  );
  await database.pool.query(
    `INSERT INTO stories
     (id, revision, title, start_date_time, created_at, updated_at, creator_user_id)
     VALUES ('tree-story', 1, 'Item trees', '2000-01-03T08:00', now(), now(), 'tree-owner')`,
  );
}

async function insertItemTreeContext(database: DatabaseConnection) {
  await database.pool.query(
    `INSERT INTO characters
     (id, story_id, name, description, image_url, is_playable, sort_order)
     VALUES ('character-1', 'tree-story', 'Camille', '', '', true, 0)`,
  );
  await database.pool.query(
    `INSERT INTO locations
     (id, story_id, name, description, image_url, sort_order)
     VALUES ('park', 'tree-story', 'Park', '', '', 0)`,
  );
}

async function insertItemTreeDefinitionsAndScene(database: DatabaseConnection) {
  await database.pool.query(
    `INSERT INTO item_definitions
     (id, story_id, name, description, image_url, stats, sort_order)
     VALUES ('bag', 'tree-story', 'Bag', '', '', '[]'::jsonb, 0)`,
  );
  await database.pool.query(
    `INSERT INTO interactions
     (id, story_id, title, body, position_x, position_y, location_id,
      duration_minutes, item_stat_effects, sort_order)
     VALUES (
       'inspect-items', 'tree-story', 'Inspect items', '', 0, 0, NULL, 0,
       '[{"itemId":"character-child","statDefinitionId":"condition","operation":"add","value":1},
         {"itemId":"location-child","statDefinitionId":"condition","operation":"add","value":1}]'::jsonb,
       0
     )`,
  );
}

async function insertItemTreeInstancesAndEffects(database: DatabaseConnection) {
  await database.pool.query(
    `INSERT INTO item_instances
     (id, story_id, item_definition_id, owner_character_id, owner_location_id, sort_order)
     VALUES
       ('character-root', 'tree-story', 'bag', 'character-1', NULL, 0),
       ('character-child', 'tree-story', 'bag', NULL, NULL, 1),
       ('location-root', 'tree-story', 'bag', NULL, 'park', 2),
       ('location-child', 'tree-story', 'bag', NULL, NULL, 3),
       ('location-grandchild', 'tree-story', 'bag', NULL, NULL, 4)`,
  );
  await database.pool.query(
    `INSERT INTO item_instance_relationships
     (story_id, parent_item_id, child_item_id, relationship_type, sort_order)
     VALUES
       ('tree-story', 'character-root', 'character-child', 'contained', 0),
       ('tree-story', 'location-root', 'location-child', 'contained', 0),
       ('tree-story', 'location-child', 'location-grandchild', 'contained', 0)`,
  );
  await database.pool.query(
    `INSERT INTO interaction_item_effects
     (story_id, interaction_id, item_id, item_definition_id, character_id, operation, sort_order)
     VALUES
       ('tree-story', 'inspect-items', 'character-child', NULL, 'character-1', 'lose', 0),
       ('tree-story', 'inspect-items', 'location-child', NULL, 'character-1', 'lose', 1)`,
  );
}

async function insertItemTreeReaderProgress(database: DatabaseConnection) {
  await database.pool.query(
    `INSERT INTO story_reader_progress (user_id, story_id, state, updated_at)
     VALUES (
       'tree-owner', 'tree-story',
       '{
         "version":1,
         "journeyInteractionIds":[],
         "currentInteractionId":null,
         "visitedInteractionIds":[],
         "currentDateTime":"2000-01-03T08:00",
         "currentLocationId":null,
         "statValues":{},
         "ownedItemIds":["character-child","location-child"],
         "itemStatValues":{
           "character-child":{"condition":1},
           "location-child":{"condition":2}
         }
       }'::jsonb,
       now()
     )`,
  );
}

async function assertLocationTreesRemoved(database: DatabaseConnection) {
  await expect(
    database.pool.query(`SELECT id FROM item_instances WHERE story_id = 'tree-story' ORDER BY id`),
  ).resolves.toMatchObject({
    rows: [{ id: 'character-child' }, { id: 'character-root' }],
    rowCount: 2,
  });
  await expect(
    database.pool.query(
      `SELECT item_id FROM interaction_item_effects
       WHERE story_id = 'tree-story' ORDER BY item_id`,
    ),
  ).resolves.toMatchObject({ rows: [{ item_id: 'character-child' }], rowCount: 1 });
  await assertRemovedLocationEffects(database);
  await assertRemovedLocationReaderState(database);
  await expectLocationOwnershipColumnRemoved(database);
}

async function assertRemovedLocationEffects(database: DatabaseConnection) {
  await expect(
    database.pool.query(
      `SELECT item_stat_effects FROM interactions
       WHERE story_id = 'tree-story' AND id = 'inspect-items'`,
    ),
  ).resolves.toMatchObject({
    rows: [
      {
        item_stat_effects: [
          {
            itemId: 'character-child',
            statDefinitionId: 'condition',
            operation: 'add',
            value: 1,
          },
        ],
      },
    ],
    rowCount: 1,
  });
}

async function assertRemovedLocationReaderState(database: DatabaseConnection) {
  await expect(
    database.pool.query(
      `SELECT state->'ownedItemIds' AS owned_item_ids,
              state->'itemStatValues' AS item_stat_values
       FROM story_reader_progress
       WHERE story_id = 'tree-story' AND user_id = 'tree-owner'`,
    ),
  ).resolves.toMatchObject({
    rows: [
      {
        owned_item_ids: ['character-child'],
        item_stat_values: { 'character-child': { condition: 1 } },
      },
    ],
    rowCount: 1,
  });
}

async function expectLocationOwnershipColumnRemoved(database: DatabaseConnection) {
  await expect(
    database.pool.query(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'item_instances'
         AND column_name = 'owner_location_id'`,
    ),
  ).resolves.toMatchObject({ rows: [], rowCount: 0 });
}

async function assertRemainingItemTreeConstraints(database: DatabaseConnection) {
  await expect(
    database.pool.query(
      `INSERT INTO item_instance_relationships
       (story_id, parent_item_id, child_item_id, relationship_type, sort_order)
       VALUES ('tree-story', 'character-child', 'character-root', 'contained', 1)`,
    ),
  ).rejects.toThrow(/root owner/i);
  await expect(
    database.pool.query(
      `INSERT INTO item_instances
       (id, story_id, item_definition_id, owner_character_id, sort_order)
       VALUES ('orphan', 'tree-story', 'bag', NULL, 2)`,
    ),
  ).rejects.toThrow(/exactly one character or parent item/i);
}

async function insertNestedItemAfterMigration(database: DatabaseConnection) {
  const client = await database.pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO item_instances
       (id, story_id, item_definition_id, owner_character_id, sort_order)
       VALUES ('nested-after-migration', 'tree-story', 'bag', NULL, 2)`,
    );
    await client.query(
      `INSERT INTO item_instance_relationships
       (story_id, parent_item_id, child_item_id, relationship_type, sort_order)
       VALUES ('tree-story', 'character-root', 'nested-after-migration', 'contained', 1)`,
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function restoreLocationRoots(database: DatabaseConnection) {
  await clearPostgresTestSchema(database.pool);
  await applyMigrationsBefore(database, databaseMigrations.length);
  await seedRestoredLocationRoots(database);
  await insertRestoredLocationItems(database);
  await assertRestoredLocationRoots(database);
  await expect(
    database.pool.query(
      `INSERT INTO item_instances
       (id, story_id, item_definition_id, owner_location_id, sort_order)
       VALUES ('foreign-root', 'restored-story', 'supply', 'missing-location', 2)`,
    ),
  ).rejects.toThrow();
}

async function seedRestoredLocationRoots(database: DatabaseConnection) {
  await database.pool.query(
    `INSERT INTO users (id, email, password_hash, created_at)
     VALUES ('restored-owner', 'restored@paralleax.invalid', 'disabled', now())`,
  );
  await database.pool.query(
    `INSERT INTO stories
     (id, revision, title, start_date_time, created_at, updated_at, creator_user_id)
     VALUES ('restored-story', 1, 'Restored roots', '2000-01-03T08:00', now(), now(), 'restored-owner')`,
  );
  await database.pool.query(
    `INSERT INTO locations (id, story_id, name, description, image_url, sort_order)
     VALUES ('home', 'restored-story', 'Home', '', '', 0)`,
  );
  await database.pool.query(
    `INSERT INTO item_definitions (id, story_id, name, description, image_url, sort_order)
     VALUES ('supply', 'restored-story', 'Supply', '', '', 0)`,
  );
}

async function insertRestoredLocationItems(database: DatabaseConnection) {
  const client = await database.pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO item_instances
       (id, story_id, item_definition_id, owner_location_id, sort_order)
       VALUES ('cabinet', 'restored-story', 'supply', 'home', 0),
              ('nested-supply', 'restored-story', 'supply', NULL, 1)`,
    );
    await client.query(
      `INSERT INTO item_instance_relationships
       (story_id, parent_item_id, child_item_id, relationship_type, sort_order)
       VALUES ('restored-story', 'cabinet', 'nested-supply', 'contained', 0)`,
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function assertRestoredLocationRoots(database: DatabaseConnection) {
  await expect(
    database.pool.query(
      `SELECT id, owner_location_id
       FROM item_instances WHERE story_id = 'restored-story' ORDER BY sort_order`,
    ),
  ).resolves.toMatchObject({
    rows: [
      { id: 'cabinet', owner_location_id: 'home' },
      { id: 'nested-supply', owner_location_id: null },
    ],
    rowCount: 2,
  });
}
