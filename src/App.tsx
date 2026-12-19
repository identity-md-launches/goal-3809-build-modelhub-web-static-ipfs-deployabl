import { useEffect, useState } from 'react';
import type { Transport } from 'viem';
import { createHub, HubProvider, type Hub } from './data';
import { settings as defaultSettings, type Settings } from './settings';
import { openCache, type Cache } from './storage';
import { AsyncState, formatRoute, Notice, useRoute, type ModelTab, type Route } from './ui';
import ExplorerView from './views/explorer';
import ModelCardView, { CommitView } from './views/card';
import FilesView from './views/files';
import ReputationView from './views/reputation';
import StakingView from './views/staking';

/**
 * Application options. Production renders `<App />`, which opens IndexedDB and
 * reads Sepolia through viem's HTTP transport. The remaining fields are test
 * seams: an RPC transport, a gateway fetch, a pre-opened cache, and settings.
 */
export interface AppOptions {
  readonly transport?: Transport;
  readonly fetch?: typeof globalThis.fetch;
  readonly cache?: Cache;
  readonly settings?: Settings;
}

type HubState = { status: 'opening' } | { status: 'ready'; hub: Hub } | { status: 'failed' };

const MODEL_TABS: readonly { readonly tab: ModelTab; readonly label: string }[] = [
  { tab: 'card', label: 'Model card' },
  { tab: 'files', label: 'Files' },
  { tab: 'reputation', label: 'Reputation' },
];

/** Open the cache and build the hub once per option set. Closes a cache it opened. */
function useHubState({ transport, fetch, cache, settings: config = defaultSettings }: AppOptions): HubState {
  const [state, setState] = useState<HubState>({ status: 'opening' });

  useEffect(() => {
    let active = true;
    let owned: Cache | undefined;
    (async () => {
      try {
        const store = cache ?? await openCache();
        if (!active) {
          if (!cache) store.close();
          return;
        }
        owned = cache ? undefined : store;
        setState({ status: 'ready', hub: createHub({ settings: config, cache: store, transport, fetch }) });
      } catch {
        if (active) setState({ status: 'failed' });
      }
    })();
    return () => {
      active = false;
      owned?.close();
      owned = undefined;
    };
  }, [cache, config, transport, fetch]);

  return state;
}

function Header({ route, chainId }: { route: Route; chainId: number }) {
  return (
    <header className="topbar">
      <a className="brand" href="#/" aria-label="ModelHub home">
        <span className="brand-mark" aria-hidden="true">M</span>
        <span>modelhub<span className="brand-period">.</span></span>
      </a>
      <nav aria-label="Main navigation">
        <a href="#/" aria-current={route.kind === 'explorer' ? 'page' : undefined}>Explore</a>
        <a href="#/staking" aria-current={route.kind === 'staking' ? 'page' : undefined}>Staking</a>
      </nav>
      <div className="network-pill"><span className="status-dot" /> Sepolia <span className="chain-id">{chainId}</span></div>
    </header>
  );
}

function Hero() {
  return (
    <div className="hero">
      <div className="hero-copy">
        <p className="eyebrow">OPEN MODELS · OPEN NETWORK</p>
        <h1 id="page-title" aria-label="Models, without the gatekeepers.">Models, without<br />the gatekeepers.</h1>
        <p className="intro">A community model registry on Ethereum Sepolia. Browse open model records and their lineage.</p>
        <div className="registry-label"><span className="status-dot" /> registry: ownerless</div>
      </div>
      <div className="hero-art" aria-hidden="true">
        <div className="orbit orbit-one" /><div className="orbit orbit-two" />
        <div className="core">M</div><span className="node node-a" /><span className="node node-b" /><span className="node node-c" />
      </div>
    </div>
  );
}

function ModelPage({ route }: { route: Extract<Route, { kind: 'model' }> }) {
  const { repoId, tab, commit } = route;
  return (
    <section className="model-page" aria-label="Model">
      <nav aria-label="Model sections" className="ui-kit ui-tablist model-tabs">
        {MODEL_TABS.map(({ tab: id, label }) => (
          <a
            key={id}
            className="ui-tab"
            href={formatRoute({ kind: 'model', repoId, tab: id, commit })}
            aria-current={id === tab ? 'page' : undefined}
          >
            {label}
          </a>
        ))}
      </nav>
      {tab === 'card' && <ModelCardView repoId={repoId} commit={commit} />}
      {tab === 'files' && <FilesView repoId={repoId} commit={commit} />}
      {tab === 'reputation' && <ReputationView repoId={repoId} commit={commit} />}
    </section>
  );
}

function NotFound({ hash }: { hash: string }) {
  return (
    <section className="not-found" aria-labelledby="not-found-title">
      <p className="eyebrow">NOT FOUND</p>
      <h1 id="not-found-title">Page not found</h1>
      <p className="intro">No view matches <code>{hash || '#/'}</code>.</p>
      <a href="#/">Back to explore</a>
    </section>
  );
}

function Page({ route }: { route: Route }) {
  switch (route.kind) {
    case 'explorer':
      return (
        <section className="explorer-page" aria-labelledby="page-title">
          <Hero />
          <ExplorerView query={route.query} />
        </section>
      );
    case 'model':
      return <ModelPage route={route} />;
    case 'commit':
      return <CommitView commitHash={route.commitHash} />;
    case 'staking':
      return <StakingView />;
    case 'notFound':
      return <NotFound hash={route.hash} />;
  }
}

export default function App(options: AppOptions = {}) {
  const route = useRoute();
  const state = useHubState(options);
  const chainId = (options.settings ?? defaultSettings).chainId;

  return (
    <div className="app-shell">
      <Header route={route} chainId={chainId} />
      <main>
        {state.status === 'opening' && <AsyncState status="loading" message="Opening hub…" />}
        {state.status === 'failed' && (
          <Notice tone="warning" title="Hub unavailable">
            This browser could not open the local cache. Reload the page to try again.
          </Notice>
        )}
        {state.status === 'ready' && (
          <HubProvider hub={state.hub}>
            <Page route={route} />
          </HubProvider>
        )}
      </main>
      <footer><span>MODELHUB</span><span>Read-only · Ethereum Sepolia</span></footer>
    </div>
  );
}
