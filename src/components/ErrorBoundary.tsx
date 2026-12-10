import { Component, type ReactNode } from 'react';

interface Props { children: ReactNode; label?: string }

/** Keeps a failure inside one tool from taking the whole app down. */
export default class ErrorBoundary extends Component<Props, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error('Tool failed to render:', error);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="stack" role="alert">
        <p className="error">{this.props.label || 'This tool'} ran into a problem and stopped. The rest of the app is unaffected.</p>
        <p className="note">{String(this.state.error.message || this.state.error).slice(0, 300)}</p>
        <div><button className="btn primary" onClick={() => this.setState({ error: null })}>Try again</button></div>
      </div>
    );
  }
}
