import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { WebSocketServer, WebSocket } from 'ws';
import { z } from 'zod';
import { tsImport } from 'tsx/esm/api';

const { tools } = await tsImport('../src/agents/protocol.ts', import.meta.url);

const port = Number(process.env.STELLAR_PORT ?? 3002);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid STELLAR_PORT');
const origins = new Set(['http://127.0.0.1:' + port, 'http://localhost:' + port]);
const bridge = new WebSocketServer({
  host: '127.0.0.1',
  port: 0,
  maxPayload: 2 ** 22,
  verifyClient: ({ origin, req }) =>
    origins.has(origin) && req.headers.host === '127.0.0.1:' + bridge.address().port && req.url === '/',
});
await new Promise((resolve, reject) => bridge.once('listening', resolve).once('error', reject));
const server = new McpServer({ name: 'stellar-engine', version: '1.0.0' });
const sessions = new Map();
let pairing;
const result = (data) => ({ content: [{ type: 'text', text: JSON.stringify(data) }] });
const failure = (text) => ({ ...result({ error: text }), isError: true });

bridge.on('connection', (socket) => {
  const timer = setTimeout(() => socket.terminate(), 5000);
  let session;
  socket.on('error', () => socket.terminate());
  socket.on('close', () => {
    clearTimeout(timer);
    if (!session) return;
    sessions.delete(session.id);
    session.pending?.finish(failure('Disconnected. Inspect the scene before retrying.'));
  });
  socket.on('message', (raw) => {
    try {
      const message = JSON.parse(raw.toString());
      if (!session) {
        if (
          !pairing ||
          Date.now() > pairing.expires ||
          typeof message.secret !== 'string' ||
          !timingSafeEqual(Buffer.from(message.secret), Buffer.from(pairing.secret))
        ) {
          return socket.close(4001, 'Invalid or expired pairing code');
        }
        pairing = undefined;
        clearTimeout(timer);
        session = { id: randomUUID(), socket, info: message.info };
        sessions.set(session.id, session);
        socket.send(
          JSON.stringify({ session: session.id, client: server.server.getClientVersion()?.name ?? 'MCP' }),
        );
      } else if (message.id === session.pending?.id && session.pending) {
        if (!message.error && session.pending.tool === 'capture_viewport') {
          const { jpeg, ...meta } = message.data ?? {};
          if (typeof jpeg !== 'string' || !jpeg.startsWith('/9j/') || jpeg.length > 3000000)
            return session.pending.finish(failure('Invalid viewport JPEG.'));
          return session.pending.finish({
            content: [...result(meta).content, { type: 'image', mimeType: 'image/jpeg', data: jpeg }],
          });
        }
        session.pending.finish(message.error ? failure(message.error) : result(message.data));
      }
    } catch {
      socket.terminate();
    }
  });
});

server.registerTool(
  'pair_editor',
  {
    description:
      'Generate a single-use code valid for two minutes. Give it to the user to enter in the Stellar status bar Agents panel. Invalidates the last unused code.',
    inputSchema: z.strictObject({}),
  },
  () => {
    pairing = { secret: randomBytes(24).toString('hex'), expires: Date.now() + 120000 };
    return result({ code: bridge.address().port + '.' + pairing.secret, editorPort: port });
  },
);

server.registerTool(
  'list_sessions',
  {
    description: 'List paired tabs with project, scene, access and session IDs. Inspect before editing.',
    inputSchema: z.strictObject({}),
  },
  () => result([...sessions.values()].map((s) => ({ ...s.info, session: s.id }))),
);

for (const [tool, spec] of Object.entries(tools)) {
  server.registerTool(
    tool,
    {
      description:
        spec.description + ' Use session and scene from list_sessions and the latest revision for edits.',
      inputSchema: spec.schema,
      annotations: {
        readOnlyHint: [
          'inspect_camera',
          'capture_viewport',
          'inspect_scene',
          'search_assets',
          'inspect_asset',
          'inspect_gameplay',
          'inspect_simulation',
          'simulation_logs',
          'read_script',
        ].includes(tool),
        destructiveHint: [
          'start_simulation',
          'delete_object',
          'delete_gameplay',
          'save_script',
          'save_event',
        ].includes(tool),
        openWorldHint: tool === 'start_simulation' || tool === 'resume_simulation',
      },
    },
    (args) => {
      const session = sessions.get(args.session);
      if (!session || session.socket.readyState !== WebSocket.OPEN)
        return failure('Session unavailable. List paired sessions.');
      if (session.pending) return failure('Another request is active. Inspect before retrying.');
      return new Promise((resolve) => {
        const id = randomUUID();
        const finish = (value) => {
          clearTimeout(timeout);
          session.pending = undefined;
          resolve(value);
        };
        const timeout = setTimeout(
          () => finish(failure('Editor timed out. Inspect before retrying.')),
          10000,
        );
        session.pending = { id, finish, tool };
        session.socket.send(JSON.stringify({ id, tool, args, expires: Date.now() + 9000 }));
      });
    },
  );
}

server.server.onclose = () => {
  for (const socket of bridge.clients) socket.terminate();
  bridge.close();
};
await server.connect(new StdioServerTransport());
