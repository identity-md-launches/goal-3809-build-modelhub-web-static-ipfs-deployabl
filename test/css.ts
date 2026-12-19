import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';

/**
 * jsdom applies no stylesheet, so layout rules are checked two ways: these
 * declaration lookups in unit tests, and real measurements in Chromium by
 * test/visual/screenshots.mjs. Comments are ignored and rules inside @media
 * blocks are included; for a repeated property the first declaration wins.
 */
export function declarations(file: string, selector: string): Record<string, string> {
  const css = readFileSync(resolve(process.cwd(), file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const merged: Record<string, string> = {};
  for (const [, selectors, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const list = selectors.split(',').map((item) => item.trim());
    if (!list.includes(selector)) continue;
    for (const line of body.split(';')) {
      const at = line.indexOf(':');
      if (at > 0) merged[line.slice(0, at).trim()] ??= line.slice(at + 1).trim();
    }
  }
  return merged;
}
