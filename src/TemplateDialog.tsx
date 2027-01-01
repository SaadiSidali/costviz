import { ArrowRight, ArrowUpRight, Check, Download } from "lucide-react";
import { useState } from "react";
import { downloadStack } from "./downloads";
import Modal from "./Modal";
import type { Project } from "./model";
import { makeProject } from "./model";
import ProblemTemplates from "./ProblemTemplates";
import { ServiceIcon } from "./ServiceIcon";
import { useWorkspace } from "./workspace-store";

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
          {(
            [
              {
                id: "aws",
                title: "The AWS classic",
                description: "A familiar foundation for a growing app.",
                icons: ["cloudfront", "s3", "lambda", "postgres"],
                tag: "A SOLID START",
              },
              {
                id: "edge",
                title: "Life on the edge",
                description: "Global compute meets zero-egress storage.",
                icons: ["workers", "r2"],
                tag: "LEAN & GLOBAL",
              },
              {
                id: "kubernetes",
                title: "Room to scale",
                description: "A managed cluster with a database and storage.",
                icons: ["eks", "postgres", "s3"],
                tag: "CONTAINER READY",
              },
              {
                id: "blank",
                title: "A clean slate",
                description: "Just you, your users, and a little possibility.",
                icons: ["users"],
                tag: "ALL YOURS",
              },
            ] as const
          ).map((t) => {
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
