import type { BidirectionalPattern } from "./route-appearance";
import { SelectField } from "./SettingsField";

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
      <p>
        Boxes: provider → region → VPC / network → AZ. Dotted inner boxes mark
        zones; solid inner boxes mark networks.
      </p>
      <small>
        Route labels show Internet or Private and any cross-AZ, cross-region or
        cross-network hops, including gateways. Private mode assumes provisioned
        connectivity; a matching box never makes traffic free.
      </small>
      <div className="traffic-pattern">
        <SelectField
          label="Two-way activity"
          value={pattern}
          onChange={(value) => onPatternChange(value as BidirectionalPattern)}
          options={[
            {
              value: "meet",
              label: "Endpoints → center",
              description:
                "Opposing dots travel from both services and meet in the middle. Use to emphasize traffic arriving from each side.",
            },
            {
              value: "split",
              label: "Center → endpoints",
              description:
                "Dots spread from the middle toward both services. Use to emphasize delivery to both ends. This only changes the illustration, not the cost.",
            },
          ]}
        />
      </div>
      <small>Direction follows forward/return GB in Connections.</small>
      <button type="button" onClick={onToggle}>
        {active ? "Pause connection activity" : "Resume connection activity"}
      </button>
    </details>
  );
}
