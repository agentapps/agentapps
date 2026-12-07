/**
 * @agentapps/cli — `connect <name>`: hand an Agent Platform its own API key and
 * the CLI's MCP gateway (CLI-REQ-5, CLI-REQ-9).
 *
 *   connect claude-code           key `claude-code` + `claude mcp add agentapps …`
 *   connect claude-code --remove  unregister and revoke the key
 *   connect grok-bot              key `grok-bot` + the values to give Grok Bot
 *   connect grok-bot --remove     tell the user to remove the server, revoke the key
 *   connect cursor                key `cursor` + the MCP server entry to paste
 *   connect cursor --remove       revoke the key
 */

import { spawnSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { homedir, userInfo } from 'node:os';
import { delimiter, dirname, resolve } from 'node:path';
import { isExecutable } from '../build-info.js';
import { deleteClientKey, loadClientKey, saveClientKey } from '../secrets-store.js';
import { isResult, type StationClient, stationOf } from '../station-client.js';
import type { HandlerResult, ReplCommand } from '../types.js';
import { createStationKey, listKeys } from './keys.js';
import type { HandlerContext } from './types.js';

/** The one Agent Platform the CLI can register the gateway with by itself. */
const CLAUDE_CODE = 'claude-code';
/**
 * Grok Bot has no settings file. `connect grok-bot` (also `grokbot`) prints
 * the custom MCP server to add in the bot's chat.
 */
const GROK_BOT = 'grok-bot';
const GROK_BOT_ALIASES = new Set(['grok-bot', 'grokbot']);
const SERVER_NAME = 'agentapps';

/** A key name is also a command argument and a file name: keep it plain. */
const NAME_PATTERN = /^[a-z0-9][a-z0-9-]*$/;

/** `grokbot` is the same platform as `grok-bot`, and the same API key. */
export function canonicalClientName(name: string): string {
  return GROK_BOT_ALIASES.has(name) ? GROK_BOT : name;
}

export interface GrokBotServer {
  /** The MCP server name to give Grok Bot. */
  name: string;
  /** Absolute path of the `agentapps` command the bot should run. */
  command: string;
  args: string[];
  env: { PATH: string; HOME: string };
}

interface CommandLookup {
  /** True when this process is the single compiled executable. */
  executable: boolean;
  execPath: string;
  /** `process.argv[1]`: the script Node is running, when there is one. */
  argv1?: string;
  pathEnv: string;
}

function sameFile(a: string, b: string): boolean {
  try {
    return realpathSync(a) === realpathSync(b);
  } catch {
    return resolve(a) === resolve(b);
  }
}

/** First `command` on `pathEnv`, as an absolute path. */
function commandOnPath(command: string, pathEnv: string): string | undefined {
  for (const dir of pathEnv.split(delimiter)) {
    if (!dir) continue;
    const candidate = resolve(dir, command);
    if (existsSync(candidate)) return candidate;
  }
  return undefined;
}

/**
 * Absolute path of the `agentapps` command to hand another process.
 *
 * The compiled executable is this process. Otherwise prefer the `agentapps`
 * on PATH when it is the program now running (the symlink a global install
 * puts on PATH, rather than `dist/bin.js` behind it). The MCP process may
 * not inherit the user's PATH, so the path is absolute.
 */
export function resolveAgentappsCommand(lookup: CommandLookup): string {
  if (lookup.executable) return lookup.execPath;
  const invoked = lookup.argv1 ? resolve(lookup.argv1) : undefined;
  const onPath = commandOnPath('agentapps', lookup.pathEnv);
  if (onPath && (!invoked || sameFile(onPath, invoked))) return onPath;
  if (invoked) return invoked;
  if (onPath) return onPath;
  return lookup.execPath;
}

/** Directory that contains `node`, so a Node-based CLI can be started without a login shell. */
export function resolveNodeBinDir(lookup: CommandLookup): string | undefined {
  if (!lookup.executable) return dirname(lookup.execPath);
  const node = commandOnPath('node', lookup.pathEnv);
  return node ? dirname(node) : undefined;
}

/** `PATH` with Node's directory on it. An entry already present is left where it is. */
export function pathWithNode(pathEnv: string, nodeDir: string | undefined): string {
  if (!nodeDir) return pathEnv;
  const parts = pathEnv.split(delimiter).filter(Boolean);
  if (parts.includes(nodeDir)) return parts.join(delimiter);
  return [nodeDir, ...parts].join(delimiter);
}

function commandLookup(): CommandLookup {
  return {
    executable: isExecutable,
    execPath: process.execPath,
    argv1: process.argv[1],
    pathEnv: process.env.PATH ?? '',
  };
}

/** The custom MCP server Grok Bot should run for this key. */
export function grokBotServer(keyName: string): GrokBotServer {
  const lookup = commandLookup();
  const nodeDir = resolveNodeBinDir(lookup);
  return {
    name: SERVER_NAME,
    command: resolveAgentappsCommand(lookup),
    args: ['mcp', keyName],
    env: {
      PATH: pathWithNode(lookup.pathEnv, nodeDir),
      HOME: homedir(),
    },
  };
}

/** What to paste into the Grok Bot chat, plus the values it asks for. */
export function formatGrokBotInstructions(server: GrokBotServer): string {
  const args = JSON.stringify(server.args);
  const paste = [
    `Add a custom MCP server named ${server.name} with command ${server.command} and args ${args}.`,
    `Set env PATH to ${JSON.stringify(server.env.PATH)} and HOME to ${JSON.stringify(server.env.HOME)}.`,
  ].join(' ');
  return [
    'Grok Bot has no settings file. In its chat, ask it to add a custom MCP server:',
    '',
    paste,
    '',
    `name: ${server.name}`,
    `command: ${server.command}`,
    `args: ${args}`,
    'env:',
    `  PATH: ${server.env.PATH}`,
    `  HOME: ${server.env.HOME}`,
    '',
    'The Station must be running before the bot calls a tool: agentapps station start.',
    'It is not a system service, so start it again after a reboot.',
  ].join('\n');
}

/**
 * The MCP server entry an Agent Platform needs to run the gateway, in the
 * `mcpServers` shape most of them read.
 */
function serverEntry(keyName: string): string {
  return JSON.stringify(
    { mcpServers: { [SERVER_NAME]: { command: 'agentapps', args: ['mcp', keyName] } } },
    null,
    2,
  );
}

/** The `claude mcp` arguments that register and unregister the gateway. */
function addArgs(keyName: string): string[] {
  return ['mcp', 'add', SERVER_NAME, '-s', 'user', '--', 'agentapps', 'mcp', keyName];
}
const REMOVE_ARGS = ['mcp', 'remove', SERVER_NAME, '-s', 'user'];

/** Run `claude …`; `undefined` when `claude` is not on the PATH. */
function runClaude(args: string[]): { status: number | null; stderr: string } | undefined {
  const result = spawnSync('claude', args, { encoding: 'utf8' });
  if ((result.error as NodeJS.ErrnoException | undefined)?.code === 'ENOENT') return undefined;
  return { status: result.status, stderr: result.stderr ?? '' };
}

/**
 * @spec CLI-REQ-5
 * @spec CLI-REQ-9
 */
export async function handleConnect(
  command: ReplCommand,
  context: HandlerContext,
): Promise<HandlerResult> {
  if (command.type !== 'connect') {
    return { success: false, exitCode: 2, error: { message: 'Internal error' } };
  }
  const client = canonicalClientName(command.client);
  if (!NAME_PATTERN.test(command.client) || !NAME_PATTERN.test(client)) {
    return {
      success: false,
      exitCode: 2,
      error: {
        message: `Not a valid name: ${client}`,
        suggestion:
          'Use lowercase letters, digits and hyphens, such as claude-code, grok-bot or cursor.',
      },
    };
  }
  const station = stationOf(context);
  if (isResult(station)) return station;
  try {
    return command.remove
      ? await disconnect(station, context.ctx.configPath, client)
      : await connect(station, context.ctx.configPath, client);
  } catch (err) {
    return station.failure(err);
  }
}

async function connect(
  station: StationClient,
  configPath: string,
  name: string,
): Promise<HandlerResult> {
  const stored = loadClientKey(configPath, name);
  const active = (await listKeys(station)).find((k) => k.name === name && !k.revokedAt);

  let keyId: string;
  let created = false;
  if (active && stored?.keyId === active.id) {
    keyId = active.id;
  } else if (active) {
    return {
      success: false,
      exitCode: 1,
      error: {
        message: `A key named ${name} already exists (${active.id}), but its value is not stored here.`,
        suggestion: `Revoke it with "key revoke ${active.id}" and run connect again.`,
      },
    };
  } else {
    // The Station creates the key; the CLI keeps its value for the agent client (CLI-REQ-5).
    const { record, raw } = await createStationKey(station, name, userInfo().username);
    saveClientKey(configPath, name, { keyId: record.id, key: raw });
    keyId = record.id;
    created = true;
  }

  const keyLine = created
    ? `API key ${name} created (${keyId}); its Policy: policy show ${keyId}`
    : `Using the existing API key ${name} (${keyId}) and its Policy`;

  if (name === GROK_BOT) {
    return {
      success: true,
      exitCode: 0,
      message: [keyLine, '', formatGrokBotInstructions(grokBotServer(name))].join('\n'),
    };
  }

  if (name !== CLAUDE_CODE) {
    return {
      success: true,
      exitCode: 0,
      message: [
        keyLine,
        '',
        `Add this MCP server to the settings of ${name}:`,
        serverEntry(name),
      ].join('\n'),
    };
  }

  // Remove first so running connect again leaves a single registration.
  const removed = runClaude(REMOVE_ARGS);
  if (!removed) {
    return {
      success: true,
      exitCode: 0,
      message: [
        keyLine,
        '',
        'Claude Code was not found on the PATH. Once it is installed, run:',
        `  claude ${addArgs(name).join(' ')}`,
      ].join('\n'),
    };
  }
  const added = runClaude(addArgs(name));
  if (added?.status !== 0) {
    return {
      success: false,
      exitCode: 1,
      error: {
        message: `claude mcp add failed: ${added?.stderr.trim() || 'unknown error'}`,
        suggestion: `Run it yourself: claude ${addArgs(name).join(' ')}`,
      },
    };
  }
  return {
    success: true,
    exitCode: 0,
    message: [
      keyLine,
      `Claude Code runs "agentapps mcp ${name}" as the MCP server "${SERVER_NAME}".`,
      '',
      'Open a new Claude Code session to use your Installations.',
    ].join('\n'),
  };
}

async function disconnect(
  station: StationClient,
  configPath: string,
  name: string,
): Promise<HandlerResult> {
  const lines: string[] = [];
  if (name === GROK_BOT) {
    lines.push(
      `Ask Grok Bot to remove the custom MCP server named "${SERVER_NAME}". There is no settings file to edit.`,
    );
  } else if (name !== CLAUDE_CODE) {
    lines.push(`Remove the MCP server "${SERVER_NAME}" from the settings of ${name}.`);
  } else {
    const removed = runClaude(REMOVE_ARGS);
    if (!removed) {
      lines.push(
        `Claude Code was not found on the PATH; to unregister, run: claude ${REMOVE_ARGS.join(' ')}`,
      );
    } else {
      lines.push(`MCP server "${SERVER_NAME}" removed from Claude Code.`);
    }
  }

  const stored = loadClientKey(configPath, name);
  const key = (await listKeys(station)).find((k) => k.id === stored?.keyId && !k.revokedAt);
  if (key) {
    await station.api('DELETE', `/api/keys/${encodeURIComponent(key.id)}`);
    lines.push(`API key ${name} revoked (${key.id}).`);
  }
  deleteClientKey(configPath, name);
  return { success: true, exitCode: 0, message: lines.join('\n') };
}
