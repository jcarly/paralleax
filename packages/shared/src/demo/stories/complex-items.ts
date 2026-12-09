import type { Story } from '../../model/index.js';
import { buildDemoStory, buildDemoTrigger, demoEntityId } from '../builders.js';

type DemoId = (localId: string) => string;
type DemoItemDefinition = NonNullable<Story['itemDefinitions']>[number];

export function createComplexItemsDemoStory(storyId: string, timestamp: string): Story {
  const id: DemoId = (localId) => demoEntityId(storyId, localId);
  return buildDemoStory(storyId, timestamp, {
    title: 'Demo 5: body, equipment, and item stats',
    statDefinitions: createEquipmentStatDefinitions(id),
    itemDefinitions: createEquipmentDefinitions(id),
    characters: createAriCharacter(id),
    interactions: [
      ...createEquipmentCheckInteractions(storyId, id),
      ...createEquipmentOutcomes(storyId, id),
    ],
  });
}

function createEquipmentStatDefinitions(id: DemoId): NonNullable<Story['statDefinitions']> {
  return [
    { id: id('integrity-definition'), name: 'Integrity', valueType: 'number' },
    { id: id('protection-definition'), name: 'Protection', valueType: 'number' },
    { id: id('charge-definition'), name: 'Charge', valueType: 'number' },
  ];
}

function createEquipmentDefinitions(id: DemoId): NonNullable<Story['itemDefinitions']> {
  return [
    createBodyDefinition(id),
    createTorsoDefinition(id),
    createArmDefinition(id),
    createArmorDefinition(id),
    createGauntletDefinition(id),
    createBatteryDefinition(id),
  ];
}

function createBodyDefinition(id: DemoId): DemoItemDefinition {
  return {
    id: id('body-definition'),
    name: 'Synthetic body',
    description: 'The root of Ari’s body structure.',
    stats: [itemStat(id('body-integrity'), id('integrity-definition'), 100)],
  };
}

function createTorsoDefinition(id: DemoId): DemoItemDefinition {
  return {
    id: id('torso-definition'),
    name: 'Torso assembly',
    description: 'A structural body part attached to the synthetic body.',
    stats: [itemStat(id('torso-integrity'), id('integrity-definition'), 100)],
  };
}

function createArmDefinition(id: DemoId): DemoItemDefinition {
  return {
    id: id('arm-definition'),
    name: 'Right arm assembly',
    description: 'A replaceable articulated arm.',
    stats: [itemStat(id('arm-integrity'), id('integrity-definition'), 90)],
  };
}

function createArmorDefinition(id: DemoId): DemoItemDefinition {
  return {
    id: id('armor-definition'),
    name: 'Chest armor',
    description: 'A plate equipped over the torso assembly.',
    stats: [
      itemStat(id('armor-integrity'), id('integrity-definition'), 90),
      itemStat(id('armor-protection'), id('protection-definition'), 60),
    ],
  };
}

function createGauntletDefinition(id: DemoId): DemoItemDefinition {
  return {
    id: id('gauntlet-definition'),
    name: 'Tool gauntlet',
    description: 'A powered gauntlet equipped on the right arm.',
    stats: [itemStat(id('gauntlet-integrity'), id('integrity-definition'), 80)],
  };
}

function createBatteryDefinition(id: DemoId): DemoItemDefinition {
  return {
    id: id('battery-definition'),
    name: 'Gauntlet battery',
    description: 'A removable power cell installed in the tool gauntlet.',
    stats: [itemStat(id('battery-charge'), id('charge-definition'), 70)],
  };
}

function itemStat(id: string, statDefinitionId: string, initialValue: number) {
  return { id, statDefinitionId, initialValue };
}

function createAriCharacter(id: DemoId): NonNullable<Story['characters']> {
  return [
    {
      id: id('ari'),
      name: 'Ari',
      description: 'A synthetic field engineer whose body and equipment share one item tree.',
      isPlayable: true,
      items: createAriItems(id),
    },
  ];
}

function createAriItems(id: DemoId): NonNullable<Story['characters']>[number]['items'] {
  const body = id('body-instance');
  const torso = id('torso-instance');
  const arm = id('arm-instance');
  const armor = id('armor-instance');
  const gauntlet = id('gauntlet-instance');
  return [
    { id: body, itemDefinitionId: id('body-definition') },
    {
      id: torso,
      itemDefinitionId: id('torso-definition'),
      parentItemId: body,
      relationshipType: 'part_of',
      slotKey: 'torso',
    },
    {
      id: arm,
      itemDefinitionId: id('arm-definition'),
      parentItemId: body,
      relationshipType: 'part_of',
      slotKey: 'right-arm',
    },
    {
      id: armor,
      itemDefinitionId: id('armor-definition'),
      parentItemId: torso,
      relationshipType: 'equipped',
      slotKey: 'chest',
    },
    {
      id: gauntlet,
      itemDefinitionId: id('gauntlet-definition'),
      parentItemId: arm,
      relationshipType: 'equipped',
      slotKey: 'hand',
    },
    {
      id: id('battery-instance'),
      itemDefinitionId: id('battery-definition'),
      parentItemId: gauntlet,
      relationshipType: 'installed',
      slotKey: 'power-cell',
    },
  ];
}

function createEquipmentCheckInteractions(storyId: string, id: DemoId): Story['interactions'] {
  return [
    createDiagnosticsInteraction(storyId, id),
    createCalibrationInteraction(storyId, id),
    createStressTestInteraction(storyId, id),
    createAssessmentInteraction(storyId, id),
  ];
}

function createDiagnosticsInteraction(storyId: string, id: DemoId): Story['interactions'][number] {
  return {
    id: id('diagnostics'),
    title: 'Run equipment diagnostics',
    body: 'Ari checks every body part, equipped plate, and installed power cell.',
    position: { x: 600, y: 20 },
    characterIds: [id('ari')],
    triggers: [buildDemoTrigger(storyId, 'diagnostics', [])],
  };
}

function createCalibrationInteraction(storyId: string, id: DemoId): Story['interactions'][number] {
  const armor = id('armor-instance');
  const battery = id('battery-instance');
  return {
    id: id('calibrate'),
    title: 'Calibrate the armor',
    body: 'The armor returns to full integrity while drawing power from the gauntlet battery.',
    position: { x: 300, y: 280 },
    characterIds: [id('ari')],
    statEffects: [
      { statId: id('armor-integrity'), itemId: armor, operation: 'set', value: 100 },
      { statId: id('battery-charge'), itemId: battery, operation: 'add', value: -15 },
    ],
    triggers: [buildDemoTrigger(storyId, 'calibrate', [id('diagnostics')])],
  };
}

function createStressTestInteraction(storyId: string, id: DemoId): Story['interactions'][number] {
  const armor = id('armor-instance');
  const gauntlet = id('gauntlet-instance');
  return {
    id: id('stress-test'),
    title: 'Stress-test the equipment',
    body: 'A heavy impact tests the chest plate and tool gauntlet under field conditions.',
    position: { x: 900, y: 280 },
    characterIds: [id('ari')],
    statEffects: [
      { statId: id('armor-integrity'), itemId: armor, operation: 'add', value: -50 },
      { statId: id('gauntlet-integrity'), itemId: gauntlet, operation: 'add', value: -20 },
    ],
    triggers: [buildDemoTrigger(storyId, 'stress-test', [id('diagnostics')])],
  };
}

function createAssessmentInteraction(storyId: string, id: DemoId): Story['interactions'][number] {
  return {
    id: id('assessment'),
    title: 'Review the equipment report',
    body: 'The report compares each exact item instance with its safe operating threshold.',
    position: { x: 600, y: 530 },
    characterIds: [id('ari')],
    triggers: [buildDemoTrigger(storyId, 'assessment', [id('calibrate'), id('stress-test')])],
  };
}

function createEquipmentOutcomes(storyId: string, id: DemoId): Story['interactions'] {
  return [createFieldReadyInteraction(storyId, id), createRepairInteraction(storyId, id)];
}

function createFieldReadyInteraction(storyId: string, id: DemoId): Story['interactions'][number] {
  const armor = id('armor-instance');
  const gauntlet = id('gauntlet-instance');
  const battery = id('battery-instance');
  return {
    id: id('field-ready'),
    title: 'Approve the field configuration',
    body: 'The armor, gauntlet, and battery all remain within safe limits.',
    position: { x: 350, y: 790 },
    characterIds: [id('ari')],
    triggers: [
      buildDemoTrigger(
        storyId,
        'field-ready',
        [id('assessment')],
        [
          { statId: id('armor-integrity'), itemId: armor, operator: 'gte', value: 70 },
          { statId: id('gauntlet-integrity'), itemId: gauntlet, operator: 'gte', value: 50 },
          { statId: id('battery-charge'), itemId: battery, operator: 'gte', value: 40 },
        ],
      ),
    ],
  };
}

function createRepairInteraction(storyId: string, id: DemoId): Story['interactions'][number] {
  const armor = id('armor-instance');
  const gauntlet = id('gauntlet-instance');
  const battery = id('battery-instance');
  return {
    id: id('repair-required'),
    title: 'Send the equipment for repair',
    body: 'At least one equipped component falls below its safe threshold.',
    position: { x: 850, y: 790 },
    characterIds: [id('ari')],
    triggers: [
      buildDemoTrigger(
        storyId,
        'repair-armor',
        [id('assessment')],
        [{ statId: id('armor-integrity'), itemId: armor, operator: 'lt', value: 70 }],
      ),
      buildDemoTrigger(
        storyId,
        'repair-gauntlet',
        [id('assessment')],
        [{ statId: id('gauntlet-integrity'), itemId: gauntlet, operator: 'lt', value: 50 }],
      ),
      buildDemoTrigger(
        storyId,
        'repair-battery',
        [id('assessment')],
        [{ statId: id('battery-charge'), itemId: battery, operator: 'lt', value: 40 }],
      ),
    ],
  };
}
