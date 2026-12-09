export type InspectorKind = 'interaction' | 'trigger' | 'character' | 'location' | 'stat' | 'item';

export interface PrototypeItem {
  name: string;
  qty: number;
  children?: PrototypeItem[];
}

export interface PrototypeEntity {
  name: string;
  subtitle?: string;
  initials?: string;
  description?: string;
  defaultValue?: number;
  maximum?: number;
}

export interface PrototypeSidebarEntity {
  id: string;
  name: string;
  description: string;
  icon: string;
  iconClass: string;
}

export const characterEntries: PrototypeSidebarEntity[] = [
  {
    id: 'character-mara',
    name: 'Mara Venn',
    description: 'Playable character',
    icon: 'MV',
    iconClass: 'pp-mara',
  },
  { id: 'character-ivo', name: 'Ivo Hale', description: 'Ally', icon: 'IH', iconClass: 'pp-ivo' },
  {
    id: 'character-keeper',
    name: 'The Keeper',
    description: 'Unknown',
    icon: 'K',
    iconClass: 'pp-keeper',
  },
];

export const locationEntries: PrototypeSidebarEntity[] = [
  {
    id: 'location-glasshouse',
    name: 'The Glasshouse',
    description: '3 interactions',
    icon: '⌖',
    iconClass: 'pp-glass',
  },
  {
    id: 'location-quarter',
    name: 'Old quarter',
    description: '2 interactions',
    icon: '⌖',
    iconClass: 'pp-quarter',
  },
  {
    id: 'location-archive',
    name: 'Lower archive',
    description: '1 interaction',
    icon: '⌖',
    iconClass: 'pp-archive',
  },
  {
    id: 'location-market',
    name: 'Market square',
    description: '2 interactions',
    icon: '⌖',
    iconClass: 'pp-market',
  },
];

export const statEntries: PrototypeSidebarEntity[] = [
  { id: 'stat-trust', name: 'Trust', description: '0–10', icon: '↗', iconClass: '' },
  { id: 'stat-health', name: 'Health', description: '0–10', icon: '♥', iconClass: 'health' },
  { id: 'stat-insight', name: 'Insight', description: '0–20', icon: '✦', iconClass: 'insight' },
  { id: 'stat-charge', name: 'Charge', description: 'Item stat', icon: 'ϟ', iconClass: 'charge' },
];

export const itemEntries: PrototypeSidebarEntity[] = [
  {
    id: 'item-satchel',
    name: 'Leather satchel',
    description: 'Container',
    icon: '▣',
    iconClass: 'pp-satchel',
  },
  {
    id: 'item-key',
    name: 'Old brass key',
    description: 'Quest item',
    icon: '⌕',
    iconClass: 'pp-key',
  },
  {
    id: 'item-vial',
    name: 'Healing vial',
    description: 'Consumable',
    icon: '◒',
    iconClass: 'pp-vial',
  },
  {
    id: 'item-map',
    name: 'Weathered map',
    description: 'Document',
    icon: '⌁',
    iconClass: 'pp-map',
  },
];

export const icons: Record<InspectorKind, string> = {
  interaction: '◆',
  trigger: '◇',
  character: '◉',
  location: '⌖',
  stat: '↗',
  item: '▣',
};

export const ownedItems: PrototypeItem[] = [
  {
    name: 'Leather satchel',
    qty: 1,
    children: [
      { name: 'Old brass key', qty: 1 },
      { name: 'Healing vial', qty: 2, children: [{ name: 'Cork stopper', qty: 2 }] },
    ],
  },
  { name: 'Weathered map', qty: 1 },
];

export const prototypeEntities: Record<string, PrototypeEntity> = {
  'character-mara': {
    name: 'Mara Venn',
    subtitle: 'Playable character',
    initials: 'MV',
    description: 'An archivist following a trail of erased memories.',
  },
  'character-ivo': {
    name: 'Ivo Hale',
    subtitle: 'Ally',
    initials: 'IH',
    description: 'A cautious guide who knows more about the old quarter than he admits.',
  },
  'character-keeper': {
    name: 'The Keeper',
    subtitle: 'Unknown',
    initials: 'K',
    description: 'A presence heard in the archive, but never clearly seen.',
  },
  'location-glasshouse': {
    name: 'The Glasshouse',
    description: 'An abandoned winter garden overlooking the old quarter.',
  },
  'location-quarter': {
    name: 'Old quarter',
    description: 'A maze of rain-dark streets, shuttered shops and forgotten passages.',
  },
  'location-archive': {
    name: 'Lower archive',
    description: 'A sealed collection beneath the city, untouched for decades.',
  },
  'location-market': {
    name: 'Market square',
    description: 'The busiest crossing in the district during daylight hours.',
  },
  'stat-trust': { name: 'Trust', defaultValue: 3, maximum: 10 },
  'stat-health': { name: 'Health', defaultValue: 8, maximum: 10 },
  'stat-insight': { name: 'Insight', defaultValue: 4, maximum: 20 },
  'stat-charge': { name: 'Charge', defaultValue: 1, maximum: 5 },
  'item-satchel': {
    name: 'Leather satchel',
    description: 'A durable bag with several hidden pockets.',
  },
  'item-key': {
    name: 'Old brass key',
    description: 'A tarnished key marked with the archive seal.',
  },
  'item-vial': {
    name: 'Healing vial',
    description: 'A small glass vial containing a restorative mixture.',
  },
  'item-map': {
    name: 'Weathered map',
    description: 'A hand-drawn plan of passages below the old quarter.',
  },
};
