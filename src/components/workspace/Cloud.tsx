import { Cloud as CloudIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { parseProject, type Project } from "../../models/model";
import { follow, request, type Revision } from "../../store/cloud-sync";
import { useWorkspace } from "../../store/workspace-store";
import { downloadStack } from "../../utils/downloads";
import Sharing from "./Sharing";
import Modal from "../shared/Modal";

type Account = { name: string; token: string };
type Listing = { id: string; title: string; rev: number; owner: string };

export default function Cloud({ fit }: { fit: () => void }) {
  const [invitation, setInvitation] = useState(() => location.hash.match(/^#join=([\w-]{43})$/)?.[1]);
  const [open, setOpen] = useState(location.hash.startsWith("#join="));
  const [account, setAccount] = useState<Account>();
  const [templates, setTemplates] = useState<Listing[]>([]);
  const [list, setList] = useState<Listing[]>([]);
  const [row, setRow] = useState<Revision>();
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [register, setRegister] = useState(false);
  const original = useRef<Project | null>(null);
  const stop = useRef<() => void>(undefined);
  const token = account?.token ?? "";
  const current = () => useWorkspace.getState().project;
  useEffect(() => () => stop.current?.(), []);
  async function run(task: () => Promise<void>) {
    setBusy(true);
    setError("");
    try { await task(); }
    catch (err) { setError(err instanceof Error ? err.message : "Operation failed."); }
    finally { setBusy(false); }
  }
  async function refresh(key = token) {
    setList(await request<Listing[]>(key, "list"));
  }
  function connect(next: Revision) {
    next.project = parseProject(next.project);
    stop.current?.();
    original.current ??= current();
    useWorkspace.setState({ project: next.project, connected: true, readOnly: next.role === "viewer", past: [], future: [] });
    setRow(next);
    stop.current = follow(token, next, (value, message) => { setRow(value); setStatus(message); });
    setOpen(false);
    fit();
  }
  function leave() {
    if (!original.current) return;
    if ((status !== "Live" && status !== "Read only" ||
      JSON.stringify(parseProject(current())) !== JSON.stringify(row?.project)) &&
      !window.confirm("Leave and discard unsynced edits? Cancel to export your copy first.")) return;
    stop.current?.();
    useWorkspace.setState({ project: original.current, connected: false, readOnly: false, past: [], future: [] });
    original.current = null;
    setRow(undefined);
    setStatus("");
    fit();
    void run(() => refresh());
  }
  return <>
    <button aria-label="Cloud projects" title={status || "Cloud projects"} onClick={() => {
      setOpen(true);
      if (account && !row) void run(() => refresh());
    }}><CloudIcon size={17} /><span>{status || "Cloud"}</span></button>
    {open && <Modal title="Cloud projects" eyebrow={account?.name ?? "PRIVATE WORKSPACE"} onClose={() => !busy && setOpen(false)}>
      <div className="cloud-controls">
        {error && <p role="alert">{error}</p>}
        {!row && <details className="cost-plan" onToggle={event => {
          if (event.currentTarget.open) void run(async () => setTemplates(await request<Listing[]>("", "catalogue")));
        }}>
          <summary>Public templates on this server</summary>
          {!busy && !templates.length && <p>No public templates found.</p>}
          {templates.map(({ id, rev, owner, title }) => <p key={id}>
            {title} · v{rev} by {owner}{" "}
            <button className="button secondary" disabled={busy} onClick={() => void run(async () => {
              downloadStack(parseProject(await request("", "template", { id, rev })));
            })}>Download JSON</button>
          </p>)}
          <p>Preview downloaded files in Templates before loading.</p>
        </details>}
        {!account ? (
          <form onSubmit={event => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            void run(async () => {
              const user = await request<Account>("", register ? "register" : "login", Object.fromEntries(form));
              setAccount(user);
              await refresh(user.token);
            });
          }}>
            <p>Only projects you choose to upload are sent to this server. Sign in again after reloading the page.</p>
            <label>Username<input className="form-control" autoComplete="username" name="name" required minLength={3} maxLength={40} /></label>
            <label>Password · 12 characters minimum<input className="form-control" name="password" type="password" minLength={12} maxLength={256} required autoComplete={register ? "new-password" : "current-password"} /></label>
            <button disabled={busy} className="button primary">{register ? "Create account" : "Sign in"}</button>
            <button type="button" disabled={busy} className="button secondary" onClick={() => setRegister(!register)}>{register ? "Back to sign in" : "Register"}</button>
          </form>
        ) : row ? (
          <>
            <p role="status">{status} · {row.role} · Revision {row.rev} by {row.author}</p>
            {status === "Conflict" && <p>Conflicting edits paused sync. Export your changes or save a separate project before reopening the latest version.</p>}
            <Sharing key={row.id} row={row} token={token} />
            <button className="button secondary" onClick={() => downloadStack(current())}>Export my copy</button>
            <button className="button secondary" disabled={busy} onClick={() => void run(async () => {
              connect(await request<Revision>(token, "create", { project: current() }));
            })}>Fork as private project</button>
            <button className="button secondary" disabled={busy} onClick={leave}>Return to local draft</button>
          </>
        ) : (
          <>
            {invitation && <form onSubmit={event => {
              event.preventDefault();
              const password = new FormData(event.currentTarget).get("password");
              void run(async () => {
                const joined = await request<{ id: string }>(token, "join", { token: invitation, password });
                connect(await request<Revision>(token, "read", joined));
                window.history.replaceState(null, "", location.pathname);
                setInvitation(undefined);
              });
            }}>
              <label>Link password, if required<input className="form-control" type="password" name="password" /></label>
              <button className="button primary" disabled={busy}>Join shared project</button>
            </form>}
            <p>Opening a project starts live sync. Your local canvas stays separate.</p>
            <button className="button primary" disabled={busy} onClick={() => void run(async () => {
              connect(await request<Revision>(token, "create", { project: current() }));
            })}>Upload current stack</button>
            <button className="button secondary" disabled={busy} onClick={() => void run(async () => {
              try { await request(token, "logout"); } finally { setAccount(undefined); setList([]); }
            })}>Sign out</button>
            {list.map(item => <p key={item.id}>
              <button className="button secondary" disabled={busy} onClick={() => void run(async () => {
                connect(await request<Revision>(token, "read", { id: item.id }));
              })}>Open {item.title || "Untitled"}</button>
              {item.owner} · v{item.rev}
            </p>)}
          </>
        )}
      </div>
    </Modal>}
  </>;
}
