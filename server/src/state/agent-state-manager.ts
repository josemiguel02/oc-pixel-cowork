import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import { config } from '../config.js';
import type {
  ActivityEntry,
  ActivityFeedKind,
  AgentIdleMessage,
  AgentShutdownMessage,
  AgentSpawnMessage,
  AgentState,
  AgentUpdateMessage,
  AnomalyAlertMessage,
  FullStateMessage,
  LeaderboardEntry,
  ParsedActivity,
  PermissionRequestMessage,
  PermissionResolvedMessage,
  SessionInfo,
  SessionSummary,
  TaskCompletedNotification,
  TaskGraphChangedPayload,
  TaskItem,
  TaskSnapshot,
  ZoneId,
} from '../types.js';

interface PermissionRecord {
  permissionId: string;
  agentId: string;
  sessionId: string;
  title: string;
  detail: string | null;
  timestamp: number;
}

interface AnomalyRecord {
  id: string;
  agentId: string;
  sessionId: string;
  title: string;
  detail: string | null;
  severity: 'low' | 'medium' | 'high';
  timestamp: number;
}

function cloneAgent(agent: AgentState): AgentState {
  return {
    ...agent,
    recentFiles: [...agent.recentFiles],
    recentDiffs: agent.recentDiffs.map((diff) => ({ ...diff })),
  };
}

function cloneActivity(entry: ActivityEntry): ActivityEntry {
  return { ...entry };
}

function cloneTask(task: TaskItem): TaskItem {
  return { ...task };
}

function colorIndexFromSeed(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = ((hash << 5) - hash + seed.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % 256;
}

function summarizeValue(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string') return value.length > 160 ? `${value.slice(0, 157)}...` : value;
  if (typeof value !== 'object') return String(value);

  const obj = value as Record<string, unknown>;
  const best =
    obj.command ??
    obj.file_path ??
    obj.path ??
    obj.pattern ??
    obj.query ??
    obj.url ??
    obj.content ??
    obj.text ??
    obj.task ??
    obj.title;

  if (typeof best === 'string') return best.length > 160 ? `${best.slice(0, 157)}...` : best;

  try {
    const json = JSON.stringify(value);
    return json.length > 160 ? `${json.slice(0, 157)}...` : json;
  } catch {
    return '';
  }
}

function zoneForTool(toolName: string): ZoneId {
  const tool = toolName.toLowerCase();
  if (tool.includes('thinking') || tool.includes('reason')) return 'thinking';
  if (tool.includes('web') || tool.includes('search') || tool.includes('browser')) return 'web';
  if (tool.includes('read') || tool.includes('write') || tool.includes('edit') || tool.includes('file')) return 'files';
  if (tool.includes('bash') || tool.includes('shell') || tool.includes('terminal') || tool.includes('command')) return 'terminal';
  if (tool.includes('task') || tool.includes('todo') || tool.includes('plan')) return 'tasks';
  if (tool.includes('message') || tool.includes('chat')) return 'messaging';
  return 'thinking';
}

function isTaskTool(toolName: string): boolean {
  const tool = toolName.toLowerCase();
  return tool.includes('task') || tool.includes('todo') || tool.includes('plan');
}

function makeSessionSummary(agent: AgentState): SessionSummary {
  return {
    sessionId: agent.sessionId,
    agentId: agent.id,
    agentType: agent.agentType,
    projectPath: agent.projectPath,
    projectName: agent.projectName,
    isSubagent: agent.role === 'subagent',
    parentSessionId: agent.parentId,
    agentName: agent.agentName,
    currentZone: agent.currentZone,
    currentTool: agent.currentTool,
    currentActivity: agent.currentActivity,
    lastActivityAt: agent.lastActivityAt,
    spawnedAt: agent.spawnedAt,
    isIdle: agent.isIdle,
    phase: agent.phase,
    toolUseCount: agent.toolUseCount,
    totalInputTokens: agent.totalInputTokens,
    totalOutputTokens: agent.totalOutputTokens,
  };
}

export class AgentStateManager extends EventEmitter {
  private readonly agents = new Map<string, AgentState>();
  private readonly sessions = new Map<string, SessionSummary>();
  private readonly history = new Map<string, ActivityEntry[]>();
  private readonly feedEntries: ActivityEntry[] = [];
  private readonly tasks = new Map<string, TaskItem>();
  private readonly idleTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly shutdownTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly sessionToAgent = new Map<string, string>();
  private readonly runningTaskByAgent = new Map<string, string>();
  private readonly permissionRequests = new Map<string, PermissionRecord>();
  private readonly anomalies = new Map<string, AnomalyRecord>();

  getAll(): AgentState[] {
    return Array.from(this.agents.values()).map(cloneAgent);
  }

  getSessions(): SessionSummary[] {
    return Array.from(this.sessions.values()).sort((a, b) => b.lastActivityAt - a.lastActivityAt);
  }

  getHistory(agentId: string): ActivityEntry[] {
    return (this.history.get(agentId) ?? []).map(cloneActivity);
  }

  getFeedEntries(): ActivityEntry[] {
    return this.feedEntries.map(cloneActivity);
  }

  getLeaderboardSnapshot(): LeaderboardEntry[] {
    return this.getAll()
      .map((agent) => ({
        agentId: agent.id,
        sessionId: agent.sessionId,
        agentName: agent.agentName,
        projectName: agent.projectName,
        toolUseCount: agent.toolUseCount,
        totalInputTokens: agent.totalInputTokens,
        totalOutputTokens: agent.totalOutputTokens,
        lastActivityAt: agent.lastActivityAt,
      }))
      .sort((a, b) => {
        if (b.toolUseCount !== a.toolUseCount) return b.toolUseCount - a.toolUseCount;
        const bt = b.totalInputTokens + b.totalOutputTokens;
        const at = a.totalInputTokens + a.totalOutputTokens;
        if (bt !== at) return bt - at;
        return b.lastActivityAt - a.lastActivityAt;
      });
  }

  getTaskSnapshot(): TaskSnapshot {
    const tasks = Array.from(this.tasks.values()).map(cloneTask).sort((a, b) => b.updatedAt - a.updatedAt);
    const updatedAt = tasks.length > 0 ? Math.max(...tasks.map((task) => task.updatedAt)) : Date.now();
    return { updatedAt, tasks };
  }

  getFullState(): Omit<FullStateMessage, 'type'> {
    return {
      agents: this.getAll(),
      sessions: this.getSessions(),
      feedEntries: this.getFeedEntries(),
      leaderboard: this.getLeaderboardSnapshot(),
      taskSnapshot: this.getTaskSnapshot(),
      timestamp: Date.now(),
    };
  }

  dispose(): void {
    for (const timer of this.idleTimers.values()) clearTimeout(timer);
    for (const timer of this.shutdownTimers.values()) clearTimeout(timer);
    this.idleTimers.clear();
    this.shutdownTimers.clear();
    this.agents.clear();
    this.sessions.clear();
    this.history.clear();
    this.feedEntries.length = 0;
    this.tasks.clear();
    this.sessionToAgent.clear();
    this.runningTaskByAgent.clear();
    this.permissionRequests.clear();
    this.anomalies.clear();
    this.removeAllListeners();
  }

  heartbeat(sessionId: string): void {
    const agent = this.getAgentBySession(sessionId);
    if (!agent) return;
    agent.lastActivityAt = Date.now();
    this.persistAgent(agent);
  }

  markStepStart(sessionId: string): void {
    const agent = this.getAgentBySession(sessionId);
    if (!agent) return;
    this.cancelTimers(agent.id);
    agent.phase = 'running';
    agent.isIdle = false;
    agent.isDone = false;
    agent.lastActivityAt = Date.now();
    this.persistAgent(agent);
    this.emit('agent:update', {
      type: 'agent:update',
      agent: cloneAgent(agent),
      timestamp: Date.now(),
    } satisfies AgentUpdateMessage);
  }

  markStepFinish(sessionId: string): void {
    const agent = this.getAgentBySession(sessionId);
    if (!agent) return;

    this.cancelTimers(agent.id);

    const idleTimer = setTimeout(() => {
      this.idleTimers.delete(agent.id);
      this.markIdle(agent.id);
    }, config.idleTimeoutMs);

    const shutdownTimer = setTimeout(() => {
      this.shutdownTimers.delete(agent.id);
      this.markShutdown(agent.id);
    }, config.shutdownTimeoutMs);

    this.idleTimers.set(agent.id, idleTimer);
    this.shutdownTimers.set(agent.id, shutdownTimer);
  }

  processMessage(sessionId: string, activity: ParsedActivity, sessionInfo: SessionInfo): void {
    const agent = this.ensureAgent(sessionId, sessionInfo);
    const now = Date.now();

    this.cancelTimers(agent.id);
    agent.lastActivityAt = now;
    agent.isIdle = false;
    agent.isDone = false;
    agent.phase = 'running';
    if (activity.agentName) agent.agentName = activity.agentName;
    if (activity.model) agent.model = activity.model;

    if (activity.type === 'tool_use') {
      const detail = summarizeValue(activity.toolInput) || null;
      const isTask = isTaskTool(activity.toolName);

      agent.currentTool = activity.toolName;
      agent.currentZone = zoneForTool(activity.toolName);
      agent.currentActivity = detail ?? activity.toolName;
      agent.taskDescription = isTask ? agent.currentActivity : agent.taskDescription;
      agent.speechText = null;
      agent.messageTarget = null;
      agent.toolUseCount += 1;

      this.appendFeed({
        id: randomUUID(),
        kind: isTask ? 'task' : 'tool',
        sessionId,
        agentId: agent.id,
        title: isTask ? 'Task activity' : `Tool: ${activity.toolName}`,
        detail,
        toolName: activity.toolName,
        timestamp: now,
      });

      this.addHistory(agent.id, {
        id: randomUUID(),
        kind: 'tool',
        sessionId,
        agentId: agent.id,
        title: activity.toolName,
        detail,
        toolName: activity.toolName,
        timestamp: now,
      });

      if (isTask) {
        const taskId = this.upsertTask(agent, activity.toolName, activity.toolInput, now);
        this.runningTaskByAgent.set(agent.id, taskId);
      }

      this.persistAgent(agent);
      this.emit('agent:update', {
        type: 'agent:update',
        agent: cloneAgent(agent),
        timestamp: now,
      } satisfies AgentUpdateMessage);
      return;
    }

    if (activity.type === 'text') {
      agent.currentActivity = activity.text;
      agent.currentZone = 'messaging';
      agent.speechText = activity.text;

      this.addHistory(agent.id, {
        id: randomUUID(),
        kind: 'text',
        sessionId,
        agentId: agent.id,
        title: activity.text,
        detail: null,
        timestamp: now,
      });

      this.persistAgent(agent);
      this.emit('agent:update', {
        type: 'agent:update',
        agent: cloneAgent(agent),
        timestamp: now,
      } satisfies AgentUpdateMessage);
      return;
    }

    if (activity.type === 'token_usage') {
      agent.totalInputTokens += activity.inputTokens ?? 0;
      agent.totalOutputTokens += activity.outputTokens ?? 0;
      agent.cacheReadTokens += activity.cacheReadTokens ?? 0;
      agent.cacheCreationTokens += activity.cacheCreationTokens ?? 0;
      agent.contextTokens = agent.totalInputTokens + agent.cacheReadTokens;
      agent.contextCacheTokens = agent.cacheReadTokens;

      this.addHistory(agent.id, {
        id: randomUUID(),
        kind: 'tokens',
        sessionId,
        agentId: agent.id,
        title: 'Token usage',
        detail: `in=${activity.inputTokens ?? 0}, out=${activity.outputTokens ?? 0}`,
        timestamp: now,
      });

      this.persistAgent(agent);
      this.emit('agent:update', {
        type: 'agent:update',
        agent: cloneAgent(agent),
        timestamp: now,
      } satisfies AgentUpdateMessage);
    }
  }

  registerPermissionRequest(permission: {
    permissionId: string;
    agentId: string;
    sessionId: string;
    title: string;
    detail: string | null;
  }): void {
    const payload: PermissionRecord = { ...permission, timestamp: Date.now() };
    this.permissionRequests.set(permission.permissionId, payload);

    this.appendFeed({
      id: randomUUID(),
      kind: 'permission',
      sessionId: permission.sessionId,
      agentId: permission.agentId,
      title: permission.title,
      detail: permission.detail,
      timestamp: payload.timestamp,
    });

    this.emit('permission:request', {
      type: 'permission:request',
      permission: payload,
      timestamp: payload.timestamp,
    } satisfies PermissionRequestMessage);
  }

  resolvePermission(permissionId: string, decision: 'allow' | 'deny'): void {
    const record = this.permissionRequests.get(permissionId);
    if (!record) return;

    this.permissionRequests.delete(permissionId);

    this.appendFeed({
      id: randomUUID(),
      kind: 'permission',
      sessionId: record.sessionId,
      agentId: record.agentId,
      title: 'Permission resolved',
      detail: record.detail ? `${record.detail} (${decision})` : decision,
      timestamp: Date.now(),
    });

    this.emit('permission:resolved', {
      type: 'permission:resolved',
      permissionId,
      decision,
      timestamp: Date.now(),
    } satisfies PermissionResolvedMessage);
  }

  registerAnomaly(anomaly: {
    id: string;
    agentId: string;
    sessionId: string;
    title: string;
    detail: string | null;
    severity: 'low' | 'medium' | 'high';
  }): void {
    const payload: AnomalyRecord = { ...anomaly, timestamp: Date.now() };
    this.anomalies.set(anomaly.id, payload);

    this.appendFeed({
      id: randomUUID(),
      kind: 'anomaly',
      sessionId: anomaly.sessionId,
      agentId: anomaly.agentId,
      title: anomaly.title,
      detail: anomaly.detail,
      timestamp: payload.timestamp,
    });

    this.emit('anomaly:alert', {
      type: 'anomaly:alert',
      anomaly: payload,
      timestamp: payload.timestamp,
    } satisfies AnomalyAlertMessage);
  }

  private ensureAgent(sessionId: string, sessionInfo: SessionInfo): AgentState {
    const existing = this.getAgentBySession(sessionId);
    if (existing) {
      const stableColorIndex = colorIndexFromSeed(`${existing.id}:${existing.sessionId}`);
      if (existing.colorIndex !== stableColorIndex) {
        existing.colorIndex = stableColorIndex;
        this.persistAgent(existing);
      }
      return existing;
    }

    const now = Date.now();
    const canonicalSessionId = this.ensurePrefixed(sessionId);
    const agentId = this.resolveAgentId(canonicalSessionId);

    const agent: AgentState = {
      id: agentId,
      sessionId: canonicalSessionId,
      agentType: sessionInfo.agentType,
      rootSessionId: sessionInfo.parentSessionId ?? canonicalSessionId,
      projectPath: sessionInfo.projectPath,
      projectName: sessionInfo.projectName,
      agentName: null,
      role: sessionInfo.isSubagent ? 'subagent' : 'main',
      parentId: sessionInfo.parentSessionId,
      teamName: null,
      currentZone: sessionInfo.isSubagent ? 'thinking' : 'spawn',
      currentTool: null,
      currentActivity: null,
      messageTarget: null,
      taskDescription: null,
      speechText: null,
      lastActivityAt: now,
      spawnedAt: now,
      isIdle: false,
      isDone: false,
      isPlanning: false,
      isWaitingForUser: false,
      phase: 'running',
      lastToolOutcome: null,
      totalInputTokens: 0,
      totalOutputTokens: 0,
      cacheReadTokens: 0,
      cacheCreationTokens: 0,
      contextTokens: 0,
      contextCacheTokens: 0,
      model: null,
      colorIndex: colorIndexFromSeed(`${agentId}:${canonicalSessionId}`),
      toolUseCount: 0,
      gitBranch: null,
      recentFiles: [],
      recentDiffs: [],
    };

    this.agents.set(agent.id, agent);
    this.sessionToAgent.set(canonicalSessionId, agent.id);
    this.persistAgent(agent);

    this.addHistory(agent.id, {
      id: randomUUID(),
      kind: 'spawn',
      sessionId: canonicalSessionId,
      agentId: agent.id,
      title: 'Agent spawned',
      detail: sessionInfo.projectName,
      timestamp: now,
    });

    this.appendFeed({
      id: randomUUID(),
      kind: 'spawn',
      sessionId: canonicalSessionId,
      agentId: agent.id,
      title: 'Agent spawned',
      detail: sessionInfo.projectName,
      timestamp: now,
    });

    this.emit('agent:spawn', {
      type: 'agent:spawn',
      agent: cloneAgent(agent),
      timestamp: now,
    } satisfies AgentSpawnMessage);

    return agent;
  }

  private getAgentBySession(sessionId: string): AgentState | undefined {
    const canonicalSessionId = this.ensurePrefixed(sessionId);
    const agentId = this.sessionToAgent.get(canonicalSessionId);
    if (!agentId) return undefined;
    return this.agents.get(agentId);
  }

  private resolveAgentId(sessionId: string): string {
    return this.ensurePrefixed(sessionId);
  }

  private ensurePrefixed(sessionId: string): string {
    return sessionId.startsWith('oc:') ? sessionId : `oc:${sessionId}`;
  }

  private persistAgent(agent: AgentState): void {
    agent.contextTokens = agent.totalInputTokens + agent.cacheReadTokens;
    agent.contextCacheTokens = agent.cacheReadTokens;
    this.agents.set(agent.id, agent);
    this.sessions.set(agent.sessionId, makeSessionSummary(agent));
  }

  private addHistory(agentId: string, entry: ActivityEntry): void {
    const entries = this.history.get(agentId) ?? [];
    entries.push(entry);
    while (entries.length > 500) entries.shift();
    this.history.set(agentId, entries);
  }

  private appendFeed(entry: ActivityEntry): void {
    this.feedEntries.push(entry);
    while (this.feedEntries.length > config.feedLimit) this.feedEntries.shift();
  }

  private cancelTimers(agentId: string): void {
    const idle = this.idleTimers.get(agentId);
    if (idle) {
      clearTimeout(idle);
      this.idleTimers.delete(agentId);
    }

    const shutdown = this.shutdownTimers.get(agentId);
    if (shutdown) {
      clearTimeout(shutdown);
      this.shutdownTimers.delete(agentId);
    }
  }

  private markIdle(agentId: string): void {
    const agent = this.agents.get(agentId);
    if (!agent) return;

    agent.phase = 'idle';
    agent.isIdle = true;
    agent.currentZone = 'idle';
    agent.currentTool = null;
    agent.currentActivity = 'Idle';
    agent.speechText = null;
    agent.lastActivityAt = Date.now();

    this.persistAgent(agent);

    this.appendFeed({
      id: randomUUID(),
      kind: 'idle',
      sessionId: agent.sessionId,
      agentId: agent.id,
      title: 'Agent is idle',
      detail: null,
      timestamp: Date.now(),
    });

    this.completeCurrentTask(agent, 'idle');

    this.emit('agent:idle', {
      type: 'agent:idle',
      agent: cloneAgent(agent),
      timestamp: Date.now(),
    } satisfies AgentIdleMessage);
  }

  private markShutdown(agentId: string): void {
    const agent = this.agents.get(agentId);
    if (!agent) return;

    agent.isDone = true;
    agent.isIdle = true;
    agent.phase = 'idle';
    agent.currentZone = 'idle';
    agent.currentTool = null;
    agent.currentActivity = 'Shutdown';
    agent.lastActivityAt = Date.now();

    this.persistAgent(agent);

    this.appendFeed({
      id: randomUUID(),
      kind: 'shutdown',
      sessionId: agent.sessionId,
      agentId: agent.id,
      title: 'Agent shutdown',
      detail: null,
      timestamp: Date.now(),
    });

    this.completeCurrentTask(agent, 'shutdown');

    this.emit('agent:shutdown', {
      type: 'agent:shutdown',
      agentId: agent.id,
      timestamp: Date.now(),
    } satisfies AgentShutdownMessage);

    this.agents.delete(agent.id);
    this.sessionToAgent.delete(agent.sessionId);
    this.sessions.delete(agent.sessionId);
  }

  private upsertTask(agent: AgentState, toolName: string, toolInput: unknown, now: number): string {
    const currentTaskId = this.runningTaskByAgent.get(agent.id) ?? randomUUID();
    const currentTask = this.tasks.get(currentTaskId);

    const task: TaskItem = {
      id: currentTaskId,
      title: summarizeValue(toolInput) || toolName,
      status: 'running',
      agentId: agent.id,
      sessionId: agent.sessionId,
      toolName,
      createdAt: currentTask?.createdAt ?? now,
      updatedAt: now,
      completedAt: null,
    };

    this.tasks.set(task.id, task);

    this.emit('taskgraph:changed', {
      data: this.getTaskSnapshot(),
      timestamp: now,
    } satisfies TaskGraphChangedPayload);

    return task.id;
  }

  private completeCurrentTask(agent: AgentState, reason: 'idle' | 'shutdown'): void {
    const taskId = this.runningTaskByAgent.get(agent.id);
    if (!taskId) return;

    const task = this.tasks.get(taskId);
    if (!task) {
      this.runningTaskByAgent.delete(agent.id);
      return;
    }

    const timestamp = Date.now();
    task.status = 'done';
    task.completedAt = timestamp;
    task.updatedAt = timestamp;
    this.tasks.set(task.id, task);
    this.runningTaskByAgent.delete(agent.id);

    this.appendFeed({
      id: randomUUID(),
      kind: 'task',
      sessionId: agent.sessionId,
      agentId: agent.id,
      title: reason === 'shutdown' ? 'Task completed on shutdown' : 'Task completed',
      detail: task.title,
      timestamp,
    });

    this.emit('task:completed', {
      type: 'task:completed',
      taskId: task.id,
      taskSubject: task.title,
      agentId: agent.id,
      timestamp,
    } satisfies TaskCompletedNotification);

    this.emit('taskgraph:changed', {
      data: this.getTaskSnapshot(),
      timestamp,
    } satisfies TaskGraphChangedPayload);
  }
}
