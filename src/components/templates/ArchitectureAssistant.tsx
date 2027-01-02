import { useState } from "react";
import { limits } from "../../config/defaults";
import type { Project, Rates } from "../../models/model";
import { useWorkspace } from "../../store/workspace-store";
import { downloadFile } from "../../utils/downloads";
import { workloadLesson, reviewArchitecture, editArchitecture, architectureOptions, matchArchitecture } from "../../utils/ai/architecture";
import { money } from "../../utils/format";
import { NumberField, TextField, ToggleField } from "../shared/SettingsField";

export default function ArchitectureAssistant({ rates, choose }: {
  rates: Rates; choose: (project: Project) => void;
}) {
  const project = useWorkspace(s => s.project);
  const [lesson, setLesson] = useState<ReturnType<typeof workloadLesson> & { source: Project; rates: Rates }>();
  const [report, setReport] = useState<ReturnType<typeof reviewArchitecture> & { source: Project; rates: Rates }>();
  const [description, setDescription] = useState("");
  const [users, setUsers] = useState(1000);
  const [budget, setBudget] = useState(100);
  const [ha, setHA] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [match, setMatch] = useState<Awaited<ReturnType<typeof matchArchitecture>>>();
  async function suggest() {
    setBusy(true);
    setError("");
    setMatch(undefined);
    try {
      const api = window as Window & { LanguageModel?: Parameters<typeof matchArchitecture>[1] };
      setMatch(await matchArchitecture(description, api.LanguageModel));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Cannot match this description.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="cost-plan">
      <summary>Architecture assistant</summary>
      <details>
        <summary>What changes when usage grows?</summary>
        <p>Start with {project.workload.users.toLocaleString()} users. Predict which service changes most, then test another user count.</p>
        <form onSubmit={e => {
          e.preventDefault();
          const count = Number(new FormData(e.currentTarget).get("users"));
          setLesson({ ...workloadLesson(project, rates, count), source: project, rates });
        }}>
          <label>Scenario users<input type="number" name="users" required className="form-control" min={0} max={limits.users[1]} step={1} /></label>
          <button className="button secondary">Explain the difference</button>
        </form>
        {lesson && lesson.source === project && lesson.rates === rates && <>
          <p role="status">{lesson.text}</p>
          <button className="button secondary" onClick={() => choose(lesson.scenario)}>Preview scenario</button>
        </>}
      </details>
      <button className="button secondary" onClick={() => {
        setReport({ ...reviewArchitecture(project, rates), source: project, rates });
      }}>Review current stack</button>
      {report && report.source === project && report.rates === rates && <>
        <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{report.text}</p>
        <button className="button secondary" onClick={() => downloadFile("architecture.txt", report.text, "text/plain")}>Download review</button>
        {report.candidate && <button className="button secondary" onClick={() => choose(report.candidate!.project)}>Preview replacement</button>}
      </>}
      <form onSubmit={event => {
        event.preventDefault();
        try {
          choose(editArchitecture(project, String(new FormData(event.currentTarget).get("changes"))));
          setError("");
        } catch (err) { setError(err instanceof Error ? err.message : "Check usage limits."); }
      }}>
        <label>Edit the current stack<input className="form-control" name="changes" required maxLength={200}
          placeholder="10k users, set budget to $200, arrange by flow" /></label>
        <button className="button secondary">Preview edits</button>
      </form>
      <p>Describe your app to match one of 16 designs. Uses installed browser AI or keyword matching. Set the user count, budget and database requirements below.</p>
      <fieldset disabled={busy} className="host-container">
        <TextField label="What are you building?" placeholder="A private chat app" maxLength={400}
          allowEmpty value={description} onChange={(v) => { setDescription(v); setMatch(undefined); }} />
        <button className="button secondary" onClick={suggest}>{busy ? "Matching…" : "Find a design"}</button>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      {match && <>
        <h3>{match.problem.name} · {match.method}</h3>
        <p>{match.problem.design}</p>
        <NumberField label="Monthly active users" step={1} max={limits.users[1]} value={users} onChange={setUsers} />
        <NumberField label="Monthly budget in USD (0 disables)" step={0.01} value={budget} onChange={setBudget} />
        <ToggleField label="Require managed database HA" checked={ha} onChange={setHA} />
        <p>Starter sizing and backend traffic remain fixed. Check capacity before deployment. {match.problem.upgrade}</p>
        {architectureOptions(match.problem.id, users, budget, ha, rates).map(({ tier, project, total }) => (
          <div key={tier.id}>
            <p><strong>{tier.name} · {money(total)}/mo</strong> {budget > 0 && (total > budget ? "Over budget" : "Within budget")}<br />{tier.description}</p>
            <button className="button secondary" onClick={() => choose(project)}>Preview {tier.name}</button>
          </div>
        ))}
      </>}
    </details>
  );
}
