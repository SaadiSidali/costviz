import { useMemo, useState } from "react";
import { estimate, type Project, type Rates } from "../../models/model";
import { NumberField, SelectField } from "../shared/SettingsField";
import { money, number } from "../../utils/format";

export function atUsers(project: Project, rates: Rates, users: number) {
  const workload = { ...project.workload, users: Math.round(users) };
  return { users: workload.users, cost: estimate({ ...project, workload }, rates).total };
}

export function forecast(project: Project, rates: Rates, growth: number, months: number) {
  return Array.from({ length: months }, (_, i) =>
    atUsers(project, rates, project.workload.users * (1 + growth / 100) ** i));
}

function Chart({ points, monthly = false }: { points: ReturnType<typeof atUsers>[]; monthly?: boolean }) {
  const [selected, select] = useState(monthly ? 0 : 10);
  const index = Math.min(selected, points.length - 1);
  const point = points[index];
  const max = Math.max(...points.map((p) => p.cost), 0.01);
  const month = monthly ? "Month " + (index + 1) + " · " : "";
  return (
    <div className="cost-chart">
      <strong>{month}{number(point.users)} users · {money(point.cost)}/mo</strong>
      <svg viewBox="0 0 260 96" aria-hidden="true">
        {points.map(({ cost }, i) => {
          const width = 260 / points.length;
          const y = 94 - 92 * cost / max;
          return (
            <g key={i} onPointerEnter={() => select(i)} onClick={() => select(i)}>
              <rect x={i * width} width={width} height="96" fill="transparent" />
              <rect x={i * width + 1} y={y} width={width - 2} height={96 - y}
                fill="currentColor" opacity={i === index ? 1 : 0.35} />
            </g>
          );
        })}
      </svg>
      <input type="range" aria-label="Explore projected monthly costs"
        aria-valuetext={month + number(point.users) + " users, " + money(point.cost)}
        min={0} max={points.length - 1} value={index} onChange={(e) => select(+e.target.value)} />
      <div><span>{number(points[0].users)} users</span><span>{number(points[points.length - 1].users)} users</span></div>
    </div>
  );
}

export default function Growth({ project, rates }: { project: Project; rates: Rates }) {
  const [open, setOpen] = useState(false);
  const [growth, setGrowth] = useState(5);
  const [months, setMonths] = useState(12);
  const series = useMemo(() => open ? forecast(project, rates, growth, months) : [],
    [open, project, rates, growth, months]);
  const over = series.findIndex((p) => project.workload.monthlyBudget > 0 && Math.round(p.cost * 100) > Math.round(project.workload.monthlyBudget * 100));
  const points = useMemo(() => open ? Array.from({ length: 21 }, (_, i) =>
    atUsers(project, rates, (project.workload.users || 1000) * i / 10)) : [], [open, project, rates]);
  return (
    <details className="cost-plan" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Cost vs. active users</summary>
      <p>Only active users change. Storage, uploads, configured routes and provisioned capacity stay fixed.</p>
      {open && <Chart points={points} />}
      <h3>Growth forecast</h3>
      <p>Month 1 uses current users. Growth compounds monthly at today’s rates.</p>
      <NumberField label="Monthly user growth (%)" value={growth} min={-100} max={50} onChange={setGrowth} />
      <SelectField label="Forecast period" value={String(months)}
        options={[12, 24, 36].map((n) => ({ value: String(n), label: n + " months" }))}
        onChange={(v) => setMonths(Number(v))} />
      {open && <Chart points={series} monthly />}
      <p>Total for {months} months · <strong>{money(series.reduce((sum, p) => sum + p.cost, 0))}</strong></p>
      {over >= 0 && <p>First over budget in month {over + 1}.</p>}
    </details>
  );
}
