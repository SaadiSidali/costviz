import { ArrowRight, ArrowUpRight, Check, Download } from "lucide-react";
import { useRef, useState } from "react";
import { generalStarters } from "../../config/templates";
import type { Project } from "../../models/model";
import { estimate, makeProject } from "../../models/model";
import { useWorkspace } from "../../store/workspace-store";
import { nodeLabel } from "../../utils/pricing/billing";
import { money } from "../../utils/format";
import { importStack } from "../../utils/import-stack";
import { downloadStack } from "../../utils/downloads";
import { ServiceIcon } from "../services/ServiceIcon";
import Modal from "../shared/Modal";
import ProjectVersions from "./ProjectVersions";
import ArchitectureAssistant from "./ArchitectureAssistant";
import ProblemTemplates from "./ProblemTemplates";

export default function TemplateDialog({
  onClose,
  onApply,
}: {
  onClose: () => void;
  onApply: (template: Project) => void;
}) {
  const project = useWorkspace((s) => s.project);
  const readOnly = useWorkspace(s => s.readOnly);
  const rates = useWorkspace((s) => s.rates);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const [imported, setImported] = useState<Project | null>(null);
  const [pendingTemplate, setPendingTemplate] = useState<Project | null>(null);
  function previewStack(project: Project) {
    setImported(project);
    setPendingTemplate(project);
    setError("");
    setSkipped([]);
    requestAnimationFrame(() => previewRef.current?.focus());
  }
  const previewRef = useRef<HTMLElement>(null);
  const preview = imported && imported === pendingTemplate ? imported : null;
  const costs = preview && rates ? estimate(preview, rates) : null;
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
        <fieldset disabled={reading} style={{ border: 0, padding: 0, minWidth: 0 }}>
          <ProjectVersions project={project} choose={previewStack} />
        </fieldset>
        <fieldset className="host-container">
          <legend>Import a local file</legend>
          <label>CostViz JSON, Docker Compose, Kubernetes manifests or Terraform JSON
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
                  const next = await importStack(file, setSkipped);
                  setImported(next);
                  setPendingTemplate(next);
                } catch {
                  setError("Could not load this file. Check the format and the 8 MB size limit.");
                } finally {
                  setReading(false);
                }
              }} />
          </label>
          <p>Terraform accepts .tf.json or terraform show -json output. Imports supported resource names and types with catalogue defaults. Check plans, regions, sizing and links manually. Module calls and dynamic counts need resolved plan JSON.</p>
          {skipped.length > 0 && preview &&
            <p role="status">Skipped unsupported or unresolved types · {skipped.join(", ")}</p>}
          <p>Kubernetes YAML or JSON imports Pod, Deployment, StatefulSet and ReplicaSet containers onto one example VPS. CPU and memory use requests, then limits, then zero. Check replicas, storage and cluster overhead separately. Avoid importing both controllers and their pods.</p>
          <p>Compose imports up to 100 containers on one example Hetzner host. Only names, replica counts and CPU/RAM limits are used. Zero means unspecified here. Review disk, networking, pricing and host capacity before relying on the estimate.</p>
        </fieldset>
        {preview && <section ref={previewRef} className="cost-plan" aria-label="Stack preview" tabIndex={-1}>
            <strong>{preview.name || "Untitled"} · {costs ? money(costs.total) + " / month" : "Pricing unavailable"}</strong>
            <p>Workload · {preview.workload.users.toLocaleString("en-US")} users · {preview.workload.storageGB} GB stored · {preview.workload.monthlyBudget ? money(preview.workload.monthlyBudget) + " monthly budget" : "No budget set"}. Compose and Terraform use example usage until you edit it.</p>
            <dl>{preview.nodes.filter(n => n.id !== "users").map((node) => {
              const item = costs?.items.find(i => i.id === node.id);
              return <div key={node.id}>
                <dt>{nodeLabel(node)} · {node.data.kind}
                  {node.data.containers?.length ? <small> · {node.data.containers.map(c => c.name).join(", ")}</small> : null}
                </dt>
                <dd>{item ? money(item.total) : "—"}</dd>
              </div>;
            })}</dl>
          </section>}
          {error && <p role="alert">{error}</p>}
          {reading && <p role="status">Reading locally…</p>}
        <fieldset disabled={reading} style={{ border: 0, padding: 0, minWidth: 0 }}>
        {rates && <ArchitectureAssistant rates={rates} choose={previewStack} />}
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
        {pendingTemplate && <span role="status">{pendingTemplate.name || "Untitled"} · {pendingTemplate.nodes.length - 1} {pendingTemplate.nodes.length === 2 ? "service" : "services"} · {pendingTemplate.edges.length} {pendingTemplate.edges.length === 1 ? "link" : "links"}</span>}
        <button
          className="button secondary"
          onClick={() => downloadStack(project)}
        >
          <Download size={15} />
          Keep current stack
        </button>
        <button
          className="button primary"
          disabled={readOnly || reading || !pendingTemplate}
          onClick={() => pendingTemplate && onApply(pendingTemplate)}
        >
          Load stack
          <ArrowRight size={16} />
        </button>
      </div>
    </Modal>
  );
}
