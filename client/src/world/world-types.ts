import type { ZoneId } from '../state/types';

export type Point = { x: number; y: number };

export interface ZoneLayout {
  id: ZoneId;
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  emoji: string;
  accent: number;
  fill: number;
  maxColumns: number;
  row: number;
  col: number;
}

export type ZoneLayoutMap = Record<ZoneId, ZoneLayout>;

export interface AgentSlot {
  point: Point;
  scale: number;
  zone: ZoneId;
  layout: ZoneLayout;
  index: number;
}
