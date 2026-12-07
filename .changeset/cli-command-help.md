---
"@agentapps/cli": patch
---

`agentapps <command> --help` and `-h` print the help. They used to print `Unknown command` for `connect` and `mcp`, because `--help` is removed before the command is read and those commands required a name. `connect` and `mcp` with no argument now print a usage line, as the other commands do.
