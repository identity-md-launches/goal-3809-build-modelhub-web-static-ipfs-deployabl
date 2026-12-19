import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SlugWithOwner } from '../src/ui';
import { declarations } from './css';

afterEach(cleanup);

const OWNER = '0x4b91078b2374c956A65F7Af0999CaE0a935E6821' as const;
const REPO = '0x60b4db8204edba600219df0d07243a9edca6b897717d8c58a498263a15c878ee' as const;
const SLUG = 'archive/huggingfacetb/smollm2-135m-instruct';
const HINT = 'slugs are first-come and prove nothing';

describe('model card header markup', () => {
  it('puts the slug, the owner address and the warning on three separate lines', () => {
    const { container } = render(<SlugWithOwner slug={SLUG} owner={OWNER} repoId={REPO} headingLevel={1} />);
    const root = container.querySelector('.ui-slug-with-owner');
    expect(root).not.toBeNull();
    const lines = [...(root?.children ?? [])];
    expect(lines.map((line) => line.className)).toEqual(['ui-slug-line', 'ui-owner', 'ui-slug-hint']);

    // Only the slug is the page heading: heading typography cannot reach the other two lines.
    const heading = screen.getByRole('heading', { level: 1 });
    expect(heading).toBe(lines[0]);
    expect(heading.textContent).toBe(SLUG);
    expect(within(heading).getByRole('link', { name: SLUG }).getAttribute('href')).toBe(`#/model/${REPO}`);
    expect(heading.textContent).not.toContain(OWNER);
    expect(heading.textContent).not.toContain(HINT);

    // The full address, unshortened, in a monospace identifier element.
    const address = lines[1].querySelector('code.ui-identifier');
    expect(address?.textContent).toBe(OWNER);

    // The warning is a block of its own and describes the slug link.
    expect(lines[2].tagName).toBe('P');
    expect(lines[2].textContent).toBe(HINT);
    expect(within(heading).getByRole('link').getAttribute('aria-describedby')).toBe(lines[2].id);
  });

  it('uses a plain line instead of a heading inside lists such as the explorer', () => {
    const { container } = render(<SlugWithOwner slug={SLUG} owner={OWNER} repoId={REPO} />);
    expect(screen.queryByRole('heading')).toBeNull();
    expect(container.querySelector('div.ui-slug-line a.ui-slug')?.textContent).toBe(SLUG);
    expect(container.querySelector('p.ui-slug-hint')?.textContent).toBe(HINT);
  });
});

describe('model card header styles', () => {
  it('resets the page heading tracking everywhere in the kit', () => {
    // base.css gives h1 a -2.9px letter-spacing, which made the small text overlap.
    expect(declarations('src/base.css', 'h1')['letter-spacing']).toMatch(/^-/);
    expect(declarations('src/ui/ui.css', '.ui-kit')['letter-spacing']).toBe('normal');
    expect(declarations('src/ui/ui.css', '.ui-slug-line')['letter-spacing']).toBe('normal');
    expect(declarations('src/ui/ui.css', '.ui-slug-line').font).toBe('inherit');
    expect(declarations('src/views/card/card.css', '.model-card-title')['letter-spacing']).toBe('normal');
  });

  it('lets the slug wrap', () => {
    const slug = declarations('src/ui/ui.css', '.ui-slug');
    expect(slug['overflow-wrap']).toBe('anywhere');
    expect(slug['max-width']).toBe('100%');
    expect(slug['white-space']).toBeUndefined();
  });

  it('shows the address in monospace with normal letter spacing, wrapping when narrow', () => {
    const identifier = declarations('src/ui/ui.css', '.ui-identifier');
    expect(identifier['font-family']).toMatch(/monospace$/);
    expect(identifier['letter-spacing']).toBe('normal');
    expect(identifier['overflow-wrap']).toBe('anywhere');
  });

  it('stacks the three lines and gives the warning the full width', () => {
    const root = declarations('src/ui/ui.css', '.ui-slug-with-owner');
    expect(root.display).toBe('flex');
    expect(root['flex-direction']).toBe('column');
    const hint = declarations('src/ui/ui.css', '.ui-slug-hint');
    expect(hint.display).toBe('block');
    expect(hint.width).toBe('100%');
  });

  it('keeps the chain badge on one line and lets the top bar wrap on phones', () => {
    const pill = declarations('src/base.css', '.network-pill');
    expect(pill['white-space']).toBe('nowrap');
    expect(pill.flex).toBe('0 0 auto');
    expect(declarations('src/base.css', '.topbar')['flex-wrap']).toBe('wrap');
    expect(declarations('src/base.css', '.topbar nav').order).toBe('3');
  });
});
