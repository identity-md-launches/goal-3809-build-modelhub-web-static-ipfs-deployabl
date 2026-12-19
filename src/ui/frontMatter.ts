/**
 * YAML front matter at the top of a README (the Hugging Face / Jekyll model-card
 * convention). It is metadata, not prose, so it is removed for display only.
 *
 * A block is recognised only when:
 *  - the text starts (after one optional byte-order mark) with a line that is
 *    exactly `---`, optionally followed by spaces or tabs, and ended by a newline;
 *  - a later line is again exactly `---` (same trailing whitespace allowance).
 * Lines may end in `\n` or `\r\n`. With no closing line nothing is removed, so an
 * unterminated block, or a document that merely opens with a thematic break,
 * is still shown in full rather than silently swallowed.
 *
 * Integrity is never computed here. The manifest's README SHA-256 is checked on
 * the original text (see `readmeText` in src/manifest) before anything is stripped.
 * `src/FrontMatter.sol` is the byte-level reference of the same rule; both are
 * checked against the vectors in `test/FrontMatter.t.sol`.
 */

const FENCE = /^---[ \t]*$/;

function isFence(text: string, start: number, end: number): boolean {
  const stop = end > start && text.charCodeAt(end - 1) === 0x0d ? end - 1 : end;
  return FENCE.test(text.slice(start, stop));
}

/** Index of the first character after the front matter block, or 0 when there is none. */
export function frontMatterEnd(text: string): number {
  const length = text.length;
  let pos = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  let newline = text.indexOf('\n', pos);
  if (newline === -1 || !isFence(text, pos, newline)) return 0;
  pos = newline + 1;
  while (pos < length) {
    newline = text.indexOf('\n', pos);
    const end = newline === -1 ? length : newline;
    if (isFence(text, pos, end)) return newline === -1 ? length : newline + 1;
    if (newline === -1) break;
    pos = newline + 1;
  }
  return 0;
}

/** True when `stripFrontMatter` would remove a block. */
export function hasFrontMatter(text: string): boolean {
  return frontMatterEnd(text) > 0;
}

/** The text without its leading front matter block; unchanged when there is none. */
export function stripFrontMatter(text: string): string {
  const end = frontMatterEnd(text);
  return end > 0 ? text.slice(end) : text;
}
