import Fastify from 'fastify';
import cors from '@fastify/cors';
import websocket from '@fastify/websocket';
import { config } from './config.js';
import { AgentStateManager } from './state/agent-state-manager.js';
import { OpenCodeWatcher } from './watcher/opencode/opencode-watcher.js';
import { Broadcaster } from './ws/broadcaster.js';
import { registerWsHandler } from './ws/ws-handler.js';

async function main(): Promise<{ port: number }> {
  const app = Fastify({ logger: true });
  const stateManager = new AgentStateManager();
  const broadcaster = new Broadcaster(stateManager);
  const watcher = new OpenCodeWatcher(stateManager);

  await app.register(cors, { origin: true });
  await app.register(websocket);

  app.get('/healthz', async () => ({
    ok: true,
    app: config.appName,
    timestamp: Date.now(),
  }));

  registerWsHandler(app, stateManager, broadcaster);

  await watcher.start();

  app.addHook('onClose', async () => {
    await watcher.stop();
    broadcaster.dispose();
    stateManager.dispose();
  });

  let port = config.port;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    try {
      await app.listen({ port, host: config.host });
      app.log.info(`${config.appName} listening on http://${config.host}:${port}`);
      break;
    } catch (error: any) {
      if (error?.code === 'EADDRINUSE' && attempt < 9) {
        port += 1;
        continue;
      }
      throw error;
    }
  }

  const shutdown = async () => {
    app.log.info('Shutting down server');
    await app.close();
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  return { port };
}

if (process.env.NODE_ENV !== 'test') {
  main().catch((error) => {
    console.error('[server] Failed to start', error);
    process.exit(1);
  });
}

export { main };
