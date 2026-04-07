import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { OpenCodeSessionRow, SessionInfo } from '../../types.js';

export function getOpenCodeDbPath(): string | null {
  const home = homedir();
  const candidates: string[] = [
    ...(process.env.OPENCODE_DB_PATH ? [process.env.OPENCODE_DB_PATH] : []),
    join(home, '.local', 'share', 'opencode', 'opencode.db'),
    ...(process.env.LOCALAPPDATA ? [join(process.env.LOCALAPPDATA, 'opencode', 'opencode.db')] : []),
    join(home, '.opencode', 'opencode.db'),
  ];

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }

  return null;
}

export function parseOpenCodeSession(row: OpenCodeSessionRow): SessionInfo {
  const segments = row.directory.replace(/\\/g, '/').split('/').filter(Boolean);
  const projectName = segments[segments.length - 1] || 'opencode';

  return {
    agentType: 'opencode',
    projectPath: row.directory || row.project_id,
    projectName,
    isSubagent: Boolean(row.parent_id),
    projectDir: row.project_id,
    parentSessionId: row.parent_id ? `oc:${row.parent_id}` : null,
  };
}
