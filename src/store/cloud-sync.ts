import { parseProject, type Project } from "../models/model";
import { useWorkspace } from "./workspace-store";

export type Revision = {
  id: string; rev: number; project: Project; author: string;
  role: "owner" | "editor" | "viewer";
};
export class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

export async function request<T>(token: string, action: string, data = {}, signal?: AbortSignal): Promise<T> {
  const response = await fetch("/api", {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    signal: signal ?? AbortSignal.timeout(30000), body: JSON.stringify({ action, ...data }),
  });
  const result = await response.json();
  if (!response.ok) throw new ApiError(result.error, response.status);
  return result;
}

function equal(a: unknown, b: unknown) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function merge(base: unknown, local: unknown, remote: unknown): unknown {
  if (equal(local, remote) || equal(local, base)) return remote;
  if (equal(remote, base)) return local;
  if (Array.isArray(base) && Array.isArray(local) && Array.isArray(remote) &&
      [...base, ...local, ...remote].every(x => typeof x?.id === "string")) {
    const keyed = (items: { id: string }[]) => Object.fromEntries(items.map(item => [item.id, item]));
    return Object.values(merge(keyed(base), keyed(local), keyed(remote)) as object).filter(Boolean);
  }
  if (base && local && remote && [base, local, remote].every(x => typeof x === "object" && !Array.isArray(x))) {
    const keys = new Set([...Object.keys(local), ...Object.keys(remote)]);
    const field = (obj: object, key: string) => Object.hasOwn(obj, key) ? Reflect.get(obj, key) : undefined;
    return Object.fromEntries([...keys].map(key => [
      key, merge(field(base, key), field(local, key), field(remote, key)),
    ]).filter(([, v]) => v !== undefined));
  }
  throw Error("Overlapping edits");
}

export function mergeProjects(base: Project, local: Project, remote: Project) {
  return parseProject(merge(base, local, remote));
}

export function follow(token: string, initial: Revision, notify: (row: Revision, status: string) => void) {
  let base = initial;
  let stopped = false;
  let waiting: AbortController | undefined;
  let applying = false;
  let dirty = false;
  let timer: number;
  const current = () => parseProject(useWorkspace.getState().project);
  const status = (message: string) => { if (!stopped) notify(base, message); };
  const unload = (event: BeforeUnloadEvent) => {
    if (dirty) { event.preventDefault(); event.returnValue = true; }
  };
  window.addEventListener("beforeunload", unload);
  const unsubscribe = useWorkspace.subscribe((state, previous) => {
    if (applying || state.project === previous.project || base.role === "viewer") return;
    dirty = true;
    clearTimeout(timer);
    timer = window.setTimeout(() => waiting?.abort(), 350);
  });

  async function run() {
    while (!stopped) {
      try {
        const local = current();
        dirty = !equal(local, base.project);
        if (dirty && base.role !== "viewer") {
          status("Saving");
          try {
            const result = await request<Revision>(token, "save", { id: base.id, rev: base.rev, project: local });
            base = { ...result, project: parseProject(result.project) };
            continue;
          } catch (error) {
            if (!(error instanceof ApiError && error.status === 409)) throw error;
          }
        } else {
          status(base.role === "viewer" ? "Read only" : "Live");
          waiting = new AbortController();
          try {
            await request(token, "wait", { id: base.id, rev: base.rev, role: base.role },
              AbortSignal.any([waiting.signal, AbortSignal.timeout(30000)]));
          } catch (error) {
            if (waiting.signal.aborted) continue;
            throw error;
          } finally { waiting = undefined; }
        }
        if (stopped) break;
        const next = await request<Revision>(token, "read", { id: base.id });
        if (stopped) break;
        next.project = parseProject(next.project);
        if (next.rev === base.rev && next.role === base.role) continue;
        const draft = current();
        let project;
        try {
          if (next.role === "viewer" && !equal(draft, base.project)) throw Error();
          project = mergeProjects(base.project, draft, next.project);
        } catch {
          dirty = true;
          status("Conflict");
          return;
        }
        base = next;
        applying = true;
        useWorkspace.setState({ project, past: [], future: [], readOnly: next.role === "viewer" });
        applying = false;
      } catch (error) {
        if (error instanceof ApiError && error.status < 500) {
          status(error.message);
          return;
        }
        status("Reconnecting");
        await new Promise(resolve => setTimeout(resolve, 2500));
      }
    }
  }
  void run();
  return () => {
    stopped = true;
    unsubscribe();
    waiting?.abort();
    clearTimeout(timer);
    window.removeEventListener("beforeunload", unload);
  };
}
