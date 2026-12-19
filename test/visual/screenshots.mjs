#!/usr/bin/env node
// Playwright screenshots and layout checks of the explorer, model card and files
// views at 1280px and 390px, rendered from fixtures (no RPC, no gateway, no network).
//
//   npm install --no-save playwright@1 && npx playwright install chromium
//   node test/visual/screenshots.mjs            # writes docs/screenshots/*.png
//   node test/visual/screenshots.mjs --check    # layout checks only, writes nothing
//
// Playwright is not a dependency of the site, so it is installed on demand and
// never added to package.json. The script exits 1 if any layout check fails.
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const shotsDir = join(root, 'docs', 'screenshots');
const checkOnly = process.argv.includes('--check');
const ORIGIN = 'https://modelhub.test';
const PREFIX = '/ipfs/preview/'; // a nested path, as on an IPFS gateway
const REPO_A = `0x${'a1'.padStart(64, '0')}`;
const LIME = 'rgb(197, 242, 119)';
const VIEWPORTS = [{ width: 1280, height: 800 }, { width: 390, height: 844 }];
const VIEWS = [
  { name: 'explorer', hash: '#/', ready: 'text=alpha-finetune' },
  { name: 'model-card', hash: `#/model/${REPO_A}`, ready: 'text=Verified README text.' },
  { name: 'files', hash: `#/model/${REPO_A}/files`, ready: 'text=alpha-q4.gguf' },
];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };

function loadPlaywright() {
  const require = createRequire(import.meta.url);
  try {
    return require('playwright');
  } catch {
    console.error('Playwright is not installed. Run: npm install --no-save playwright@1 && npx playwright install chromium');
    process.exit(2);
  }
}

/** Measurements taken inside the page; every value is plain data. */
function measure() {
  const rect = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
  };
  const style = (el, ...props) => {
    if (!el) return null;
    const computed = getComputedStyle(el);
    return Object.fromEntries(props.map((prop) => [prop, computed.getPropertyValue(prop)]));
  };
  const title = document.querySelector('.model-card-title') ?? document.querySelector('.ui-slug-with-owner');
  const slug = title?.querySelector('.ui-slug');
  const address = title?.querySelector('.ui-owner code.ui-identifier');
  const hint = title?.querySelector('.ui-slug-hint');
  const tabs = [...document.querySelectorAll('nav[aria-label="Model sections"] a')];
  return {
    viewport: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
    text: document.body.innerText,
    pill: rect(document.querySelector('.network-pill')),
    chainId: rect(document.querySelector('.network-pill .chain-id')),
    slug: rect(slug),
    slugStyle: style(slug, 'letter-spacing', 'font-size', 'line-height'),
    slugLines: slug ? slug.getClientRects().length : 0,
    address: rect(address),
    addressText: address?.textContent ?? null,
    addressStyle: style(address, 'letter-spacing', 'font-family', 'font-size'),
    hint: rect(hint),
    hintStyle: style(hint, 'letter-spacing', 'display'),
    tabs: tabs.map((tab) => ({
      label: tab.textContent,
      current: tab.getAttribute('aria-current'),
      rect: rect(tab),
      style: style(tab, 'border-top-color', 'border-top-width', 'color', 'padding-left'),
    })),
  };
}

const problems = [];
function check(where, condition, message) {
  if (!condition) problems.push(`${where}: ${message}`);
}
const normalSpacing = (value) => value === 'normal' || value === '0px';

function checkCommon(where, m) {
  check(where, m.scrollWidth <= m.viewport, `page is ${m.scrollWidth}px wide in a ${m.viewport}px viewport`);
  check(where, m.pill && m.pill.left >= 0 && m.pill.right <= m.viewport,
    `chain badge is clipped (right edge ${m.pill?.right}, viewport ${m.viewport})`);
  check(where, m.chainId && m.chainId.right <= m.viewport && m.chainId.width > 0, 'chain id is clipped');
  check(where, /Sepolia\s*11155111/.test(m.text), 'chain badge text missing');
}

function checkHeader(where, m) {
  check(where, m.slug && m.address && m.hint, 'slug, owner address or warning is missing');
  if (!m.slug || !m.address || !m.hint) return;
  // Three lines, top to bottom, with no vertical overlap.
  check(where, m.slug.bottom <= m.address.top + 0.5, 'slug overlaps the owner address');
  check(where, m.address.bottom <= m.hint.top + 0.5, 'owner address overlaps the warning');
  for (const [name, r] of [['slug', m.slug], ['address', m.address], ['warning', m.hint]]) {
    check(where, r.left >= 0 && r.right <= m.viewport + 0.5, `${name} leaves the viewport`);
    check(where, r.height >= 10, `${name} is squashed (${r.height}px tall)`);
  }
  check(where, normalSpacing(m.slugStyle['letter-spacing']), `slug letter-spacing is ${m.slugStyle['letter-spacing']}`);
  check(where, normalSpacing(m.addressStyle['letter-spacing']), `address letter-spacing is ${m.addressStyle['letter-spacing']}`);
  check(where, normalSpacing(m.hintStyle['letter-spacing']), `warning letter-spacing is ${m.hintStyle['letter-spacing']}`);
  check(where, /monospace/.test(m.addressStyle['font-family']), `address font is ${m.addressStyle['font-family']}`);
  check(where, /^0x[0-9a-fA-F]{40}$/.test(m.addressText ?? ''), 'owner address is not shown in full');
  check(where, m.hintStyle.display === 'block', 'warning is not a block of its own');
  // A full address needs about 8.4px a character at 14px monospace: readable means at least that wide or wrapped.
  check(where, m.address.width >= 150, `address is only ${m.address.width}px wide`);
}

function checkTabs(where, m, active) {
  check(where, m.tabs.length === 3, `expected 3 tabs, found ${m.tabs.length}`);
  check(where, m.tabs.map((tab) => tab.label).join('|') === 'Model card|Files|Reputation', 'tab labels changed');
  for (let i = 0; i < m.tabs.length; i += 1) {
    const tab = m.tabs[i];
    check(where, tab.rect.height >= 44, `tab "${tab.label}" is ${tab.rect.height}px tall`);
    check(where, parseFloat(tab.style['border-top-width']) >= 1 && parseFloat(tab.style['padding-left']) >= 8,
      `tab "${tab.label}" is unstyled`);
    if (i > 0) {
      const gap = tab.rect.left - m.tabs[i - 1].rect.right;
      check(where, gap >= 4, `tabs "${m.tabs[i - 1].label}" and "${tab.label}" run together (gap ${gap}px)`);
    }
    const isActive = tab.label === active;
    check(where, (tab.current === 'page') === isActive, `aria-current is wrong on "${tab.label}"`);
    check(where, (tab.style['border-top-color'] === LIME) === isActive && (tab.style.color === LIME) === isActive,
      `active marking is wrong on "${tab.label}"`);
  }
}

async function checkFocus(where, page) {
  // Move keyboard focus to a tab the way a user does and read the ring.
  await page.locator('nav[aria-label="Model sections"] a').nth(1).focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  const ring = await page.evaluate(() => {
    const el = document.activeElement;
    const computed = getComputedStyle(el);
    const list = el.closest('.ui-tablist').getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return {
      label: el.textContent, focusVisible: el.matches(':focus-visible'), style: computed.outlineStyle,
      width: parseFloat(computed.outlineWidth), offset: parseFloat(computed.outlineOffset), color: computed.outlineColor,
      room: Math.min(r.left - list.left, r.top - list.top),
    };
  });
  check(where, ring.label === 'Files' && ring.focusVisible, 'keyboard focus did not reach the Files tab');
  check(where, ring.style === 'solid' && ring.width >= 2 && ring.color === LIME, `focus ring is ${ring.width}px ${ring.style} ${ring.color}`);
  check(where, ring.width + ring.offset <= ring.room + 0.5, `focus ring (${ring.width + ring.offset}px) is clipped by the tab list (${ring.room}px)`);
  await page.evaluate(() => document.activeElement.blur());
}

const { chromium } = loadPlaywright();
const outDir = mkdtempSync(join(tmpdir(), 'modelhub-visual-'));
let browser;
try {
  await build({
    root, base: './', logLevel: 'silent',
    build: { outDir, emptyOutDir: true, rollupOptions: { input: join(root, 'test', 'visual', 'index.html') } },
  });
  if (!checkOnly) mkdirSync(shotsDir, { recursive: true });
  browser = await chromium.launch({ args: ['--no-sandbox', '--force-color-profile=srgb', '--font-render-hinting=none'] });

  for (const viewport of VIEWPORTS) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1, colorScheme: 'dark', reducedMotion: 'reduce' });
    const refused = [];
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url());
      const file = normalize(join(outDir, decodeURIComponent(url.pathname.slice(PREFIX.length))));
      if (url.origin !== ORIGIN || !url.pathname.startsWith(PREFIX) || !file.startsWith(outDir + sep)) {
        refused.push(url.href);
        return route.abort();
      }
      try {
        return route.fulfill({ status: 200, contentType: TYPES[extname(file)] ?? 'application/octet-stream', body: readFileSync(file) });
      } catch {
        return route.fulfill({ status: 404, body: 'not found' });
      }
    });

    for (const view of VIEWS) {
      const where = `${view.name}@${viewport.width}`;
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.goto(`${ORIGIN}${PREFIX}test/visual/index.html${view.hash}`);
      await page.locator(view.ready).first().waitFor({ timeout: 30_000 });
      await page.waitForTimeout(250);

      const m = await page.evaluate(measure);
      checkCommon(where, m);
      if (view.name === 'explorer') {
        checkHeader(where, m);
      } else {
        checkTabs(where, m, view.name === 'files' ? 'Files' : 'Model card');
        await checkFocus(where, page);
      }
      if (view.name === 'model-card') {
        checkHeader(where, m);
        check(where, m.text.includes('Alpha base') && m.text.includes('YAML front matter is hidden'), 'README body or front matter note missing');
        check(where, !m.text.includes('fixture-front-matter-tag') && !m.text.includes('pipeline_tag'), 'front matter is rendered');
        check(where, !m.text.includes('Model cardFilesReputation'), 'tab labels run together');
      }
      check(where, errors.length === 0, `page errors: ${errors.join('; ')}`);
      if (!checkOnly) await page.screenshot({ path: join(shotsDir, `${view.name}-${viewport.width}.png`), fullPage: true });
      console.log(`${problems.some((p) => p.startsWith(where)) ? 'FAIL' : 'ok  '} ${where}`);
      await page.close();
    }
    check(`viewport ${viewport.width}`, refused.length === 0, `requests left the fixture origin: ${refused.join(', ')}`);
    await context.close();
  }
} finally {
  await browser?.close();
  rmSync(outDir, { recursive: true, force: true });
}

if (problems.length) {
  for (const problem of problems) console.error(problem);
  console.error(`FAIL: ${problems.length} layout problem(s)`);
  process.exit(1);
}
console.log(checkOnly ? 'OK: layout checks passed' : `OK: layout checks passed, screenshots in ${shotsDir}`);
