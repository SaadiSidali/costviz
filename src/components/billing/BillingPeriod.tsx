import { Period } from "../../config/values";
import { useWorkspace } from "../../store/workspace-store";

export default function BillingPeriod({ className }: { className?: string }) {
  const period = useWorkspace((s) => s.period);
  const setPeriod = useWorkspace((s) => s.setPeriod);
  return (
    <div className={className} role="group" aria-label="Billing period">
      {Object.values(Period).map((value) => (
        <button
          key={value}
          aria-pressed={period === value}
          className={period === value ? "active" : ""}
          onClick={() => setPeriod(value)}
        >
          {value === Period.monthly ? "Monthly" : "Yearly"}
        </button>
      ))}
    </div>
  );
}
