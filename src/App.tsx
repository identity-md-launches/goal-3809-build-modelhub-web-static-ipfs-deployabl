import { useEffect, useState } from 'react';
import { settings } from './settings';

type Route = 'explorer' | 'staking';

function currentRoute(): Route {
  return window.location.hash.replace(/^#\/?/, '').split('/')[0] === 'staking' ? 'staking' : 'explorer';
}

export default function App() {
  const [route, setRoute] = useState<Route>(currentRoute);

  useEffect(() => {
    const onHashChange = () => setRoute(currentRoute());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#/" aria-label="ModelHub home" onClick={(event) => { event.preventDefault(); window.location.hash = '#/'; }}>
          <span className="brand-mark" aria-hidden="true">M</span>
          <span>modelhub<span className="brand-period">.</span></span>
        </a>
        <nav aria-label="Main navigation">
          <a href="#/" aria-current={route === 'explorer' ? 'page' : undefined} onClick={(event) => { event.preventDefault(); window.location.hash = '#/'; }}>Explore</a>
          <a href="#/staking" aria-current={route === 'staking' ? 'page' : undefined} onClick={(event) => { event.preventDefault(); window.location.hash = '#/staking'; }}>Staking</a>
        </nav>
        <div className="network-pill"><span className="status-dot" /> Sepolia <span className="chain-id">{settings.chainId}</span></div>
      </header>

      <main>
        {route === 'staking' ? (
          <section className="staking-page" aria-labelledby="page-title">
            <p className="eyebrow">NETWORK · ETHEREUM SEPOLIA</p>
            <h1 id="page-title">Security staking</h1>
            <p className="intro">Read-only contract context for the model registry security system.</p>
            <div className="frozen-notice" role="status">
              <span aria-hidden="true">◈</span>
              <strong>Frozen (v1 held): REL-01, same-commit voting, SS-02, SS-06</strong>
            </div>
            <div className="empty-panel">
              <span className="panel-icon" aria-hidden="true">◇</span>
              <h2>Staking data will appear here</h2>
              <p>This shell makes no live network requests. Contract details will be added with the read-only data views.</p>
            </div>
          </section>
        ) : (
          <section className="explorer-page" aria-labelledby="page-title">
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
            <div className="section-heading">
              <div><p className="eyebrow">MODEL REGISTRY</p><h2>Explore models</h2></div>
              <span className="read-only">Read-only · Sepolia</span>
            </div>
            <div className="empty-panel explorer-empty">
              <span className="panel-icon" aria-hidden="true">⌕</span>
              <h3>No model records loaded</h3>
              <p>Model listings will appear here once the registry reader is connected.</p>
            </div>
          </section>
        )}
      </main>
      <footer><span>MODELHUB</span><span>Read-only · Ethereum Sepolia</span></footer>
    </div>
  );
}
