import { getFunnyName } from '../constants/names';
import { displayToolName, normalizeToolName, toolIconFor } from '../constants/tools';

const ACTIVITY_PREFIX_PATTERN = /^(user|assistant|tool|command|shell|terminal|bash)\s*[:>-]\s*/i;

function sanitizeText(value: string): string {
  return value.replace(ACTIVITY_PREFIX_PATTERN, '').replace(/\s+/g, ' ').trim();
}

function truncateText(value: string, maxLength: number): string {
  if (value.length <= maxLength) return value;
  return `${value.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
}

function looksLikeTechnicalName(value: string): boolean {
  const v = value.trim().toLowerCase();
  if (!v) return true;
  if (/^agent[-:_ ]?\d+$/.test(v)) return true;
  if (/^codex[:_-][a-z0-9-]+$/.test(v)) return true;
  if (/^[a-f0-9]{8,}$/.test(v)) return true;
  if (/^[a-f0-9-]{16,}$/.test(v)) return true;
  if (/^(assistant|subagent|worker)$/.test(v)) return true;
  return false;
}

function prettifyAgentName(value: string): string {
  return value
    .trim()
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ');
}

function pathCompact(value: string, maxLength = 34): string {
  const normalized = value.trim().replace(/\\/g, '/');
  if (normalized.length <= maxLength) return normalized;
  const parts = normalized.split('/').filter(Boolean);
  if (parts.length === 0) return truncateText(normalized, maxLength);

  const tail2 = `…/${parts.slice(-2).join('/')}`;
  if (tail2.length <= maxLength) return tail2;

  const lastPart = parts.length > 0 ? parts[parts.length - 1] : '';
  const tail1 = `…/${lastPart}`;
  if (tail1.length <= maxLength) return tail1;

  return truncateText(tail1, maxLength);
}

function parseJsonObject(value: string): Record<string, unknown> | null {
  const trimmed = value.trim();
  if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) return null;
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

function extractString(value: unknown): string | null {
  if (typeof value === 'string') {
    const normalized = sanitizeText(value);
    return normalized.length > 0 ? normalized : null;
  }
  if (Array.isArray(value)) {
    const chunks = value
      .map((item) => extractString(item))
      .filter((item): item is string => Boolean(item));
    if (chunks.length > 0) return chunks.join(', ');
    return null;
  }
  if (value && typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return null;
    }
  }
  if (value === undefined || value === null) return null;
  return String(value);
}

function pickFromObject(obj: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    if (!(key in obj)) continue;
    const value = extractString(obj[key]);
    if (value) return value;
  }
  return null;
}

function detailFromPayload(toolName: string, payload: Record<string, unknown>): string | null {
  const canonical = normalizeToolName(toolName);

  if (canonical === 'Bash') {
    const command = pickFromObject(payload, ['cmd', 'command', 'bash', 'shell_command']);
    const workdirRaw = pickFromObject(payload, ['workdir', 'cwd', 'path']);
    const workdir = workdirRaw ? pathCompact(workdirRaw, 30) : null;

    if (command && command.length <= 38 && workdir) {
      return `${command} · ${workdir}`;
    }
    if (workdir) return workdir;
    if (command) return command;
  }

  if (canonical === 'Read' || canonical === 'Write' || canonical === 'Edit' || canonical === 'Patch') {
    const filePath = pickFromObject(payload, ['file_path', 'filepath', 'path', 'file', 'target']);
    if (filePath) return pathCompact(filePath, 34);
  }

  if (canonical === 'WebSearch') {
    const query = pickFromObject(payload, ['q', 'query', 'search_query', 'pattern', 'text']);
    if (query) return truncateText(query, 54);
  }

  if (canonical === 'WebFetch') {
    const url = pickFromObject(payload, ['url', 'ref_id', 'location']);
    if (url) return truncateText(url, 54);
  }

  if (canonical === 'Agent') {
    const target = pickFromObject(payload, ['target', 'targets', 'agent_id', 'session_id']);
    if (target) return truncateText(target, 48);
  }

  if (canonical === 'TaskCreate' || canonical === 'TaskUpdate' || canonical === 'TodoWrite') {
    const task = pickFromObject(payload, ['task', 'title', 'id', 'name']);
    if (task) return truncateText(task, 48);
  }

  const fallback =
    pickFromObject(payload, [
      'title',
      'detail',
      'text',
      'message',
      'content',
      'query',
      'pattern',
      'url',
      'path',
      'cmd',
      'command',
    ]) ??
    extractString(payload);

  if (!fallback) return null;
  return truncateText(fallback, 64);
}

export function formatAgentName(params: {
  agentName?: string | null;
  sessionId?: string | null;
  agentId: string;
  maxLength?: number;
}): string {
  const candidate = prettifyAgentName(params.agentName ?? '');
  const seed = params.sessionId || params.agentId || candidate || 'agent';
  const resolved = candidate.length === 0 || looksLikeTechnicalName(candidate) ? getFunnyName(seed) : candidate;
  return truncateText(resolved, params.maxLength ?? 28);
}

export function formatToolText(params: {
  toolName?: string | null;
  activity?: string | null;
  maxLength?: number;
}): string {
  const hasToolName = Boolean(params.toolName && params.toolName.trim().length > 0);
  const canonicalTool = normalizeToolName(params.toolName ?? '');
  const toolLabel = displayToolName(canonicalTool);
  const icon = toolIconFor(canonicalTool);
  const maxLength = params.maxLength ?? 96;
  const rawActivity = sanitizeText(params.activity ?? '');
  if (!hasToolName) {
    return rawActivity ? truncateText(rawActivity, maxLength) : '';
  }
  const payload = rawActivity.length > 0 ? parseJsonObject(rawActivity) : null;
  const detail = payload ? detailFromPayload(canonicalTool, payload) : rawActivity || null;

  if (!detail) return truncateText(`${icon} ${toolLabel}`, maxLength);
  return truncateText(`${icon} ${toolLabel}: ${detail}`, maxLength);
}

export function formatToolLabel(toolName?: string | null): string {
  const canonicalTool = normalizeToolName(toolName ?? '');
  return displayToolName(canonicalTool);
}
