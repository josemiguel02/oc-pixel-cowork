import { create } from 'zustand';
import type {
  ActivityFeedFilter,
  ActivityFeedKind,
  AgentState,
  AppSettings,
  FeedEntry,
  LeaderboardRow,
  ServerMessage,
  SessionSummary,
  TaskItem,
  TaskSnapshot,
} from './types';
import { clampWorldZoom } from '../constants/zoom';
import { formatAgentName } from '../utils/agent-format';

const MAX_FEED_ENTRIES = 500;
const MAX_TASKS = 300;

const FEED_KIND_LABELS: Record<ActivityFeedKind, string> = {
  spawn: 'Spawn',
  tool: 'Tool',
  idle: 'Idle',
  shutdown: 'Shutdown',
  permission: 'Permission',
  anomaly: 'Anomaly',
  task: 'Task',
};

export const ACTIVITY_FEED_FILTERS: ReadonlyArray<{ value: ActivityFeedFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'spawn', label: 'Spawn' },
  { value: 'tool', label: 'Tool' },
  { value: 'idle', label: 'Idle' },
  { value: 'shutdown', label: 'Shutdown' },
  { value: 'permission', label: 'Permission' },
  { value: 'anomaly', label: 'Anomaly' },
  { value: 'task', label: 'Task' },
];

export interface AgentStoreState {
  feedEntries: FeedEntry[];
  activeFeedFilter: ActivityFeedFilter;
  agents: Record<string, AgentState>;
  sessions: SessionSummary[];
  leaderboard: LeaderboardRow[];
  tasks: TaskItem[];
  connectionStatus: 'disconnected' | 'connecting' | 'connected';
  settings: AppSettings;
  setConnectionStatus: (status: 'disconnected' | 'connecting' | 'connected') => void;
  setFeedFilter: (filter: ActivityFeedFilter) => void;
  appendFeedEntry: (entry: FeedEntry) => void;
  applyServerMessage: (message: ServerMessage) => void;
  recomputeLeaderboard: () => void;
  upsertTasks: (tasks: TaskItem[]) => void;
  setSettings: (patch: Partial<AppSettings>) => void;
}

function clampFeed(entries: FeedEntry[]): FeedEntry[] {
  return [...entries].sort((a, b) => b.timestamp - a.timestamp).slice(0, MAX_FEED_ENTRIES);
}

function mergeTasks(existing: TaskItem[], incoming: TaskItem[]): TaskItem[] {
  const map = new Map<string, TaskItem>();

  for (const task of existing) {
    map.set(task.id, { ...task });
  }

  for (const task of incoming) {
    const current = map.get(task.id);
    if (!current || task.updatedAt >= current.updatedAt) {
      map.set(task.id, {
        ...(current ?? {}),
        ...task,
        updatedAt: task.updatedAt,
      });
    }
  }

  return Array.from(map.values())
    .sort((a, b) => {
      const weight = (status: TaskItem['status']) => (status === 'running' ? 0 : status === 'open' ? 1 : 2);
      return weight(a.status) - weight(b.status) || b.updatedAt - a.updatedAt;
    })
    .slice(0, MAX_TASKS);
}

function feedEntrySignature(entry: FeedEntry): string {
  return [
    entry.kind,
    entry.sessionId,
    entry.agentId,
    entry.timestamp,
    entry.title,
    entry.detail ?? '',
    entry.toolName ?? '',
  ].join('|');
}

function mergeFeedEntries(existing: FeedEntry[], incoming: FeedEntry[]): FeedEntry[] {
  const seen = new Set<string>();
  const deduped: FeedEntry[] = [];

  for (const entry of [...incoming, ...existing]) {
    const signature = feedEntrySignature(entry);
    if (seen.has(signature)) continue;
    seen.add(signature);
    deduped.push(entry);
  }

  return clampFeed(deduped);
}

function agentLabel(agent: AgentState): string {
  return formatAgentName({
    agentName: agent.agentName,
    sessionId: agent.sessionId,
    agentId: agent.id,
    maxLength: 24,
  });
}

function feedFromAgentEvent(
  type: 'agent:spawn' | 'agent:update' | 'agent:idle' | 'agent:shutdown',
  agent: AgentState,
  timestamp: number,
): FeedEntry | null {
  if (type === 'agent:update' && !agent.currentTool) return null;

  let kind: ActivityFeedKind;
  if (type === 'agent:spawn') kind = 'spawn';
  else if (type === 'agent:idle') kind = 'idle';
  else if (type === 'agent:shutdown') kind = 'shutdown';
  else kind = 'tool';

  return {
    id: `${kind}:${agent.id}:${timestamp}`,
    kind,
    sessionId: agent.sessionId,
    agentId: agent.id,
    title: `${FEED_KIND_LABELS[kind]} · ${agentLabel(agent)}`,
    detail: agent.currentActivity || agent.currentTool || null,
    toolName: agent.currentTool || undefined,
    timestamp,
  };
}

function deriveSessions(agents: Record<string, AgentState>): SessionSummary[] {
  return Object.values(agents)
    .map((agent) => ({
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
    }))
    .sort((a, b) => b.lastActivityAt - a.lastActivityAt);
}

function deriveLeaderboard(agents: Record<string, AgentState>): LeaderboardRow[] {
  return Object.values(agents)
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

function appendUniqueFeed(feedEntries: FeedEntry[], entry: FeedEntry): FeedEntry[] {
  return mergeFeedEntries(feedEntries, [entry]);
}

function feedForPermission(
  kind: 'request' | 'resolved',
  timestamp: number,
  payload: {
    agentId?: string;
    sessionId?: string;
    title?: string;
    detail?: string | null;
    decision?: 'allow' | 'deny';
  },
): FeedEntry {
  return {
    id: `permission:${kind}:${timestamp}`,
    kind: 'permission',
    sessionId: payload.sessionId ?? 'unknown',
    agentId: payload.agentId ?? 'unknown',
    title: kind === 'request' ? 'Permission request' : 'Permission resolved',
    detail: payload.decision || payload.title || payload.detail || null,
    timestamp,
  };
}

function feedForTask(
  title: string,
  detail: string | null,
  timestamp: number,
  agentId: string,
  sessionId: string,
): FeedEntry {
  return {
    id: `task:${agentId}:${timestamp}`,
    kind: 'task',
    sessionId,
    agentId,
    title,
    detail,
    timestamp,
  };
}

export const selectVisibleFeedEntries = (state: AgentStoreState): FeedEntry[] =>
  state.activeFeedFilter === 'all'
    ? state.feedEntries
    : state.feedEntries.filter((entry) => entry.kind === state.activeFeedFilter);

export const selectFeedEntries = (state: AgentStoreState): FeedEntry[] => state.feedEntries;
export const selectLeaderboardRows = (state: AgentStoreState): LeaderboardRow[] => state.leaderboard;
export const selectTaskItems = (state: AgentStoreState): TaskItem[] => state.tasks;
export const selectConnectionStatus = (state: AgentStoreState): AgentStoreState['connectionStatus'] =>
  state.connectionStatus;
export const selectActiveFeedFilter = (state: AgentStoreState): ActivityFeedFilter => state.activeFeedFilter;

export const useAgentStore = create<AgentStoreState>((set) => ({
  feedEntries: [],
  activeFeedFilter: 'all',
  agents: {},
  sessions: [],
  leaderboard: [],
  tasks: [],
  connectionStatus: 'disconnected',
  settings: {
    showLabels: true,
    animationSpeed: 1,
    zoom: 1,
    soundEnabled: true,
    soundVolume: 0.50,
    spriteVariant: 'robot',
  },

  setConnectionStatus: (connectionStatus) => set({ connectionStatus }),
  setFeedFilter: (activeFeedFilter) => set({ activeFeedFilter }),
  appendFeedEntry: (entry) => set((state) => ({ feedEntries: appendUniqueFeed(state.feedEntries, entry) })),

  applyServerMessage: (message) =>
    set((state) => {
      if (message.type === 'full_state') {
        const agents = Object.fromEntries(message.agents.map((agent) => [agent.id, agent]));
        const sessions = deriveSessions(agents);
        const leaderboard = deriveLeaderboard(agents);
        return {
          agents,
          sessions,
          feedEntries: mergeFeedEntries(state.feedEntries, message.feedEntries),
          leaderboard,
          tasks: mergeTasks(state.tasks, message.taskSnapshot.tasks),
        };
      }

      if (message.type === 'agent:spawn' || message.type === 'agent:update' || message.type === 'agent:idle') {
        const nextAgents = { ...state.agents, [message.agent.id]: message.agent };
        const nextFeed = feedFromAgentEvent(message.type, message.agent, message.timestamp);
        return {
          agents: nextAgents,
          sessions: deriveSessions(nextAgents),
          leaderboard: deriveLeaderboard(nextAgents),
          feedEntries: nextFeed ? appendUniqueFeed(state.feedEntries, nextFeed) : state.feedEntries,
        };
      }

      if (message.type === 'agent:shutdown') {
        const nextAgents = { ...state.agents };
        const removed = nextAgents[message.agentId];
        delete nextAgents[message.agentId];

        const removedFeed = removed ? feedFromAgentEvent('agent:shutdown', removed, message.timestamp) : null;
        const nextFeed =
          removedFeed ??
          {
            id: `shutdown:${message.agentId}:${message.timestamp}`,
            kind: 'shutdown' as const,
            sessionId: removed?.sessionId ?? 'unknown',
            agentId: message.agentId,
            title: 'Shutdown',
            detail: message.agentId,
            timestamp: message.timestamp,
          };

        return {
          agents: nextAgents,
          sessions: deriveSessions(nextAgents),
          leaderboard: deriveLeaderboard(nextAgents),
          feedEntries: appendUniqueFeed(state.feedEntries, nextFeed),
        };
      }

      if (message.type === 'permission:request') {
        const entry = feedForPermission('request', message.timestamp, {
          agentId: message.permission.agentId,
          sessionId: message.permission.sessionId,
          title: message.permission.title,
          detail: message.permission.detail,
        });
        return { feedEntries: appendUniqueFeed(state.feedEntries, entry) };
      }

      if (message.type === 'permission:resolved') {
        const entry = feedForPermission('resolved', message.timestamp, {
          decision: message.decision,
        });
        return { feedEntries: appendUniqueFeed(state.feedEntries, entry) };
      }

      if (message.type === 'anomaly:alert') {
        const entry: FeedEntry = {
          id: `anomaly:${message.anomaly.id}:${message.timestamp}`,
          kind: 'anomaly',
          sessionId: message.anomaly.sessionId,
          agentId: message.anomaly.agentId,
          title: message.anomaly.title,
          detail: message.anomaly.detail,
          timestamp: message.timestamp,
        };
        return { feedEntries: appendUniqueFeed(state.feedEntries, entry) };
      }

      if (message.type === 'task:completed') {
        const sessionId = state.agents[message.agentId]?.sessionId ?? 'unknown';
        const tasks = mergeTasks(state.tasks, [
          {
            id: message.taskId,
            title: message.taskSubject,
            status: 'done',
            agentId: message.agentId,
            sessionId,
            toolName: 'task',
            createdAt: message.timestamp,
            updatedAt: message.timestamp,
            completedAt: message.timestamp,
          },
        ]);
        const feed = feedForTask('Task completed', message.taskSubject, message.timestamp, message.agentId, sessionId);
        return {
          tasks,
          feedEntries: appendUniqueFeed(state.feedEntries, feed),
        };
      }

      if (message.type === 'taskgraph:snapshot') {
        const snapshot: TaskSnapshot = message.data;
        const tasks = mergeTasks(state.tasks, snapshot.tasks);
        const snapshotAgent = snapshot.tasks[0];
        const feed = feedForTask(
          'Task graph updated',
          `${snapshot.tasks.length} task(s)`,
          message.timestamp,
          snapshotAgent?.agentId ?? 'system',
          snapshotAgent?.sessionId ?? 'system',
        );
        return {
          tasks,
          feedEntries: appendUniqueFeed(state.feedEntries, feed),
        };
      }

      return state;
    }),

  recomputeLeaderboard: () => set((state) => ({ leaderboard: deriveLeaderboard(state.agents) })),

  upsertTasks: (tasks) =>
    set((state) => ({
      tasks: mergeTasks(state.tasks, tasks),
    })),

  setSettings: (patch) =>
    set((state) => ({
      settings: {
        ...state.settings,
        ...patch,
        zoom: typeof patch.zoom === 'number' && Number.isFinite(patch.zoom) ? clampWorldZoom(patch.zoom) : state.settings.zoom,
        soundVolume:
          typeof patch.soundVolume === 'number' && Number.isFinite(patch.soundVolume)
            ? Math.max(0, Math.min(1, patch.soundVolume))
            : state.settings.soundVolume,
        spriteVariant:
          patch.spriteVariant === 'humanoid' || patch.spriteVariant === 'robot' || patch.spriteVariant === 'claude'
            ? patch.spriteVariant
            : state.settings.spriteVariant,
      },
    })),
}));

export const feedKindLabel = (kind: ActivityFeedKind): string => FEED_KIND_LABELS[kind];
