import React, { Component } from "react";

export type BoundaryErrorStage = "chunk" | "load" | "render";

export interface ViewerErrorBoundaryProps {
  resetKey?: number;
  onError: (error: Error, stage: BoundaryErrorStage) => void;
  children: React.ReactNode;
}

interface ViewerErrorBoundaryState {
  hasError: boolean;
}

function classifyBoundaryError(error: Error): BoundaryErrorStage {
  const msg = error.message || "";
  if (/loading chunk|dynamically imported module|failed to fetch.*(\.js|chunk)|importing a module script/i.test(msg)) {
    return "chunk";
  }
  if (/gltf|meshopt|\.glb|404|network|load/i.test(msg)) {
    return "load";
  }
  return "render";
}

/**
 * Lightweight React ErrorBoundary around the lazy 3D viewer and Suspense chunk.
 * Keeps three.js out of the initial bundle while catching both chunk-load and WebGL render errors.
 */
export class ViewerErrorBoundary extends Component<
  ViewerErrorBoundaryProps,
  ViewerErrorBoundaryState
> {
  state: ViewerErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ViewerErrorBoundaryState {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: ViewerErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  componentDidCatch(error: Error) {
    this.props.onError(error, classifyBoundaryError(error));
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}
