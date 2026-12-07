---
"@agentapps/cli": patch
---

`agentapps <alias> tools --verbose` no longer crashes when a tool parameter's JSON Schema `type` is an array, such as `["string", "number"]` on open-meteo's `search-locations`. The type is shown as `string|number`, in the verbose list and on the usage line. An object in a human-rendered table is printed as `key: value` lines (or JSON, when a value is itself an object) instead of `[object Object]`.
