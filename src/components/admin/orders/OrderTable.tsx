import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../../ui/card";
import { Input } from "../../ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../ui/table";
import { Button } from "../../ui/button";
import { StatusBadge } from "../../ui/status-badge";
import { Search } from "lucide-react";
import { BuyActions } from "./BuyActions";
import { BuyFlow6 } from "./BuyFlow6";
import { Badge } from "../../ui/badge";
import type { Order } from "../../../store/dashboardStore";
import { getRegistryUserName, getOrderIsInternational, useDashboardStore } from "../../../store/dashboardStore";
import { getBuyOrderPriceDisplay } from "../../../lib/buyOrderCatalogPrice";
import type { RegistryUserRow } from "../../../store/dashboardStore";
import { hidePriceAmounts } from "../../../lib/pricingFlags";

function sellListGlobalStep(order: Order): number {
  const m: Record<string, number> = {
    Submitted: 1,
    "Order Submitted": 1,
    "Awaiting Team Contact": 2,
    "Dashboard Contacted": 2,
    "Sample Test Required": 3,
    "Testing Scheduled": 3,
    "Testing Confirmed": 4,
    "Price Confirmed": 4,
    "Payment Initiated": 5,
    Completed: 6,
    "Order Completed": 6,
  };
  return m[order.status] ?? 3 + (order.currentStep ?? 1);
}

function sellListStepLabel(order: Order): string {
  const m: Record<string, string> = {
    Submitted: "Awaiting Contact",
    "Order Submitted": "Awaiting Contact",
    "Awaiting Team Contact": "Contact Confirmed",
    "Dashboard Contacted": "Contact Confirmed",
    "Sample Test Required": "Contact Confirmed",
    "Testing Scheduled": "Testing Assigned",
    "Testing Confirmed": "Testing Confirmed",
    "Price Confirmed": "LC / Payment Issued",
    "Payment Initiated": "LC / Payment Issued",
    "Logistics In Progress": "Logistics In Progress",
    Completed: "Completed",
    "Order Completed": "Completed",
    Cancelled: "Cancelled",
  };
  return m[order.status] ?? order.status;
}

export interface OrderTableProps {
  orders: Order[];
  registryUsers: RegistryUserRow[];
  searchTerm: string;
  onSearchChange: (value: string) => void;
  scopeFilter?: "all" | "domestic" | "international";
  onScopeFilterChange?: (value: "all" | "domestic" | "international") => void;
  onOpenDetails: (order: Order) => void;
  onOpenFullOrderDetail?: (orderId: string, type: "buy" | "sell") => void;
  onCallBuyer?: (order: Order) => void;
  onReserveEscrow?: (order: Order) => void;
  onTrack?: (order: Order) => void;
  onRelease?: (order: Order) => void;
  dispatch?: React.Dispatch<import("../../../store/dashboardStore").DashboardAction>;
  /** When true, show 6-step pipeline (Step column + BuyFlow6/SellFlow6). */
  use6StepFlow?: boolean;
  /** Called when user completes a step (global step 1-6). */
  onStepComplete?: (globalStep: number) => void;
}

export function OrderTable({
  orders,
  registryUsers,
  searchTerm,
  onSearchChange,
  scopeFilter,
  onScopeFilterChange,
  onOpenDetails,
  onOpenFullOrderDetail,
  onCallBuyer,
  onReserveEscrow,
  onTrack,
  onRelease,
  dispatch,
  use6StepFlow,
  onStepComplete,
}: OrderTableProps) {
  const { state: dashState } = useDashboardStore();
  return (
    <Card className="border-slate-200 dark:border-slate-700">
      <CardHeader className="pb-3">
        <div className="flex flex-col sm:flex-row justify-between gap-4 flex-wrap">
          <div>
            <CardTitle className="text-base">{use6StepFlow ? "All Orders" : "All orders"}</CardTitle>
            <CardDescription className="text-muted-foreground">
              {use6StepFlow
                ? "Each sell order below needs your action. Click View Order to open the full sell flow."
                : "Unified order pipeline. Orders managed in Buy/Sell Management."}
            </CardDescription>
          </div>
          <div className="flex gap-2 items-center flex-wrap">
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search Order ID, mineral, or buyer..."
                className="pl-9"
                value={searchTerm}
                onChange={(e) => onSearchChange(e.target.value)}
              />
            </div>
            {onScopeFilterChange && scopeFilter !== undefined && (
              <Select value={scopeFilter} onValueChange={onScopeFilterChange}>
                <SelectTrigger className="w-[140px]">
                  <SelectValue placeholder="Scope" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All orders</SelectItem>
                  <SelectItem value="domestic">Domestic only</SelectItem>
                  <SelectItem value="international">International only</SelectItem>
                </SelectContent>
              </Select>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="rounded-lg border border-slate-200 dark:border-slate-700 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50 dark:bg-slate-900/50">
                {use6StepFlow && <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Step</TableHead>}
                <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Status</TableHead>
                <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Order ID</TableHead>
                <TableHead className="font-semibold text-slate-900 dark:text-slate-100">User (Registry)</TableHead>
                <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Type</TableHead>
                <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Scope</TableHead>
                <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Mineral & Quantity</TableHead>
                <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Facility</TableHead>
                {!hidePriceAmounts() && <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Amount</TableHead>}
                <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Date</TableHead>
                <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Testing</TableHead>
                <TableHead className="text-right font-semibold text-slate-900 dark:text-slate-100">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orders.map((order) => {
                const isIntl = getOrderIsInternational(order, registryUsers);
                const user = getRegistryUserName(registryUsers, order.userId);
                const step = order.currentStep ?? 1;
                const globalStep = order.type === "Buy" ? step : sellListGlobalStep(order);
                return (
                  <TableRow key={order.id}>
                    {use6StepFlow && (
                      <TableCell>
                        {order.type === "Sell" ? (
                          <div className="flex flex-col gap-1">
                            <div className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300">
                              Step {sellListGlobalStep(order)}/6
                            </div>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">{sellListStepLabel(order)}</span>
                          </div>
                        ) : (
                          <Badge variant="secondary" className="text-sm font-semibold px-2.5 py-1 border border-slate-300 dark:border-slate-600 bg-slate-100 text-slate-800 dark:bg-slate-700 dark:text-slate-200">
                            Step {globalStep}/6
                          </Badge>
                        )}
                      </TableCell>
                    )}
                    <TableCell>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <StatusBadge status={order.status} orderType={order.type === "Sell" ? "Sell" : undefined} />
                        {order.contactVerified && (
                          <Badge variant="outline" className="text-xs border-emerald-500 text-emerald-700 dark:text-emerald-400">Verified</Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <button
                        type="button"
                        className="font-medium text-[#A855F7] hover:underline"
                        onClick={() => onOpenFullOrderDetail?.(order.id, order.type === "Buy" ? "buy" : "sell")}
                      >
                        {order.id}
                      </button>
                    </TableCell>
                    <TableCell className="text-sm text-slate-700 dark:text-slate-300">
                      {user}
                    </TableCell>
                    <TableCell>
                      <span
                        className={
                          order.type === "Buy"
                            ? "text-blue-600 dark:text-blue-400 font-medium"
                            : "text-amber-600 dark:text-amber-400 font-medium"
                        }
                      >
                        {order.type}
                      </span>
                    </TableCell>
                    <TableCell className="text-sm text-slate-900 dark:text-slate-100">
                      <span>
                        {isIntl ? "International" : "Domestic"}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div>
                        <div className="font-medium text-slate-900 dark:text-white">
                          {order.mineral}
                        </div>
                        <div className="text-sm text-muted-foreground">
                          {order.qty} {order.unit}
                        </div>
                      </div>
                    </TableCell>
<TableCell className="text-sm text-slate-900 dark:text-slate-100">
                        {order.facility?.name ?? "—"}
                    </TableCell>
                    {!hidePriceAmounts() && (
                      <TableCell className="font-medium text-slate-900 dark:text-slate-100">
                        {getBuyOrderPriceDisplay(order, dashState.minerals)}
                      </TableCell>
                    )}
                    <TableCell className="text-sm text-muted-foreground">
                      {order.createdAt}
                    </TableCell>
                    <TableCell className="text-xs max-w-[120px]">
                      {order.type === "Sell" ? (
                        (() => {
                          const rec = dashState.testingDetails[order.id];
                          const dot = "h-[5px] w-[5px] shrink-0 rounded-full";
                          const base = "inline-flex items-center gap-2 rounded-[20px] px-2.5 py-1 text-[11px] font-semibold w-fit";
                          if (rec?.isConfirmed) {
                            return (
                              <span className={`${base} bg-[#dcfce7] text-[#16a34a]`}>
                                <span className={dot} style={{ backgroundColor: "#16a34a" }} />
                                Testing Confirmed
                              </span>
                            );
                          }
                          if (rec?.sentVia && rec.sentVia.length > 0) {
                            return (
                              <span className={`${base} bg-[#dcfce7] text-[#16a34a]`}>
                                <span className={dot} style={{ backgroundColor: "#16a34a" }} />
                                Details Sent
                              </span>
                            );
                          }
                          if (rec?.isVerified && (!rec.sentVia || rec.sentVia.length === 0)) {
                            return (
                              <span className={`${base} bg-[#eff6ff] text-[#2563eb]`}>
                                <span className={dot} style={{ backgroundColor: "#2563eb" }} />
                                Testing Verified
                              </span>
                            );
                          }
                          if (rec) {
                            return (
                              <span className={`${base} bg-[#f5f3ff] text-[#7c3aed]`}>
                                <span className={dot} style={{ backgroundColor: "#7c3aed" }} />
                                Testing Assigned
                              </span>
                            );
                          }
                          return null;
                        })()
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex gap-2 flex-wrap justify-end items-start">
                        {use6StepFlow ? (
                          order.type === "Buy" && (order.currentStep ?? 1) <= 3 ? (
                            <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/50 min-w-[180px] text-slate-900 dark:text-slate-100">
                              <BuyFlow6
                                order={order}
                                onStepComplete={(completedStep) => onStepComplete?.(completedStep)}
                                onCallBuyer={onCallBuyer}
                                onReserveEscrow={onReserveEscrow}
                                dispatch={dispatch}
                              />
                            </div>
                          ) : order.type === "Buy" ? (
                            <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/50 min-w-[180px] text-slate-900 dark:text-slate-100">
                              <div className="min-w-[180px] space-y-2 text-left">
                                <div className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                                  Step {sellListGlobalStep(order)}/6
                                </div>
                                <div className="text-[13px] font-semibold text-slate-900 dark:text-slate-100">
                                  {sellListStepLabel(order)}
                                </div>
                                <div className="text-[12px] text-slate-500 dark:text-slate-400">
                                  Open <span className="font-medium">View Order</span> for the full sell flow.
                                </div>
                              </div>
                            </div>
                          ) : null
                        ) : (
                          <>
                            {order.type === "Buy" ? (
                              <BuyActions
                                order={order}
                                onCallBuyer={onCallBuyer}
                                onReserveEscrow={onReserveEscrow}
                                dispatch={dispatch}
                                onStepComplete={onStepComplete}
                              />
                            ) : null}
                          </>
                        )}
                        {!(use6StepFlow && order.type === "Sell") && (
                          <Button variant="outline" size="sm" onClick={() => onOpenDetails(order)}>
                            Details
                          </Button>
                        )}
                        {onOpenFullOrderDetail && (
                          <Button variant="ghost" size="sm" className="text-[#A855F7]" onClick={() => onOpenFullOrderDetail(order.id, order.type === "Buy" ? "buy" : "sell")}>
                            View Order
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
