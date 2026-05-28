"use client";

import Image from "next/image";
import { Component } from "react";

export class GlobalErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error("GlobalErrorBoundary caught an error", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[var(--background)] p-6">
          <div className="panel w-full max-w-lg p-8 text-center">
            <Image src="/brand-logo.png" alt="IndusFlow AI Sales OS" width={84} height={84} className="mx-auto" />
            <h1 className="mt-4 text-2xl font-semibold">Something went wrong</h1>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">
              Please reload the page or contact support if this persists
            </p>
            <button className="btn-primary mt-6 px-4 py-2 text-sm font-medium" onClick={() => window.location.reload()}>
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
