import type { FastifyInstance } from 'fastify';
import type { AgentStateManager } from '../state/agent-state-manager.js';
import type { Broadcaster } from './broadcaster.js';
import type { AgentHistoryMessage, ClientMessage, PongMessage } from '../types.js';

export function registerWsHandler(
  app: FastifyInstance,
  stateManager: AgentStateManager,
  broadcaster: Broadcaster,
): void {
  app.get('/ws', { websocket: true }, (connection) => {
    const socket = connection.socket;
    broadcaster.addClient(socket);

    socket.on('message', (raw: string | Buffer | ArrayBuffer | Buffer[] | Uint8Array) => {
      try {
        const text =
          typeof raw === 'string'
            ? raw
            : Buffer.isBuffer(raw)
              ? raw.toString('utf8')
              : raw instanceof ArrayBuffer
                ? Buffer.from(raw).toString('utf8')
                : Array.isArray(raw)
                  ? Buffer.concat(raw).toString('utf8')
                  : Buffer.from(raw).toString('utf8');

        const message = JSON.parse(text) as ClientMessage;

        if (message.type === 'ping') {
          const pong: PongMessage = { type: 'pong', timestamp: Date.now() };
          broadcaster.sendToClient(socket, pong);
          return;
        }

        if (message.type === 'request:history') {
          const payload: AgentHistoryMessage = {
            type: 'agent:history',
            agentId: message.agentId,
            entries: stateManager.getHistory(message.agentId),
            timestamp: Date.now(),
          };
          broadcaster.sendToClient(socket, payload);
        }
      } catch {
        // Ignore malformed payloads.
      }
    });
  });
}
