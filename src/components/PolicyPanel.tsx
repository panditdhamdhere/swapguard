import policy from "../../policy.json";
import { policySummary, type PolicyView } from "@/lib/ui";

const rows = policySummary(policy as PolicyView);

export function PolicyPanel() {
  return (
    <details className="surface policy-panel">
      <summary>Decision policy</summary>
      <dl className="policy-grid">
        {rows.map((row) => (
          <div key={row.label}>
            <dt>{row.label}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
