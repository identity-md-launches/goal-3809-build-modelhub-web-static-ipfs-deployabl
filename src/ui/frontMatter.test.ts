import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';
import { describe, expect, it } from 'vitest';
import { frontMatterEnd, hasFrontMatter, stripFrontMatter } from './frontMatter';

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const toHex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

describe('stripFrontMatter', () => {
  it('removes a leading YAML block and keeps the body byte for byte', () => {
    const text = '---\nlicense: mit\ntags:\n- gguf\n- text-generation\n---\n# Title\n\nBody.\n';
    expect(stripFrontMatter(text)).toBe('# Title\n\nBody.\n');
    expect(hasFrontMatter(text)).toBe(true);
    expect(frontMatterEnd(text)).toBe(text.indexOf('# Title'));
  });

  it('accepts CRLF line endings, trailing blanks on the fences and a byte-order mark', () => {
    expect(stripFrontMatter('---\r\na: 1\r\n---\r\nbody\r\n')).toBe('body\r\n');
    expect(stripFrontMatter('--- \t\na: 1\n---  \nbody')).toBe('body');
    expect(stripFrontMatter('\uFEFF---\na: 1\n---\nbody')).toBe('body');
  });

  it('removes only the first block, so a later thematic break survives', () => {
    expect(stripFrontMatter('---\na: 1\n---\nintro\n\n---\n\nmore\n')).toBe('intro\n\n---\n\nmore\n');
  });

  it.each([
    ['no front matter', '# Title\n\nBody.\n'],
    ['an empty README', ''],
    ['a fence that is not on the first line', '# Title\n\n---\nnot: front\n---\n'],
    ['an unterminated block', '---\nlicense: mit\n# never closed\n'],
    ['a blank line before the fence', '\n---\na: 1\n---\nbody'],
    ['an indented fence', ' ---\na: 1\n---\nbody'],
    ['four dashes', '----\na: 1\n----\nbody'],
    ['text after the opening fence', '---yaml\na: 1\n---\nbody'],
    ['text after the closing fence', '---\na: 1\n--- x\nbody'],
    ['a lone fence', '---\n'],
  ])('leaves %s unchanged', (_name, text) => {
    expect(stripFrontMatter(text)).toBe(text);
    expect(hasFrontMatter(text)).toBe(false);
    expect(frontMatterEnd(text)).toBe(0);
  });

  it('stays linear on a megabyte of unterminated metadata', () => {
    const text = `---\n${'key: value\n'.repeat(95_000)}`;
    const started = performance.now();
    expect(stripFrontMatter(text)).toBe(text);
    expect(performance.now() - started).toBeLessThan(2_000);
  });
});

/**
 * test/FrontMatter.t.sol holds the vectors `forge test` runs against the Solidity
 * reference (src/FrontMatter.sol). Running the same lines here keeps the browser
 * implementation and the reference from drifting apart.
 */
describe('parity with the Solidity reference vectors', () => {
  const source = readFileSync(resolve(process.cwd(), 'test/FrontMatter.t.sol'), 'utf8');
  const vectors = [...source.matchAll(/_vector\(hex"([0-9a-f]*)", (\d+)\);/g)]
    .map(([, hex, offset]) => ({ hex, offset: Number(offset) }));

  it('finds the vector list', () => {
    expect(vectors.length).toBeGreaterThanOrEqual(20);
    expect(vectors.some((vector) => vector.offset > 0)).toBe(true);
    expect(vectors.some((vector) => vector.offset === 0)).toBe(true);
  });

  it.each(vectors)('strips $offset bytes from 0x$hex', ({ hex, offset }) => {
    const bytes = new Uint8Array(hex.length / 2);
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = parseInt(hex.slice(2 * i, 2 * i + 2), 16);
    const body = encoder.encode(stripFrontMatter(decoder.decode(bytes)));
    expect(bytes.length - body.length).toBe(offset);
    // Compared as hex: the body is exactly the original bytes from `offset` on.
    expect(toHex(body)).toBe(hex.slice(2 * offset));
  });
});
