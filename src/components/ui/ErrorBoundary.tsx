import React from 'react';
import { RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full w-full flex-col items-center justify-center bg-bg-primary p-8 text-center text-text-primary">
          <h2 className="text-lg font-semibold">Something went wrong</h2>
          <p className="mt-2 max-w-md text-xs text-text-secondary">{this.state.message}</p>
          <p className="mt-1 text-[11px] text-text-muted">
            Your workspace files remain safe on disk. Reloading restores the interface.
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="mt-5 inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-xs font-medium text-accent-fg transition hover:opacity-90"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Try Recovering View
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
