import { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../../ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../ui/table";
import { Button } from "../../ui/button";
import { Badge } from "../../ui/badge";
import { useDashboardStore, getRegistryUserName } from "../../../store/dashboardStore";
import type { Transaction } from "../../../store/dashboardStore";
import { getBuyOrderPriceDisplay } from "../../../lib/buyOrderCatalogPrice";
import { hidePriceAmounts } from "../../../lib/pricingFlags";

export interface SettlementsTabProps {
  /** Called when user clicks Release Payment (parent shows confirm dialog then releases). */
  onReleasePaymentRequest?: (tx: Transaction) => void;
  onOpenOrderDetail?: (orderId: string, type: "buy" | "sell") => void;
}

export function SettlementsTab({
  onReleasePaymentRequest,
  onOpenOrderDetail,
}: SettlementsTabProps) {
  const { state } = useDashboardStore();

  const pendingSettlements = useMemo(
    () => state.transactions.filter((t) => t.status === "Pending"),
    [state.transactions]
  );

  return (
    <Card className="border-slate-200 dark:border-slate-700">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">
          Pending Settlements ({pendingSettlements.length})
        </CardTitle>
        <CardDescription className="text-muted-foreground">
          Each row = money safe, ready to send to seller. Click &quot;Release Payment&quot; to complete the settlement and mark the order done.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="rounded-lg border border-slate-200 dark:border-slate-700 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50 dark:bg-slate-900/50">
                <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Order ID</TableHead>
                <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Transaction ID</TableHead>
                <TableHead className="font-semibold text-slate-900 dark:text-slate-100">User</TableHead>
                <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Mineral</TableHead>
                {!hidePriceAmounts() && <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Total due</TableHead>}
                <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Status</TableHead>
                <TableHead className="text-right font-semibold text-slate-900 dark:text-slate-100">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pendingSettlements.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                    No pending settlements.
                  </TableCell>
                </TableRow>
              ) : (
                pendingSettlements.map((tx) => {
                  const order = [...state.buyOrders, ...state.sellOrders].find(
                    (o) => o.id === tx.orderId
                  );
                  const dueDisplay = order ? getBuyOrderPriceDisplay(order, state.minerals) : tx.finalAmount;
                  const recordNorm = String(tx.finalAmount ?? "").replace(/[$,\s]/g, "").toLowerCase();
                  const dueNorm = String(dueDisplay ?? "").replace(/[$,\s]/g, "").toLowerCase();
                  const showRecordNote = Boolean(order && recordNorm && dueNorm && recordNorm !== dueNorm);
                  return (
                    <TableRow key={tx.id}>
                      <TableCell>
                        <button
                          type="button"
                          className="font-medium text-[#A855F7] hover:underline"
                          onClick={() =>
                            onOpenOrderDetail?.(tx.orderId, tx.orderType === "Buy" ? "buy" : "sell")
                          }
                        >
                          {tx.orderId}
                        </button>
                      </TableCell>
                      <TableCell className="font-mono text-sm text-slate-900 dark:text-slate-100">{tx.id}</TableCell>
                      <TableCell className="text-sm text-slate-900 dark:text-slate-100">
                        {order
                          ? getRegistryUserName(state.registryUsers, order.userId)
                          : "—"}
                      </TableCell>
                      <TableCell className="text-sm text-slate-900 dark:text-slate-100">{tx.mineral}</TableCell>
                      {!hidePriceAmounts() && (
                        <TableCell className="text-slate-900 dark:text-slate-100">
                          <div className="font-medium">{dueDisplay}</div>
                          {showRecordNote && (
                            <div className="text-xs text-muted-foreground mt-0.5">Record: {tx.finalAmount}</div>
                          )}
                        </TableCell>
                      )}
                      <TableCell>
                        <Badge variant="secondary" className="bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
                          {tx.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          className="bg-emerald-600 hover:bg-emerald-700 text-white"
                          onClick={() => onReleasePaymentRequest?.(tx)}
                        >
                          Release Payment
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
