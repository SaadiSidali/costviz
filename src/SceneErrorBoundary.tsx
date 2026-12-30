import { Component } from "react";
import type { ReactNode } from "react";
import { Box } from "lucide-react";

export default class SceneErrorBoundary extends Component<
  { children: ReactNode; on2D: () => void; onReload: () => void },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <div className="scene-fallback" role="alert">
        <Box size={32} />
        <strong>3D couldn’t load</strong>
        <p>
          A missing update, connection problem or graphics error interrupted the
          3D view. Your stack remains available in 2D.
        </p>
        <button className="button secondary" onClick={this.props.on2D}>
          Return to 2D
        </button>
        <button className="text-button" onClick={this.props.onReload}>
          Save stack & reload app
        </button>
      </div>
    ) : (
      this.props.children
    );
  }
}
