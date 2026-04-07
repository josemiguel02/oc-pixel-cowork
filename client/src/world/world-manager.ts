import type { AgentState, ZoneId } from '../state/types';
import { LayoutEngine } from './layout-engine';
import type { AgentSlot, ZoneLayoutMap } from './world-types';
import { TOOL_ZONE_HINTS, ZONE_BY_ID, ZONE_DEFINITIONS, ZONE_ORDER } from './zone-definitions';

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function createZoneCountsRecord(): Record<ZoneId, number> {
  return {
    search: 0,
    terminal: 0,
    web: 0,
    files: 0,
    thinking: 0,
    messaging: 0,
    spawn: 0,
    idle: 0,
    tasks: 0,
  };
}

export function inferZone(agent: AgentState): ZoneId {
  if (agent.currentZone && agent.currentZone in ZONE_BY_ID) return agent.currentZone;

  const signal = `${agent.currentTool ?? ''} ${agent.currentActivity ?? ''}`;
  for (const hint of TOOL_ZONE_HINTS) {
    if (hint.match.test(signal)) return hint.zone;
  }

  return agent.isIdle ? 'idle' : 'spawn';
}

function createAgentSlots(
  agents: AgentState[],
  zoneLayouts: ZoneLayoutMap,
): Map<string, AgentSlot> {
  const grouped = new Map<ZoneId, AgentState[]>();
  for (const zone of ZONE_ORDER) {
    grouped.set(zone, []);
  }

  for (const agent of agents) {
    const zone = inferZone(agent);
    grouped.get(zone)?.push(agent);
  }

  const slotMap = new Map<string, AgentSlot>();

  for (const zone of ZONE_ORDER) {
    const layout = zoneLayouts[zone];
    const list = (grouped.get(zone) ?? []).slice().sort((a, b) => {
      if (a.spawnedAt !== b.spawnedAt) return a.spawnedAt - b.spawnedAt;
      return a.id.localeCompare(b.id);
    });

    const count = list.length;
    if (count === 0) continue;

    const paddingX = Math.max(16, Math.round(layout.w * 0.12));
    const paddingY = Math.max(14, Math.round(layout.h * 0.18));
    const paddedWidth = Math.max(20, layout.w - paddingX * 2);
    const paddedHeight = Math.max(20, layout.h - paddingY * 2);
    const aspect = paddedWidth / Math.max(1, paddedHeight);
    const columns = clamp(Math.ceil(Math.sqrt(count * aspect)), 1, layout.maxColumns);
    const rows = Math.ceil(count / columns);
    const cellW = paddedWidth / columns;
    const cellH = paddedHeight / rows;

    list.forEach((agent, index) => {
      const col = index % columns;
      const row = Math.floor(index / columns);
      const jitterX = Math.round(((agent.colorIndex ?? 0) % 3 - 1) * Math.min(8, cellW * 0.08));
      const jitterY = Math.round(((agent.colorIndex ?? 0) % 5 - 2) * Math.min(6, cellH * 0.08));
      const x = Math.round(layout.x + paddingX + cellW * (col + 0.5) + jitterX);
      const y = Math.round(layout.y + paddingY + cellH * (row + 0.5) + jitterY);
      const scale = clamp(Math.min(cellW / 110, cellH / 96), 0.78, 1.1);

      slotMap.set(agent.id, {
        point: { x, y },
        scale,
        zone,
        layout,
        index,
      });
    });
  }

  return slotMap;
}

export interface WorldSnapshot {
  worldWidth: number;
  worldHeight: number;
  zoneLayouts: ZoneLayoutMap;
  zoneCounts: Record<ZoneId, number>;
  slotMap: Map<string, AgentSlot>;
}

export class WorldManager {
  private layoutEngine = new LayoutEngine();

  computeSnapshot(
    viewportW: number,
    viewportH: number,
    agents: AgentState[],
  ): WorldSnapshot {
    const { worldWidth, worldHeight, zoneLayouts } = this.layoutEngine.computeLayout(
      viewportW,
      viewportH,
      ZONE_DEFINITIONS,
    );
    const zoneCounts = createZoneCountsRecord();
    for (const agent of agents) {
      zoneCounts[inferZone(agent)] += 1;
    }

    return {
      worldWidth,
      worldHeight,
      zoneLayouts,
      zoneCounts,
      slotMap: createAgentSlots(agents, zoneLayouts),
    };
  }

  invalidateLayout(): void {
    this.layoutEngine.invalidate();
  }
}
