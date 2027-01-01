import { ArrowRight, ArrowUpRight, Check, Download } from "lucide-react";
import { useState } from "react";
import { generalStarters } from "../../config/templates";
import type { Project } from "../../models/model";
import { makeProject } from "../../models/model";
import { useWorkspace } from "../../store/workspace-store";
import { importStack } from "../../utils/import-stack";
import { downloadStack } from "../../utils/downloads";
import { ServiceIcon } from "../services/ServiceIcon";
import Modal from "../shared/Modal";
import ProblemTemplates from "./ProblemTemplates";

export default function TemplateDialog({
  onClose,
  onApply,
}: {
  onClose: () => void;
  onApply: (template: Project) => void;
}) {
  const project = useWorkspace((s) => s.project);
  const rates = useWorkspace((s) => s.rates);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const [pendingTemplate, setPendingTemplate] = useState<Project | null>(null);
  return (
    <Modal
      title="Every great stack starts somewhere."
      eyebrow="A LITTLE HEAD START"
      onClose={onClose}
      wide
    >
      <div className="template-scroll">
        <p className="modal-description">
          Pick a starting point, then make it your own. Loading a template
          replaces your current canvas; download its JSON to keep a copy.
        </p>
        <fieldset className="host-container">
          <legend>Import a local file</legend>
          <label>CostViz JSON, Docker Compose or Terraform JSON
            <input type="file" accept=".json,.yaml,.yml" disabled={reading}
              style={{ display: "block", maxWidth: "100%" }}
              onChange={async (event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                event.target.value = "";
                setSkipped([]);
                setError("");
                setPendingTemplate(null);
                setReading(true);
                try {
                  setPendingTemplate(await importStack(file, setSkipped));
                } catch {
                  setError("Could not load this file. Check the format and the 8 MB size limit.");
                } finally {
                  setReading(false);
                }
              }} />
          </label>
          <p>Terraform accepts .tf.json or terraform show -json output. Imports supported resource names and types with catalogue defaults. Check plans, regions, sizing and links manually. Module calls and dynamic counts need resolved plan JSON.</p>
          {skipped.length > 0 && pendingTemplate?.name === "Terraform inventory" &&
            <p role="status">Skipped unsupported or unresolved types · {skipped.join(", ")}</p>}
          <p>Compose imports up to 100 containers on one example Hetzner host. Only names, replica counts and CPU/RAM limits are used. Zero means unspecified here. Review disk, networking, pricing and host capacity before relying on the estimate.</p>
          {pendingTemplate?.nodes.map((node) => node.data.containers?.length ? (
            <p key={node.id}>{node.data.containers.length} containers · {node.data.containers.map((c) => c.name).join(", ")}</p>
          ) : null)}
          {error && <p role="alert">{error}</p>}
          {reading && <p role="status">Reading locally…</p>}
        </fieldset>
        <fieldset disabled={reading} style={{ border: 0, padding: 0, minWidth: 0 }}>
        <ProblemTemplates
          selected={pendingTemplate?.name}
          onChoose={setPendingTemplate}
          rates={rates}
        />
        <h3>General starters</h3>
        <div className="template-grid">
          {generalStarters.map((t) => {
            const template = makeProject(t.id);
            const selected = pendingTemplate?.name === template.name;
            return (
              <button
                key={t.id}
                className={`template-card ${selected ? "chosen" : ""}`}
                onClick={() => setPendingTemplate(template)}
                aria-pressed={selected}
              >
                <span className="template-icons">
                  {t.icons.map((id) => (
                    <ServiceIcon key={id} kind={id} />
                  ))}
                </span>
                <span className="eyebrow">{t.tag}</span>
                <strong>{t.title}</strong>
                <p>{t.description}</p>
                <span className="template-select">
                  {selected ? "Selected" : "Choose template"}
                  {selected ? <Check size={15} /> : <ArrowUpRight size={15} />}
                </span>
              </button>
            );
          })}
        </div>
        </fieldset>
      </div>
      <div className="modal-actions template-actions">
        {pendingTemplate && <span role="status">{pendingTemplate.name || "Untitled"} · {pendingTemplate.nodes.length - 1} services · {pendingTemplate.edges.length} links</span>}
        <button
          className="button secondary"
          onClick={() => downloadStack(project)}
        >
          <Download size={15} />
          Keep current stack
        </button>
        <button
          className="button primary"
          disabled={reading || !pendingTemplate}
          onClick={() => pendingTemplate && onApply(pendingTemplate)}
        >
          Load stack
          <ArrowRight size={16} />
        </button>
      </div>
    </Modal>
  );
}
