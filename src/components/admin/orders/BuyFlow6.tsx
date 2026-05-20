import { useState } from "react";
import { Button } from "../../ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "../../ui/dialog";
import { QRGenerator } from "../../ui/QRGenerator";
import type { Order } from "../../../store/dashboardStore";
import type { DashboardAction } from "../../../store/dashboardStore";
import { updateOrder as apiUpdateOrder } from "../../../lib/dashboardApi";
import { toast } from "sonner";
import { hidePriceAmounts } from "../../../lib/pricingFlags";

export interface BuyFlow6Props {
  order: Order;
  onStepComplete: (nextStep: number) => void;
  onCallBuyer?: (order: Order) => void;
  onReserveEscrow?: (order: Order) => void;
  dispatch?: React.Dispatch<DashboardAction>;
}

export function BuyFlow6({
  order,
  onStepComplete,
  onCallBuyer,
  onReserveEscrow,
  dispatch,
}: BuyFlow6Props) {
  const [loading, setLoading] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const currentStep = order.currentStep ?? 1;
  const value = hidePriceAmounts() ? "—" : (order.orderSummary?.total ?? order.aiEstimatedAmount ?? "—");
  const userName = order.contactInfo?.name ?? "Buyer";

  const handleStep1 = async () => {
    setQrOpen(true);
    setLoading(true);
    await new Promise((r) => setTimeout(r, 800));
    setLoading(false);
  };

  const confirmQRSent = () => {
    setQrOpen(false);
    toast.success(`QR sent to ${userName}`, { description: "Step 1 complete" });
    const nextStep = Math.min(currentStep + 1, 3);
    dispatch?.({ type: "SET_ORDER_CURRENT_STEP", payload: { orderId: order.id, type: "Buy", step: nextStep } });
    apiUpdateOrder(order.id, { currentStep: nextStep }).catch(() => toast.error("Failed to save"));
    onStepComplete(1);
  };

  const handleStep2 = async () => {
    setLoading(true);
    const phone = order.contactInfo?.phone ?? "";
    await new Promise((r) => setTimeout(r, 2000));
    setLoading(false);
    toast.success(`Call logged! ${userName} contacted. Step 2 COMPLETE!`, { description: hidePriceAmounts() ? "Step 3 unlocked" : "Step 3 (Reserve $) unlocked" });
    dispatch?.({ type: "SET_ORDER_CURRENT_STEP", payload: { orderId: order.id, type: "Buy", step: 3 } });
    apiUpdateOrder(order.id, { currentStep: 3 }).catch(() => toast.error("Failed to save"));
    onStepComplete(3);
    if (phone?.trim()) {
      window.open(`tel:${phone.trim().replace(/\s/g, "")}`, "_self");
    } else if (onCallBuyer) {
      onCallBuyer(order);
    }
  };

  const handleStep3 = () => {
    if (onReserveEscrow) {
      onReserveEscrow(order);
      return;
    }
    setLoading(true);
    (async () => {
      await new Promise((r) => setTimeout(r, 1500));
      setLoading(false);
      toast.success(`${value} reserved`, { description: "Escrow reserved in Financials" });
      const nextStep = 3;
      dispatch?.({ type: "SET_ORDER_CURRENT_STEP", payload: { orderId: order.id, type: "Buy", step: nextStep } });
      dispatch?.({
        type: "UPDATE_ORDER",
        payload: { ...order, escrowStatus: "Reserved", currentStep: nextStep },
      });
      apiUpdateOrder(order.id, { escrowStatus: "Reserved", currentStep: nextStep }).catch(() => toast.error("Failed to save"));
      onStepComplete(3);
    })();
  };

  return (
    <div className="space-y-2 text-sm text-black dark:text-slate-100">
      <div className="text-xs font-medium text-black dark:text-slate-100 mb-1">Step {currentStep}/6</div>
      {currentStep === 1 && (
        <>
          <Button
            onClick={handleStep1}
            variant="outline"
            className="w-full h-14 text-base border-2 border-slate-400 bg-white hover:bg-slate-100 dark:bg-slate-800 dark:border-slate-600 dark:hover:bg-slate-700 text-black dark:text-slate-100 font-medium"
            disabled={loading}
          >
            <span className="text-black dark:text-slate-100">{loading ? "Generating QR..." : "1. Send QR Notification"}</span>
          </Button>
          <Dialog open={qrOpen} onOpenChange={setQrOpen}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Send QR to buyer</DialogTitle>
              </DialogHeader>
              <QRGenerator
                method="amount"
                data={{
                  orderId: order.id,
                  value,
                  amount: value,
                  currency: order.currency ?? "USD",
                  nextStep: "team-contact",
                  teamPhone: order.contactInfo?.phone ?? undefined,
                }}
              />
              <Button className="w-full bg-emerald-600 hover:bg-emerald-700 text-white" onClick={confirmQRSent}>
                ✅ Mark as sent & complete Step 1
              </Button>
            </DialogContent>
          </Dialog>
        </>
      )}
      {currentStep === 2 && (
        <Button onClick={handleStep2} className="w-full h-14 text-base bg-[#A855F7] hover:bg-purple-600 text-white font-medium" disabled={loading}>
          {loading ? (
            <>
              <span className="inline-block w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin mr-2" />
              <span className="text-white">Calling {userName}...</span>
            </>
          ) : (
            <span className="text-white">2. Call buyer</span>
          )}
        </Button>
      )}
      {currentStep === 3 && (
        <Button
          onClick={handleStep3}
          className="w-full h-14 text-base bg-emerald-600 hover:bg-emerald-700 text-white font-medium"
          disabled={loading}
        >
          <span className="text-white">{loading ? "💰 Reserving..." : `💰 3. Reserve ${value}`}</span>
        </Button>
      )}
    </div>
  );
}
