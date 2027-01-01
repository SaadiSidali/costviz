import { useState } from "react";
import { ProjectLimits } from "../../config/values";
import type { Project } from "../../models/model";
import { readVersions, saveVersion } from "../../store/project-versions";
import { downloadStack } from "../../utils/downloads";
import { TextField } from "../shared/SettingsField";

function load() {
  try {
    return readVersions(localStorage);
  } catch {
    return null;
  }
}

export default function ProjectVersions({ project, choose }: {
  project: Project; choose: (project: Project) => void;
}) {
  const [library, setLibrary] = useState(load);
  const [name, setName] = useState(project.name);
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState("");
  function update(remove?: string) {
    try {
      if (remove) localStorage.removeItem(remove);
      else saveVersion(localStorage, project, name);
      setLibrary(load());
      setConfirm("");
      setMessage(remove ? "Version deleted." : "Saved a separate version in this browser.");
    } catch {
      setMessage("Could not update local storage. Download your stack to keep a copy.");
    }
  }
  return (
    <details className="cost-plan" onToggle={(e) => {
      if (e.currentTarget.open) setLibrary(load());
    }}>
      <summary>Local project versions · {library?.versions.length ?? 0}</summary>
      <p>Save a copy of the current canvas. Loading a version edits a separate draft at current prices.</p>
      <TextField label="Project name for this version" maxLength={ProjectLimits.nameLength} value={name} onChange={setName} />
      <button className="button secondary" onClick={() => update()}>Save version</button>
      <p role="status">{message}</p>
      {!library && <p role="alert">Browser storage is unavailable.</p>}
      {!!library?.invalid && <p role="alert">{library.invalid} unreadable versions were left untouched.</p>}
      {library?.versions.map((entry) => (
        <div key={entry.key}>
          <p><strong>{entry.project.name || "Untitled stack"}</strong> · {new Date(entry.saved).toLocaleString()}</p>
          <button className="button secondary" onClick={() => choose(entry.project)}>Preview version</button>{" "}
          <button className="button secondary" onClick={() => downloadStack(entry.project)}>Export JSON</button>{" "}
          {confirm === entry.key ? <>
            <button className="button secondary" onClick={() => update(entry.key)}>Confirm deletion</button>{" "}
            <button className="button secondary" onClick={() => setConfirm("")}>Cancel</button>
          </> : <button className="button secondary" onClick={() => setConfirm(entry.key)}>Delete</button>}
        </div>
      ))}
    </details>
  );
}
