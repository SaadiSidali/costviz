import { useEffect, useState } from "react";
import { request, type Revision } from "../../store/cloud-sync";
import { useWorkspace } from "../../store/workspace-store";
import { parseProject } from "../../models/model";
import { downloadStack } from "../../utils/downloads";
import { nodeLabel } from "../../utils/pricing/billing";
import { SelectField } from "../shared/SettingsField";

type Member = { name: string; role: string };
type Entry = { rev: number; author: string; saved: number; title: string };

export default function Sharing({ row, token }: { row: Revision; token: string }) {
  const { id, role, rev } = row;
  const [members, setMembers] = useState<Member[]>([]);
  const [history, setHistory] = useState<Entry[]>([]);
  const [permission, setPermission] = useState("viewer");
  const [link, setLink] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let active = true;
    request<Entry[]>(token, "history", { id }).then(items => { if (active) setHistory(items); })
      .catch(() => { if (active) setNotice("History unavailable."); });
    if (role === "owner") request<Member[]>(token, "team", { id })
      .then(items => { if (active) setMembers(items); })
      .catch(() => { if (active) setNotice("Member list unavailable."); });
    return () => { active = false; };
  }, [token, id, role, rev, refresh]);
  async function run(task: () => Promise<void>) {
    setBusy(true);
    setNotice("");
    try { await task(); }
    catch (error) { setNotice(error instanceof Error ? error.message : "Request failed."); }
    finally { setBusy(false); }
  }
  function member(name: string, next: string) {
    void run(async () => {
      await request(token, "member", { id, name, role: next });
      setRefresh(n => n + 1);
      setNotice("Project permissions updated.");
    });
  }
  return (
    <fieldset disabled={busy} className="host-container">
      {role === "owner" && <details className="cost-plan">
        <summary>Share & manage access</summary>
        <p>Public templates include the full saved stack, usage, custom rates and owner username. Anyone with server access can download a copy.</p>
        <button className="button secondary" onClick={() => {
          if (window.confirm("Publish the entire saved revision " + rev + " to everyone on this server? Check for sensitive information first.")) void run(async () => {
            await request(token, "publish", { id, rev });
            setNotice("Published revision " + rev + ". Later edits stay private.");
          });
        }}>Publish v{rev} as public template</button>
        <button className="button secondary" onClick={() => void run(async () => {
          await request(token, "unpublish", { id });
          setNotice("Removed from the catalogue. Downloaded copies remain.");
        })}>Unpublish template</button>
        <SelectField label="Permission for new access" value={permission} onChange={setPermission}
          options={[{ value: "viewer", label: "View only" }, { value: "editor", label: "Edit together" }]} />
        <form onSubmit={event => {
          event.preventDefault();
          member(String(new FormData(event.currentTarget).get("member")).trim(), permission);
        }}>
          <label>Registered username<input className="form-control" required name="member" /></label>
          <button className="button secondary">Grant access</button>
        </form>
        {members.map(m => <p key={m.name}>{m.name} · {m.role}{" "}
          <button className="button secondary" onClick={() => member(m.name, m.role === "editor" ? "viewer" : "editor")}>
            {m.role === "editor" ? "Make viewer" : "Make editor"}</button>
          <button className="button secondary" onClick={() => member(m.name, "remove")}>Remove</button>
        </p>)}
        <form onSubmit={event => {
          event.preventDefault();
          const form = event.currentTarget;
          const password = new FormData(form).get("password");
          void run(async () => {
            const invite = await request<{ token: string }>(token, "invite", { id, role: permission, password });
            setLink(location.origin + "/#join=" + invite.token);
            form.reset();
          });
        }}>
          <label>Optional link password<input name="password" type="password" className="form-control" minLength={12} maxLength={256} autoComplete="new-password" /></label>
          <button className="button secondary">Create {permission} link</button>
        </form>
        {link && <label>Invitation link<input className="form-control" readOnly value={link} onFocus={e => e.target.select()} /></label>}
        <p>Signed-in recipients can join for seven days. Revoke links and remove existing members separately.</p>
        <button className="button secondary" onClick={() => void run(async () => {
          await request(token, "revokeLinks", { id });
          setLink(""); setNotice("Invitation links revoked.");
        })}>Revoke all links</button>
      </details>}
      <Reviews key={rev} row={row} token={token} />
      <details className="cost-plan">
        <summary>Contributor history · latest 100 revisions</summary>
        {history.map(item => <p key={item.rev}>v{item.rev} · {item.title} · {item.author} · {new Date(item.saved).toLocaleString()}<br />
          <button className="button secondary" onClick={() => void run(async () => {
            downloadStack(parseProject(await request(token, "version", { id, rev: item.rev })));
          })}>Export v{item.rev}</button>
          {role !== "viewer" && item.rev !== rev && <button className="button secondary" onClick={() => void run(async () => {
            const before = useWorkspace.getState().project;
            const project = parseProject(await request(token, "version", { id, rev: item.rev }));
            if (before !== useWorkspace.getState().project) throw Error("Canvas changed. Review before restoring.");
            if (window.confirm("Replace the shared canvas with revision " + item.rev + " as a new edit?"))
              useWorkspace.getState().setProject(project);
          })}>Restore v{item.rev}</button>}
        </p>)}
      </details>
      <p role="status">{notice}</p>
    </fieldset>
  );
}

type Review = { author: string; node: string | null; message: string | null; saved: number };
function Reviews({ row, token }: { row: Revision; token: string }) {
  const { id, rev, project } = row;
  const options = project.nodes.map(n => ({ value: n.id, label: nodeLabel(n) + " · " + n.id }));
  const [node, setNode] = useState(options[0]?.value);
  const [items, setItems] = useState<Review[]>([]);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  async function update(action: string, form?: HTMLFormElement) {
    setPending(true);
    setError("");
    try {
      const message = form && new FormData(form).get("message");
      setItems(await request<Review[]>(token, action, { id, rev, node, message }));
      form?.reset();
    } catch (err) { setError(err instanceof Error ? err.message : "Review unavailable."); }
    finally { setPending(false); }
  }
  return <details className="cost-plan" onToggle={e => {
    if (e.currentTarget.open) void update("reviews");
  }}>
    <summary>Review saved revision {rev}</summary>
    <fieldset disabled={pending}>
      {!!options.length && <form onSubmit={e => { e.preventDefault(); void update("comment", e.currentTarget); }}>
        <SelectField label="Service" options={options} value={node} onChange={setNode} />
        <label>Comment<input className="form-control" name="message" required maxLength={1000} /></label>
        <button className="button secondary">Post comment</button>
      </form>}
      {row.role !== "viewer" && <button className="button secondary" onClick={() => void update("approve")}>Approve v{rev}</button>}
      <button className="button secondary" onClick={() => void update("reviews")}>Refresh reviews</button>
      {error && <p role="alert">{error}</p>}
      {items.map((item,i) => <p key={i}>{item.author} · {new Date(item.saved).toLocaleString()}<br />
        {item.node === null ? "Approved" : options.find(o => o.value === item.node)?.label + " — " + item.message}</p>)}
    </fieldset>
  </details>;
}
