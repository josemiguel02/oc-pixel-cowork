export type AgentType = 'opencode' | 'claude' | 'codex';
export type AgentRole = 'main' | 'subagent';
export type AgentPhase = 'idle' | 'running' | 'compacting';

export type ActivityFeedKind =
  | 'spawn'
  | 'tool'
  | 'idle'
  | 'shutdown'
  | 'permission'
  | 'anomaly'
  | 'task';

export type ActivityFeedFilter = 'all' | ActivityFeedKind;
export type ActivityHistoryKind = ActivityFeedKind | 'text' | 'tokens' | 'zone-change';

export type ZoneId =
  | 'spawn'
  | 'thinking'
  | 'terminal'
  | 'files'
  | 'web'
  | 'messaging'
  | 'idle'
  | 'tasks';

export interface SessionInfo {
  agentType: AgentType;
  projectPath: string;
  projectName: string;
  isSubagent: boolean;
  projectDir: string;
  parentSessionId: string | null;
}

export interface OpenCodeMessageData {
  id: string;
  sessionID: string;
  role: 'assistant' | 'user';
  tokens?: {
    input?: number;
    output?: number;
    cache?: {
      read?: number;
      write?: number;
    };
  };
  modelID?: string;
  agent?: string;
}

export type ParsedActivity =
  | {
      type: 'tool_use';
      toolName: string;
      toolInput?: Record<string, unknown> | string;
      agentName?: string;
      model?: string;
    }
  | {
      type: 'text';
      text: string;
      preserveZone?: boolean;
      agentName?: string;
      model?: string;
    }
  | {
      type: 'token_usage';
      inputTokens?: number;
      outputTokens?: number;
      cacheReadTokens?: number;
      cacheCreationTokens?: number;
      agentName?: string;
      model?: string;
    };

export interface ActivityEntry {
  id: string;
  kind: ActivityHistoryKind;
  sessionId: string;
  agentId: string;
  title: string;
  detail: string | null;
  toolName?: string;
  timestamp: number;
}

export interface SessionSummary {
  sessionId: string;
  agentId: string;
  agentType: AgentType;
  projectPath: string;
  projectName: string;
  isSubagent: boolean;
  parentSessionId: string | null;
  agentName: string | null;
  currentZone: ZoneId;
  currentTool: string | null;
  currentActivity: string | null;
  lastActivityAt: number;
  spawnedAt: number;
  isIdle: boolean;
  phase: AgentPhase;
  toolUseCount: number;
  totalInputTokens: number;
  totalOutputTokens: number;
}

export interface AgentState {
  id: string;
  sessionId: string;
  agentType: AgentType;
  rootSessionId: string;
  projectPath: string;
  projectName: string;
  agentName: string | null;
  role: AgentRole;
  parentId: string | null;
  teamName: string | null;
  currentZone: ZoneId;
  currentTool: string | null;
  currentActivity: string | null;
  messageTarget: string | null;
  taskDescription: string | null;
  speechText: string | null;
  lastActivityAt: number;
  spawnedAt: number;
  isIdle: boolean;
  isDone: boolean;
  isPlanning: boolean;
  isWaitingForUser: boolean;
  phase: AgentPhase;
  lastToolOutcome: 'success' | 'failure' | null;
  totalInputTokens: number;
  totalOutputTokens: number;
  cacheReadTokens: number;
  cacheCreationTokens: number;
  contextTokens: number;
  contextCacheTokens: number;
  model: string | null;
  colorIndex: number;
  toolUseCount: number;
  gitBranch: string | null;
  recentFiles: string[];
  recentDiffs: Array<{
    filePath: string;
    oldText: string;
    newText: string;
    timestamp: number;
  }>;
}

export interface LeaderboardEntry {
  agentId: string;
  sessionId: string;
  agentName: string | null;
  projectName: string;
  toolUseCount: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  lastActivityAt: number;
}

export type TaskStatus = 'open' | 'running' | 'done';

export interface TaskItem {
  id: string;
  title: string;
  status: TaskStatus;
  agentId: string;
  sessionId: string;
  toolName: string;
  createdAt: number;
  updatedAt: number;
  completedAt: number | null;
}

export interface TaskSnapshot {
  updatedAt: number;
  tasks: TaskItem[];
}

export interface TaskGraphChangedPayload {
  data: TaskSnapshot;
  timestamp: number;
}

export interface FullStateMessage {
  type: 'full_state';
  timestamp: number;
  agents: AgentState[];
  sessions: SessionSummary[];
  feedEntries: ActivityEntry[];
  leaderboard: LeaderboardEntry[];
  taskSnapshot: TaskSnapshot;
}

export interface AgentSpawnMessage {
  type: 'agent:spawn';
  agent: AgentState;
  timestamp: number;
}

export interface AgentUpdateMessage {
  type: 'agent:update';
  agent: AgentState;
  timestamp: number;
}

export interface AgentIdleMessage {
  type: 'agent:idle';
  agent: AgentState;
  timestamp: number;
}

export interface AgentShutdownMessage {
  type: 'agent:shutdown';
  agentId: string;
  timestamp: number;
}

export interface PermissionRequestMessage {
  type: 'permission:request';
  permission: {
    permissionId: string;
    agentId: string;
    sessionId: string;
    title: string;
    detail: string | null;
    timestamp: number;
  };
  timestamp: number;
}

export interface PermissionResolvedMessage {
  type: 'permission:resolved';
  permissionId: string;
  decision: 'allow' | 'deny';
  timestamp: number;
}

export interface AnomalyAlertMessage {
  type: 'anomaly:alert';
  anomaly: {
    id: string;
    agentId: string;
    sessionId: string;
    title: string;
    detail: string | null;
    severity: 'low' | 'medium' | 'high';
    timestamp: number;
  };
  timestamp: number;
}

export interface TaskGraphSnapshotMessage {
  type: 'taskgraph:snapshot';
  data: TaskSnapshot;
  timestamp: number;
}

export interface TaskCompletedNotification {
  type: 'task:completed';
  taskId: string;
  taskSubject: string;
  agentId: string;
  timestamp: number;
}

export interface AgentHistoryMessage {
  type: 'agent:history';
  agentId: string;
  entries: ActivityEntry[];
  timestamp: number;
}

export interface PongMessage {
  type: 'pong';
  timestamp: number;
}

export type ServerMessage =
  | FullStateMessage
  | AgentSpawnMessage
  | AgentUpdateMessage
  | AgentIdleMessage
  | AgentShutdownMessage
  | PermissionRequestMessage
  | PermissionResolvedMessage
  | AnomalyAlertMessage
  | TaskGraphSnapshotMessage
  | TaskCompletedNotification
  | AgentHistoryMessage
  | PongMessage;

export interface PingMessage {
  type: 'ping';
}

export interface RequestHistoryMessage {
  type: 'request:history';
  agentId: string;
}

export type ClientMessage = PingMessage | RequestHistoryMessage;

export interface OpenCodeSessionRow {
  id: string;
  directory: string;
  parent_id: string | null;
  title: string;
  project_id: string;
}
