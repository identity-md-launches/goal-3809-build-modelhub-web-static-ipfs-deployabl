/**
 * Browser entry for test/visual/screenshots.mjs. It mounts the production `App`
 * with the end-to-end fixtures: an in-page RPC transport that answers the real
 * ABIs and a gateway that serves real CAR files, so the production verifier and
 * stylesheets run unchanged and no request leaves the page.
 */
import { createRoot } from 'react-dom/client';
import App from '../../src/App';
import '../../src/base.css';
import { openCache } from '../../src/storage';
import { buildFixtures, testSettings } from '../e2e/fixtures';

async function start() {
  const root = document.getElementById('root');
  if (!root) throw new Error('Missing application root');
  const fx = await buildFixtures();
  const cache = await openCache({ name: 'visual-fixtures' });
  createRoot(root).render(
    <App transport={fx.rpc()} fetch={fx.gateway()} cache={cache} settings={testSettings} />,
  );
}

void start();
