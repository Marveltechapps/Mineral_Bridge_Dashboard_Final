import type { Order } from "../store/dashboardStore";

/** Match Mongo id, display order id (MB-ORDER-*), or context hints to a store order. */
export function findOrderByHint(
  raw: string | undefined,
  buyOrders: Order[],
  sellOrders: Order[],
): Order | null {
  const t = (raw || "").trim();
  if (!t || t === "help-support") return null;
  const all = [...buyOrders, ...sellOrders];
  const direct = all.find((o) => o.id === t || (o.orderId != null && o.orderId === t));
  if (direct) return direct;
  const stripped = t.replace(/^Order\s*#?\s*/i, "").replace(/^#\s*/, "").trim();
  for (const c of [t, stripped].filter((x) => x.length > 0)) {
    const o = all.find((x) => x.id === c || (x.orderId != null && x.orderId === c));
    if (o) return o;
  }
  return null;
}

export function orderDetailType(order: Order): "buy" | "sell" {
  return order.type === "Sell" ? "sell" : "buy";
}

/** Resolve a store order by Mongo id or display id (MB-ORDER-*). */
export function findOrderInStore(
  orderId: string,
  buyOrders: Order[],
  sellOrders: Order[],
  type?: "buy" | "sell",
): Order | null {
  const id = orderId.trim();
  if (!id) return null;
  const lists =
    type === "sell" ? [sellOrders] : type === "buy" ? [buyOrders] : [sellOrders, buyOrders];
  for (const list of lists) {
    const direct = list.find((o) => o.id === id || (o.orderId != null && o.orderId === id));
    if (direct) return direct;
  }
  return findOrderByHint(id, buyOrders, sellOrders);
}

/** Id to pass into order detail routes (prefer Mongo _id). */
export function orderDetailRouteId(order: Order): string {
  return String(order.id || order.orderId || "").trim();
}
