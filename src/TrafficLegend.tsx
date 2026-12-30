import type { BidirectionalPattern } from "./route-appearance";

export default function TrafficLegend({
  active,
  onToggle,
  pattern,
  onPatternChange,
}: {
  active: boolean;
  onToggle: () => void;
  pattern: BidirectionalPattern;
  onPatternChange: (pattern: BidirectionalPattern) => void;
}) {
  return (
    <details className="traffic-legend">
      <summary>
        Route key{" "}
        <span>
          <i className="legend-paid" /> Paid in <i className="legend-free" />{" "}
          Free in
        </span>
      </summary>
      <div>
        <span>
          <i className="legend-paid" />
          Paid ingress
        </span>
        <span>
          <i className="legend-free" />
          Free ingress
        </span>
      </div>
      <p>
        One line per connection. Ingress in either direction can make it
        chargeable.
      </p>
      <p>
        <i className="legend-internet" />
        White dots: internet · Teal dots: private
      </p>
      <small>
        Illustration, not live traffic. Free ingress can still have egress or
        processing charges. Respects reduced motion.
      </small>
      <label className="traffic-pattern">
        Two-way activity
        <select
          value={pattern}
          onChange={(e) =>
            onPatternChange(e.target.value as BidirectionalPattern)
          }
        >
          <option value="meet">Endpoints → center</option>
          <option value="split">Center → endpoints</option>
        </select>
      </label>
      <small>Direction follows forward/return GB in Connections.</small>
      <button type="button" onClick={onToggle}>
        {active ? "Pause connection activity" : "Resume connection activity"}
      </button>
    </details>
  );
}
