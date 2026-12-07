# @agentapps/sdk

Author an Agent App: tools, events, health checks, lifecycle handlers, and UI components.

## Installation

```bash
npm install @agentapps/sdk
```

## Usage

```ts
import { createApp } from '@agentapps/sdk';

const app = createApp({ id: 'app.hello', version: '1.0.0' });

app.tool('greet', {
  description: 'Greets someone by name',
  parameters: {
    type: 'object',
    properties: { name: { type: 'string', description: 'Name to greet' } },
    required: ['name'],
  },
  handler: async (args) => ({ greeting: `Hello, ${args.name}!` }),
});

app.health(async (ctx) => {
  const secrets = await ctx.secrets.getSystem();
  return secrets ? { status: 'ready' } : { status: 'not_ready', message: 'Missing API key' };
});

export default app.toFactory();
```

```ts
import { createApp } from '@agentapps/sdk';

const app = createApp({ id: 'app.search', version: '1.0.0' });

app.tool('search', {
  description: 'Search documents by query',
  parameters: {
    type: 'object',
    properties: {
      query: { type: 'string' },
      limit: { type: 'number', default: 10 },
    },
    required: ['query'],
  },
  annotations: { readOnlyHint: true, openWorldHint: true, sensitive: false },
  handler: async (args, ctx) => {
    const apiKey = await ctx.systemSecret('SEARCH_API_KEY');
    // ... perform search
    return { results: [] };
  },
});

export default app.toFactory();
```

`toFactory()` is what a Station runs. One call to the factory is one Instance.

## API

- **`createApp(config)`** — An `AgentApp` builder. `config` is the manifest fields (`id`, `version`, and the rest of the manifest).
- **`app.tool(name, config)`** — A tool: `description`, `parameters` (JSON Schema), `annotations`, and `handler`. Annotations are declared, not inferred.
- **`app.health(handler)`** — Health check. The handler receives `HealthContext` (`secrets`, `auth`, `storage`) and returns `{ status: 'ready' | 'not_ready' | 'degraded' }`.
- **`app.toFactory()`** — An `AppFactory` the Station spawns: `(transport, environment?) => void | Promise<void>`.
- **`ToolContext`** — Passed to a tool handler. `secrets.getSystem()` and `secrets.getInstallation()` return the whole secret map; `systemSecret(name)` and `installationSecret(name)` read one. `auth.getStatus()`, `auth.refresh()`, `storage`, `objects`, `volume`, `user.get()` for the profile.
- **`ToolAnnotations`** — `readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`, and `sensitive`. Optional metadata: `version`, `stability`, `deprecationMessage`, `irreversible`.

## License

MIT
