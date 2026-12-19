import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { readmeText, sha256HexOfText, type Manifest } from '../manifest';
import { Markdown as LazyMarkdown, stripFrontMatter } from './index';
import { Markdown } from './Markdown';
import '../../test/patience';

afterEach(cleanup);

const FRONT = '---\nlicense: mit\nlanguage:\n- en\ntags:\n- text-generation\n- gguf\n---\n';
const BODY = '# SmolLM2\n\nA small model.\n\n- first real bullet\n';
const README = FRONT + BODY;

describe('README front matter is not rendered', () => {
  it('shows the body without the YAML keys or their bullet list', () => {
    const { container } = render(<Markdown>{README}</Markdown>);
    expect(screen.getByRole('heading', { level: 1, name: 'SmolLM2' })).toBeTruthy();
    const text = container.textContent ?? '';
    expect(text).not.toMatch(/license: mit|language:|tags:|text-generation/);
    expect(text).not.toContain('---');
    // The only list left is the README's own.
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['first real bullet']);
    expect(container.querySelector('hr')).toBeNull();
  });

  it('renders identically to the body alone', () => {
    const withFront = render(<Markdown>{README}</Markdown>).container.innerHTML;
    cleanup();
    expect(render(<Markdown>{BODY}</Markdown>).container.innerHTML).toBe(withFront);
  });

  it('still shows an unterminated block instead of hiding the whole README', () => {
    const { container } = render(<Markdown>{'---\nlicense: mit\n\n# Never closed\n'}</Markdown>);
    expect(container.textContent).toContain('license: mit');
    expect(screen.getByRole('heading', { name: 'Never closed' })).toBeTruthy();
  });

  it('keeps a thematic break that is not front matter', () => {
    const { container } = render(<Markdown>{'Intro\n\n---\n\nOutro\n'}</Markdown>);
    expect(container.querySelector('hr')).not.toBeNull();
    expect(container.textContent).toContain('Intro');
    expect(container.textContent).toContain('Outro');
  });

  it('does the same through the lazily loaded kit export', async () => {
    const { container } = render(<LazyMarkdown>{README}</LazyMarkdown>);
    expect(await screen.findByRole('heading', { level: 1, name: 'SmolLM2' })).toBeTruthy();
    expect(container.textContent).not.toMatch(/license: mit|tags:/);
  });
});

describe('README SHA-256 stays on the original text', () => {
  const manifestWith = (content: string, sha256: string) =>
    ({ readme: { uri: 'README.md', content, sha256 } }) as unknown as Manifest;

  it('verifies against the digest of the full text, front matter included, and returns it unmodified', () => {
    const verified = readmeText(manifestWith(README, sha256HexOfText(README)));
    expect(verified).toBe(README);
    expect(stripFrontMatter(verified ?? '')).toBe(BODY);
  });

  it('refuses a digest of the stripped body', () => {
    expect(sha256HexOfText(BODY)).not.toBe(sha256HexOfText(README));
    expect(readmeText(manifestWith(README, sha256HexOfText(BODY)))).toBeUndefined();
  });

  it('refuses a README whose front matter was altered even though the visible body is the same', () => {
    const altered = README.replace('license: mit', 'license: apache-2.0');
    expect(stripFrontMatter(altered)).toBe(BODY);
    expect(readmeText(manifestWith(altered, sha256HexOfText(README)))).toBeUndefined();
  });
});
