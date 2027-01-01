import { ArrowRight, ArrowUpRight, Check, Download } from "lucide-react";
import { useState } from "react";
import { generalStarters } from "../../config/templates";
import type { Project } from "../../models/model";
import { makeProject } from "../../models/model";
import { useWorkspace } from "../../store/workspace-store";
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
      </div>
      <div className="modal-actions template-actions">
        <button
          className="button secondary"
          onClick={() => downloadStack(project)}
        >
          <Download size={15} />
          Keep current stack
        </button>
        <button
          className="button primary"
          disabled={!pendingTemplate}
          onClick={() => pendingTemplate && onApply(pendingTemplate)}
        >
          Load template
          <ArrowRight size={16} />
        </button>
      </div>
    </Modal>
  );
}
