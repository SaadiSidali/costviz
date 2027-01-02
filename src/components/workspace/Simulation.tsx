import { useEffect, useMemo, useState } from "react";
import { useWorkspace } from "../../store/workspace-store";
import { outageImpact, scalingExposure, capacityRange, userCapacity, fullAt, scheduledRate, type Benchmark, retryLoad, parseTrafficCsv, criticalPaths, outageGroups, replay, trafficAt } from "../../utils/canvas/simulation";
import { hoursPerMonth } from "../../config/values";
import { estimate } from "../../models/model";
import { money, number } from "../../utils/format";
import { nodeLabel } from "../../utils/pricing/billing";
import { NumberField, SelectField, ToggleField } from "../shared/SettingsField";

export default function Simulation({ visible }: { visible: boolean }) {
  const project = useWorkspace((s) => s.project);
  const rates = useWorkspace((s) => s.rates);
  const groups = useMemo(() => outageGroups(project.nodes), [project.nodes]);
  const failures = useMemo(() => criticalPaths(project), [project]);
  const [base, setBase] = useState(100);
  const [pattern, setPattern] = useState("steady");
  const [doubling, setDoubling] = useState(24);
  const [ceiling, setCeiling] = useState(100000);
  const [hour, setHour] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [samples, setSamples] = useState<number[]>([]);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const last = pattern === "measured" ? samples.length - 1 : 167;
  const [jobRate, setJobRate] = useState(0);
  const [jobStart, setJobStart] = useState(0);
  const [jobDuration, setJobDuration] = useState(1);
  function incoming(at: number) {
    const traffic = pattern === "measured" ? samples[at] : trafficAt(base, pattern, at, doubling, ceiling);
    return traffic + scheduledRate(jobRate, at, jobStart, jobDuration);
  }
  const requests = incoming(hour);
  const projection = useMemo(() => visible && rates
    ? estimate(project, rates, 1, Math.round(requests * hoursPerMonth * 3600))
    : null, [visible, project, rates, requests]);
  useEffect(() => {
    if (!visible || hour >= last) setPlaying(false);
    if (!visible || !playing || hour >= last) return;
    const timer = window.setTimeout(() => setHour(hour + 1), 1000 / speed);
    return () => window.clearTimeout(timer);
  }, [hour, last, playing, speed, visible]);
  const [benchmarks, setBenchmarks] = useState<Record<string, Benchmark>>({});
  const [readPercent, setReadPercent] = useState(100);
  const [offline, setOffline] = useState(new Set<string>());
  const [broken, setBroken] = useState(new Set<string>());
  const [traceOpen, setTraceOpen] = useState(false);
  if (!visible) return null;
  const labels = new Map(project.nodes.map(n => [n.id, nodeLabel(n)]));
  const baseline = replay(project, incoming, hour, benchmarks, readPercent);
  const diskFailure = Object.values(benchmarks).some(b => fullAt(b) <= hour);
  const scenario = offline.size || broken.size || diskFailure
    ? replay(project, incoming, hour, benchmarks, readPercent, offline, broken, true) : baseline;
  const { load, flows, reads, hits, pending, delays, performance } = scenario;
  const impacts = scenario === baseline ? [] : outageImpact(baseline, scenario, benchmarks);
  return (
    <div className="cost-plan">
      <details>
        <summary>Import hourly traffic CSV</summary>
        <p>Use hour,rps as the header. Add up to 168 rows starting at Monday midnight, such as 0,50 then 1,72.5 on the next line. Read locally for this session.</p>
        <input type="file" aria-label="Hourly request rates" accept=".csv" disabled={reading}
          style={{ maxWidth: "100%" }} onChange={async event => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (!file) return;
            setReading(true);
            setError("");
            try {
              if (file.size > 65536) throw Error("Choose a CSV up to 64 KB.");
              const next = parseTrafficCsv(await file.text());
              setSamples(next);
              setHour(0);
              setPlaying(false);
              setPattern("measured");
            } catch (err) { setError(err instanceof Error ? err.message : "Could not read CSV."); }
            finally { setReading(false); }
          }} />
        {error && <p role="alert">{error}</p>}
      </details>
      {pattern !== "measured" && <NumberField label="Base requests per second" value={base} onChange={setBase} />}
      <SelectField label="Weekly traffic scenario" value={pattern}
        options={[
          ...(samples.length ? [{ value: "measured", label: "Imported CSV · " + samples.length + " hours" }] : []),
          { value: "steady", label: "Steady traffic" },
          { value: "daily", label: "Evening peak · 1.5×" },
          { value: "weekly", label: "Daily peaks · half on weekends" },
          { value: "launch", label: "Monday noon launch · 5×" },
          { value: "viral", label: "Viral growth with a ceiling" },
          { value: "growth", label: "Double over one week" },
        ]} onChange={(v) => { setPattern(v); setHour(0); setPlaying(false); }} />
      {pattern === "viral" && <>
        <NumberField label="Hours to double traffic" min={1} max={168} value={doubling} onChange={setDoubling} />
        <NumberField label="Peak requests per second" value={ceiling} onChange={setCeiling} />
        {ceiling < base && <p>The peak caps traffic from the first hour.</p>}
      </>}
      <details>
        <summary>Daily scheduled workload</summary>
        <NumberField label="Extra incoming requests/s" value={jobRate} onChange={setJobRate} />
        <NumberField label="Start hour (0–23)" max={23} step={1} value={jobStart} onChange={setJobStart} />
        <NumberField label="Duration in hours" min={1} max={24} step={1} value={jobDuration} onChange={setJobDuration} />
        <p>Added after the traffic pattern or CSV, including across midnight. Uses the same routes and read percentage.</p>
      </details>
      <strong>{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][Math.floor(hour / 24)]} {hour % 24}:00 · {number(requests)} requests/s</strong>
      {projection && (
        <p><strong>{money(projection.total)} / month</strong> if this hour’s incoming API rate held for {hoursPerMonth} hours.
          Other usage stays fixed. Outages and capacity limits affect routing only.</p>
      )}
      <input type="range" aria-label="Hour of simulated week" min={0} max={last} value={hour} disabled={!last}
        style={{ width: "100%" }} onChange={(e) => setHour(Number(e.target.value))} />
      <button className="button secondary" disabled={!last} onClick={() => {
        if (hour === last) setHour(0);
        setPlaying(!playing);
      }}>{playing ? "Pause" : "Play"}</button>{" "}
      <button className="button secondary" onClick={() => { setHour(0); setPlaying(false); }}>Rewind</button>
      <SelectField label="Playback speed" value={String(speed)}
        options={[1, 4, 12].map((n) => ({ value: String(n), label: n + " hours / second" }))}
        onChange={(v) => setSpeed(Number(v))} />
      <NumberField label="Incoming reads (%)" max={100} value={readPercent} onChange={setReadPercent} />
      <p>Writes bypass caches. Each service applies its capacity proportionally to reads and writes before serving cache hits locally.</p>
      <p>Traffic splits equally among next-hop services on shortest paths from the audience. Back edges and same-level links are ignored. Limits cap forwarded traffic. Zero means unlimited.</p>
      <p>Offline services are removed from routing. Remaining paths share the load, assuming automatic rerouting. Reachability alone cannot guarantee application availability.</p>
      {scenario !== baseline && <details open>
        <summary>Outage impact · {impacts.length} services changed</summary>
        <p>Compared with healthy routing at the same hour. User equivalents divide lost successful requests/s by the supplied per-user rate. A user may depend on several services. Rerouting may restore service elsewhere.</p>
        {impacts.map(({ id, lostPath, redirected, missing, users }) => <p key={id}>
          <strong>{labels.get(id)}</strong>
          {lostPath && " · No surviving path"}
          {redirected > 0 && " · " + number(redirected) + " extra requests/s"}
          {missing > 0 && " · " + number(missing) + " fewer successful requests/s"}
          {users !== null && " · " + number(users) + " active user equivalents"}
        </p>)}
        {!impacts.length && <p>No loss of reachability or successful throughput detected.</p>}
      </details>}
      {groups.size > 0 && <SelectField label="Add regional or zone outage" value=""
        options={[{ value: "", label: "Choose a location to take offline" },
          ...Array.from(groups, ([value, group]) => ({
            value, label: group.label, meta: group.ids.length + " services",
          }))]}
        onChange={(value) => {
          const group = groups.get(value);
          if (group) setOffline(new Set([...offline, ...group.ids]));
        }} />}
      {offline.size > 0 && <button className="button secondary" onClick={() => setOffline(new Set())}>Restore all services</button>}
      <details>
        <summary>Single points of failure · {failures.size}</summary>
        <p>Each finding removes one service from the healthy graph and lists other services that lose every path from the audience. Check whether an independent route or failover is needed.</p>
        {project.nodes.filter((n) => failures.has(n.id)).map((n) => (
          <p key={n.id}><strong>{nodeLabel(n)}</strong> isolates {project.nodes
            .filter((target) => failures.get(n.id)!.includes(target.id)).map(nodeLabel).join(", ")}</p>
        ))}
      </details>
      <details onToggle={event => setTraceOpen(event.currentTarget.open)}>
        <summary>Link traffic & outages · {broken.size} offline</summary>
        <p>Each row shows requests per second along one directed link. Cutting a link recalculates the shortest remaining paths.</p>
        {!!broken.size && <button className="button secondary" onClick={() => setBroken(new Set())}>Restore all links</button>}
        {traceOpen && project.edges.map(edge => {
          const rate = flows.get(edge.id);
          const normal = baseline.flows.get(edge.id);
          return <fieldset className="host-container" key={edge.id}>
            <legend>{labels.get(edge.source)} → {labels.get(edge.target)}</legend>
            <strong>{broken.has(edge.id) ? "Offline" : rate === undefined ? "Unused path" : number(rate) + " requests/s"}</strong>
            {normal !== rate && <p>Healthy baseline · {number(normal ?? 0)} requests/s</p>}
            <ToggleField label="Cut this link" checked={broken.has(edge.id)} onChange={down => {
              const next = new Set(broken);
              if (down) next.add(edge.id);
              else next.delete(edge.id);
              setBroken(next);
            }} />
          </fieldset>;
        })}
      </details>
      <p>This session-only scenario leaves the bill unchanged.</p>
      {project.nodes.filter((n) => n.id !== "users").map((n) => {
        const value = load.get(n.id);
        const before = baseline.load.get(n.id);
        const failed = offline.has(n.id);
        const bench = benchmarks[n.id] ?? {};
        const change = (patch: Benchmark) => setBenchmarks(prev => ({
          ...prev, [n.id]: { ...prev[n.id], ...patch },
        }));
        const range = capacityRange(bench);
        const { attempts, served, limit, replicas, starting } = performance.get(n.id) ?? retryLoad(0, bench);
        const users = userCapacity(bench, limit);
        const exposure = scalingExposure(bench, replicas);
        const read = reads.get(n.id) ?? 0;
        const delay = delays.get(n.id);
        return (
          <fieldset key={n.id} className="host-container">
            <legend>{nodeLabel(n)}</legend>
            <ToggleField label="Simulate outage" checked={failed} onChange={(checked) => {
              const next = new Set(offline);
              if (checked) next.add(n.id);
              else next.delete(n.id);
              setOffline(next);
            }} />
            <strong>{fullAt(bench) <= hour ? "Offline · disk full" : failed ? "Offline" : value === undefined
              ? before === undefined ? "No audience path" : "Lost audience path"
              : number(value) + " requests/s"}</strong>
            {delay && delay.max > 0 && <p>Audience path · {number(delay.min)}{delay.min !== delay.max && "–" + number(delay.max)} ms</p>}
            {value !== undefined && <p>{number(read)} reads/s · {number(Math.max(0, value - read))} writes/s · {number(hits.get(n.id) ?? 0)} cache hits/s</p>}
            <NumberField label="Read cache hit rate (%)" max={100} value={bench.hitRate ?? 0}
              onChange={hitRate => change({ hitRate })} />
            {before !== undefined && before !== value && <p>Healthy baseline · {number(before)} requests/s</p>}
            {value !== undefined && limit > 0 && attempts > limit &&
              <p role="status">Bottleneck · {number(attempts - limit)} attempts/s above capacity</p>}
            {value !== undefined && limit > 0 && <p>Effective limit {number(limit)}/s · {number(Math.max(0, limit - attempts))}/s spare · {number(attempts / limit * 100)}% demand</p>}
            <NumberField label="Capacity (requests/s)" value={bench.capacity ?? 0}
              onChange={capacity => change({ capacity })} />
            <details>
              <summary>Autoscaling{value !== undefined && replicas > 1 ? " · " + replicas + " replicas" : ""}</summary>
              <NumberField label="Maximum replicas" min={1} max={1000} step={1} value={bench.maxReplicas ?? 1}
                onChange={maxReplicas => change({ maxReplicas })} />
              <NumberField label="Target utilization (%)" min={1} max={100} value={bench.target ?? 80}
                onChange={target => change({ target })} />
              <NumberField label="Startup seconds per new replica" max={3600} value={bench.startupSeconds ?? 0}
                onChange={startupSeconds => change({ startupSeconds })} />
              <p>One warm replica minimum. All throughput limits are per replica. Each hour scales to demand, with new replicas unavailable during startup. Costs stay unchanged.</p>
              {!range.nominal ? <p>Set a per-replica throughput limit first.</p> :
                value !== undefined && <p>{replicas} replicas · {starting} starting · {number(limit)} attempts/s averaged this hour</p>}
            </details>
            <details>
              <summary>Scaling budget</summary>
              <NumberField label="USD per replica-hour" value={bench.replicaRate ?? 0}
                onChange={replicaRate => change({ replicaRate })} />
              <NumberField label="Hourly service budget (USD, 0 disables)" step={0.01} value={bench.hourlyBudget ?? 0}
                onChange={hourlyBudget => change({ hourlyBudget })} />
              <p>Full-hour replica charge including startup. Excludes other services, traffic and discounts. Separate from the stack estimate.</p>
              {!!bench.replicaRate && <p role="status">
                {value === undefined ? "No simulated load path" : money(exposure.current) + " this hour"} · {money(exposure.peak)} at maximum scale.
                {" "}{value === undefined ? "" : exposure.warning}
              </p>}
            </details>
            <details>
              <summary>Benchmark uncertainty</summary>
              <NumberField label="Throughput variation (±%)" max={99} value={bench.variation ?? 0}
                onChange={variation => change({ variation })} />
              {range.nominal ? <p>Capacity range · {number(range.low)}–{number(range.high)} attempts/s. This is a sensitivity range around the tightest benchmark.</p>
                : <p>Set a capacity or resource limit to see a range.</p>}
              <ToggleField label="Simulate the low estimate" checked={!!bench.conservative}
                onChange={conservative => change({ conservative })} />
            </details>
            <details>
              <summary>Disk exhaustion</summary>
              <NumberField label="Storage capacity (GB, 0 disables)" value={bench.diskGB ?? 0}
                onChange={diskGB => change({ diskGB })} />
              <NumberField label="Initially used (GB)" value={bench.usedGB ?? 0}
                onChange={usedGB => change({ usedGB })} />
              <NumberField label="Net growth (GB/hour)" value={bench.growthGB ?? 0}
                onChange={growthGB => change({ growthGB })} />
              {!!bench.diskGB && <p>Free now · {number(Math.max(0, bench.diskGB - (bench.usedGB ?? 0) - hour * (bench.growthGB ?? 0)))} GB.
                {Number.isFinite(fullAt(bench)) ? " Offline from hour " + fullAt(bench) + " (Monday midnight = 0)." : " No projected exhaustion."}</p>}
              <p>Constant growth regardless of traffic. Increase capacity or reduce usage to recover.</p>
            </details>
            <details>
              <summary>Hourly queue · {number(pending.get(n.id)?.count ?? 0)} waiting</summary>
              <NumberField label="Queue slots (0 disables)" value={bench.queueSize ?? 0} step={1}
                onChange={queueSize => change({ queueSize })} />
              <p>Excess demand waits until the next hour. Queued work is averaged into that hour’s load. Settings and outages apply from Monday midnight.</p>
              <p>Overflow this hour · {number(pending.get(n.id)?.overflow ?? 0)} requests dropped</p>
            </details>
            <details>
              <summary>Timeouts & retries</summary>
              <NumberField label="Attempts timing out (%)" max={100} value={bench.timeoutPercent ?? 0}
                onChange={timeoutPercent => change({ timeoutPercent })} />
              <NumberField label="Max additional attempts" max={10} step={1} value={bench.retries ?? 0}
                onChange={retries => change({ retries })} />
              <p>Independent timeouts retry locally. Capacity limits total attempts. Only successful requests continue downstream.</p>
              {value !== undefined && <p>{number(attempts)} attempts/s · {number(served)} successful/s · {number(value - served)} unfinished/s</p>}
            </details>
            <details>
              <summary>Database & active users</summary>
              <NumberField label="Measured queries per second" value={bench.qps ?? 0} onChange={qps => change({ qps })} />
              <NumberField label="Mean queries per attempt" value={bench.queries ?? 0} onChange={queries => change({ queries })} />
              {value !== undefined && !!bench.queries && <p>Required queries/s · {number(attempts * bench.queries)}</p>}
              <NumberField label="Requests/s per active user at this service" value={bench.perUser ?? 0} onChange={perUser => change({ perUser })} />
              <p>Enter per-user traffic before retries. The estimate uses this service’s tightest limit and the retry policy.</p>
              {users !== null && <p>Active user capacity · {number(users)}</p>}
            </details>
            <details>
              <summary>CPU & working memory</summary>
              <NumberField label="Available CPU cores" value={bench.cores ?? 0} onChange={cores => change({ cores })} />
              <NumberField label="Measured CPU ms per attempt" value={bench.cpuMs ?? 0} onChange={cpuMs => change({ cpuMs })} />
              <NumberField label="Available working memory (MiB)" value={bench.memoryMiB ?? 0} onChange={memoryMiB => change({ memoryMiB })} />
              <NumberField label="Mean MiB per active attempt" value={bench.requestMiB ?? 0} onChange={requestMiB => change({ requestMiB })} />
              <p>Use available resources after overhead. Memory uses mean service time from Latency & concurrency. Zero disables each limit. Averages cannot predict individual allocation failures.</p>
              {value !== undefined && !!bench.cpuMs && <p>CPU needed · {number(attempts * bench.cpuMs / 1000)} cores</p>}
              {value !== undefined && !!bench.requestMiB && !!bench.latency &&
                <p>Working memory needed · {number(attempts * bench.requestMiB * bench.latency / 1000)} MiB</p>}
            </details>
            <details>
              <summary>Bandwidth & disk operations</summary>
              <NumberField label="Available bandwidth (Mbps)" value={bench.mbps ?? 0}
                onChange={mbps => change({ mbps })} />
              <NumberField label="Combined request and response (decimal KB)" value={bench.kb ?? 0}
                onChange={kb => change({ kb })} />
              <NumberField label="Available disk IOPS" value={bench.iops ?? 0}
                onChange={iops => change({ iops })} />
              <NumberField label="Average disk operations per request" value={bench.operations ?? 0}
                onChange={operations => change({ operations })} />
              <p>Each pair limits incoming requests when both values are positive. Use averages across hits and misses.</p>
              {value !== undefined && !!bench.kb && <p>Required bandwidth · {number(attempts * bench.kb * 8 / 1000)} Mbps</p>}
              {value !== undefined && !!bench.operations && <p>Required IOPS · {number(attempts * bench.operations)}</p>}
            </details>
            <details>
              <summary>Latency & concurrency</summary>
              <NumberField label="Mean service time (ms)" value={bench.latency ?? 0}
                onChange={latency => change({ latency })} />
              <NumberField label="Inbound hop delay (ms)" value={bench.transit ?? 0}
                onChange={transit => change({ transit })} />
              <p>Path range sums service and hop times on active audience routes. Unset times count as zero. Excludes queue waits and retry delays.</p>
              <NumberField label="Concurrent slots or connections" value={bench.concurrency ?? 0}
                step={1} onChange={concurrency => change({ concurrency })} />
              <p>One slot per request for its full service time. Set both values to cap forwarding at slots ÷ seconds per request.</p>
              {value !== undefined && !!bench.latency &&
                <p>Average slots needed at incoming demand · {number(attempts * bench.latency / 1000)}</p>}
            </details>
          </fieldset>
        );
      })}
    </div>
  );
}
