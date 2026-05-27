"use client";

import { Component } from "react";

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, key: 0 };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error("Section ErrorBoundary caught an error", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="panel p-4">
          <p className="text-sm text-[var(--critical)]">This section failed to load - try refreshing.</p>
          <button
            className="btn-secondary mt-3 px-3 py-2 text-sm"
            onClick={() => this.setState((prev) => ({ hasError: false, key: prev.key + 1 }))}
          >
            Retry
          </button>
        </div>
      );
    }
    return <div key={this.state.key}>{this.props.children}</div>;
  }
}

