---
"@agentapps/cli": minor
---

`agentapps connect grok-bot` (also `connect grokbot`) creates an API key for Grok Bot and prints the custom MCP server to paste into the bot's chat: the server name, the absolute path of this `agentapps` command, the args `mcp` and `grok-bot`, and `PATH` and `HOME`. Grok Bot has no settings file to write. The Station must be running, and it needs starting again after a reboot. `connect grok-bot --remove` revokes the key and tells you to ask the bot to remove the server.
