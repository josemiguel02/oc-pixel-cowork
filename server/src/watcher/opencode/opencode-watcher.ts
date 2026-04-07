import chokidar from 'chokidar';
import Database from 'better-sqlite3';
import { config } from '../../config.js';
import type { AgentStateManager } from '../../state/agent-state-manager.js';
import type { OpenCodeMessageData, OpenCodeSessionRow, SessionInfo } from '../../types.js';
import { getOpenCodeDbPath, parseOpenCodeSession } from './opencode-paths.js';
import { OpenCodeParser } from './opencode-parser.js';

interface MessageRow {
  id: string;
  session_id: string;
  time_updated: number;
  data: string;
}

interface PartRow {
  id: string;
  message_id: string;
  session_id: string;
  time_created: number;
  time_updated: number;
  data: string;
}

interface StepPartRow {
  type: string;
  tool?: string;
  callID?: string;
  status?: string;
  title?: string;
  text?: string;
  detail?: string;
  decision?: string;
  permissionId?: string;
  permissionID?: string;
  anomalyId?: string;
  severity?: 'low' | 'medium' | 'high';
  state?: { status?: string; title?: string; input?: unknown };
  synthetic?: boolean;
  [key: string]: unknown;
}

interface PermissionSignal {
  kind: 'request' | 'resolved';
  permissionId: string;
  title: string;
  detail: string | null;
  decision?: 'allow' | 'deny';
}

interface AnomalySignal {
  id: string;
  title: string;
  detail: string | null;
  severity: 'low' | 'medium' | 'high';
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

function summarizeUnknown(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') return value.trim().slice(0, 180) || null;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  try {
    const json = JSON.stringify(value);
    return json.length > 180 ? `${json.slice(0, 177)}...` : json;
  } catch {
    return null;
  }
}

function normalizeDecision(value: string | null): 'allow' | 'deny' | null {
  if (!value) return null;
  if (/(allow|approved?|granted|accepted|yes)/i.test(value)) return 'allow';
  if (/(deny|denied|rejected|blocked|no)/i.test(value)) return 'deny';
  return null;
}

function inferPermissionSignal(part: StepPartRow, rowId: string): PermissionSignal | null {
  const merged = [
    part.type,
    part.status,
    part.state?.status,
    part.title,
    part.detail,
    part.text,
  ]
    .map((value) => (typeof value === 'string' ? value : ''))
    .join(' ')
    .toLowerCase();

  if (!/\b(permission|approval|authorize|authorized|consent)\b/.test(merged)) {
    return null;
  }

  const permissionId = asString(part.permissionId) ?? asString(part.permissionID) ?? part.callID ?? `perm:${rowId}`;
  const detail = summarizeUnknown(part.detail ?? part.text ?? part.state?.title ?? part.state?.input);
  const decision = normalizeDecision(asString(part.decision) ?? asString(part.status) ?? asString(part.state?.status));

  if (decision) {
    return {
      kind: 'resolved',
      permissionId,
      title: 'Permission resolved',
      detail,
      decision,
    };
  }

  return {
    kind: 'request',
    permissionId,
    title: asString(part.title) ?? 'Permission requested',
    detail,
  };
}

function inferAnomalySignal(part: StepPartRow, rowId: string): AnomalySignal | null {
  const status = (asString(part.status) ?? asString(part.state?.status) ?? '').toLowerCase();
  const merged = [
    part.type,
    part.status,
    part.state?.status,
    part.title,
    part.detail,
    part.text,
  ]
    .map((value) => (typeof value === 'string' ? value : ''))
    .join(' ')
    .toLowerCase();

  const isToolError = part.type === 'tool' && status === 'error';
  const looksLikeAnomaly = /\b(anomaly|panic|exception|fatal|timeout|failed|failure|error)\b/.test(merged);
  if (!isToolError && !looksLikeAnomaly) return null;

  const severity =
    part.severity ??
    (/\b(fatal|panic|critical)\b/.test(merged)
      ? 'high'
      : /\b(timeout|failed|error|exception)\b/.test(merged)
        ? 'medium'
        : 'low');

  return {
    id: asString(part.anomalyId) ?? `anomaly:${rowId}`,
    title:
      asString(part.title) ??
      (part.type === 'tool' ? `Tool error${part.tool ? `: ${part.tool}` : ''}` : 'Anomaly detected'),
    detail: summarizeUnknown(part.detail ?? part.text ?? part.state?.title ?? part.state?.input),
    severity,
  };
}

function createFallbackSession(agentType: SessionInfo['agentType'], projectName: string): SessionInfo {
  return {
    agentType,
    projectPath: projectName,
    projectName,
    isSubagent: false,
    projectDir: projectName,
    parentSessionId: null,
  };
}

export class OpenCodeWatcher {
  private watcher: chokidar.FSWatcher | null = null;
  private db: Database.Database | null = null;
  private readonly parser = new OpenCodeParser();
  private readonly sessions = new Map<string, SessionInfo>();
  private readonly messages = new Map<string, OpenCodeMessageData>();
  private readonly seenCallIds = new Set<string>();
  private readonly seenIds = new Set<string>();
  private readonly processedMessageUpdates = new Map<string, number>();
  private readonly processedPartUpdates = new Map<string, number>();
  private lastMessageTs = 0;
  private lastPartUpdatedTs = 0;

  private stmtAllSessions!: Database.Statement;
  private stmtRecentSessions!: Database.Statement;
  private stmtMessagesBySession!: Database.Statement;
  private stmtPartsBySession!: Database.Statement;
  private stmtNewMessages!: Database.Statement;
  private stmtNewParts!: Database.Statement;

  constructor(private readonly stateManager: AgentStateManager) {}

  async start(): Promise<void> {
    const dbPath = getOpenCodeDbPath();
    if (!dbPath) {
      console.log('[opencode] No database found');
      return;
    }

    try {
      this.db = new Database(dbPath, { readonly: true, fileMustExist: true });
      this.prepareStatements();
    } catch (error) {
      console.error('[opencode] Failed to open database:', error);
      return;
    }

    this.loadAllSessions();
    this.replayRecentSessions(config.activeThresholdMs);

    if (this.lastMessageTs === 0) this.lastMessageTs = Date.now() - 5_000;
    if (this.lastPartUpdatedTs === 0) this.lastPartUpdatedTs = Date.now() - 5_000;

    const walPath = `${dbPath}-wal`;
    this.watcher = chokidar.watch(walPath, {
      persistent: true,
      ignoreInitial: true,
      usePolling: true,
      interval: config.opencodeWalPollIntervalMs,
      disableGlobbing: true,
    });

    this.watcher.on('change', () => this.poll());
    this.watcher.on('add', () => this.poll());

    console.log(`[opencode] Watching ${walPath}`);
    this.poll();
  }

  async stop(): Promise<void> {
    await this.watcher?.close();
    this.watcher = null;
    this.db?.close();
    this.db = null;
    this.sessions.clear();
    this.messages.clear();
    this.seenCallIds.clear();
    this.seenIds.clear();
    this.processedMessageUpdates.clear();
    this.processedPartUpdates.clear();
  }

  private prepareStatements(): void {
    const db = this.db!;
    this.stmtAllSessions = db.prepare('SELECT id, directory, parent_id, title, project_id FROM session');
    this.stmtRecentSessions = db.prepare(
      'SELECT id, directory, parent_id, title, project_id FROM session WHERE time_updated > ?',
    );
    this.stmtMessagesBySession = db.prepare(
      'SELECT id, session_id, time_updated, data FROM message WHERE session_id = ? ORDER BY time_created',
    );
    this.stmtPartsBySession = db.prepare(
      'SELECT id, message_id, session_id, time_created, time_updated, data FROM part WHERE session_id = ? ORDER BY time_created',
    );
    this.stmtNewMessages = db.prepare(
      'SELECT id, session_id, time_updated, data FROM message WHERE time_updated >= ? ORDER BY time_updated, id',
    );
    this.stmtNewParts = db.prepare(
      'SELECT id, message_id, session_id, time_created, time_updated, data FROM part WHERE time_updated >= ? ORDER BY time_updated, id',
    );
  }

  private loadAllSessions(): void {
    const rows = this.stmtAllSessions.all() as OpenCodeSessionRow[];
    for (const row of rows) {
      this.sessions.set(row.id, parseOpenCodeSession(row));
    }
  }

  private replayRecentSessions(activeThresholdMs: number): void {
    const cutoff = Date.now() - activeThresholdMs;
    const rows = this.stmtRecentSessions.all(cutoff) as OpenCodeSessionRow[];
    for (const row of rows) {
      this.sessions.set(row.id, parseOpenCodeSession(row));
      this.replaySession(row.id);
    }
  }

  private replaySession(sessionId: string): void {
    const messages = this.stmtMessagesBySession.all(sessionId) as MessageRow[];
    for (const message of messages) {
      this.processMessageRow(message);
      if (message.time_updated > this.lastMessageTs) {
        this.lastMessageTs = message.time_updated;
      }
    }

    const parts = this.stmtPartsBySession.all(sessionId) as PartRow[];
    for (const part of parts) {
      this.processPartRow(part);
      if (part.time_updated > this.lastPartUpdatedTs) {
        this.lastPartUpdatedTs = part.time_updated;
      }
    }
  }

  private poll(): void {
    if (!this.db) return;

    try {
      const recentSessions = this.stmtRecentSessions.all(Date.now() - config.activeThresholdMs) as OpenCodeSessionRow[];
      for (const row of recentSessions) {
        if (!this.sessions.has(row.id)) {
          this.sessions.set(row.id, parseOpenCodeSession(row));
        }
      }

      const newMessages = this.stmtNewMessages.all(this.lastMessageTs) as MessageRow[];
      for (const row of newMessages) {
        this.processMessageRow(row);
        if (row.time_updated > this.lastMessageTs) {
          this.lastMessageTs = row.time_updated;
        }
      }

      const newParts = this.stmtNewParts.all(this.lastPartUpdatedTs) as PartRow[];
      for (const row of newParts) {
        this.processPartRow(row);
        if (row.time_updated > this.lastPartUpdatedTs) {
          this.lastPartUpdatedTs = row.time_updated;
        }
      }
    } catch (error) {
      console.error('[opencode] Poll error:', error);
    }
  }

  private processMessageRow(row: MessageRow): void {
    let data: unknown;
    try {
      data = JSON.parse(row.data);
    } catch {
      return;
    }

    this.messages.set(row.id, data as OpenCodeMessageData);

    const lastProcessedAt = this.processedMessageUpdates.get(row.id) ?? 0;
    if (row.time_updated <= lastProcessedAt) return;

    const activity = this.parser.parseTokenUsage(data as OpenCodeMessageData);
    if (!activity) return;

    this.processedMessageUpdates.set(row.id, row.time_updated);

    const sessionId = this.prefixed(row.session_id);
    this.stateManager.heartbeat(sessionId);
    const sessionInfo = this.getSessionInfo(row.session_id);
    this.stateManager.processMessage(sessionId, activity, sessionInfo);
  }

  private processPartRow(row: PartRow): void {
    let data: StepPartRow;
    try {
      data = JSON.parse(row.data) as StepPartRow;
    } catch {
      return;
    }

    const lastProcessedAt = this.processedPartUpdates.get(row.id) ?? 0;
    if (row.time_updated <= lastProcessedAt) return;

    if (data.type === 'step-start' || data.type === 'step-finish') {
      this.processedPartUpdates.set(row.id, row.time_updated);

      const sessionId = this.prefixed(row.session_id);
      if (data.type === 'step-start') {
        this.stateManager.markStepStart(sessionId);
      } else {
        this.stateManager.markStepFinish(sessionId);
      }
      return;
    }

    const sessionId = this.prefixed(row.session_id);
    const agentId = sessionId;
    const permissionSignal = inferPermissionSignal(data, row.id);
    const anomalySignal = inferAnomalySignal(data, row.id);
    const messageData = this.messages.get(row.message_id);
    const activity = this.parser.parsePart(data, messageData);
    if (!activity && !permissionSignal && !anomalySignal) return;

    if (data.type === 'tool' && data.callID) {
      if (this.seenCallIds.has(data.callID)) return;
      this.seenCallIds.add(data.callID);
    }

    this.processedPartUpdates.set(row.id, row.time_updated);

    if (permissionSignal?.kind === 'request') {
      this.stateManager.registerPermissionRequest({
        permissionId: permissionSignal.permissionId,
        agentId,
        sessionId,
        title: permissionSignal.title,
        detail: permissionSignal.detail,
      });
    } else if (permissionSignal?.kind === 'resolved' && permissionSignal.decision) {
      this.stateManager.resolvePermission(permissionSignal.permissionId, permissionSignal.decision);
    }

    if (anomalySignal) {
      this.stateManager.registerAnomaly({
        id: anomalySignal.id,
        agentId,
        sessionId,
        title: anomalySignal.title,
        detail: anomalySignal.detail,
        severity: anomalySignal.severity,
      });
    }

    if (activity) {
      this.stateManager.heartbeat(sessionId);
      const sessionInfo = this.getSessionInfo(row.session_id);
      this.stateManager.processMessage(sessionId, activity, sessionInfo);
    }
  }

  private getSessionInfo(sessionId: string): SessionInfo {
    const cached = this.sessions.get(sessionId);
    if (cached) return cached;

    this.loadAllSessions();
    return this.sessions.get(sessionId) ?? createFallbackSession('opencode', 'opencode');
  }

  private prefixed(sessionId: string): string {
    return sessionId.startsWith('oc:') ? sessionId : `oc:${sessionId}`;
  }
}
