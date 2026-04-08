import { agentSoundManager, type SoundEvent } from '../audio/sound-manager';
import type { AgentState, ClientMessage, ServerMessage } from './types';
import type { useAgentStore } from './agent-store';

type StoreHook = typeof useAgentStore;

const DEFAULT_RECONNECT_MS = 1000;
const MAX_RECONNECT_MS = 10000;

function isTauriRuntime(): boolean {
  return typeof (window as Window & { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ !== 'undefined';
}

function resolveWsUrl(): string {
  const explicit = import.meta.env.VITE_WS_URL as string | undefined;
  if (explicit && explicit.length > 0) return explicit;
  if (isTauriRuntime()) return 'ws://127.0.0.1:3333/ws';
  if (window.location.port === '5173' || window.location.port === '4173') {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//127.0.0.1:3333/ws`;
  }
  if (!window.location.host) return 'ws://127.0.0.1:3333/ws';
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}

function collectSoundEvents(message: ServerMessage, previousAgent: AgentState | null): SoundEvent[] {
  if (message.type === 'agent:spawn') return ['spawn'];
  if (message.type === 'agent:idle') return ['idle'];
  if (message.type === 'agent:shutdown') return ['shutdown'];
  if (message.type === 'permission:request' || message.type === 'anomaly:alert') return ['input-needed'];

  if (message.type !== 'agent:update') return [];

  const events: SoundEvent[] = [];
  const nextAgent = message.agent;
  const hadPrevious = previousAgent !== null;

  if (hadPrevious && previousAgent.currentZone !== nextAgent.currentZone) {
    events.push('zone-change');
  }

  const toolChanged =
    hadPrevious &&
    Boolean(nextAgent.currentTool) &&
    (nextAgent.currentTool !== previousAgent?.currentTool ||
      nextAgent.toolUseCount > (previousAgent?.toolUseCount ?? 0));
  const activityChanged =
    hadPrevious &&
    Boolean(nextAgent.currentActivity) &&
    nextAgent.currentActivity !== previousAgent?.currentActivity;

  if (toolChanged || activityChanged) {
    events.push('tool-use');
  }

  if (hadPrevious && nextAgent.isWaitingForUser && !previousAgent?.isWaitingForUser) {
    events.push('input-needed');
  }

  return Array.from(new Set(events));
}

export class WsClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: ReturnType<typeof window.setTimeout> | null = null;
  private reconnectDelay = DEFAULT_RECONNECT_MS;
  private disposed = false;

  constructor(private readonly store: StoreHook) {}

  connect(): void {
    if (this.disposed || this.ws?.readyState === WebSocket.OPEN || this.ws?.readyState === WebSocket.CONNECTING) {
      return;
    }

    this.clearReconnectTimer();
    this.store.getState().setConnectionStatus('connecting');
    const url = resolveWsUrl();
    const socket = new WebSocket(url);
    this.ws = socket;

    socket.onopen = () => {
      if (this.ws !== socket || this.disposed) return;
      this.reconnectDelay = DEFAULT_RECONNECT_MS;
      this.store.getState().setConnectionStatus('connected');
      this.send({ type: 'ping' });
    };

    socket.onmessage = (event) => {
      if (this.ws !== socket || this.disposed) return;
      try {
        const message = JSON.parse(String(event.data)) as ServerMessage;
        let previousAgent: AgentState | null = null;
        if (message.type === 'agent:spawn' || message.type === 'agent:update' || message.type === 'agent:idle') {
          previousAgent = this.store.getState().agents[message.agent.id] ?? null;
        }
        this.store.getState().applyServerMessage(message);
        const sounds = collectSoundEvents(message, previousAgent);
        for (const sound of sounds) {
          agentSoundManager.play(sound);
        }
      } catch {
        // Ignore malformed messages and non-JSON pings.
      }
    };

    socket.onclose = () => {
      if (this.ws !== socket) return;
      this.store.getState().setConnectionStatus('disconnected');
      this.ws = null;
      this.scheduleReconnect();
    };

    socket.onerror = () => {
      if (this.ws !== socket || this.disposed) return;
      this.store.getState().setConnectionStatus('disconnected');
    };
  }

  send(message: ClientMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    }
  }

  disconnect(): void {
    this.disposed = true;
    this.clearReconnectTimer();
    const socket = this.ws;
    this.ws = null;
    if (!socket) return;

    // In React StrictMode (dev), effects mount/unmount twice.
    // Avoid closing a CONNECTING socket immediately to prevent noisy warnings.
    if (socket.readyState === WebSocket.CONNECTING) {
      socket.onopen = () => {
        try {
          socket.close(1000, 'client disconnect');
        } catch {
          // no-op
        }
      };
      socket.onmessage = null;
      socket.onerror = null;
      socket.onclose = null;
      return;
    }

    if (socket.readyState === WebSocket.OPEN) {
      try {
        socket.close(1000, 'client disconnect');
      } catch {
        // no-op
      }
    }
  }

  private scheduleReconnect(): void {
    if (this.disposed || this.reconnectTimer) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.reconnectDelay = Math.min(this.reconnectDelay * 2, MAX_RECONNECT_MS);
      this.connect();
    }, this.reconnectDelay);
  }

  private clearReconnectTimer(): void {
    if (!this.reconnectTimer) return;
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
  }
}
