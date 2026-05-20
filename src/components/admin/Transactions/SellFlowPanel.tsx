import { Card, CardContent, CardHeader, CardTitle } from "../../ui/card";
import { TestingPanel } from "./TestingPanel";
import { LCManager } from "./LCManager";
import type { Order } from "../../../store/dashboardStore";
import { useTestingLabs } from "../../../hooks/useTestingLabs";

export function SellFlowPanel({
  order,
  onAssignTesting,
  onIssueLC,
}: {
  order: Order;
  onAssignTesting?: (lab: string, resultSummary?: string) => void;
  onIssueLC?: (lcNumber: string) => void;
}) {
  const { labs } = useTestingLabs();
  return (
    <div className="space-y-6">
      <TestingPanel
        order={order}
        labs={labs}
        onAssign={onAssignTesting}
      />
      <LCManager
        order={order}
        banks={["SBI India", "HSBC Switzerland", "Standard Chartered Ghana"]}
        onIssueLC={onIssueLC}
      />
    </div>
  );
}
