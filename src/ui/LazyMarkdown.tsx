import { Component, lazy, Suspense } from 'react';
import type { ReactNode } from 'react';
import type { MarkdownProps } from './Markdown';

// react-markdown and remark-gfm are only needed once a verified README is shown,
// so they load as a separate chunk instead of sitting in the entry bundle.
const Renderer = lazy(() => import('./Markdown').then((module) => ({ default: module.Markdown })));

/** Shows a plain message if the renderer chunk cannot be fetched, instead of unmounting the page. */
class RendererBoundary extends Component<{ readonly children: ReactNode }, { readonly failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return <p className="ui-muted" role="alert">The Markdown renderer could not be loaded. Reload the page to try again.</p>;
    }
    return this.props.children;
  }
}

/** Same props and output as `./Markdown`, loaded on first use. */
export function Markdown(props: MarkdownProps) {
  return (
    <RendererBoundary>
      <Suspense fallback={<p className="ui-muted" role="status">Loading README…</p>}>
        <Renderer {...props} />
      </Suspense>
    </RendererBoundary>
  );
}
