/**
 * `connect claude-code` (CLI-REQ-5) against a stand-in `claude` that records
 * how it was called, and `connect <name>` for any other Agent Platform
 * (CLI-REQ-9).
 */

import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  formatGrokBotInstructions,
  grokBotServer,
  handleConnect,
  pathWithNode,
  resolveAgentappsCommand,
  resolveNodeBinDir,
} from '../src/commands/connect.js';
import { loadClientKey } from '../src/secrets-store.js';
import { loadApiKeys } from '../src/state.js';
import type { CliContext } from '../src/types.js';
import { options, startWorkspace, type TestWorkspace } from './support/workspace.js';

let workspace: TestWorkspace;
let dir: string;
let ctx: CliContext;
let log: string;
const originalPath = process.env.PATH;

beforeEach(async () => {
  // The Station creates and revokes the keys; the CLI keeps their values.
  workspace = await startWorkspace();
  dir = workspace.dir;
  ctx = workspace.ctx();
  log = join(dir, 'claude.log');
});

afterEach(async () => {
  process.env.PATH = originalPath;
  await workspace.stop();
});

function fakeClaude(): void {
  const bin = join(dir, 'bin');
  mkdirSync(bin);
  const script = join(bin, 'claude');
  writeFileSync(script, `#!/bin/sh\necho "$@" >> "${log}"\n`);
  chmodSync(script, 0o755);
  process.env.PATH = `${bin}:${originalPath}`;
}

const calls = () => (existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : []);
const connect = (client: string, remove = false) =>
  handleConnect({ type: 'connect', client, remove }, { ctx, options: options() });
const active = (name = 'claude-code') =>
  loadApiKeys(ctx.configPath).filter((k) => k.name === name && !k.revokedAt);

describe('connect', () => {
  it('[CLI-AC-5] registers the gateway with its own key, reuses it, and removes both', async () => {
    fakeClaude();

    const first = await connect('claude-code');
    expect(first.success).toBe(true);
    expect(active()).toHaveLength(1);
    const keyId = active()[0].id;
    expect(loadClientKey(ctx.configPath, 'claude-code')?.keyId).toBe(keyId);
    expect(calls()).toEqual([
      'mcp remove agentapps -s user',
      'mcp add agentapps -s user -- agentapps mcp claude-code',
    ]);
    // The raw key never reaches Claude Code's settings.
    expect(calls().join(' ')).not.toContain('aak_');

    await connect('claude-code');
    expect(active().map((k) => k.id)).toEqual([keyId]);

    rmSync(log);
    const removed = await connect('claude-code', true);
    expect(removed.success).toBe(true);
    expect(calls()).toEqual(['mcp remove agentapps -s user']);
    expect(active()).toHaveLength(0);
    expect(loadClientKey(ctx.configPath, 'claude-code')).toBeUndefined();
  });

  it('[CLI-AC-5] without claude on the PATH it creates the key and prints the command', async () => {
    const empty = join(dir, 'empty');
    mkdirSync(empty);
    process.env.PATH = empty;

    const result = await connect('claude-code');
    expect(result.success).toBe(true);
    expect(result.message).toContain(
      'claude mcp add agentapps -s user -- agentapps mcp claude-code',
    );
    expect(active()).toHaveLength(1);
  });

  it('[CLI-AC-9] any other name gets its own key and the MCP server entry, and claude is not run', async () => {
    fakeClaude();

    const first = await connect('cursor');
    expect(first.success).toBe(true);
    expect(active('cursor')).toHaveLength(1);
    const keyId = active('cursor')[0].id;
    expect(loadClientKey(ctx.configPath, 'cursor')?.keyId).toBe(keyId);
    const entry = JSON.parse((first.message ?? '').slice((first.message ?? '').indexOf('{')));
    expect(entry).toEqual({
      mcpServers: { agentapps: { command: 'agentapps', args: ['mcp', 'cursor'] } },
    });
    expect(first.message).not.toContain('aak_');
    expect(calls()).toEqual([]);

    await connect('cursor');
    expect(active('cursor').map((k) => k.id)).toEqual([keyId]);
    // Each name is its own Principal: Claude Code's key is untouched.
    expect(active('claude-code')).toHaveLength(0);

    const removed = await connect('cursor', true);
    expect(removed.success).toBe(true);
    expect(removed.message).toContain('settings of cursor');
    expect(active('cursor')).toHaveLength(0);
    expect(loadClientKey(ctx.configPath, 'cursor')).toBeUndefined();
    expect(calls()).toEqual([]);
  });

  it('[CLI-AC-9] a name that is not plain lowercase is refused and creates nothing', async () => {
    const result = await connect('My Agent');
    expect(result.success).toBe(false);
    expect(loadApiKeys(ctx.configPath)).toHaveLength(0);
  });

  it('connect grok-bot prints the MCP server to paste, and grokbot is the same key', async () => {
    fakeClaude();

    const first = await connect('grok-bot');
    expect(first.success).toBe(true);
    expect(active('grok-bot')).toHaveLength(1);
    expect(active('grokbot')).toHaveLength(0);
    const keyId = active('grok-bot')[0].id;
    expect(loadClientKey(ctx.configPath, 'grok-bot')?.keyId).toBe(keyId);

    const server = grokBotServer('grok-bot');
    expect(server.name).toBe('agentapps');
    expect(server.command.startsWith('/')).toBe(true);
    expect(server.args).toEqual(['mcp', 'grok-bot']);
    expect(server.env.PATH.split(delimiter)).toContain(dirname(process.execPath));
    expect(server.env.HOME.length).toBeGreaterThan(0);
    expect(first.message).toContain(formatGrokBotInstructions(server));
    expect(first.message).toContain(
      `Add a custom MCP server named agentapps with command ${server.command} and args ["mcp","grok-bot"].`,
    );
    expect(first.message).toContain('agentapps station start');
    expect(first.message).toContain('after a reboot');
    expect(first.message).not.toContain('aak_');
    // Grok Bot has no CLI to register with, and Claude Code is left alone.
    expect(calls()).toEqual([]);

    const again = await connect('grokbot');
    expect(again.success).toBe(true);
    expect(active('grok-bot').map((k) => k.id)).toEqual([keyId]);
    expect(again.message).toContain('["mcp","grok-bot"]');
    expect(active('claude-code')).toHaveLength(0);

    const removed = await connect('grok-bot', true);
    expect(removed.success).toBe(true);
    expect(removed.message).toContain(
      'Ask Grok Bot to remove the custom MCP server named "agentapps"',
    );
    expect(removed.message).toContain(`API key grok-bot revoked (${keyId})`);
    expect(active('grok-bot')).toHaveLength(0);
    expect(loadClientKey(ctx.configPath, 'grok-bot')).toBeUndefined();
    expect(calls()).toEqual([]);
  });
});

describe('the command printed for Grok Bot', () => {
  it('uses the agentapps symlink on PATH when it is the program now running', () => {
    const root = mkdtempSync(join(tmpdir(), 'agentapps-grok-'));
    try {
      const script = join(root, 'bin.js');
      writeFileSync(script, '#!/usr/bin/env node\n');
      const bin = join(root, 'bin');
      mkdirSync(bin);
      const link = join(bin, 'agentapps');
      symlinkSync(script, link);

      expect(
        resolveAgentappsCommand({
          executable: false,
          execPath: '/usr/bin/node',
          argv1: script,
          pathEnv: `${bin}${delimiter}/usr/bin`,
        }),
      ).toBe(link);

      // A different agentapps on PATH is not this process: print the script that is.
      expect(
        resolveAgentappsCommand({
          executable: false,
          execPath: '/usr/bin/node',
          argv1: script,
          pathEnv: '/usr/bin',
        }),
      ).toBe(script);

      expect(
        resolveAgentappsCommand({
          executable: true,
          execPath: '/home/box/.local/bin/agentapps',
          pathEnv: `${bin}${delimiter}/usr/bin`,
        }),
      ).toBe('/home/box/.local/bin/agentapps');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('includes the directory that contains node, once', () => {
    const root = mkdtempSync(join(tmpdir(), 'agentapps-node-'));
    try {
      writeFileSync(join(root, 'node'), '');
      expect(
        resolveNodeBinDir({ executable: false, execPath: '/usr/local/bin/node', pathEnv: '' }),
      ).toBe('/usr/local/bin');
      expect(
        resolveNodeBinDir({
          executable: true,
          execPath: '/opt/agentapps',
          pathEnv: root,
        }),
      ).toBe(root);

      const withNode = pathWithNode(`/usr/bin${delimiter}/bin`, '/usr/local/bin');
      expect(withNode.startsWith(`/usr/local/bin${delimiter}`)).toBe(true);
      expect(pathWithNode(withNode, '/usr/local/bin')).toBe(withNode);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
