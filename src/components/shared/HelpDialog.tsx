import { CheckCheck } from "lucide-react";
import Modal from "./Modal";

export default function HelpDialog({ onClose }: { onClose: () => void }) {
  return (
    <Modal
      title="A playground for the what-ifs."
      eyebrow="MAKE YOURSELF AT HOME"
      onClose={onClose}
    >
      <div className="help-steps">
        <div>
          <span>01</span>
          <section>
            <h3>Build your stack</h3>
            <p>
              Drag a service from the library, or press Ctrl+K (Cmd+K on Mac) to
              find a service. Choose it, then click anywhere on the canvas to
              place it. Enter places at the cursor; Escape cancels. Add multiple
              instances to model separate resources.
            </p>
          </section>
        </div>
        <div>
          <span>02</span>
          <section>
            <h3>Connect the dots</h3>
            <p>
              Drag from a service’s right connector to another’s left connector.
              You can also click one connector, then the other. Connect
              CloudFront → S3 to activate cached delivery. Choose a connection
              in All routes to see what travels each way.
            </p>
          </section>
        </div>
        <div>
          <span>03</span>
          <section>
            <h3>Make it your workload</h3>
            <p>
              Open Usage from the bottom toolbar to adjust users, downloads,
              storage, requests, and caching. Click a service to open its
              floating configuration panel. Drag panel headers to move them, use
              their chevrons to collapse them, or focus a move handle and use
              the arrow keys.
            </p>
          </section>
        </div>
        <div>
          <span>04</span>
          <section>
            <h3>Explore another dimension</h3>
            <p>
              Switch to 3D, drag to orbit, and click a service to configure it.
              In 2D, select services or connections and press Delete to remove
              them. Focus a service and use arrow keys to move it.
            </p>
          </section>
        </div>
      </div>
      <div className="help-note">
        <CheckCheck size={17} />
        <p>
          Your current stack saves in this browser. Export CSV for the estimate
          or JSON for a portable record. Cost Viz doesn’t provision cloud
          resources.
        </p>
      </div>
    </Modal>
  );
}
