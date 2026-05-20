import { useMemo } from "react";
import { useDashboardStore, getRegistryUserName } from "../../../store/dashboardStore";
import { Card, CardContent, CardHeader, CardTitle } from "../../ui/card";
import { Button } from "../../ui/button";
import { Badge } from "../../ui/badge";
import {
  DollarSign,
  TrendingUp,
  Users,
  Clock,
  RefreshCw,
  AlertCircle,
  ArrowUp,
  ArrowDown,
  Download,
  Calendar,
} from "lucide-react";
import {
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";

const COLORS = ["#6366f1", "#10b981", "#f59e0b", "#ec4899"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function parseAmount(s: string): number {
  return parseFloat(String(s || "0").replace(/[^0-9.-]/g, "")) || 0;
}

function formatMoney(v: number, compact = false): string {
  if (compact && v >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
  if (compact && v >= 1e3) return `$${(v / 1e3).toFixed(0)}K`;
  return `$${v.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
}

export function FinanceDashboard() {
  const { state } = useDashboardStore();

  const allOrders = useMemo(() => [...state.buyOrders, ...state.sellOrders], [state.buyOrders, state.sellOrders]);

  const revenueData = useMemo(() => {
    const byMonth: Record<string, { revenue: number; commissions: number; agentPayout: number }> = {};
    for (let m = 1; m <= 12; m++) {
      const key = `${new Date().getFullYear()}-${String(m).padStart(2, "0")}`;
      byMonth[key] = { revenue: 0, commissions: 0, agentPayout: 0 };
    }
    state.transactions.forEach((t) => {
      const d = t.date ? new Date(t.date) : null;
      const key = d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}` : null;
      if (!key || !byMonth[key]) return;
      const amt = parseAmount(t.finalAmount);
      const fee = parseAmount(t.serviceFee || "0");
      byMonth[key].revenue += amt;
      byMonth[key].commissions += fee;
      byMonth[key].agentPayout += fee * 0.5;
    });
    return Object.entries(byMonth)
      .filter(([, v]) => v.revenue > 0 || v.commissions > 0)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-12)
      .map(([k, v]) => {
        const [, mm] = k.split("-");
        return {
          month: MONTHS[parseInt(mm, 10) - 1],
          revenue: Math.round(v.revenue / 1e6 * 10) / 10,
          commissions: Math.round(v.commissions / 1e6 * 10) / 10,
          agentPayout: Math.round(v.agentPayout / 1e6 * 10) / 10,
        };
      });
  }, [state.transactions]);

  const chartData = revenueData.length > 0 ? revenueData : [{ month: "—", revenue: 0, commissions: 0, agentPayout: 0 }];

  const paymentMethodData = useMemo(() => {
    const byMethod: Record<string, { count: number; amount: number }> = {};
    state.transactions.forEach((t) => {
      const m = t.method || "Bank Transfer";
      if (!byMethod[m]) byMethod[m] = { count: 0, amount: 0 };
      byMethod[m].count += 1;
      byMethod[m].amount += parseAmount(t.finalAmount);
    });
    const total = Object.values(byMethod).reduce((s, x) => s + x.amount, 0);
    return Object.entries(byMethod)
      .map(([name, x]) => ({
        name,
        value: total ? Math.round((x.amount / total) * 100) : 0,
        amount: x.amount,
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [state.transactions]);

  const pmData = paymentMethodData.length > 0 ? paymentMethodData : [{ name: "—", value: 100, amount: 0 }];

  const recentTransactions = useMemo(() => {
    return state.transactions.slice(0, 8).map((tx) => {
      const order = allOrders.find((o) => o.id === tx.orderId);
      const userId = (tx as { userId?: string }).userId ?? order?.userId;
      const user = getRegistryUserName(state.registryUsers, userId);
      const status = tx.status === "Completed" ? "success" : tx.status === "Failed" ? "failed" : "pending";
      return {
        id: tx.id,
        date: tx.date && tx.time ? `${tx.date} ${tx.time}` : tx.date || "—",
        user,
        property: `${tx.mineral} · ${tx.orderId}`,
        amount: tx.finalAmount,
        type: tx.orderType,
        status,
      };
    });
  }, [state.transactions, state.registryUsers, allOrders]);

  const kpis = useMemo(() => {
    const completed = state.transactions.filter((t) => t.status === "Completed");
    const pending = state.transactions.filter((t) => t.status === "Pending");
    const failed = state.transactions.filter((t) => t.status === "Failed");
    const totalRevenue = completed.reduce((s, t) => s + parseAmount(t.finalAmount), 0);
    const totalCommissions = completed.reduce((s, t) => s + parseAmount(t.serviceFee || "0"), 0);
    const pendingAmount = pending.reduce((s, t) => s + parseAmount(t.finalAmount), 0);
    const successRate = state.transactions.length > 0
      ? ((completed.length / state.transactions.length) * 100).toFixed(1)
      : "100";
    const failedPct = state.transactions.length > 0 ? ((failed.length / state.transactions.length) * 100).toFixed(1) : "0";
    return {
      totalRevenue,
      totalCommissions,
      agentPayout: totalCommissions * 0.5,
      pendingAmount,
      pendingCount: pending.length,
      completedCount: completed.length,
      refundsIssued: 0,
      successRate,
      failedPct,
      avgRate: totalRevenue ? ((totalCommissions / totalRevenue) * 100).toFixed(1) : "0",
      revenueTrend: "+0%",
      commissionsTrend: "+0%",
    };
  }, [state.transactions]);

  const getStatusColor = (status: string) => {
    const colors: Record<string, string> = {
      success: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400",
      pending: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400",
      failed: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
    };
    return colors[status] || "bg-slate-100 text-slate-700";
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl mb-2">Payments & Finance</h1>
          <p className="text-muted-foreground">
            Financial overview from transactions and orders
          </p>
        </div>
        <div className="flex gap-3">
          <Button variant="outline" className="gap-2">
            <Calendar className="w-4 h-4" />
            This Month
          </Button>
          <Button variant="outline" className="gap-2">
            <Download className="w-4 h-4" />
            Export Report
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-border/50 hover:shadow-lg transition-shadow">
          <CardContent className="p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="p-3 bg-gradient-to-br from-blue-500 to-blue-600 rounded-xl shadow-lg">
                <DollarSign className="h-6 w-6 text-white" />
              </div>
              <Badge className="bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 gap-1">
                <ArrowUp className="h-3 w-3" />
                {kpis.revenueTrend}
              </Badge>
            </div>
            <div>
              <p className="text-sm text-muted-foreground mb-1">Total Revenue</p>
              <p className="text-3xl mb-2">{formatMoney(kpis.totalRevenue, true)}</p>
              <p className="text-sm text-muted-foreground">{kpis.completedCount} completed</p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/50 hover:shadow-lg transition-shadow">
          <CardContent className="p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="p-3 bg-gradient-to-br from-emerald-500 to-emerald-600 rounded-xl shadow-lg">
                <TrendingUp className="h-6 w-6 text-white" />
              </div>
              <Badge className="bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 gap-1">
                <ArrowUp className="h-3 w-3" />
                {kpis.commissionsTrend}
              </Badge>
            </div>
            <div>
              <p className="text-sm text-muted-foreground mb-1">Total Commissions</p>
              <p className="text-3xl mb-2">{formatMoney(kpis.totalCommissions, true)}</p>
              <p className="text-sm text-muted-foreground">Avg rate: {kpis.avgRate}%</p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/50 hover:shadow-lg transition-shadow">
          <CardContent className="p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="p-3 bg-gradient-to-br from-purple-500 to-purple-600 rounded-xl shadow-lg">
                <Users className="h-6 w-6 text-white" />
              </div>
              <Badge className="bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 gap-1">
                <ArrowDown className="h-3 w-3" />
                Platform
              </Badge>
            </div>
            <div>
              <p className="text-sm text-muted-foreground mb-1">Platform Payouts</p>
              <p className="text-3xl mb-2">{formatMoney(kpis.agentPayout, true)}</p>
              <p className="text-sm text-muted-foreground">From commissions</p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/50 hover:shadow-lg transition-shadow">
          <CardContent className="p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="p-3 bg-gradient-to-br from-amber-500 to-amber-600 rounded-xl shadow-lg">
                <Clock className="h-6 w-6 text-white" />
              </div>
              <Badge className="bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
                {kpis.pendingCount} Pending
              </Badge>
            </div>
            <div>
              <p className="text-sm text-muted-foreground mb-1">Pending Payments</p>
              <p className="text-3xl mb-2">{formatMoney(kpis.pendingAmount, true)}</p>
              <p className="text-sm text-muted-foreground">Awaiting confirmation</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="border-border/50 hover:shadow-lg transition-shadow">
          <CardContent className="p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="p-3 bg-gradient-to-br from-orange-500 to-orange-600 rounded-xl shadow-lg">
                <RefreshCw className="h-6 w-6 text-white" />
              </div>
              <Badge variant="outline">Refunds</Badge>
            </div>
            <div>
              <p className="text-sm text-muted-foreground mb-1">Refunds Issued</p>
              <p className="text-3xl mb-2">{formatMoney(kpis.refundsIssued)}</p>
              <p className="text-sm text-muted-foreground">Processed refunds</p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/50 hover:shadow-lg transition-shadow">
          <CardContent className="p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="p-3 bg-gradient-to-br from-green-500 to-green-600 rounded-xl shadow-lg">
                <TrendingUp className="h-6 w-6 text-white" />
              </div>
              <Badge className="bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400">
                {parseFloat(kpis.successRate) >= 95 ? "Excellent" : parseFloat(kpis.successRate) >= 80 ? "Good" : "Review"}
              </Badge>
            </div>
            <div>
              <p className="text-sm text-muted-foreground mb-1">Payment Success Rate</p>
              <p className="text-3xl mb-2">{kpis.successRate}%</p>
              <p className="text-sm text-muted-foreground">{kpis.failedPct}% failure rate</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="border-border/50 lg:col-span-2">
          <CardHeader>
            <CardTitle>Revenue & Commissions Trend</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="month" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "hsl(var(--background))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: "8px",
                  }}
                />
                <Legend />
                <Line type="monotone" dataKey="revenue" stroke="#6366f1" strokeWidth={3} name="Revenue (M)" dot={{ fill: "#6366f1", r: 4 }} />
                <Line type="monotone" dataKey="commissions" stroke="#10b981" strokeWidth={3} name="Commissions (M)" dot={{ fill: "#10b981", r: 4 }} />
                <Line type="monotone" dataKey="agentPayout" stroke="#f59e0b" strokeWidth={3} name="Platform Payout (M)" dot={{ fill: "#f59e0b", r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="border-border/50">
          <CardHeader>
            <CardTitle>Payment Methods</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={pmData}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                  outerRadius={80}
                  fill="#8884d8"
                  dataKey="value"
                >
                  {pmData.map((_, i) => (
                    <Cell key={`cell-${i}`} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
            <div className="mt-4 space-y-2">
              {pmData.map((method, i) => (
                <div key={method.name} className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                    <span>{method.name}</span>
                  </div>
                  <span className="font-medium">{formatMoney(method.amount, true)}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="border-border/50">
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <span>Recent Transactions</span>
            <Button variant="ghost" size="sm">View All</Button>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {recentTransactions.length === 0 ? (
              <p className="text-sm text-muted-foreground py-8 text-center">No transactions yet.</p>
            ) : (
              recentTransactions.map((txn) => (
                <div
                  key={txn.id}
                  className="flex items-center justify-between p-4 rounded-lg border border-border/50 hover:bg-muted/50 transition-colors"
                >
                  <div className="flex items-center gap-4 flex-1">
                    <div className="flex flex-col">
                      <span className="font-mono text-sm text-muted-foreground">{txn.id}</span>
                      <span className="text-xs text-muted-foreground">{txn.date}</span>
                    </div>
                    <div className="flex-1">
                      <p className="font-medium">{txn.user}</p>
                      <p className="text-sm text-muted-foreground">{txn.property}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge variant="outline">{txn.type}</Badge>
                      <span className="font-medium min-w-[100px] text-right">{txn.amount}</span>
                      <Badge className={getStatusColor(txn.status)}>{txn.status}</Badge>
                    </div>
                  </div>
                  <Button variant="ghost" size="sm" className="ml-4">
                    <Download className="w-4 h-4" />
                  </Button>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
