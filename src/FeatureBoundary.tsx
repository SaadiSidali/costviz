import { Component, Suspense } from "react";
import type { ReactNode } from "react";
import Modal from "./Modal";
import { saveAndReload } from "./workspace-store";

export default class FeatureBoundary extends Component<
  { children: ReactNode; onClose?: () => void },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    const { children, onClose } = this.props;
    const fallback = this.state.failed ? (
      <div className="pricing-error" role="alert">
        <p>
          This tool couldn’t load. Check your connection and reload the app.
        </p>
        <button className="button secondary" onClick={saveAndReload}>
          Save stack & reload app
        </button>
      </div>
    ) : (
      <p role="status">Loading…</p>
    );
    const status = onClose ? (
      <Modal
        title={this.state.failed ? "Tool unavailable" : "Opening tool"}
        onClose={onClose}
      >
        {fallback}
      </Modal>
    ) : (
      fallback
    );
    return this.state.failed ? (
      status
    ) : (
      <Suspense fallback={status}>{children}</Suspense>
    );
  }
}
