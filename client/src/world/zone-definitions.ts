import type { ZoneId } from '../state/types';

export interface ZoneDefinition {
  id: ZoneId;
  title: string;
  emoji: string;
  accent: number;
  fill: number;
  maxColumns: number;
  row: number;
  col: number;
}

export const ZONE_ORDER: ZoneId[] = [
  'search',
  'terminal',
  'web',
  'files',
  'thinking',
  'messaging',
  'spawn',
  'idle',
  'tasks',
];

export const ZONE_DEFINITIONS: ZoneDefinition[] = [
  { id: 'search', title: 'Search', emoji: '📚', accent: 0x1c4cff, fill: 0x070c23, maxColumns: 3, row: 0, col: 0 },
  { id: 'terminal', title: 'Terminal', emoji: '💻', accent: 0x22f38f, fill: 0x070c23, maxColumns: 3, row: 0, col: 1 },
  { id: 'web', title: 'Web', emoji: '🌐', accent: 0x2e3fff, fill: 0x070c23, maxColumns: 3, row: 0, col: 2 },
  { id: 'files', title: 'Files', emoji: '📁', accent: 0x2e3fff, fill: 0x070c23, maxColumns: 4, row: 1, col: 0 },
  { id: 'thinking', title: 'Thinking', emoji: '💭', accent: 0xa34dff, fill: 0x070c23, maxColumns: 4, row: 1, col: 1 },
  { id: 'messaging', title: 'Messaging', emoji: '💬', accent: 0x863eff, fill: 0x070c23, maxColumns: 4, row: 1, col: 2 },
  { id: 'spawn', title: 'Spawn', emoji: '🌀', accent: 0x4430ff, fill: 0x070c23, maxColumns: 2, row: 2, col: 0 },
  { id: 'idle', title: 'Idle', emoji: '☕', accent: 0x8f95b2, fill: 0x070c23, maxColumns: 4, row: 2, col: 1 },
  { id: 'tasks', title: 'Tasks', emoji: '📋', accent: 0x2e3fff, fill: 0x070c23, maxColumns: 3, row: 2, col: 2 },
];

const byId = {} as Record<ZoneId, ZoneDefinition>;
for (const zone of ZONE_DEFINITIONS) {
  byId[zone.id] = zone;
}

export const ZONE_BY_ID = byId;

export const ZONE_FILTER_OPTIONS = ZONE_ORDER.map((zoneId) => ({
  value: zoneId,
  label: ZONE_BY_ID[zoneId].title,
  emoji: ZONE_BY_ID[zoneId].emoji,
}));

export const TOOL_ZONE_HINTS: Array<{ match: RegExp; zone: ZoneId }> = [
  { match: /(search|query|scrape|crawl|lookup)/i, zone: 'search' },
  { match: /(web|browser|http|api)/i, zone: 'web' },
  { match: /(bash|shell|terminal|command|exec)/i, zone: 'terminal' },
  { match: /(edit|write|read|glob|file|fs)/i, zone: 'files' },
  { match: /(plan|think|reason)/i, zone: 'thinking' },
  { match: /(message|chat|comment|review)/i, zone: 'messaging' },
  { match: /(task|todo)/i, zone: 'tasks' },
];
