'use client';

import { QueryErrorResetBoundary } from '@tanstack/react-query';
import { Component, type ReactNode } from 'react';
import { ErrorState } from './error-state';

/**
 * Catches a render error and offers a retry that actually retries.
 *
 * A boundary whose button only clears its own state re-renders the same broken
 * subtree with the same failed query still cached, so it fails again
 * immediately and the button looks decorative. Resetting the query cache first
 * means the next render genuinely refetches.
 *
 * Scoped per panel rather than wrapped around the page: one chart failing
 * should not take the readings beside it down with it.
 */
type Props = {
  children: ReactNode;
  /** Called after the boundary resets, to clear failed queries. */
  onReset: () => void;
};

type State = { error: Error | null };

class Boundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <ErrorState
        error={error}
        onRetry={() => {
          this.props.onReset();
          this.setState({ error: null });
        }}
      />
    );
  }
}

export function ErrorBoundary({ children }: { children: ReactNode }) {
  return (
    <QueryErrorResetBoundary>
      {({ reset }) => <Boundary onReset={reset}>{children}</Boundary>}
    </QueryErrorResetBoundary>
  );
}
