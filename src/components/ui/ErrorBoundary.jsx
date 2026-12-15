import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // eslint-disable-next-line no-console
    console.error('[FocusHub] Tampilan mengalami error:', error, info?.componentStack);
  }

  componentDidUpdate(prevProps) {
    // Pindah tab otomatis membersihkan error
    if (this.state.error && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <div role="alert" className="py-14 flex flex-col items-start gap-4 max-w-xl">
        <h2 className="t-28">Halaman ini mengalami masalah</h2>
        <p className="t-14 muted">
          {String(this.state.error?.message || this.state.error)}
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className="btn btn-lime"
            onClick={() => this.setState({ error: null })}
          >
            Coba lagi
          </button>
          <button
            type="button"
            className="btn btn-outline-ink"
            onClick={() => window.location.reload()}
          >
            Muat ulang aplikasi
          </button>
        </div>
      </div>
    );
  }
}