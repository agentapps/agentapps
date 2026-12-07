---
"@agentapps/protocol": patch
"@agentapps/sdk": patch
"@agentapps/station": patch
"@agentapps/host": patch
"@agentapps/create": patch
---

READMEs say Station where they said controller. `@agentapps/station` no longer documents the `standalone` and `on-demand` modes, which were removed. The Host, SDK, and protocol examples match the current types, and `create-agent-app dev` is described as an in-process Station.
