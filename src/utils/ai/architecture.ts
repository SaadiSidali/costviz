import { architectureVariants, breakdownProblems, makeBreakdownProject } from "../../config/system-design-templates";
import { planOf, profileOf } from "../../config/catalog";
import { arrangeByFlow } from "../canvas/canvas-layout";
import { estimate, parseProject, type Project, type Rates } from "../../models/model";

export function editArchitecture(current: Project, description: string) {
  const project = parseProject(current);
  for (const command of description.toLowerCase().split(/\s*(?:,|\band\b)\s*/)) {
    const text = command.trim().replace(/^set (?:the )?/, "");
    const users = /^(?:users (?:to )?(\d+k?)|(\d+k?) (?:active )?users)$/.exec(text);
    const budget = /^(?:monthly )?budget (?:to )?\$?(\d+(?:\.\d{1,2})?)$/.exec(text);
    if (users) project.workload.users = Number((users[1] ?? users[2]).replace(/k$/, "000"));
    else if (budget) project.workload.monthlyBudget = Number(budget[1]);
    else if (/^(?:arrange|organize) by flow$/.test(text)) project.nodes = arrangeByFlow(project);
    else throw Error("Try 10k users, set budget to $200, arrange by flow. Use whole user counts without thousands separators.");
  }
  return parseProject(project);
}

type BrowserModel = {
  availability(): Promise<string>;
  create(): Promise<{ prompt(text: string): Promise<string>; destroy(): void }>;
};

export async function matchArchitecture(description: string, model?: BrowserModel) {
  try {
    if (model && await model.availability() === "available") {
      const session = await model.create();
      try {
        const choices = breakdownProblems.map(p => p.id + " — " + p.summary).join("\n");
        const id = await session.prompt("Choose the closest architecture. Reply with its ID only or none.\n" +
          choices + "\nRequest: " + description);
        const problem = breakdownProblems.find(p => p.id === id.trim());
        if (problem) return { problem, method: "On-device AI" };
      } finally {
        session.destroy();
      }
    }
  } catch {
    // An installed model can become unavailable while creating a session.
  }
  const terms = description.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  const aliases: Record<string, string> = {
    bitly: "shortener shorten url links", whatsapp: "chat messaging messenger",
    youtube: "video streaming videos", dropbox: "files sync sharing",
    ticketmaster: "tickets booking concerts", uber: "rides taxi rideshare",
  };
  const matches = breakdownProblems.map(problem => {
    const words = new Set((problem.name + " " + problem.summary + " " + (aliases[problem.id] ?? ""))
      .toLowerCase().match(/[a-z0-9]+/g));
    const score = terms.filter(t => t.length > 2 && !["the", "and", "for", "with", "app", "users", "from"].includes(t) && words.has(t)).length;
    return { problem, score };
  }).sort((a, b) => b.score - a.score);
  if (!matches[0].score) throw Error("No close match. Try chat, video streaming, file sharing or a URL shortener.");
  return { problem: matches[0].problem, method: "Keyword match" };
}

export function architectureOptions(id: string, users: number, budget: number, ha: boolean, rates: Rates) {
  return architectureVariants.map(tier => {
    const project = makeBreakdownProject(id, tier.id, users);
    project.workload.monthlyBudget = budget;
    const total = estimate(project, rates).total;
    return { tier, project, total };
  }).filter(({ project }) => !ha || project.nodes.some(n =>
    n.id === "database" && planOf(n.data.kind, profileOf(n)).haIncluded))
    .sort((a, b) => a.total - b.total);
}
