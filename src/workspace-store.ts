import { avoidServiceOverlaps } from "./canvas-layout";
import { create } from "zustand";
import { makeProject, parseProject, parseRates } from "./model";
import type { Project, Rates, Workload } from "./model";

export const STORAGE_KEY = "costviz:project:v1";
function restore(): { project: Project; notice: string } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { project: makeProject(), notice: "" };
    try {
      return { project: parseProject(JSON.parse(raw)), notice: "" };
    } catch {
      localStorage.setItem("costviz:recovery", raw);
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
  project: Project;
  setProject: (next: Project | ((current: Project) => Project)) => void;
  loadProject: (project: Project, stackReplicas: boolean) => void;
  changeUsage: (field: keyof Workload, value: number | boolean) => void;
  notice: string;
  setNotice: (notice: string) => void;
  period: "monthly" | "yearly";
  setPeriod: (period: Workspace["period"]) => void;
  rates?: Rates;
  pricingError?: string;
  loading: boolean;
  loadPricing: () => Promise<void>;
};

export const useWorkspace = create<Workspace>((set, get) => ({
  ...restore(),
  setProject: (next) =>
    set(({ project }) => ({
      project: typeof next === "function" ? next(project) : next,
    })),
  loadProject: (project, stackReplicas) =>
    set({
      project: {
        ...project,
        nodes: avoidServiceOverlaps(project.nodes, new Set(), project.nodes, stackReplicas),
      },
    }),
  changeUsage: (field, value) =>
    get().setProject((project) => ({
      ...project,
      workload: { ...project.workload, [field]: value },
    })),
  setNotice: (notice) => set({ notice }),
  period: "monthly",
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
          await new Promise((resolve) => setTimeout(resolve, 1000));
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
    localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
    window.location.reload();
  } catch {
    setNotice("Browser storage could not save your stack. Export JSON before reloading.");
  }
}
