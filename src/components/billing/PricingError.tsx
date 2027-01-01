import { useWorkspace } from "../../store/workspace-store";

export default function PricingError() {
  const error = useWorkspace((s) => s.pricingError);
  const retry = useWorkspace((s) => s.loadPricing);
  if (!error) return null;
  return (
    <div className="pricing-error" role="alert">
      <p>{error}</p>
      <button className="button secondary" onClick={retry}>
        Retry pricing
      </button>
    </div>
  );
}
