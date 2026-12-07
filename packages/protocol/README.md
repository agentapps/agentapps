# @agentapps/protocol

Agent Apps Protocol v2.0 — the standard the whole `@agentapps` ecosystem implements.

- **Envelope**: `{ id, type, timestamp, version, sessionId? }` shared by both planes.
- **Control plane** (Host ↔ Station): `initialize`/`initialized` handshake with capability negotiation, `session_open`/`session_close` tenant sessions, bounded `controller_health` (the health message keeps that name on the wire), `session_status`, and `events_gap` notifications.
- **Session plane** (Host ↔ Instance, proxied by the Station): tool calls and listing, health checks, cancellation, streaming (`tool_progress`, `tool_stream`), events, and Requests (secrets, auth, storage).
- **Error model**: typed codes with a retryable and a non-retryable set. `CONTROLLER_AT_CAPACITY` keeps that code.

The same messages run over stdio, HTTP, or in-process. The package ships `StdioTransport`, `HttpTransport` (`{ baseUrl }`), and `createInProcessTransportPair()`.

## License

MIT
