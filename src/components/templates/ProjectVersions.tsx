import { memo, useState } from "react";
import { ProjectLimits } from "../../config/values";
import { diagramSvg } from "../../utils/canvas/diagram-export";
import { useWorkspace } from "../../store/workspace-store";
import { estimate, type Project } from "../../models/model";
import { readVersions, saveVersion } from "../../store/project-versions";
import { downloadStack } from "../../utils/downloads";
import { TextField } from "../shared/SettingsField";

const Thumbnail = memo(function Thumbnail({ project }: { project: Project }) {
  const rates = useWorkspace(s => s.rates);
  if (!rates) return null;
  const svg = diagramSvg(project, estimate(project, rates));
  return <img width={160} height={96} loading="lazy" alt="" src={"data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg)} />;
});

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
  const [folder, setFolder] = useState("");
  const [tags, setTags] = useState("");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(project.name);
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState("");
  function update(remove?: string) {
    try {
      if (remove) localStorage.removeItem(remove);
      else saveVersion(localStorage, project, name, folder, tags);
      setLibrary(load());
      setConfirm("");
      setMessage(remove ? "Version deleted." : "Saved a separate version in this browser.");
    } catch {
      setMessage("Could not update local storage. Download your stack to keep a copy.");
    }
  }
  return (
    <details className="cost-plan" onToggle={(e) => {
      setOpen(e.currentTarget.open);
      if (e.currentTarget.open) setLibrary(load());
    }}>
      <summary>Local project versions · {library?.versions.length ?? 0}</summary>
      <p>Save a copy of the current canvas. Loading a version edits a separate draft at current prices.</p>
      <TextField label="Project name for this version" maxLength={ProjectLimits.nameLength} value={name} onChange={setName} />
      <TextField label="Folder" allowEmpty maxLength={60} value={folder} onChange={setFolder} />
      <TextField label="Tags, separated by commas" allowEmpty maxLength={200} value={tags} onChange={setTags} />
      <button className="button secondary" onClick={() => update()}>Save version</button>
      <p role="status">{message}</p>
      {!library && <p role="alert">Browser storage is unavailable.</p>}
      {!!library?.invalid && <p role="alert">{library.invalid} unreadable versions were left untouched.</p>}
      <label>Find by name, folder or tag<input className="form-control" type="search" value={search} onChange={e => setSearch(e.target.value)} /></label>
      {open && library?.versions.filter(entry => [entry.project.name, entry.folder, entry.tags]
        .some(field => field.toLowerCase().includes(search.trim().toLowerCase()))).map((entry) => (
        <div key={entry.key}>
          <Thumbnail project={entry.project} />
          <p>{entry.folder || "Unfiled"} {entry.tags && "· " + entry.tags}</p>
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
