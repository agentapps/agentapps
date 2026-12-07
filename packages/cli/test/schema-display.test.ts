/**
 * Union JSON Schema types (`type: ["string", "number"]`) and object cells
 * in the human table renderer.
 *
 * `tools --verbose` used to throw `type.padEnd is not a function` for a union,
 * and a nested object in a table cell rendered as `[object Object]`.
 */

import { describe, expect, it } from 'vitest';
import { formatSchemaType, formatUsage } from '../src/commands/tool.js';
import { formatParameters } from '../src/commands/tools.js';
import { HumanRenderer } from '../src/render/index.js';

/** open-meteo `search-locations`: `name` accepts a place name or a postal code. */
const SEARCH_LOCATIONS = {
  type: 'object',
  properties: {
    name: {
      type: ['string', 'number'],
      description: 'Place name or postal code',
    },
    count: {
      type: 'integer',
      description: 'Maximum number of results',
    },
    countryCode: { type: 'string', description: 'ISO 3166-1 alpha-2 code' },
    note: { description: 'No type declared' },
    meta: { type: { not: 'a string' }, description: { text: 'not a string' } },
  },
  required: ['name'],
};

describe('JSON Schema type labels', () => {
  it('renders a union type as a string label', () => {
    expect(formatSchemaType({ type: ['string', 'number'] })).toBe('string|number');
    expect(formatSchemaType({ type: ['string', 'null'] })).toBe('string|null');
    expect(formatSchemaType({ type: 'integer' })).toBe('integer');
  });

  it('falls back when type is missing, blank, or an empty union', () => {
    expect(formatSchemaType({}, 'any')).toBe('any');
    expect(formatSchemaType({ type: '' }, 'any')).toBe('any');
    expect(formatSchemaType({ type: '   ' }, 'any')).toBe('any');
    expect(formatSchemaType({ type: [] }, 'string')).toBe('string');
    expect(formatSchemaType(undefined, 'string')).toBe('string');
    expect(formatSchemaType(null, 'string')).toBe('string');
  });

  it('stringifies a type that is neither a string nor an array of strings', () => {
    expect(formatSchemaType({ type: { not: 'a string' } })).toBe('{"not":"a string"}');
    expect(formatSchemaType({ type: 1 })).toBe('1');
    expect(formatSchemaType({ type: ['string', { const: 1 }] })).toBe('string|{"const":1}');
  });

  it('uses the label in the usage line, with string as the default', () => {
    expect(formatUsage(SEARCH_LOCATIONS)).toBe(
      'name:<string|number> count:<integer>? countryCode:<string>? note:<string>? meta:<{"not":"a string"}>?',
    );
    expect(formatUsage(undefined)).toBe('');
    expect(formatUsage({})).toBe('');
  });

  it('pads union types in the verbose parameter list without throwing', () => {
    const formatted = formatParameters(SEARCH_LOCATIONS);
    const line = (type: string, req: 'required' | 'optional', desc: string) =>
      `${type.padEnd(8)} ${req.padEnd(8)} ${desc}`;
    expect(formatted.name).toBe(line('string|number', 'required', 'Place name or postal code'));
    expect(formatted.count).toBe(line('integer', 'optional', 'Maximum number of results'));
    expect(formatted.countryCode).toBe(line('string', 'optional', 'ISO 3166-1 alpha-2 code'));
    expect(formatted.note).toBe(line('any', 'optional', 'No type declared'));
    // A non-string description must not become `[object Object]`.
    expect(formatted.meta).toBe(line('{"not":"a string"}', 'optional', ''));
    expect(formatted.meta).not.toContain('[object Object]');
    expect(formatParameters(undefined)).toEqual({ '(none)': '' });
    expect(formatParameters({ type: 'object', properties: {} })).toEqual({ '(none)': '' });
  });
});

describe('human table cells', () => {
  it('renders an object cell as key-value lines, not [object Object]', () => {
    const renderer = new HumanRenderer({ colors: { enabled: false } });
    const out = renderer.render({
      success: true,
      data: [
        {
          name: 'greet',
          description: 'Greet a person by name.',
          parameters: {
            name: 'string   required Name of the person to greet',
            language: 'string   optional Language for the greeting',
          },
        },
      ],
    });
    expect(out).not.toContain('[object Object]');
    expect(out).not.toContain('{"name"');
    expect(out).toContain('greet');
    expect(out).toContain('name: string   required Name of the person to greet');
    expect(out).toContain('language: string   optional Language for the greeting');
    // Each field is its own line, so the second parameter is not on the name row.
    const nameLine = out.split('\n').find((line) => line.includes('name: string'));
    expect(nameLine).toBeDefined();
    expect(nameLine).not.toContain('language:');
  });

  it('renders a nested object cell as JSON', () => {
    const renderer = new HumanRenderer({ colors: { enabled: false } });
    const out = renderer.render({
      success: true,
      data: [{ name: 'greet', parameters: { meta: { a: 1 } } }],
    });
    expect(out).not.toContain('[object Object]');
    expect(out).toContain('{"meta":{"a":1}}');
  });

  it('keeps a string-only table on one line per row', () => {
    const renderer = new HumanRenderer({ colors: { enabled: false }, width: 80 });
    const out = renderer.render({
      success: true,
      data: [{ Tool: 'greet', Description: 'Say hello.' }],
    });
    expect(out).toContain('greet');
    expect(out.split('\n')).toHaveLength(3);
  });
});
