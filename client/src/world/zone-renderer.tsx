import { useEffect, useMemo } from 'react';
import { Texture } from 'pixi.js';
import type { ZoneId } from '../state/types';
import type { ZoneLayoutMap } from './world-types';
import { ZONE_ORDER } from './zone-definitions';
import { createRoomTexture, createWorldBackgroundTexture } from './room-canvas';

interface ZoneRendererProps {
  worldWidth: number;
  worldHeight: number;
  zoneLayouts: ZoneLayoutMap;
  zoneCounts: Record<ZoneId, number>;
}

const LABEL_FONT_SIZE = 14;
const LABEL_FONT_WEIGHT = '700';
const LABEL_FONT_FAMILY = 'Inter, Space Grotesk, Apple Color Emoji, Segoe UI Emoji, Noto Color Emoji, sans-serif';
const LABEL_MIN_WIDTH = 90;
const LABEL_HORIZONTAL_PADDING = 20;

let labelMeasureCanvas: HTMLCanvasElement | null = null;

function measureLabelWidth(text: string): number {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Math.max(LABEL_MIN_WIDTH, Math.ceil(24 + text.length * 7.8));
  }

  if (!labelMeasureCanvas) {
    labelMeasureCanvas = document.createElement('canvas');
  }

  const context = labelMeasureCanvas.getContext('2d');
  if (!context) {
    return Math.max(LABEL_MIN_WIDTH, Math.ceil(24 + text.length * 7.8));
  }

  context.font = `${LABEL_FONT_WEIGHT} ${LABEL_FONT_SIZE}px ${LABEL_FONT_FAMILY}`;
  const width = context.measureText(text).width;
  return Math.max(LABEL_MIN_WIDTH, Math.ceil(width + LABEL_HORIZONTAL_PADDING));
}

export default function ZoneRenderer({
  worldWidth,
  worldHeight,
  zoneLayouts,
  zoneCounts,
}: ZoneRendererProps) {
  const textureResolution = useMemo(
    () => (typeof window === 'undefined' ? 1 : Math.max(1, Math.round(window.devicePixelRatio || 1))),
    [],
  );

  const backgroundTexture = useMemo(
    () => createWorldBackgroundTexture(worldWidth, worldHeight, textureResolution),
    [worldHeight, worldWidth, textureResolution],
  );

  const roomTextures = useMemo(() => {
    const textures = {} as Partial<Record<ZoneId, Texture>>;
    for (const zone of ZONE_ORDER) {
      const layout = zoneLayouts[zone];
      textures[zone] = createRoomTexture(layout, textureResolution);
    }
    return textures;
  }, [zoneLayouts, textureResolution]);

  const zoneLabelWidths = useMemo(() => {
    const widths = {} as Record<ZoneId, number>;
    for (const zone of ZONE_ORDER) {
      const layout = zoneLayouts[zone];
      const labelText = `${layout.emoji} ${layout.title}`;
      const preferredWidth = measureLabelWidth(labelText);
      const maxRoomWidth = Math.max(LABEL_MIN_WIDTH, Math.floor(layout.w - 20));
      widths[zone] = Math.min(preferredWidth, maxRoomWidth);
    }
    return widths;
  }, [zoneLayouts]);

  useEffect(() => () => {
    if (backgroundTexture !== Texture.EMPTY) {
      backgroundTexture.destroy(true);
    }
  }, [backgroundTexture]);

  useEffect(
    () => () => {
      Object.values(roomTextures).forEach((texture) => {
        if (texture && texture !== Texture.EMPTY) {
          texture.destroy(true);
        }
      });
    },
    [roomTextures],
  );

  return (
    <pixiContainer>
      <pixiSprite
        texture={backgroundTexture}
        x={0}
        y={0}
        width={Math.round(worldWidth)}
        height={Math.round(worldHeight)}
        roundPixels
      />

      {ZONE_ORDER.map((zone) => {
        const layout = zoneLayouts[zone];
        const roomTexture = roomTextures[zone] ?? Texture.EMPTY;
        const labelText = `${layout.emoji} ${layout.title}`;
        const labelWidth = zoneLabelWidths[zone];

        return (
          <pixiContainer key={zone} x={Math.round(layout.x)} y={Math.round(layout.y)} roundPixels>
            <pixiSprite
              texture={roomTexture}
              x={0}
              y={0}
              width={Math.round(layout.w)}
              height={Math.round(layout.h)}
              roundPixels
            />
            <pixiGraphics
              draw={(graphics) => {
                graphics.clear();
                graphics.setFillStyle({ color: 0x060a1f, alpha: 0.96 });
                graphics.roundRect(12, 9, labelWidth, 24, 11);
                graphics.fill();
                graphics.setStrokeStyle({ color: 0x1a2a63, width: 1, alpha: 0.95 });
                graphics.roundRect(12, 9, labelWidth, 24, 11);
                graphics.stroke();
              }}
            />
            <pixiText
              text={labelText}
              x={20}
              y={13}
              style={{
                fill: 0xf8fbff,
                fontSize: LABEL_FONT_SIZE,
                fontWeight: LABEL_FONT_WEIGHT,
                letterSpacing: 0.2,
                fontFamily: LABEL_FONT_FAMILY,
              }}
            />
          </pixiContainer>
        );
      })}
    </pixiContainer>
  );
}
