import { homedir } from 'node:os';
import { join } from 'node:path';

function parseNumber(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
}

export const config = {
  appName: 'OpenCode Pixel Cowork',
  port: parseNumber(
    process.env.BACKEND_PORT ?? process.env.PORT ?? process.env.OPEN_CODE_PIXEL_COWORK_PORT,
    3333,
  ),
  host: process.env.BACKEND_HOST ?? process.env.HOST ?? process.env.OPEN_CODE_PIXEL_COWORK_HOST ?? '127.0.0.1',
  opencodeDbPath: process.env.OPENCODE_DB_PATH ?? join(homedir(), '.local', 'share', 'opencode', 'opencode.db'),
  activeThresholdMs: parseNumber(process.env.OPENCODE_ACTIVE_THRESHOLD_MS, 10 * 60 * 1000),
  opencodeWalPollIntervalMs: parseNumber(process.env.OPENCODE_WAL_POLL_INTERVAL_MS, 500),
  idleTimeoutMs: 4_000,
  shutdownTimeoutMs: 180_000,
  feedLimit: 2_000,
} as const;
