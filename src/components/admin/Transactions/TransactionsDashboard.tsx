import { useCallback, useMemo, useState } from "react";
import { getRegistryUserName, useDashboardStore } from "../../../store/dashboardStore";
import { isDateInFinancialRange, orderRecordDate, transactionRecordDate } from "../../../lib/financialDateRange";
import { TransactionsTable, buildTransactionRows } from "./TransactionsTable";
import { Card, CardContent } from "../../ui/card";
import { Input } from "../../ui/input";
import { Button } from "../../ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../ui/table";

const toPositiveNumber = (value: unknown) => {
  const numeric = Number(value ?? 0);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
};

const resolveCurrency = (value: unknown) => {
  const raw = String(value ?? "").trim();
  return /^[A-Za-z]{3}$/.test(raw) ? raw.toUpperCase() : "USD";
};
export function TransactionsDashboard({
  onOpenOrderDetail,
  onOpenFinancialDetail,
  flowFilter = "sell",
  dateRange = "all",
}: {
  onOpenOrderDetail?: (orderId: string, type: "buy" | "sell") => void;
  onOpenFinancialDetail?: (orderId: string) => void;
  flowFilter?: "buy" | "sell";
  /** Same period filter as Financial & Reporting header dropdown. */
  dateRange?: string;
}) {
  const { state } = useDashboardStore();
  const [tableSearch, setTableSearch] = useState("");
  const testingDetailFor = useCallback((orderId: string) => {
    const order = state.sellOrders?.find((s) => s.id === orderId || (s as any).orderId === orderId) as any;
    return order?.testingDetails ??
      state.testingDetails?.[orderId] ??
      Object.values(state.testingDetails ?? {}).find((entry: any) => entry.orderId === orderId || entry.orderId === order?.orderId);
  }, [state.sellOrders, state.testingDetails]);

  const ordersInRange = useMemo(() => {
    const buy = state.buyOrders.filter((o) => isDateInFinancialRange(orderRecordDate(o), dateRange));
    const sell = state.sellOrders.filter((o) => isDateInFinancialRange(orderRecordDate(o), dateRange));
    return { buy, sell };
  }, [state.buyOrders, state.sellOrders, dateRange]);

  const transactionsInRange = useMemo(() => {
    const orderDates = new Map<string, Date>();
    for (const o of [...state.buyOrders, ...state.sellOrders]) {
      const d = orderRecordDate(o);
      if (d) orderDates.set(o.id, d);
    }
    return state.transactions.filter((tx) => {
      const d = transactionRecordDate(tx) ?? (tx.orderId ? orderDates.get(tx.orderId) : null);
      return isDateInFinancialRange(d, dateRange);
    });
  }, [state.transactions, state.buyOrders, state.sellOrders, dateRange]);

  const buyRows = useMemo(
    () =>
      buildTransactionRows(
        ordersInRange.buy,
        ordersInRange.sell,
        state.registryUsers,
        state.logisticsDetails,
        transactionsInRange,
        state.testingDetails,
        state.activeTestingOrders,
        state.minerals
      ).filter((row) => row.type === "Buy"),
    [
      ordersInRange.buy,
      ordersInRange.sell,
      state.registryUsers,
      state.logisticsDetails,
      transactionsInRange,
      state.testingDetails,
      state.activeTestingOrders,
      state.minerals,
    ]
  );
  const sellRows = useMemo(() => {
    return ordersInRange.sell.map((order) => {
      const o = order as any;
      const testingDetail = testingDetailFor(order.id) as any;
      const currency = resolveCurrency(order.currency);
      const isCancelled = order.status === "Cancelled";
      const payment = isCancelled ? null : toPositiveNumber(o.lcAmount ?? o.paymentAmount ?? o.transferAmount);
      const testFee = isCancelled ? null : toPositiveNumber(testingDetail?.testingAmount ?? o.testingFee);
      const transport = isCancelled ? null : toPositiveNumber(o.transportCost);
      const insurance = isCancelled ? null : toPositiveNumber(o.insuranceAmount);
      const platformFee = isCancelled ? null : toPositiveNumber(o.platformFee);
      const total = [payment, testFee, transport, insurance, platformFee]
        .map((value) => Number(value ?? 0))
        .reduce((sum, value) => sum + value, 0);
      const carrier = o.logisticsCarrier ?? o.carrierName ?? o.logisticsCarrierName ?? "—";
      return {
        order,
        seller: o.sellerName ?? getRegistryUserName(state.registryUsers, order.userId) ?? "—",
        payment,
        testFee,
        transport,
        insurance,
        platformFee,
        total: total > 0 ? total : null,
        currency,
        carrier,
        settlementStatus: order.mineralCollected ? "Released" : payment ? "Initiated" : "Pending",
      };
    });
  }, [ordersInRange.sell, state.registryUsers, testingDetailFor]);
  const filteredRows = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    if (!q) return buyRows;
    return buyRows.filter((r) =>
      [
        r.id,
        r.mineral,
        `${r.qty} ${r.unit}`,
        r.buyer,
        r.seller,
        r.status,
        r.value,
        r.paymentType ?? "",
        r.paymentAmount ?? "",
        r.totalDue ?? "",
        r.paymentStatus ?? "",
        r.settlementStatus ?? "",
        r.trackingStatus ?? "",
        r.lc,
        r.testingCompany ?? "",
        r.carrier ?? "",
        r.transportAmount ?? "",
        r.testing,
        r.logistics,
        r.buyerSearchName ?? "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [buyRows, tableSearch]);
  const filteredSellRows = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    if (!q) return sellRows;
    return sellRows.filter((row) =>
      [
        row.order.orderId ?? row.order.id,
        row.order.mineral ?? "",
        row.order.qty ?? "",
        row.order.unit ?? "",
        row.seller,
        row.order.status,
        row.payment ?? "",
        row.testFee ?? "",
        row.transport ?? "",
        row.insurance ?? "",
        row.platformFee ?? "",
        row.total ?? "",
        row.settlementStatus,
        row.carrier,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [sellRows, tableSearch]);

  const emptyMessage = useMemo(() => {
    if (tableSearch.trim()) {
      return flowFilter === "buy" ? "No matching buy orders" : "No matching sell orders";
    }
    if (dateRange !== "all") {
      return flowFilter === "buy"
        ? "No buy orders in the selected period"
        : "No sell orders in the selected period";
    }
    return flowFilter === "buy" ? "No buy orders yet" : "No sell orders yet";
  }, [flowFilter, tableSearch, dateRange]);
  const showSellEmptyState = flowFilter === "sell" && ordersInRange.sell.length === 0;
  const openBuyOrder = (row: (typeof filteredRows)[number]) => {
    onOpenOrderDetail?.(row.id, "buy");
  };
  const openSellOrder = (orderId: string) => {
    if (onOpenFinancialDetail) {
      onOpenFinancialDetail(orderId);
      return;
    }
    onOpenOrderDetail?.(orderId, "sell");
  };
  const formatAmount = (value: number | null, currency: string) => (value != null ? `${value} ${currency}` : "—");

  return (
    <div className="p-6 space-y-6">
      {/* Main table */}
      {showSellEmptyState ? (
        <Card className="border-dashed border-slate-300 dark:border-slate-700">
          <CardContent className="py-10 text-center text-muted-foreground">
            No sell orders yet
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="flex items-center gap-3">
            <Input
              value={tableSearch}
              onChange={(e) => setTableSearch(e.target.value)}
              placeholder="Search order ID, mineral, seller, status..."
              className="max-w-xl"
            />
            {tableSearch.trim() && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setTableSearch("")}
              >
                Clear
              </Button>
            )}
          </div>
          {flowFilter === "buy" ? (
            <TransactionsTable
              rows={filteredRows}
              flowFilter={flowFilter}
              emptyMessage={emptyMessage}
              onRowClick={openBuyOrder}
              onViewFlow={openBuyOrder}
            />
          ) : (
            <div className="rounded-md border border-slate-200 dark:border-slate-700 overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Order ID</TableHead>
                    <TableHead>Mineral & Qty</TableHead>
                    <TableHead>Seller</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Payment</TableHead>
                    <TableHead>Testing Fee</TableHead>
                    <TableHead>Transport</TableHead>
                    <TableHead>Insurance</TableHead>
                    <TableHead>Platform Fee</TableHead>
                    <TableHead>Total</TableHead>
                    <TableHead>Settlement Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredSellRows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={12} className="h-24 text-center text-muted-foreground">
                        {emptyMessage}
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredSellRows.map((row) => (
                      <TableRow
                        key={row.order.id}
                        className="cursor-pointer"
                        onClick={() => openSellOrder(row.order.orderId ?? row.order.id)}
                      >
                        <TableCell className="font-medium">{row.order.orderId ?? row.order.id}</TableCell>
                        <TableCell>{[row.order.mineral, row.order.qty ? `${row.order.qty} ${row.order.unit ?? ""}`.trim() : ""].filter(Boolean).join(" • ") || "—"}</TableCell>
                        <TableCell>{row.seller}</TableCell>
                        <TableCell>{row.order.status ?? "—"}</TableCell>
                        <TableCell>{formatAmount(row.payment, row.currency)}</TableCell>
                        <TableCell>{formatAmount(row.testFee, row.currency)}</TableCell>
                        <TableCell>{formatAmount(row.transport, row.currency)}</TableCell>
                        <TableCell>{formatAmount(row.insurance, row.currency)}</TableCell>
                        <TableCell>{formatAmount(row.platformFee, row.currency)}</TableCell>
                        <TableCell>{formatAmount(row.total, row.currency)}</TableCell>
                        <TableCell>
                          <span
                            className={
                              row.settlementStatus === "Released"
                                ? "text-emerald-600 font-medium"
                                : row.settlementStatus === "Initiated"
                                  ? "text-amber-600"
                                  : "text-slate-500"
                            }
                          >
                            {row.settlementStatus}
                          </span>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={(event) => {
                              event.stopPropagation();
                              openSellOrder(row.order.orderId ?? row.order.id);
                            }}
                          >
                            View Flow
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
