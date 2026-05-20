import { useMemo, useState, useEffect } from "react";
import { useDashboardStore } from "../../../store/dashboardStore";
import { fetchFxRates } from "../../../lib/dashboardApi";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../../ui/card";

function formatAmount(amount: number, currency: string) {
  if (amount >= 1e6) return currency === "USD" ? `$${(amount / 1e6).toFixed(1)}M` : currency === "GHS" ? `₵${(amount / 1e6).toFixed(1)}M` : `${currency} ${(amount / 1e6).toFixed(1)}M`;
  if (amount >= 1e3) return currency === "USD" ? `$${(amount / 1e3).toFixed(1)}K` : currency === "GHS" ? `₵${(amount / 1e3).toFixed(1)}K` : `${currency} ${(amount / 1e3).toFixed(1)}K`;
  return currency === "USD" ? `$${amount.toLocaleString("en-US", { maximumFractionDigits: 0 })}` : currency === "GHS" ? `₵${amount.toLocaleString()}` : `${currency} ${amount.toLocaleString()}`;
}

export function MultiCurrencyReports() {
  const { state } = useDashboardStore();
  const [fxRates, setFxRates] = useState<{ pair: string; rate: number; change: number }[]>([]);

  const currencyExposure = useMemo(() => {
    const byCurrency: Record<string, number> = {};
    state.transactions.forEach((tx) => {
      const c = (tx.currency ?? (tx as { targetCurrency?: string }).targetCurrency ?? "USD") as string;
      const n = parseFloat(tx.finalAmount.replace(/[^0-9.-]/g, "")) || 0;
      byCurrency[c] = (byCurrency[c] ?? 0) + n;
    });
    const total = Object.values(byCurrency).reduce((a, b) => a + b, 0);
    return Object.entries(byCurrency).map(([currency, amount]) => ({
      currency,
      amount,
      pct: total ? ((amount / total) * 100).toFixed(0) + "%" : "0%",
      formatted: formatAmount(amount, currency),
    }));
  }, [state.transactions]);

  useEffect(() => {
    fetchFxRates()
      .then(setFxRates)
      .catch(() => setFxRates([]));
  }, []);

  const displayExposure = currencyExposure.length > 0 ? currencyExposure : [{ currency: "USD", amount: 0, pct: "0%", formatted: "$0" }];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <Card className="border-slate-200 dark:border-slate-700">
        <CardHeader>
          <CardTitle className="text-base">Currency Exposure</CardTitle>
          <CardDescription>From transaction volumes by currency.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {displayExposure.map((c) => (
              <div key={c.currency} className="flex justify-between items-center">
                <span>{c.currency}</span>
                <span className="font-bold">{c.formatted} ({c.pct})</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
      <Card className="border-slate-200 dark:border-slate-700">
        <CardHeader>
          <CardTitle className="text-base">FX Rates</CardTitle>
          <CardDescription>Exchange rates from API. Set FX_USD_* in .env to override.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3 text-sm">
            {(fxRates.length > 0 ? fxRates : [{ pair: "USD/GHS", rate: 15.42, change: 0.2 }, { pair: "USD/CHF", rate: 0.87, change: -0.1 }, { pair: "USD/EUR", rate: 0.92, change: 0.05 }]).map((r) => (
              <div key={r.pair} className="flex justify-between">
                <span>{r.pair}</span>
                <span>
                  {r.rate.toFixed(2)}{" "}
                  <span className={r.change >= 0 ? "text-emerald-500" : "text-red-500"}>{r.change >= 0 ? "+" : ""}{r.change}%</span>
                </span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
