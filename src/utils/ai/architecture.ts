import { architectureVariants, breakdownProblems, makeBreakdownProject } from "../../config/system-design-templates";
import { planOf, profileOf } from "../../config/catalog";
import { money } from "../format";
import { nodeLabel } from "../pricing/billing";
import { stackAlternatives } from "../pricing/stack-alternatives";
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

export function workloadLesson(project: Project, rates: Rates, users: number) {
  const scenario = parseProject({ ...project, workload: { ...project.workload, users } });
  const before = estimate(project, rates);
  const after = estimate(scenario, rates);
  const { requests, downloads, fileMB } = scenario.workload;
  const changes = after.items.map((item, i) => ({
    id: item.id, delta: item.total - before.items[i].total,
  })).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  const driver = changes[0];
  const advice = driver && Math.abs(driver.delta) >= 0.005
    ? nodeLabel(project.nodes.find(n => n.id === driver.id)!) + " changes most (" + money(driver.delta) +
      "). Check its usage against real traffic and included allowances."
    : "No material change per service. Check fixed plans, included allowances and capacity before assuming growth is free.";
  return { scenario, text: [
    money(before.total) + " → " + money(after.total) + " per month.",
    users + " users × " + requests + " requests = " + after.apiRequests.toLocaleString() + " API requests.",
    users + " × " + downloads + " downloads × " + fileMB + " MB ÷ 1024 = " + after.egressGB.toFixed(2) + " GB of download demand.",
    advice,
    "Use monthly request logs divided by active users to refine the request count. Service sizes and explicit connection volumes stay fixed.",
  ].join(" ") };
}

export function reviewArchitecture(project: Project, rates: Rates) {
  const bill = estimate(project, rates);
  const labels = new Map(project.nodes.map(n => [n.id, nodeLabel(n)]));
  const { users, monthlyBudget, storageGB } = project.workload;
  const lines = [
    project.name + " · " + money(bill.total) + " per month",
    users + " active users · " + storageGB + " GB stored · " + bill.egressGB.toFixed(2) + " GB egress",
    monthlyBudget ? money(Math.abs(monthlyBudget - bill.total)) +
      (bill.total > monthlyBudget ? " over budget" : " remaining") : "No monthly budget set",
    "", "Traffic paths",
    ...project.edges.map(e => labels.get(e.source) + " → " + labels.get(e.target)),
    "", "Monthly charges, highest first",
  ];
  const fields = ["compute", "requests", "storage", "bandwidth", "ai"] as const;
  for (const item of bill.items.sort((a,b) => b.total - a.total)) {
    const parts = fields.filter(k => item[k]).map(k => k + " " + money(item[k]));
    lines.push(labels.get(item.id) + " · " + money(item.total) + (item.planning ? " (planning estimate)" : ""),
      parts.join(", "), item.detail);
  }
  const top = bill.items[0];
  const candidate = top && stackAlternatives(project, rates, top.id)
    .find(c => !c.incomplete && c.total !== undefined && c.total < bill.total);
  lines.push("", "Checks before changing providers",
    "Verify traffic in both directions, peak load and redundancy. A lower estimate does not establish equivalent capacity.");
  if (candidate) lines.push("Compare " + labels.get(top.id) + " with " + candidate.label +
    " · projected stack " + money(candidate.total!) + " per month.", candidate.description,
    "Test a copy under peak load, verify data consistency, then shift traffic gradually. Keep the original available for rollback.");
  else lines.push("No lower-priced complete alternative found for the largest charge.");
  return { text: lines.join("\n"), candidate };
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
