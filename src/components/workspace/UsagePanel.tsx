import {
  ArrowDownToLine,
  ChevronDown,
  Globe2,
  Network,
  SlidersHorizontal,
} from "lucide-react";
import type { CSSProperties } from "react";
import { useState } from "react";
import {
  advancedSliders,
  defaultWorkload,
  limits,
  primarySliders,
} from "../../config/defaults";
import type { Estimate } from "../../models/model";
import { useWorkspace } from "../../store/workspace-store";
import { compact, dataSize, number } from "../../utils/format";
import Recovery from "./Recovery";
import Simulation from "./Simulation";
import LLMUsage from "../ai/LLMUsage";

function Slider({
  label,
  field,
  suffix,
  hint,
  compact: isCompact,
}: {
  label: string;
  field: keyof typeof limits;
  suffix?: string;
  hint?: string;
  compact?: boolean;
}) {
  const format = isCompact ? compact : number;
  const value = useWorkspace((s) => s.project.workload[field]);
  const changeUsage = useWorkspace((s) => s.changeUsage);
  const [min, max, step] = limits[field];
  return (
    <div className="slider-field">
      <div className="slider-label">
        <label htmlFor={`usage-${field}`}>{label}</label>
        <span>
          {format(value)}
          {suffix && <small> {suffix}</small>}
        </span>
      </div>
      <input
        id={`usage-${field}`}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => changeUsage(field, Number(e.target.value))}
        style={
          {
            "--fill": `${((value - min) / (max - min)) * 100}%`,
          } as CSSProperties
        }
      />
      <div className="range-labels">
        <span>{format(min)}</span>
        <span>{hint ?? format(max)}</span>
      </div>
    </div>
  );
}

export default function UsagePanel({ result }: { result: Estimate | null }) {
  const w = useWorkspace((s) => s.project.workload);
  const setProject = useWorkspace((s) => s.setProject);
  const changeUsage = useWorkspace((s) => s.changeUsage);
  const setNotice = useWorkspace((s) => s.setNotice);
  const [simulating, setSimulating] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  return (
    <section className="usage-card" aria-labelledby="usage-title">
      <header className="section-heading">
        <div>
          <span className="section-symbol">
            <SlidersHorizontal size={18} />
          </span>
          <h2 id="usage-title">What does your usage look like?</h2>
          <span className="soft-tag">Monthly</span>
        </div>
        <button
          className="text-button"
          onClick={() => {
            setProject((p) => ({
              ...p,
              workload: { ...defaultWorkload },
            }));
            setNotice("Usage reset to the starting values.");
          }}
        >
          Reset
        </button>
      </header>
      <p className="section-description">
        A few assumptions now. Fewer surprises later.
      </p>
      <div className="primary-sliders">
        {primarySliders.map((slider) => (
          <Slider key={slider.field} {...slider} />
        ))}
      </div>
      <div className="usage-summary">
        <div>
          <span className="usage-stat-icon">
            <ArrowDownToLine size={15} />
          </span>
          <span>
            <strong>
              {compact(result?.downloads ?? w.users * w.downloads)}
            </strong>{" "}
            downloads / month
          </span>
        </div>
        <span className="usage-stat-divider" />
        <div>
          <span className="usage-stat-icon">
            <Network size={15} />
          </span>
          <span>
            <strong>{dataSize(result?.egressGB ?? 0)}</strong> outbound
            bandwidth
          </span>
        </div>
        <button
          className="text-button"
          aria-expanded={advanced}
          onClick={() => setAdvanced((a) => !a)}
        >
          Fine-tune usage
          <ChevronDown size={13} className={advanced ? "rotate" : ""} />
        </button>
      </div>
      {advanced && (
        <div className="advanced-usage">
          {advancedSliders.map((slider) => (
            <Slider key={slider.field} {...slider} />
          ))}
          <div className="advanced-note">
            <Globe2 size={18} />
            <p>
              <strong>
                {dataSize(result?.ingressGB ?? 0)} direct storage ingress
              </strong>
              <br />
              Storage is split between buckets; downloads are split between
              buckets with viewer delivery enabled. Configure backend ingress,
              egress and processing separately in Connections.
            </p>
          </div>
        </div>
      )}
      <details className="cost-plan" onToggle={(e) => setSimulating(e.currentTarget.open)}>
        <summary>Simulate request traffic</summary>
        <Simulation visible={simulating} />
      </details>
      <Recovery />
      <LLMUsage workload={w} onChange={changeUsage} />
    </section>
  );
}
