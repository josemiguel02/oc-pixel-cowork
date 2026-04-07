import type { ZoneLayoutMap } from './world-types';
import type { ZoneDefinition } from './zone-definitions';

const MIN_ZONE_W = 80;
const MIN_ZONE_H = 52;

function splitByRatios(total: number, ratios: number[]): number[] {
  const sum = ratios.reduce((acc, value) => acc + value, 0);
  const raw = ratios.map((value) => (total * value) / sum);
  const base = raw.map((value) => Math.floor(value));
  let remainder = total - base.reduce((acc, value) => acc + value, 0);

  const order = raw
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction);

  let cursor = 0;
  while (remainder > 0 && order.length > 0) {
    const next = order[cursor % order.length];
    base[next.index] += 1;
    remainder -= 1;
    cursor += 1;
  }

  return base;
}

export class LayoutEngine {
  private lastW = 0;
  private lastH = 0;
  private cached: { worldWidth: number; worldHeight: number; zoneLayouts: ZoneLayoutMap } | null = null;

  computeLayout(
    viewportW: number,
    viewportH: number,
    zones: ZoneDefinition[],
  ): { worldWidth: number; worldHeight: number; zoneLayouts: ZoneLayoutMap } {
    const worldWidth = Math.max(320, viewportW);
    const worldHeight = Math.max(180, viewportH);

    if (worldWidth === this.lastW && worldHeight === this.lastH && this.cached) {
      return this.cached;
    }

    this.lastW = worldWidth;
    this.lastH = worldHeight;

    const edgePad = Math.max(6, Math.round(Math.min(worldWidth, worldHeight) * 0.008));
    const gapX = Math.max(6, Math.round(Math.min(worldWidth, worldHeight) * 0.0075));
    const gapY = Math.max(6, Math.round(Math.min(worldWidth, worldHeight) * 0.0075));
    const innerW = Math.max(1, worldWidth - edgePad * 2);
    const innerH = Math.max(1, worldHeight - edgePad * 2);
    const rowHeights = splitByRatios(
      Math.max(1, innerH - gapY * 2),
      [0.42, 0.34, 0.24],
    ).map((value) => Math.max(MIN_ZONE_H, value));

    const topWidths = splitByRatios(Math.max(1, innerW - gapX * 2), [0.41, 0.26, 0.33]).map((value) =>
      Math.max(MIN_ZONE_W, value),
    );
    const middleWidths = splitByRatios(Math.max(1, innerW - gapX * 2), [0.33, 0.39, 0.28]).map((value) =>
      Math.max(MIN_ZONE_W, value),
    );
    const bottomWidths = splitByRatios(Math.max(1, innerW - gapX * 2), [0.24, 0.42, 0.34]).map((value) =>
      Math.max(MIN_ZONE_W, value),
    );

    const rowY = [
      edgePad,
      edgePad + rowHeights[0] + gapY,
      edgePad + rowHeights[0] + gapY + rowHeights[1] + gapY,
    ];

    const topX = [
      edgePad,
      edgePad + topWidths[0] + gapX,
      edgePad + topWidths[0] + gapX + topWidths[1] + gapX,
    ];
    const middleX = [
      edgePad,
      edgePad + middleWidths[0] + gapX,
      edgePad + middleWidths[0] + gapX + middleWidths[1] + gapX,
    ];
    const bottomX = [
      edgePad,
      edgePad + bottomWidths[0] + gapX,
      edgePad + bottomWidths[0] + gapX + bottomWidths[1] + gapX,
    ];

    const zoneLayouts = {} as ZoneLayoutMap;
    const zoneById = new Map(zones.map((zone) => [zone.id, zone] as const));

    const assign = (
      zoneId: ZoneDefinition['id'],
      x: number,
      y: number,
      w: number,
      h: number,
    ) => {
      const zone = zoneById.get(zoneId);
      if (!zone) return;

      zoneLayouts[zone.id] = {
        id: zone.id,
        x: Math.round(x),
        y: Math.round(y),
        w: Math.round(w),
        h: Math.round(h),
        title: zone.title,
        emoji: zone.emoji,
        accent: zone.accent,
        fill: zone.fill,
        maxColumns: zone.maxColumns,
        row: zone.row,
        col: zone.col,
      };
    };

    assign('search', topX[0], rowY[0], topWidths[0], rowHeights[0]);
    assign('terminal', topX[1], rowY[0], topWidths[1], rowHeights[0]);
    assign('web', topX[2], rowY[0], topWidths[2], rowHeights[0]);
    assign('files', middleX[0], rowY[1], middleWidths[0], rowHeights[1]);
    assign('thinking', middleX[1], rowY[1], middleWidths[1], rowHeights[1]);
    assign('messaging', middleX[2], rowY[1], middleWidths[2], rowHeights[1]);
    assign('spawn', bottomX[0], rowY[2], bottomWidths[0], rowHeights[2]);
    assign('idle', bottomX[1], rowY[2], bottomWidths[1], rowHeights[2]);
    assign('tasks', bottomX[2], rowY[2], bottomWidths[2], rowHeights[2]);

    this.cached = {
      worldWidth,
      worldHeight,
      zoneLayouts,
    };

    return this.cached;
  }

  invalidate(): void {
    this.lastW = 0;
    this.lastH = 0;
    this.cached = null;
  }
}
