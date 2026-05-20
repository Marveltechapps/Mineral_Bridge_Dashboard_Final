import { useMemo } from "react";
import { useDashboardStore, getRegistryUserName } from "../../../store/dashboardStore";
import { Card, CardContent, CardHeader, CardTitle } from "../../ui/card";
import { Button } from "../../ui/button";
import { toast } from "sonner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../ui/table";
import { Badge } from "../../ui/badge";
import { hidePriceAmounts } from "../../../lib/pricingFlags";

export function TradeFinanceLC({
  onOpenOrderDetail,
  onNavigateToTransactionsPage,
}: {
  onOpenOrderDetail?: (orderId: string, type: "buy" | "sell") => void;
  onNavigateToTransactionsPage?: () => void;
}) {
  const { state } = useDashboardStore();
  const allOrders = useMemo(
    () => [...state.buyOrders, ...state.sellOrders],
    [state.buyOrders, state.sellOrders]
  );

  const lcRows = useMemo(() => {
    const withLc = allOrders.filter((o) => o.lcNumber);
    return withLc.map((o) => ({
      lcNumber: o.lcNumber!,
      orderId: o.id,
      type: o.type,
      issuingBank: (o as { issuingBank?: string }).issuingBank ?? "—",
      advisingBank: o.correspondentBank ?? "—",
      amount: hidePriceAmounts() ? "—" : (o.aiEstimatedAmount ?? "—"),
      currency: o.currency ?? "USD",
      expiry: (o as { lcExpiry?: string }).lcExpiry ?? "—",
      paymentTerms: o.paymentTerms ?? "—",
      status: (o as { lcStatus?: string }).lcStatus ?? "Active",
      documents: (o as { documentsCount?: string }).documentsCount ?? "—",
      seller: getRegistryUserName(state.registryUsers, o.userId),
    }));
  }, [allOrders, state.registryUsers]);

  return (
    <Card className="border-slate-200 dark:border-slate-700">
      <CardHeader className="flex flex-row justify-between items-center">
        <CardTitle className="text-base">Letters of Credit ({lcRows.length} Active)</CardTitle>
        <Button
          className="bg-[#A855F7] hover:bg-purple-600"
          onClick={() => {
            toast.info("Issue New LC", { description: "Start an LC application from the Transactions page." });
            onNavigateToTransactionsPage?.();
          }}
        >
          + Issue New LC
        </Button>
      </CardHeader>
      <CardContent>
        <div className="rounded-lg border border-slate-200 dark:border-slate-700 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50 dark:bg-slate-900/50">
                <TableHead className="font-semibold">LC#</TableHead>
                <TableHead className="font-semibold">Order</TableHead>
                <TableHead className="font-semibold">Issuing Bank</TableHead>
                <TableHead className="font-semibold">Advising Bank</TableHead>
                {!hidePriceAmounts() && <TableHead className="font-semibold">Amount</TableHead>}
                <TableHead className="font-semibold">Payment Terms</TableHead>
                <TableHead className="font-semibold">Expiry</TableHead>
                <TableHead className="font-semibold">Status</TableHead>
                <TableHead className="font-semibold">Docs</TableHead>
                <TableHead className="text-right font-semibold">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lcRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="text-center text-muted-foreground py-8">
                    No letters of credit yet. LCs will appear when orders have an LC number assigned.
                  </TableCell>
                </TableRow>
              ) : lcRows.map((row) => (
                <TableRow key={row.lcNumber}>
                  <TableCell className="font-mono text-[#A855F7]">{row.lcNumber}</TableCell>
                  <TableCell>
                    <button
                      type="button"
                      className="font-medium text-[#A855F7] hover:underline"
                      onClick={() => onOpenOrderDetail?.(row.orderId, row.type === "Sell" ? "sell" : "buy")}
                    >
                      {row.orderId}
                    </button>
                  </TableCell>
                  <TableCell className="text-sm">{row.issuingBank}</TableCell>
                  <TableCell className="text-sm">{row.advisingBank}</TableCell>
                  {!hidePriceAmounts() && <TableCell className="font-medium">{row.amount} {row.currency}</TableCell>}
                  <TableCell className="text-sm">{row.paymentTerms}</TableCell>
                  <TableCell className="text-sm">{row.expiry}</TableCell>
                  <TableCell>
                    <Badge className={row.status === "Active" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}>
                      {row.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-sm">{row.documents}</TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        toast.info("Amend LC", { description: `${row.lcNumber} – open amendment flow or order.` });
                        onOpenOrderDetail?.(row.orderId, row.type === "Sell" ? "sell" : "buy");
                      }}
                    >
                      Amend
                    </Button>
                    <Button
                      size="sm"
                      className="ml-1 bg-[#A855F7] hover:bg-purple-600"
                      onClick={() => {
                        toast.success("Release LC", { description: `${row.lcNumber} – release funds / documents.` });
                        onOpenOrderDetail?.(row.orderId, row.type === "Sell" ? "sell" : "buy");
                      }}
                    >
                      Release
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="ml-1"
                      onClick={() => toast.info("Documents", { description: `${row.lcNumber} – view or upload documents.` })}
                    >
                      Docs
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
