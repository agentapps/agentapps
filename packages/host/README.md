# @agentapps/host

The Host side of the Agent Apps protocol. A platform embeds it to consume apps through a Station.

## Installation

```bash
npm install @agentapps/host
```

## Usage

```ts
import { AgentAppHost } from '@agentapps/host';
import { HttpTransport } from '@agentapps/protocol';

const transport = new HttpTransport({ baseUrl: 'https://station.example.com' });

const host = new AgentAppHost(transport, {
  host: { name: 'my-platform', version: '1.0.0' },
  requests: {
    onGetInstallationSecrets: async (sessionId, _requestId) => {
      return db.getInstallationSecrets(sessionId);
    },
  },
});

const info = await host.initialize();
const session = await host.openSession({
  installationId: 'inst_1',
  tenant: { userId: 'u1' },
});

const tools = await session.listTools();
const result = await session.callTool(
  'greet',
  { name: 'World' },
  { userId: 'u1', installationId: 'inst_1' },
);
await session.close();
await host.shutdown();
```

`info.station` is the Station that answered the handshake, and `info.capabilities` is what it advertised (`directConnection`, `asyncOpen`, `push`, `extensions`).

```ts
host.onSessionStatus((status) => {
  console.log('Session status:', status);
});

// Aggregated Station health. The method and the controller_health message
// keep that name on the wire.
const health = await host.controllerHealth();
```

## API

- **`AgentAppHost`** — One connection to a Station. Handshake, sessions, Request dispatch, and notification routing.
- **`AgentAppHostConfig`** — `host` (name, version), optional `requests`, `capabilities` (what this Host can do, declared at initialize), `directConnection` (reserved, default false), and `telemetry`.
- **`Session`** — One open Session: `listTools()`, `callTool(name, args, context, timeoutMs?)`, `close()`. `context` is the execution context (`userId`, `installationId`, and optional `workspaceId`).
- **`InitializeResult`** — Negotiated protocol version, the app, the Station (`station.version`), `capabilities`, and `limits`.
- **`StationCapabilities`** — `directConnection`, `asyncOpen`, `push`, `extensions`.
- **`RequestHandlers`** — How the Host answers an Instance. Each handler is optional. Secrets and auth: `onGetSystemSecrets`, `onGetInstallationSecrets`, `onUpdateInstallationSecrets`, `onAuthUrl`, `onAuthStatus`, `onRefreshToken`. The same registry covers profile, permissions, intents, conversation reads, storage, objects, and the Volume.
- **`Tenant`** — `userId`, optional `workspaceId`.

## License

MIT
