import type { WebSocket } from 'ws';
import type { AgentStateManager } from '../state/agent-state-manager.js';
import type {
  AgentIdleMessage,
  AgentShutdownMessage,
  AgentSpawnMessage,
  AgentUpdateMessage,
  FullStateMessage,
  ServerMessage,
  TaskGraphChangedPayload,
  TaskGraphSnapshotMessage,
  TaskCompletedNotification,
  AnomalyAlertMessage,
  PermissionRequestMessage,
  PermissionResolvedMessage,
} from '../types.js';

type BoundListener = {
  emitter: {
    on(event: string, listener: (...args: any[]) => void): void;
    removeListener(event: string, listener: (...args: any[]) => void): void;
  };
  event: string;
  listener: (...args: any[]) => void;
};

export class Broadcaster {
  private readonly clients = new Set<WebSocket>();
  private readonly listeners: BoundListener[] = [];

  constructor(private readonly stateManager: AgentStateManager) {
    this.bindEvents();
  }

  addClient(socket: WebSocket): void {
    this.clients.add(socket);

    socket.on('close', () => {
      this.clients.delete(socket);
    });

    socket.on('error', () => {
      this.clients.delete(socket);
    });

    if (socket.readyState === 1) {
      const fullState: FullStateMessage = {
        type: 'full_state',
        ...this.stateManager.getFullState(),
      };
      this.safeSend(socket, fullState);
    }
  }

  sendToClient(socket: WebSocket, message: ServerMessage): void {
    this.safeSend(socket, message);
  }

  dispose(): void {
    for (const { emitter, event, listener } of this.listeners) {
      emitter.removeListener(event, listener);
    }
    this.listeners.length = 0;
    this.clients.clear();
  }

  private bindEvents(): void {
    const track = (
      emitter: BoundListener['emitter'],
      event: string,
      listener: (...args: any[]) => void,
    ) => {
      emitter.on(event, listener);
      this.listeners.push({ emitter, event, listener });
    };

    track(this.stateManager, 'agent:spawn', (payload: AgentSpawnMessage) => this.broadcast(payload));
    track(this.stateManager, 'agent:update', (payload: AgentUpdateMessage) => this.broadcast(payload));
    track(this.stateManager, 'agent:idle', (payload: AgentIdleMessage) => this.broadcast(payload));
    track(this.stateManager, 'agent:shutdown', (payload: AgentShutdownMessage) => this.broadcast(payload));
    track(this.stateManager, 'task:completed', (payload: TaskCompletedNotification) => this.broadcast(payload));
    track(this.stateManager, 'taskgraph:changed', (payload: TaskGraphChangedPayload) => {
      this.broadcast({
        type: 'taskgraph:snapshot',
        data: payload.data,
        timestamp: payload.timestamp,
      } satisfies TaskGraphSnapshotMessage);
    });
    track(this.stateManager, 'permission:request', (payload: PermissionRequestMessage) => this.broadcast(payload));
    track(this.stateManager, 'permission:resolved', (payload: PermissionResolvedMessage) => this.broadcast(payload));
    track(this.stateManager, 'anomaly:alert', (payload: AnomalyAlertMessage) => this.broadcast(payload));
  }

  private broadcast(message: ServerMessage): void {
    const data = JSON.stringify(message);
    for (const client of this.clients) {
      this.safeSendRaw(client, data);
    }
  }

  private safeSend(socket: WebSocket, message: ServerMessage): void {
    this.safeSendRaw(socket, JSON.stringify(message));
  }

  private safeSendRaw(socket: WebSocket, payload: string): void {
    if (socket.readyState !== 1) return;
    try {
      socket.send(payload);
    } catch {
      this.clients.delete(socket);
    }
  }
}
