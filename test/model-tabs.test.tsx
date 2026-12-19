import 'fake-indexeddb/auto';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import App from '../src/App';
import { openCache } from '../src/storage';
import { declarations } from './css';
import { buildFixtures, IDS, README_ALPHA_FRONT_MATTER, readmeAlpha, testSettings, type Fixtures } from './e2e/fixtures';
import './patience';

let fx: Fixtures;
let sequence = 0;

beforeAll(async () => {
  fx = await buildFixtures();
});

afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
});

async function renderApp(hash: string) {
  window.history.replaceState(null, '', `/ipfs/preview/index.html${hash}`);
  const cache = await openCache({ name: `tabs-${(sequence += 1)}` });
  render(<App transport={fx.rpc()} fetch={fx.gateway()} cache={cache} settings={testSettings} />);
}

async function renderAt(hash: string) {
  await renderApp(hash);
  return screen.findByRole('navigation', { name: 'Model sections' });
}

describe('model route tabs', () => {
  it('renders three separate, styled tab links with the model card marked active', async () => {
    const nav = await renderAt(`#/model/${IDS.repoA}`);
    expect(nav.classList.contains('ui-tablist')).toBe(true);
    expect(nav.classList.contains('ui-kit')).toBe(true);

    const tabs = within(nav).getAllByRole('link');
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Model card', 'Files', 'Reputation']);
    for (const tab of tabs) {
      expect(tab.classList.contains('ui-tab')).toBe(true);
      // Real links: reachable with Tab and activated with Enter, no tabindex tricks.
      expect(tab.getAttribute('href')).toMatch(/^#\/model\/0x[0-9a-f]{64}/);
      expect(tab.hasAttribute('tabindex')).toBe(false);
    }
    expect(tabs.map((tab) => tab.getAttribute('aria-current'))).toEqual(['page', null, null]);
  });

  it.each([
    ['files', 'Files'],
    ['reputation', 'Reputation'],
  ])('marks only the %s tab on its route and keeps the selected commit in every link', async (path, label) => {
    const nav = await renderAt(`#/model/${IDS.repoA}/${path}?commit=${IDS.commitA1}`);
    const tabs = within(nav).getAllByRole('link');
    const current = tabs.filter((tab) => tab.getAttribute('aria-current') === 'page');
    expect(current.map((tab) => tab.textContent)).toEqual([label]);
    for (const tab of tabs) expect(tab.getAttribute('href')).toContain(`commit=${IDS.commitA1}`);
  });

  it('can be focused from the keyboard', async () => {
    const nav = await renderAt(`#/model/${IDS.repoA}/files`);
    const files = within(nav).getByRole('link', { name: 'Files' });
    files.focus();
    expect(document.activeElement).toBe(files);
  });

  it('does not render the tab list on routes that are not a model', async () => {
    await renderApp('#/staking');
    await screen.findAllByText(/Frozen/);
    expect(screen.queryByRole('navigation', { name: 'Model sections' })).toBeNull();
  });
});

describe('model route tab styles', () => {
  it('lays the tabs out in a row with a gap, so the labels cannot run together', () => {
    const list = declarations('src/ui/ui.css', '.ui-tablist');
    expect(list.display).toBe('flex');
    expect(list.gap).toBe('.375rem');
    const tab = declarations('src/ui/ui.css', '.ui-tab');
    expect(tab.border).toContain('1px solid');
    expect(tab.padding).toBeTruthy();
    expect(tab['min-height']).toBe('44px');
    expect(declarations('src/ui/ui.css', 'a.ui-tab').display).toBe('inline-flex');
  });

  it('marks the active route tab exactly like a selected ui-tabs tab', () => {
    const selected = declarations('src/ui/ui.css', ".ui-tab[aria-selected='true']");
    const current = declarations('src/ui/ui.css', ".ui-tab[aria-current='page']");
    expect(current).toEqual(selected);
    expect(current['border-color']).toBe('var(--lime)');
    expect(current['box-shadow']).toContain('var(--lime)');
  });

  it('draws a visible focus ring that fits inside the tab list padding', () => {
    const focus = declarations('src/ui/ui.css', '.ui-tablist .ui-tab:focus-visible');
    expect(focus.outline).toBe('2px solid var(--lime)');
    expect(focus['outline-offset']).toBe('2px');
    // 2px ring + 2px offset = 4px, inside the 6px (.375rem) padding of the scrolling list.
    expect(declarations('src/ui/ui.css', '.ui-tablist').padding).toMatch(/^\.375rem/);
  });
});

describe('model card README through the app', () => {
  it('verifies the README with its front matter and renders only the body', async () => {
    await renderAt(`#/model/${IDS.repoA}`);
    expect(await screen.findByRole('heading', { name: 'Alpha base' })).toBeTruthy();
    expect(screen.getByText(/Verified README text/)).toBeTruthy();
    expect(screen.getByText(/Verified against the manifest's README SHA-256/)).toBeTruthy();
    expect(screen.getByText(/YAML front matter is hidden/)).toBeTruthy();
    const page = document.body.textContent ?? '';
    expect(readmeAlpha.startsWith(README_ALPHA_FRONT_MATTER)).toBe(true);
    expect(page).not.toContain('fixture-front-matter-tag');
    expect(page).not.toContain('pipeline_tag');
  });

  it('does not claim hidden front matter for a README without any', async () => {
    await renderAt(`#/model/${IDS.repoB}`);
    expect(await screen.findByRole('heading', { name: 'Alpha finetune' })).toBeTruthy();
    expect(screen.queryByText(/YAML front matter is hidden/)).toBeNull();
  });
});
