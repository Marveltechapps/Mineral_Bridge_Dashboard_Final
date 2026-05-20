# Sell management — database & API map

All sell lifecycle data should live in **MongoDB** via `copy-expo-mineral-backend-master/routes/dashboard.js`, surfaced through `mineral-bridge-dashboard-v2-main/src/lib/dashboardApi.ts` and mapped in `apiOrderToStore()`.

## Primary sell UI (use this path)

| Screen | Route / entry | Role |
|--------|----------------|------|
| **Sell order detail** | `sell-order-detail`, `orders-order-detail` (sell) | Main 6-step flow |
| **SellFlow6** | Embedded in order detail (Flow + Payment tabs) | Contact → Testing → Payment → Collection/Logistics → Completed |
| **OrderTransactionDetailPage** | Wrapper: stepper, tabs, `fetchOrder`, hydrate |
| **SellMineralManagement** | Sell orders list → opens detail | |
| **PartnerManagement** | 3rd-party seller testing | `testing_orders` + order `timeline` |
| **CallHistoryPage** | Global call log | `call_history`; verify updates order |
| **LogisticsManagement** | Shipments + 3PL | `shipments` + order patches |

**On sell order open:** `hydrateSellOrderContext()` loads `call_history`, `testing_orders`, and `shipments` into Redux (`src/lib/sellOrderHydration.ts`).

---

## 6-step sell flow — persistence by step

### 1. Order submitted
- **Source:** Mobile app → `POST` orders (existing).
- **Dashboard:** Read-only in SellFlow6.

### 2. Team contact
| Action | API | Collection / fields |
|--------|-----|---------------------|
| Mark contacted / confirm contact | `PATCH /orders/:id` | `status`, `flowSteps`, `timeline`, `contactVerified`, `contactVerifiedAt`, `currentStep` |
| Edit contact method & notes | `PATCH /orders/:id` | `contactMethod`, `contactNotes` |
| Log call / email / note | `POST /call-history` | `call_history` (notes, type, status) |
| Open Call History → edit | `PATCH /call-history/:id` | Same; **verified** syncs order |
| Contact History card | Read `GET /call-history` | Filtered by order id in UI |

**Not used on sell path:** `order.commLog` (legacy; still on buy `OrderDetailPage`).

### 3. Testing
| Action | API | Collection / fields |
|--------|-----|---------------------|
| Save testing team | `POST /partners/active-tests` | `testing_orders` (`workflow: third_party_seller_testing`) |
| Notify seller | `POST` notifications + `PATCH` active-test | `sentVia`, `sentAt` |
| Confirm testing / report | `PATCH` active-tests + `PATCH` order | `isConfirmed`, report file; order `status`, `testingLab` |
| Partner 3rd-party UI | Same APIs | Full testing doc |

**Hydrate after refresh:** `fetchActiveTests` → `SET_TESTING_DETAILS` via `testingApiDocToRecord`.

### 4. Payment
| Action | API | Collection / fields |
|--------|-----|---------------------|
| Initiate / save payment | `PATCH /orders/:id` | `paymentType`, LC or bank transfer fields, `status`, `flowSteps`, `timeline` |
| Create / update settlement | `POST` / `PATCH /transactions` | `transactions` + `paymentDetails` |
| Notify payment | User notification API | — |

### 5. Collection & logistics
| Action | API | Collection / fields |
|--------|-----|---------------------|
| Save logistics | `POST /logistics/shipments` + `PATCH /orders/:id` | Shipment + `carrierName`, `trackingNumber`, collection fields, fees |
| Mark delivered (detail page) | `PATCH /orders/:id` | `logisticsDeliveredAt` |

**Hydrate:** `fetchShipments` → `SET_LOGISTICS_DETAILS`.

### 6. Completed
| Action | API | Fields |
|--------|-----|--------|
| Complete sell flow | `PATCH /orders/:id` | `status: Order Completed`, `currentStep: 6`, `completedAt`, `paymentReleasedAt`, `finalAmount`, fees, collection |

---

## Secondary modules

| Module | Sell persistence |
|--------|------------------|
| **OrderDetailPage** (sell) | `PATCH` order, `commLog`, `call_history` |
| **SellFlowDetail** (transactions drawer) | `PATCH` order (`teamContactedAt`, `lcNumber`, etc.) |
| **OrderTransactionManagement** | Complete order, call history |
| **SellFinancialDetail** | Read-only; uses live order from store |
| **Financial wizard** (Testing / LC / Release pages) | **Sell:** `PATCH /orders/:id` via `financialApi.ts`; **Buy:** optional `VITE_FINANCIAL_API_URL` or mock |
| **EnquiryManagement** | Links to call history / orders |

---

## Backend routes (dashboard)

```
GET/PATCH  /api/dashboard/orders/:id
GET/POST   /api/dashboard/transactions
GET/POST/PATCH/DELETE  /api/dashboard/call-history
GET/POST/PATCH  /api/dashboard/logistics/shipments
GET/POST/PATCH  /api/dashboard/partners/active-tests
PATCH      /api/dashboard/partners/third-party-logistics/:orderId
```

`PATCH /orders/:id` accepts any field in the body (passthrough `$set`).

---

## Redux → API mapping

`apiOrderToStore()` must include every field the sell UI patches. Sell-specific fields include:

- Contact: `contactMethod`, `contactNotes`, `contactVerified`, `contactVerifiedAt`
- Sell notes: `teamContactedAt`, `negotiationNotes`, `testingTeamPlace`, `testingReportReceivedAt`, `lcCreditedAt`, `logisticsDetailsSentAt`, `logisticsDeliveredAt`, `transactionSharedWith`
- Payment / LC / transfer / collection / logistics / fees (see `Order` interface)

---

## Canonical status strings (sell)

Prefer **`Order Completed`** in SellFlow6 and financial sell release. Some legacy screens use `Completed`; settlement hooks may depend on status — align when touching those paths.

---

## Recent fixes (this pass)

1. Contact History card → `call_history` DB (not `commLog`).
2. `hydrateSellOrderContext` on sell order mount + window focus.
3. `apiOrderToStore` extended for sell contact/logistics fields.
4. Testing create uses `testCost`, `invoice`, `customerLocation` (backend aliases added).
5. Financial sell steps persist via `updateOrder` when `orderType === "Sell"`.
