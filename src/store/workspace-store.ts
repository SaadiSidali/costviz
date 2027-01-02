import { StorageKey, Period, delayMs } from "../config/values";
import { avoidServiceOverlaps } from "../utils/canvas/canvas-layout";
import { create } from "zustand";
import { makeProject, parseProject, parseRates } from "../models/model";
import type { Project, Rates, Workload } from "../models/model";

function restore(): { project: Project; notice: string } {
  try {
    const raw = localStorage.getItem(StorageKey.project);
    if (!raw) return { project: makeProject(), notice: "" };
    try {
      return { project: parseProject(JSON.parse(raw)), notice: "" };
    } catch {
      localStorage.setItem(StorageKey.recovery, raw);
      return {
        project: makeProject(),
        notice:
          "The saved draft could not be restored. A backup is kept in this browser.",
      };
    }
  } catch {
    return {
      project: makeProject(),
      notice: "Browser storage is unavailable. Export your stack to keep it.",
    };
  }
}

type Workspace = {
  connected: boolean;
  readOnly: boolean;
  project: Project;
  past: Project[];
  future: Project[];
  undo: () => void;
  redo: () => void;
  setProject: (next: Project | ((current: Project) => Project), record?: boolean) => void;
  loadProject: (project: Project, stackReplicas: boolean) => void;
  changeUsage: (field: keyof Workload, value: number | boolean) => void;
  notice: string;
  setNotice: (notice: string) => void;
  period: Period;
  setPeriod: (period: Workspace["period"]) => void;
  rates?: Rates;
  pricingError?: string;
  loading: boolean;
  loadPricing: () => Promise<void>;
};

export const useWorkspace = create<Workspace>((set, get) => ({
  ...restore(),
  connected: false,
  readOnly: false,
  past: [],
  future: [],
  undo: () => !get().readOnly && set(({ project, past, future }) => past.length ? {
    project: past[past.length - 1], past: past.slice(0, -1), future: [...future, project],
  } : {}),
  redo: () => !get().readOnly && set(({ project, past, future }) => future.length ? {
    project: future[future.length - 1], past: [...past, project], future: future.slice(0, -1),
  } : {}),
  setProject: (next, record = true) =>
    !get().readOnly && set(({ project, past }) => ({
      ...(record ? { past: [...past.slice(-49), project], future: [] } : {}),
      project: typeof next === "function" ? next(project) : next,
    })),
  loadProject: (project, stackReplicas) =>
    get().setProject({
        ...project,
        nodes: avoidServiceOverlaps(
          project.nodes,
          new Set(),
          project.nodes,
          stackReplicas,
        ),
    }),
  changeUsage: (field, value) =>
    get().setProject((project) => ({
      ...project,
      workload: { ...project.workload, [field]: value },
    })),
  setNotice: (notice) => set({ notice }),
  period: Period.monthly,
  setPeriod: (period) => set({ period }),
  loading: false,
  async loadPricing() {
    if (get().loading || get().rates) return;
    set({ loading: true, pricingError: undefined });
    const message =
      "Pricing could not be loaded. Check your connection and retry.";
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await fetch(`${import.meta.env.BASE_URL}pricing.json`);
        if (!response.ok) throw new Error(message);
        set({ rates: parseRates(await response.json()), loading: false });
        return;
      } catch (error) {
        if (attempt === 0)
          await new Promise((resolve) =>
            setTimeout(resolve, delayMs.pricingRetry),
          );
        else
          set({
            loading: false,
            pricingError: error instanceof Error ? error.message : message,
          });
      }
    }
  },
}));

export function saveAndReload() {
  const { project, setNotice } = useWorkspace.getState();
  try {
    localStorage.setItem(StorageKey.project, JSON.stringify(project));
    window.location.reload();
  } catch {
    setNotice(
      "Browser storage could not save your stack. Export JSON before reloading.",
    );
  }
}
