export const MIN_WORLD_ZOOM = 0.45;
export const MAX_WORLD_ZOOM = 1.80;
export const WORLD_ZOOM_STEP = 0.05;

export function clampWorldZoom(value: number): number {
  if (!Number.isFinite(value)) return MIN_WORLD_ZOOM;
  return Math.max(MIN_WORLD_ZOOM, Math.min(MAX_WORLD_ZOOM, value));
}
