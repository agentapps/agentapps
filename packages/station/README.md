# @agentapps/station

The Station runs apps, proxies their traffic, and holds what an app may not hold: policies, approvals, secrets, and storage.

## Installation

```bash
npm install @agentapps/station
```

## Usage

`AppStation` is one app's Station: it spawns Instances and proxies the Host. There is no `mode`. An Instance is spawned for an Installation when a Session opens and retired after it has been idle (30 minutes by default).

```ts
import { AppStation, InProcessRuntime } from '@agentapps/station';
import type { AppFactory } from '@agentapps/station';

const appFactory: AppFactory = (transport) => {
  transport.onMessage(() => {
    // Protocol messages from the Station arrive here.
  });
};

const runtime = new InProcessRuntime(appFactory);

const station = new AppStation({
  appId: 'app.hello',
  appVersion: '1.0.0',
  runtime,
  openTimeoutMs: 60_000,
  maxInflightPerSession: 128,
  idleTimeoutMs: 30 * 60 * 1000,
  maxInstances: 10,
});

// station.accept(transport) when a Host connects.
```

`LocalProcessRuntime` is the other runtime: it starts the app as a child process and talks to it over stdio. `InProcessRuntime` runs the factory in this process, which is what tests and `create-agent-app dev` use.

## API

- **`AppStation`** — One app's Station. Control plane (handshake, sessions, health), session plane (proxy to the Instance), Requests back to the Host (secrets, auth, storage), lifecycle (spawn, idle teardown), and backpressure (max in-flight per session, max instances).
- **`AppStationConfig`** — `appId`, `appVersion`, `runtime`, and optional `openTimeoutMs` (default 60s), `maxInflightPerSession` (default 128), `idleTimeoutMs` (default 30 minutes), `maxInstances` (default no limit), `telemetry`, and `resolveMountPath`.
- **`InProcessRuntime`** — Runs the app factory in this process.
- **`LocalProcessRuntime`** — Spawns the app as a child process on stdio.
- **`RuntimeAdapter`** — `spawn(config)` returns an `InstanceHandle`.
- **`AppFactory`** — `(transport, environment?) => void | Promise<void>`. `environment.volumePath` is set when the Instance gets the Volume mounted.
- **`InstanceHandle`** — `instanceId`, `send(message)`, `onMessage(handler)`, `stop(gracePeriodMs)`, `isAlive()`.
- **`SpawnConfig`** — `installationId`, `tenant`, and optional `volumePath`.

## License

MIT
