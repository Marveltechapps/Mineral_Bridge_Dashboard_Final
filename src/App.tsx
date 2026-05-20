import { useState, useCallback, useEffect } from "react";
import { DashboardStoreProvider } from "./store/dashboardStore";
import { LoginScreen } from "./components/auth/LoginScreen";
import { ForgotPasswordFlow } from "./components/auth/ForgotPasswordFlow";
import { RequestAccessFlow } from "./components/auth/RequestAccessFlow";
import { DashboardLayout } from "./components/dashboard/DashboardLayout";
import { Dashboard } from "./components/dashboard/Dashboard";
import { UserManagement } from "./components/admin/UserManagement";
import { MineralManagement } from "./components/admin/MineralManagement";
import { SellMineralManagement } from "./components/admin/SellMineralManagement";
import { OrderDetailPage } from "./components/admin/OrderDetailPage";
import { MineralDetailPage } from "./components/admin/MineralDetailPage";
import { MineralFormPage } from "./components/admin/MineralFormPage";
import { SellMineralFormPage } from "./components/admin/SellMineralFormPage";
import { ComplianceVerification } from "./components/admin/ComplianceVerification";
import { OrderTransactionManagement } from "./components/admin/OrderTransactionManagement";
import { OrderTransactionDetailPage } from "./components/admin/OrderTransactionDetailPage";
import { EnquirySupportManagement } from "./components/admin/EnquiryManagement";
import { FinancialReporting } from "./components/admin/FinancialReporting";
import { SellFinancialDetail } from "./components/admin/SellFinancialDetail";
import { FinancialTransactionsPage } from "./components/admin/Financial/FinancialTransactionsPage";
import { SendQRPage } from "./components/admin/Financial/flow/SendQRPage";
import { CallBuyerPage } from "./components/admin/Financial/flow/CallBuyerPage";
import { ReserveEscrowPage } from "./components/admin/Financial/flow/ReserveEscrowPage";
import { TestingPage } from "./components/admin/Financial/flow/TestingPage";
import { LcIssuedPage } from "./components/admin/Financial/flow/LcIssuedPage";
import { ReleasePaymentPage } from "./components/admin/Financial/flow/ReleasePaymentPage";
import type { FinancialFlowStep } from "./lib/financialApi";
import { ContentMarketing } from "./components/admin/ContentMarketing";
import { AnalyticsInsights } from "./components/admin/Analytics";
import { PartnerManagement } from "./components/admin/PartnerManagement";
import { LogisticsManagement } from "./components/admin/LogisticsManagement";
import { LogisticsEditPage } from "./components/admin/LogisticsEditPage";
import { SellSubmissionDetailPage } from "./components/admin/SellSubmissionDetailPage";
import { AdminSettings } from "./components/admin/AdminSettings";
import { AuditLogPage } from "./components/admin/AuditLogPage";
import { CallHistoryPage } from "./components/admin/CallHistoryPage";
import { ProfilePage } from "./components/admin/ProfilePage";
import { HelpPage } from "./components/admin/HelpPage";
import { Notifications } from "./components/dashboard/Notifications";
import { GlobalSearchResults } from "./components/dashboard/GlobalSearchResults";
import { AccountDeletionsManagement } from "./components/admin/AccountDeletionsManagement";
import { Toaster } from "./components/ui/sonner";
import { toast } from "sonner";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "./components/ui/breadcrumb";
import { Button } from "./components/ui/button";
import { RoleProvider, useRole } from "./contexts/RoleContext";
import type { AdminUser } from "./contexts/RoleContext";
import { useDashboardStore } from "./store/dashboardStore";

type AuthView = "login" | "forgotPassword" | "requestAccess";

type OrderDetailTab = "detail" | "progress" | "transaction" | "activity" | "logistics";
type OrderDetailParams = { orderId: string; type: "sell" | "buy"; defaultTab?: OrderDetailTab } | null;
type LogisticsOrderDetailOriginView = "sell-order-detail" | "orders-order-detail" | "buy-order-detail";

type ViewParams = {
  selectedUserId?: string;
  initialOrderId?: string;
  selectedTransactionId?: string;
  selectedOrderId?: string;
  initialCallHistoryPhone?: string;
  /** Pre-filter call history to entries linked to this order (internal order id). */
  initialCallHistoryOrderId?: string;
  selectedMineralId?: string;
  selectedSubmissionId?: string;
  /** Financial flow: transaction ID and which step page to show. */
  selectedFinancialTransactionId?: string;
  selectedFinancialFlowStep?: "send-qr" | "call-buyer" | "reserve-escrow" | "testing" | "lc-issued" | "release";
  /** Financial dashboard: open Buy Orders or Sell Orders tab. */
  financeFlowTab?: "buy" | "sell";
  /** Orders & Settlements: open sheet with this tab (e.g. "testing"). */
  ordersSheetTab?: string;
  /** Partners → 3rd party: prefill sell order id. */
  prefillThirdPartyOrderId?: string;
  /** Logistics → 3rd Party Details tab. */
  logisticsOpenThirdParty?: boolean;
  /** When Logistics was opened from a sell order detail page, return there from "Open order detail". */
  logisticsOrderDetailOrigin?: LogisticsOrderDetailOriginView;
  /** Buy flow: pre-selected mineral id from catalog. */
  /** When on mineral-detail, which list we came from so Back goes there. */
  mineralDetailFrom?: "minerals" | "sell-minerals";
  /** Enquiry & Support: open "tickets" or "chats" tab and (for chats) select conversation for selectedUserId. */
  openEnquiryTab?: "tickets" | "chats";
  /** Sell order detail: breadcrumb/back origin label. */
  orderDetailOriginLabel?: string;
  /** Sell order detail: origin view key. */
  orderDetailOriginView?: string;
};

function AppContent() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [currentView, setCurrentView] = useState("dashboard");
  const [orderDetail, setOrderDetail] = useState<OrderDetailParams>(null);
  const [viewParams, setViewParams] = useState<ViewParams>({});
  const [sellFinancialDetailOrderId, setSellFinancialDetailOrderId] = useState<string | null>(null);
  const [authView, setAuthView] = useState<AuthView>("login");
  const [globalSearchQuery, setGlobalSearchQuery] = useState("");
  const roleCtx = useRole();
  const { setUser } = roleCtx;
  const { dispatch: dispatchDashboard, state, refresh } = useDashboardStore();

  useEffect(() => {
    console.log("Auth useEffect:", { restoring: roleCtx.restoring, user: roleCtx.user, isAuthenticated });
    if (!roleCtx.restoring && roleCtx.user && !isAuthenticated) {
      setIsAuthenticated(true);
    }
  }, [roleCtx.restoring, roleCtx.user, isAuthenticated]);

  useEffect(() => {
    if (roleCtx.restoring) return;
    const registryUserId = roleCtx.user ? (roleCtx.user as { registryUserId?: string }).registryUserId ?? null : null;
    dispatchDashboard({ type: "SET_CURRENT_REGISTRY_USER", payload: registryUserId });
  }, [roleCtx.restoring, roleCtx.user, dispatchDashboard]);

  const navigateTo = useCallback((view: string, params?: ViewParams & { orderId?: string }) => {
    switch (view) {
      case "sell-financial-detail":
        setCurrentView("sell-financial-detail");
        setSellFinancialDetailOrderId(params?.orderId ?? null);
        setViewParams(params ?? {});
        break;
      default:
        setCurrentView(view);
        setSellFinancialDetailOrderId(null);
        setViewParams(params ?? {});
        break;
    }
  }, []);

  useEffect(() => {
    if (currentView !== "enquiries" && viewParams.initialOrderId !== undefined) {
      setViewParams((prev) => ({ ...prev, initialOrderId: undefined }));
    }
  }, [currentView, viewParams.initialOrderId]);

  const openOrderDetail = useCallback((orderId: string, type: "buy" | "sell") => {
    setOrderDetail({ orderId, type });
    setCurrentView(type === "sell" ? "sell-order-detail" : "buy-order-detail");
  }, []);

  const openSellOrderLogisticsEdit = useCallback((orderId?: string, originView?: LogisticsOrderDetailOriginView) => {
    if (!orderId) return;
    const resolvedOrigin =
      originView ??
      (currentView === "sell-order-detail"
        ? "sell-order-detail"
        : currentView === "orders-order-detail" && orderDetail?.type === "sell"
          ? "orders-order-detail"
          : viewParams.logisticsOrderDetailOrigin);
    navigateTo(
      "logistics-edit",
      resolvedOrigin
        ? {
            selectedOrderId: orderId,
            logisticsOrderDetailOrigin: resolvedOrigin,
          }
        : { selectedOrderId: orderId },
    );
  }, [currentView, navigateTo, orderDetail?.type, viewParams.logisticsOrderDetailOrigin]);

  const openOrderDetailFromLogistics = useCallback((
    orderId: string,
    type: "buy" | "sell",
    originView?: LogisticsOrderDetailOriginView,
  ) => {
    if (originView) {
      setOrderDetail({ orderId, type, defaultTab: originView === "buy-order-detail" ? "progress" : undefined });
      setCurrentView(originView);
      return;
    }
    openOrderDetail(orderId, type);
  }, [openOrderDetail]);

  const openMineralFormPage = useCallback((mineralId?: string) => {
    setCurrentView("mineral-form");
    setViewParams(mineralId ? { selectedMineralId: mineralId } : {});
  }, []);

  const handleLogin = (user: AdminUser) => {
    console.log("handleLogin called with user:", user);
    setUser(user);
    const registryUserId = (user as { registryUserId?: string }).registryUserId ?? null;
    dispatchDashboard({ type: "SET_CURRENT_REGISTRY_USER", payload: registryUserId });
    setIsAuthenticated(true);
    console.log("isAuthenticated set to true");
  };

  const handleLogout = () => {
    roleCtx.logout();
    dispatchDashboard({ type: "SET_CURRENT_REGISTRY_USER", payload: null });
    setIsAuthenticated(false);
    setCurrentView("dashboard");
    setAuthView("login");
  };

  const handleForgotPassword = () => {
    setAuthView("forgotPassword");
  };

  const handleRequestAccess = () => {
    setAuthView("requestAccess");
  };

  const handleBackToLogin = () => {
    setAuthView("login");
  };

  const handlePasswordResetComplete = () => {
    setAuthView("login");
  };

  const handleRequestAccessComplete = () => {
    setAuthView("login");
  };

  if (roleCtx.restoring) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="text-center space-y-3">
          <div className="w-12 h-12 bg-emerald-600 rounded-xl flex items-center justify-center mx-auto animate-pulse">
            <span className="text-white font-bold text-lg">M</span>
          </div>
          <p className="text-sm text-muted-foreground">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    if (authView === "forgotPassword") {
      return (
        <ForgotPasswordFlow 
          onBack={handleBackToLogin}
          onComplete={handlePasswordResetComplete}
        />
      );
    }
    if (authView === "requestAccess") {
      return (
        <RequestAccessFlow 
          onBack={handleBackToLogin}
          onComplete={handleRequestAccessComplete}
        />
      );
    }
    return (
      <LoginScreen 
        onLogin={handleLogin} 
        onForgotPassword={handleForgotPassword}
        onRequestAccess={handleRequestAccess}
      />
    );
  }

  const renderCurrentView = () => {
    if (currentView === "sell-order-detail" && orderDetail?.type === "sell") {
      return (
        <OrderTransactionDetailPage
          orderId={orderDetail.orderId}
          type="sell"
          originLabel={viewParams.orderDetailOriginLabel ?? "Sell Management"}
          originView={viewParams.orderDetailOriginView ?? "sell-minerals"}
          onBack={() => {
            if (viewParams.orderDetailOriginView === "partners") {
              navigateTo("partners", {
                prefillThirdPartyOrderId: orderDetail?.orderId,
              });
            } else {
              setCurrentView("sell-minerals");
            }
            setOrderDetail(null);
          }}
          onNavigateToPartnersThirdParty={(oid) => navigateTo("partners", { prefillThirdPartyOrderId: oid })}
          onNavigateToLogisticsThirdParty={(oid) =>
            navigateTo("logistics", { selectedOrderId: oid, logisticsOpenThirdParty: true })
          }
          onOpenLogisticsEdit={openSellOrderLogisticsEdit}
          onNavigateToCallHistory={({ orderId }) =>
            navigateTo("call-history", { initialCallHistoryOrderId: orderId })
          }
          onNavigateToEnquiries={(userId, openOrderId) =>
            navigateTo("enquiries", {
              selectedUserId: userId,
              initialOrderId: openOrderId,
            })
          }
          onNavigateToFinancial={(_orderId) => navigateTo("finance", { financeFlowTab: "sell" })}
          onOpenFinancialFlow={(transactionId, step) => {
            const viewMap: Record<FinancialFlowStep, string> = {
              "send-qr": "finance-send-qr",
              "call-buyer": "finance-call-buyer",
              "reserve-escrow": "finance-reserve-escrow",
              "testing": "finance-testing",
              "lc-issued": "finance-lc-issued",
              "release": "finance-release",
            };
            navigateTo(viewMap[step], {
              selectedFinancialTransactionId: transactionId,
              selectedFinancialFlowStep: step,
            });
          }}
        />
      );
    }
    if (currentView === "buy-order-detail" && orderDetail?.type === "buy") {
      return (
        <OrderDetailPage
          orderId={orderDetail.orderId}
          type="buy"
          initialDetailTab={orderDetail.defaultTab}
          onBack={() => {
            setCurrentView("minerals");
            setOrderDetail(null);
          }}
          onNavigateToUser={(userId) => navigateTo("users", { selectedUserId: userId })}
          onNavigateToOrders={(transactionId, openTab) => navigateTo("orders", transactionId ? { selectedTransactionId: transactionId, ordersSheetTab: openTab } : {})}
          onNavigateToEnquiries={(userId, orderId) =>
            navigateTo("enquiries", {
              selectedUserId: userId,
              initialOrderId: orderId,
            })
          }
          onNavigateToLogistics={(orderId) => {
            if (!orderId) return;
            window.history.pushState({}, "", `/logistics/edit/${orderId}`);
            navigateTo("logistics-edit", {
              selectedOrderId: orderId,
              logisticsOrderDetailOrigin: "buy-order-detail",
            });
          }}
          onNavigateToAuditLog={() => navigateTo("audit-log", {})}
          onNavigateToCallHistory={({ orderId }) =>
            navigateTo("call-history", {
              initialCallHistoryOrderId: orderId,
            })
          }
        />
      );
    }
    if (currentView === "sell-submission-detail" && viewParams.selectedSubmissionId) {
      return (
        <SellSubmissionDetailPage
          submissionId={viewParams.selectedSubmissionId}
          onBack={() => navigateTo("sell-minerals", {})}
          onNavigateToAuditLog={() => navigateTo("audit-log", {})}
        />
      );
    }
    if (currentView === "sell-financial-detail") {
      if (!sellFinancialDetailOrderId) {
        return (
          <div className="p-6 space-y-4">
            <div className="rounded-lg border border-slate-200 dark:border-slate-700 p-6">
              <p className="text-slate-900 dark:text-slate-100 font-medium">Order not found</p>
              <Button className="mt-4" variant="outline" onClick={() => navigateTo("finance", { financeFlowTab: "sell" })}>
                Back to Financial & Reporting
              </Button>
            </div>
          </div>
        );
      }
      const order = state.sellOrders?.find(
        (entry) =>
          entry.id === sellFinancialDetailOrderId ||
          (entry as any).orderId === sellFinancialDetailOrderId
      );
      if (!order) {
        return (
          <div className="p-6 space-y-4">
            <div className="rounded-lg border border-slate-200 dark:border-slate-700 p-6">
              <p className="text-slate-900 dark:text-slate-100 font-medium">Order not found</p>
              <Button className="mt-4" variant="outline" onClick={() => navigateTo("finance", { financeFlowTab: "sell" })}>
                Back to Financial & Reporting
              </Button>
            </div>
          </div>
        );
      }
      return (
        <SellFinancialDetail
          order={order}
          onBack={() => navigateTo("finance", { financeFlowTab: "sell" })}
          onNavigateToSellOrder={(orderId) => {
            setOrderDetail({ orderId, type: "sell" });
            setViewParams((prev) => ({
              ...prev,
              orderDetailOriginLabel: "Financial & Reporting",
              orderDetailOriginView: "finance",
            }));
            navigateTo("sell-order-detail", {});
          }}
          onNavigateToPartnersThirdParty={(orderId) => navigateTo("partners", { prefillThirdPartyOrderId: orderId })}
        />
      );
    }
    if (currentView === "mineral-detail" && viewParams.selectedMineralId) {
      const fromSell = viewParams.mineralDetailFrom === "sell-minerals";
      return (
        <MineralDetailPage
          mineralId={viewParams.selectedMineralId}
          onBack={() => navigateTo(fromSell ? "sell-minerals" : "minerals", {})}
          onNavigateToEdit={() => (fromSell ? navigateTo("sell-mineral-form", { selectedMineralId: viewParams.selectedMineralId }) : openMineralFormPage(viewParams.selectedMineralId))}
          managementLabel={fromSell ? "Sell Management" : "Buy Management"}
        />
      );
    }
    if (currentView === "mineral-form") {
      return (
        <MineralFormPage
          key={viewParams.selectedMineralId ?? "add"}
          mineralId={viewParams.selectedMineralId}
          onBack={() => navigateTo("minerals", {})}
          onSuccess={(savedMineralId) => {
            if (viewParams.selectedMineralId) {
              navigateTo("mineral-detail", {
                selectedMineralId: savedMineralId ?? viewParams.selectedMineralId,
              });
            } else {
              navigateTo("minerals", {});
            }
          }}
        />
      );
    }
    switch (currentView) {
      case "users":
        return (
          <UserManagement
            initialSelectedUserId={viewParams.selectedUserId}
            onNavigateToEnquiries={(userId, openUserChats) =>
              navigateTo("enquiries", { selectedUserId: userId, openEnquiryTab: openUserChats ? "chats" : undefined })
            }
          />
        );
      case "mineral-form":
        return (
          <MineralFormPage
            key={viewParams.selectedMineralId ?? "add"}
            mineralId={viewParams.selectedMineralId}
            onBack={() => navigateTo("minerals", {})}
            onSuccess={(savedMineralId) => {
              if (viewParams.selectedMineralId) {
                navigateTo("mineral-detail", {
                  selectedMineralId: savedMineralId ?? viewParams.selectedMineralId,
                });
              } else {
                navigateTo("minerals", {});
              }
            }}
          />
        );
      case "sell-mineral-form":
        return (
          <SellMineralFormPage
            key={viewParams.selectedMineralId ?? "sell-add"}
            mineralId={viewParams.selectedMineralId}
            onBack={() => navigateTo("sell-minerals", {})}
            onSuccess={() => navigateTo("sell-minerals", {})}
          />
        );
      case "minerals":
        return (
          <MineralManagement
            onOpenOrderDetail={(orderId) => {
              setOrderDetail({ orderId, type: "buy" });
              setCurrentView("buy-order-detail");
            }}
            onOpenMineralDetail={(mineralId) => navigateTo("mineral-detail", { selectedMineralId: mineralId })}
            onOpenMineralForm={openMineralFormPage}
            onNavigateToSupport={(userId) => navigateTo("enquiries", { selectedUserId: userId })}
          />
        );
      case "sell-minerals":
        return (
          <SellMineralManagement
            onOpenOrderDetail={(orderId) => {
              setOrderDetail({ orderId, type: "sell" });
              setViewParams((prev) => ({
                ...prev,
                orderDetailOriginLabel: "Sell Management",
                orderDetailOriginView: "sell-minerals",
              }));
              setCurrentView("sell-order-detail");
            }}
            onOpenSubmissionDetail={(submissionId) => navigateTo("sell-submission-detail", { selectedSubmissionId: submissionId })}
            onOpenSellMineralForm={(mineralId) => navigateTo("sell-mineral-form", mineralId ? { selectedMineralId: mineralId } : {})}
            onOpenMineralDetail={(mineralId) => navigateTo("mineral-detail", { selectedMineralId: mineralId, mineralDetailFrom: "sell-minerals" })}
          />
        );
      case "compliance":
        return <ComplianceVerification onNavigateToAuditLog={() => navigateTo("audit-log", {})} />;
      case "orders":
        return (
          <OrderTransactionManagement
            initialTransactionId={viewParams.selectedTransactionId}
            initialSheetTab={viewParams.ordersSheetTab}
            onOpenFullOrderDetail={(orderId, orderType, defaultTab) => {
              setOrderDetail({ orderId, type: orderType, defaultTab });
              setCurrentView(orderType === "buy" ? "buy-order-detail" : "orders-order-detail");
            }}
            onNavigateToEnquiries={(userId) => navigateTo("enquiries", userId ? { selectedUserId: userId } : {})}
            onNavigateToFinance={() => setCurrentView("finance")}
            onNavigateToFinancial={(_orderId) => navigateTo("finance", { financeFlowTab: "sell" })}
            onNavigateToLogistics={(orderId) => navigateTo("logistics", orderId ? { selectedOrderId: orderId } : {})}
            onNavigateToFinanceTransactions={() => navigateTo("finance-transactions", {})}
            onOpenBuyOrderDetails={(orderId) => navigateTo("orders-buy-detail", { selectedOrderId: orderId })}
          />
        );
      case "orders-buy-detail":
        return (
          <OrderTransactionManagement
            initialBuyOrderId={viewParams.selectedOrderId}
            onBackToOrders={() => navigateTo("orders", {})}
            onOpenFullOrderDetail={(orderId, orderType, defaultTab) => {
              setOrderDetail({ orderId, type: orderType, defaultTab });
              setCurrentView(orderType === "buy" ? "buy-order-detail" : "orders-order-detail");
            }}
            onNavigateToFinancial={(_orderId) => navigateTo("finance", { financeFlowTab: "sell" })}
          />
        );
      case "orders-order-detail":
        if (orderDetail?.orderId != null) {
          return (
            <OrderTransactionDetailPage
              orderId={orderDetail.orderId}
              type={orderDetail.type}
              originLabel={orderDetail.type === "sell" ? "Orders & Settlements" : undefined}
              originView={orderDetail.type === "sell" ? "orders" : undefined}
              onBack={() => {
                setCurrentView("orders");
                setOrderDetail(null);
              }}
              onOpenFullOrderDetail={() =>
                setCurrentView(orderDetail.type === "sell" ? "orders-order-detail" : "buy-order-detail")
              }
              onNavigateToPartnersThirdParty={(oid) => navigateTo("partners", { prefillThirdPartyOrderId: oid })}
              onNavigateToLogisticsThirdParty={
                orderDetail.type === "sell"
                  ? (oid) => navigateTo("logistics", { selectedOrderId: oid, logisticsOpenThirdParty: true })
                  : undefined
              }
              onOpenLogisticsEdit={orderDetail.type === "sell" ? openSellOrderLogisticsEdit : undefined}
              onNavigateToCallHistory={({ orderId }) =>
                navigateTo("call-history", { initialCallHistoryOrderId: orderId })
              }
              onNavigateToEnquiries={(userId, openOrderId) =>
                navigateTo("enquiries", {
                  selectedUserId: userId,
                  initialOrderId: openOrderId,
                })
              }
              onNavigateToFinancial={(_orderId) =>
                navigateTo("finance", { financeFlowTab: orderDetail.type === "sell" ? "sell" : "buy" })
              }
              onOpenFinancialFlow={(transactionId, step) => {
                const viewMap: Record<FinancialFlowStep, string> = {
                  "send-qr": "finance-send-qr",
                  "call-buyer": "finance-call-buyer",
                  "reserve-escrow": "finance-reserve-escrow",
                  "testing": "finance-testing",
                  "lc-issued": "finance-lc-issued",
                  "release": "finance-release",
                };
                navigateTo(viewMap[step], {
                  selectedFinancialTransactionId: transactionId,
                  selectedFinancialFlowStep: step,
                });
              }}
            />
          );
        }
        return (
          <OrderTransactionManagement
            initialTransactionId={viewParams.selectedTransactionId}
            initialSheetTab={viewParams.ordersSheetTab}
            onOpenFullOrderDetail={(orderId, orderType, defaultTab) => {
              setOrderDetail({ orderId, type: orderType, defaultTab });
              setCurrentView(orderType === "buy" ? "buy-order-detail" : "orders-order-detail");
            }}
            onNavigateToEnquiries={(userId) => navigateTo("enquiries", userId ? { selectedUserId: userId } : {})}
            onNavigateToFinance={() => setCurrentView("finance")}
            onNavigateToFinancial={(_orderId) => navigateTo("finance", { financeFlowTab: "sell" })}
            onNavigateToLogistics={(orderId) => navigateTo("logistics", orderId ? { selectedOrderId: orderId } : {})}
            onNavigateToFinanceTransactions={() => navigateTo("finance-transactions", {})}
          />
        );
      case "enquiries":
        return (
          <EnquirySupportManagement
            initialUserId={viewParams.selectedUserId}
            initialOrderId={viewParams.initialOrderId}
            onNavigateToCallHistory={({ orderId, phone }) =>
              navigateTo("call-history", {
                initialCallHistoryOrderId: orderId,
                initialCallHistoryPhone: phone,
              })
            }
            initialOpenTab={viewParams.openEnquiryTab}
          />
        );
      case "finance":
        return (
          <FinancialReporting
            initialFinanceFlowTab={viewParams.financeFlowTab}
            onOpenOrderDetail={(orderId, type) => {
              if (type === "sell") {
                const order = state.sellOrders?.find((o) => o.id === orderId || o.orderId === orderId);
                if (!order) {
                  toast.error("Order not found");
                  return;
                }
                setOrderDetail({ orderId: order.id, type: "sell" });
                setCurrentView("sell-order-detail");
                return;
              }
              setOrderDetail({ orderId, type, defaultTab: "progress" });
              setCurrentView("buy-order-detail");
            }}
            onNavigateToEnquiries={() => setCurrentView("enquiries")}
            onOpenLogisticsDetail={(orderId) => navigateTo("logistics", { selectedOrderId: orderId })}
            onNavigateToTransactionsPage={() => navigateTo("finance-transactions", {})}
            onNavigateToSellFinancialDetail={(orderId) => navigateTo("sell-financial-detail", { orderId })}
            onNavigateToTab={() => setCurrentView("finance")}
          />
        );
      case "finance-transactions":
        return (
          <FinancialTransactionsPage
            onBackToDashboard={() => navigateTo("finance", {})}
            onNavigateToTab={() => setCurrentView("finance")}
            onNavigateToEnquiries={() => setCurrentView("enquiries")}
            onOpenFlowStep={(txId, step) => {
              const viewMap: Record<FinancialFlowStep, string> = {
                "send-qr": "finance-send-qr",
                "call-buyer": "finance-call-buyer",
                "reserve-escrow": "finance-reserve-escrow",
                "testing": "finance-testing",
                "lc-issued": "finance-lc-issued",
                "release": "finance-release",
              };
              navigateTo(viewMap[step], {
                selectedFinancialTransactionId: txId,
                selectedFinancialFlowStep: step,
              });
            }}
          />
        );
      case "finance-send-qr":
      case "finance-call-buyer":
      case "finance-reserve-escrow":
      case "finance-testing":
      case "finance-lc-issued":
      case "finance-release": {
        const txId = viewParams.selectedFinancialTransactionId;
        const step = viewParams.selectedFinancialFlowStep ?? "send-qr";
        const flowTx = state.transactions.find((t) => t.id === txId);
        const isSellFlow = flowTx?.orderType === "Sell";
        const goToStep = (s: FinancialFlowStep) => {
          const viewMap: Record<FinancialFlowStep, string> = {
            "send-qr": "finance-send-qr",
            "call-buyer": "finance-call-buyer",
            "reserve-escrow": "finance-reserve-escrow",
            "testing": "finance-testing",
            "lc-issued": "finance-lc-issued",
            "release": "finance-release",
          };
          navigateTo(viewMap[s], { selectedFinancialTransactionId: txId ?? "", selectedFinancialFlowStep: s });
        };
        const backToTransactions = () => navigateTo("finance-transactions", {});
        if (!txId) {
          return (
            <div className="p-6">
              <p className="text-muted-foreground">No transaction selected.</p>
              <button type="button" className="text-[#A855F7] underline mt-2" onClick={backToTransactions}>Back to Transactions</button>
            </div>
          );
        }
        const common = {
          transactionId: txId,
          onNavigateToStep: goToStep,
          onBackToTransactions: backToTransactions,
          onOpenOrderDetail: openOrderDetail,
          onOpenLogisticsDetail: (orderId: string) => navigateTo("logistics", { selectedOrderId: orderId }),
        };
        const stepLabels: Record<string, string> = isSellFlow
          ? {
              "finance-send-qr": "Order Submitted",
              "finance-call-buyer": "Order Submitted",
              "finance-reserve-escrow": "Collection",
              "finance-testing": "Testing",
              "finance-lc-issued": "Payment / LC Issued",
              "finance-release": "Payment Released",
            }
          : {
              "finance-send-qr": "Send QR",
              "finance-call-buyer": "Call Buyer",
              "finance-reserve-escrow": "Reserve Escrow",
              "finance-testing": "Testing",
              "finance-lc-issued": "LC Issued",
              "finance-release": "Release Payment",
            };
        const stepLabel = stepLabels[currentView] ?? "Step";
        const FinanceFlowBreadcrumb = () => (
          <Breadcrumb className="mb-4">
            <BreadcrumbList>
              <BreadcrumbItem>
                <BreadcrumbLink asChild>
                  <button type="button" onClick={() => navigateTo("finance", {})} className="text-xs font-medium text-muted-foreground hover:text-[#A855F7] transition-colors">
                    Financial & Reporting
                  </button>
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbLink asChild>
                  <button type="button" onClick={backToTransactions} className="text-xs font-medium text-muted-foreground hover:text-[#A855F7] transition-colors">
                    Transactions
                  </button>
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage className="text-xs font-medium text-slate-900 dark:text-white">
                  {stepLabel}
                </BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
        );
        const content =
          currentView === "finance-send-qr" ? <SendQRPage {...common} /> :
          currentView === "finance-call-buyer" ? <CallBuyerPage {...common} /> :
          currentView === "finance-reserve-escrow" ? <ReserveEscrowPage {...common} /> :
          currentView === "finance-testing" ? <TestingPage {...common} /> :
          currentView === "finance-lc-issued" ? <LcIssuedPage {...common} /> :
          <ReleasePaymentPage {...common} />;
        return (
          <div className="max-w-6xl mx-auto">
            <div className="px-6 pt-6">
              <FinanceFlowBreadcrumb />
            </div>
            {content}
          </div>
        );
      }
      case "content":
        return <ContentMarketing />;
      case "analytics":
        return <AnalyticsInsights />;
      case "partners":
        return (
          <PartnerManagement
            prefillThirdPartyOrderId={viewParams.prefillThirdPartyOrderId}
            onNavigateToCompliance={() => navigateTo("finance", {})}
            onNavigateToLogistics={(orderId) => navigateTo("logistics", orderId ? { selectedOrderId: orderId } : {})}
            onNavigateToTransactions={(transactionId) => navigateTo("orders", transactionId ? { selectedTransactionId: transactionId } : {})}
            onOpenOrderDetail={(orderId, type) => {
              setOrderDetail({ orderId, type });
              setViewParams((prev) => ({
                ...prev,
                orderDetailOriginLabel: "Testing & Certification Partners",
                orderDetailOriginView: "partners",
              }));
              setCurrentView(type === "sell" ? "sell-order-detail" : "buy-order-detail");
            }}
          />
        );
      case "logistics":
        return (
          <LogisticsManagement
            initialOrderId={viewParams.selectedOrderId}
            openThirdPartyTab={viewParams.logisticsOpenThirdParty}
            onOpenOrderDetail={(orderId, type) =>
              openOrderDetailFromLogistics(orderId, type, viewParams.logisticsOrderDetailOrigin)
            }
            onOpenLogisticsEdit={openSellOrderLogisticsEdit}
            onNavigateToTransaction={(transactionId) => navigateTo("orders", { selectedTransactionId: transactionId })}
            onNavigateToTransactionsPage={() => navigateTo("orders", {})}
          />
        );
      case "logistics-edit":
        return (
          <LogisticsEditPage
            orderId={
              viewParams.selectedOrderId ??
              (window.location.pathname.startsWith("/logistics/edit/")
                ? decodeURIComponent(window.location.pathname.replace("/logistics/edit/", ""))
                : "")
            }
            onBack={() => {
              window.history.pushState({}, "", "/");
              if (viewParams.logisticsOrderDetailOrigin === "buy-order-detail" && viewParams.selectedOrderId) {
                setOrderDetail({ orderId: viewParams.selectedOrderId, type: "buy", defaultTab: "progress" });
                setCurrentView("buy-order-detail");
                return;
              }
              navigateTo("logistics", {});
            }}
            onSaved={(orderId) => {
              window.history.pushState({}, "", "/");
              void refresh();
              if (viewParams.logisticsOrderDetailOrigin === "buy-order-detail") {
                setOrderDetail({ orderId, type: "buy", defaultTab: "progress" });
                setCurrentView("buy-order-detail");
                return;
              }
              navigateTo("logistics", {
                selectedOrderId: orderId,
                logisticsOpenThirdParty: true,
                logisticsOrderDetailOrigin: viewParams.logisticsOrderDetailOrigin,
              });
            }}
          />
        );
      case "settings":
        return <AdminSettings />;
      case "audit-log":
        return (
          <AuditLogPage
            onNavigateToOrder={(orderId, type) => {
              setOrderDetail({ orderId, type });
              setCurrentView(type === "sell" ? "sell-order-detail" : "buy-order-detail");
            }}
            onNavigateToTransaction={() => setCurrentView("finance-transactions")}
            onNavigateToUser={(userId) => navigateTo("users", { selectedUserId: userId })}
            onNavigateToSubmission={(submissionId) => navigateTo("sell-submission-detail", { selectedSubmissionId: submissionId })}
          />
        );
      case "call-history":
        return (
          <CallHistoryPage
            onBack={() => {
              if (viewParams.initialCallHistoryOrderId) {
                const buy = state.buyOrders.find((o) => o.id === viewParams.initialCallHistoryOrderId);
                const sell = state.sellOrders.find((o) => o.id === viewParams.initialCallHistoryOrderId);
                if (sell) {
                  setOrderDetail({ orderId: sell.id, type: "sell" });
                  setCurrentView("sell-order-detail");
                  return;
                }
                if (buy) {
                  setOrderDetail({ orderId: buy.id, type: "buy" });
                  setCurrentView("buy-order-detail");
                  return;
                }
              }
              navigateTo("dashboard");
            }}
            initialPhone={viewParams.initialCallHistoryPhone}
            initialOrderId={viewParams.initialCallHistoryOrderId}
            onOpenOrder={(orderId, type) => {
              setOrderDetail({ orderId, type });
              setCurrentView(type === "sell" ? "sell-order-detail" : "buy-order-detail");
            }}
          />
        );
      case "account-deletions":
        return <AccountDeletionsManagement />;
      case "profile":
        return (
          <ProfilePage
            onBack={() => setCurrentView("dashboard")}
            onForgotPassword={() => {
              roleCtx.logout();
              setIsAuthenticated(false);
              setAuthView("forgotPassword");
            }}
          />
        );
      case "help":
        return <HelpPage />;
      case "notifications":
        return (
          <Notifications
            onViewChange={(view) => navigateTo(view, {})}
            onNavigate={navigateTo}
            onOpenOrder={(orderId, type) => {
              setOrderDetail({ orderId, type });
              setCurrentView(type === "sell" ? "sell-order-detail" : "buy-order-detail");
            }}
            onOpenUser={(userId) => navigateTo("users", { selectedUserId: userId })}
          />
        );
      case "search":
        return (
          <GlobalSearchResults
            query={globalSearchQuery}
            onViewChange={setCurrentView}
            onOpenOrder={(orderId, type) => {
              setOrderDetail({ orderId, type });
              setCurrentView(type === "sell" ? "sell-order-detail" : "buy-order-detail");
            }}
            onOpenMineralDetail={(mineralId) => navigateTo("mineral-detail", { selectedMineralId: mineralId })}
            onOpenUser={(userId) => navigateTo("users", { selectedUserId: userId })}
          />
        );
      case "dashboard":
      default:
        return (
          <Dashboard
            onViewChange={setCurrentView}
            onOpenOrder={(orderId, orderType) => {
              setOrderDetail({ orderId, type: orderType });
              setCurrentView(orderType === "sell" ? "sell-order-detail" : "buy-order-detail");
            }}
            onOpenTransaction={(transactionId) => navigateTo("orders", { selectedTransactionId: transactionId })}
            onOpenUser={(userId) => navigateTo("users", { selectedUserId: userId })}
          />
        );
    }
  };

  return (
    <DashboardLayout
      currentView={
        currentView === "mineral-detail" && viewParams.mineralDetailFrom === "sell-minerals"
          ? "sell-minerals"
          : currentView === "sell-financial-detail"
            ? "finance"
            : currentView === "orders-order-detail"
              ? "orders"
              : currentView
      }
      onViewChange={(view) => navigateTo(view, {})}
      onLogout={handleLogout}
      globalSearchQuery={globalSearchQuery}
      onGlobalSearch={(query) => {
        setGlobalSearchQuery(query);
        setCurrentView("search");
      }}
    >
      {renderCurrentView()}
    </DashboardLayout>
  );
}

export default function App() {
  return (
    <DashboardStoreProvider>
      <RoleProvider>
        <AppContent />
        <Toaster position="top-right" />
      </RoleProvider>
    </DashboardStoreProvider>
  );
}