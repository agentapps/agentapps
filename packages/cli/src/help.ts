/**
 * @agentapps/cli — help text and output formatting.
 */

import { type ColorOptions, color } from './render/colors.js';
import { ENTITY_COLORS, type EntityKind } from './render/theme.js';

export const GLOBAL_HELP = `
Usage: agentapps [command] [options]

Run and exercise Agent Apps locally from a workspace configured with agentapps.json.

Commands:
  apps [query]                       List available apps, filtered by name, tagline, description or keywords
  installations                      List your Installations and their status
  info <app-id>                      Show app manifest details
  install <app-id> <alias>           Install an app
  uninstall <alias>                  Remove an Installation
  rename <alias> <newAlias>          Change an Installation's alias
  status <alias>                     Show an Installation's status
  config <app-id> [key:value...]     Set an app's system secrets (shared by its Installations)
  config <alias> [key:value...]      Set one Installation's secrets (its API key)
  config <app-id|alias> unset <KEY>  Remove a secret
  <alias> auth                       Sign an Installation in (OAuth)
  <alias> auth logout                Remove the Installation's stored tokens
  <alias> auth reauth                Discard tokens and re-authenticate
  <alias> info                       Show the app behind an Installation
  <alias> tools                      List an Installation's tools
  <alias> tool <name> [args...]      Invoke a tool
  <alias> subscribe <eventType...>   Watch events in the background
  <alias> unsubscribe                Stop the background watcher
  bind <alias> <req> <target>        Bind a requirement to a target Installation
  unbind <alias> <req>               Remove a binding
  list-bindings <alias>              Show the bindings of an Installation
  permissions <alias>                Show every tool's effective permission for the CLI (admin)
  permissions <alias> set <t> <e>    Override a tool for the admin (e = allow|ask|deny); keys: policy set
  permissions <alias> remove <t>     Clear the admin's override for a tool
  policy [list|show <principal>]     Policies, one per Principal (CLI = admin)
  policy set <p> <app> <tool> <e>    Add a Rule; optional JSON condition last
  policy unset <p> <ruleId>          Remove a Rule
  key create <name> <userId> [role:<role>]
                                     New API key; it is a new Principal. Roles: station-operator,
                                     workspace-owner, workspace-member (the default)
  connect claude-code [--remove]     Give Claude Code its key and register the MCP server
  connect grok-bot [--remove]        Give Grok Bot its key and the MCP server to add in chat
  connect <name> [--remove]          Give any other agent platform its key; prints the MCP server entry
  mcp <keyName>                      MCP server over stdio (run by the agent client)
  approvals                          Calls waiting for your approval
  approve <id> | deny <id>           Decide a waiting call
  hooks claude-code install <file>   Add conversation hooks to a Claude Code settings file
  hooks claude-code <Event>          Run by Claude Code; forwards the event to the station
  serve [port] [stationUrl]          Start the station in the background (detached); with stationUrl,
                                     announce its apps to that station
  station <action>                   Control the station: start|status|stop|restart
  station use <url>                  The Station this CLI connects to
  station login | logout             Store or remove this CLI's API key for that Station
  station apps                       Apps available on the Station
  station apps add <source|app-id>   Make an app available (Station Operator)
  station apps remove <app-id>       Stop offering an app (Station Operator)
  warm                               Warm the tool cache for all installations
  sync                               Install npm: app packages from agentapps.json
  help                               Show this help
  version                            Print the version (also --version, -V)
  completions install [bash|zsh]     Set up Tab completion for your shell
  completions uninstall [bash|zsh]   Remove it
  completions <bash|zsh>             Print the completion script
  help, ?                            Show this help
  exit, quit                         Leave the REPL

Global flags:
  --config <path>     Path to an explicit agentapps.json
  --cwd <dir>         Working directory
  --json              Output raw JSON
  --yaml              Output raw YAML
  --raw               Output raw tool result without human renderer
  --manual-code       Force manual OAuth code entry
  --public-url <url>  Public URL of the Station that serve and station start launch
  --yes, -y           Skip confirmation prompts
  --verbose, -v       Show extra detail (e.g. tool schemas)
  --help, -h          Show this help

Examples:
  agentapps apps
  agentapps install app.hello hello
  agentapps hello auth
  agentapps hello tools --verbose
  agentapps hello tool greet '{"name":"World"}'
  agentapps hello tool greet name:World
  agentapps hello subscribe *
  agentapps hello subscribe calendar_updated
  agentapps hello unsubscribe
  agentapps config app.google.calendar CLIENT_ID:"abc" CLIENT_SECRET:"xyz"
  agentapps completions install       # Tab completion for your shell
`;

/**
 * Colorize the help text with the entity theme: command names indigo,
 * `<alias>` yellow, `<app-id>` orange, `<name>` green, argument placeholders
 * gray. Returns plain text when colors are disabled.
 */
export function renderHelp(colors: ColorOptions): string {
  const text = GLOBAL_HELP.trim();
  if (!colors.enabled) return text;
  const paint = (kind: EntityKind, s: string): string => color(ENTITY_COLORS[kind], s, colors);

  return (
    text
      // Subcommands right after the alias placeholder (`<alias> tools`).
      .replace(
        /^( {2}<alias> )(\w+)/gm,
        (_m, pre: string, cmd: string) => `${pre}${paint('command', cmd)}`,
      )
      // Leading command names in the Commands section (two-space indent,
      // followed by at least two spaces or an argument).
      .replace(
        /^ {2}([a-z?][\w?-]*(?:, [\w?]+)?)(?=\s{2,}| <)/gm,
        (_m, cmd: string) => `  ${paint('command', cmd)}`,
      )
      // Entity placeholders.
      .replace(/<alias>/g, paint('instance', '<alias>'))
      .replace(/<app-id>/g, paint('app', '<app-id>'))
      .replace(/<name>/g, paint('tool', '<name>'))
      .replace(/\[(?:args|key:value)\.\.\.\]/g, (m) => paint('param', m))
  );
}

/** Print help text to the console. */
export function printHelp(): void {
  const enabled =
    (process.stdout.isTTY ?? false) &&
    !(process.env.NO_COLOR !== undefined && process.env.NO_COLOR !== '');
  console.log(renderHelp({ enabled }));
}
