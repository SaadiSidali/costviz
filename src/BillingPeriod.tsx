import { useWorkspace } from "./workspace-store";

export default function BillingPeriod({ className }: { className?: string }) {
  const period = useWorkspace((s) => s.period);
  const setPeriod = useWorkspace((s) => s.setPeriod);
  return (
    <div className={className} role="group" aria-label="Billing period">
      {(["monthly", "yearly"] as const).map((value) => (
        <button
          key={value}
          aria-pressed={period === value}
          className={period === value ? "active" : ""}
          onClick={() => setPeriod(value)}
        >
          {value === "monthly" ? "Monthly" : "Yearly"}
        </button>
      ))}
    </div>
  );
}
