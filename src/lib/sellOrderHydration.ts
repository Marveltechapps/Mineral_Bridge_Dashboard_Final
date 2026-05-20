/**
 * Reload sell-order satellite data from the dashboard API (MongoDB-backed).
 * Use on sell order detail / SellFlow6 mount so testing, contact, and logistics survive refresh.
 */
import type { Dispatch } from "react";
import type { DashboardAction } from "../store/dashboardStore";
import {
  apiCallHistoryToStore,
  shipmentToLogisticsDetails,
  testingApiDocToRecord,
} from "../store/dashboardStore";
import { fetchActiveTests, fetchCallHistory, fetchShipments } from "./dashboardApi";

export function sellOrderIdSet(order: { id: string; orderId?: string }): Set<string> {
  return new Set([order.id, order.orderId].filter(Boolean).map(String));
}

export async function hydrateSellOrderContext(
  order: { id: string; orderId?: string },
  dispatch: Dispatch<DashboardAction>,
): Promise<void> {
  const ids = sellOrderIdSet(order);
  const [callRes, testsRes, shipRes] = await Promise.allSettled([
    fetchCallHistory(),
    fetchActiveTests(),
    fetchShipments(),
  ]);

  if (callRes.status === "fulfilled" && Array.isArray(callRes.value)) {
    dispatch({
      type: "SET_CALL_HISTORY",
      payload: callRes.value.map(apiCallHistoryToStore),
    });
  }

  if (testsRes.status === "fulfilled" && Array.isArray(testsRes.value)) {
    for (const raw of testsRes.value) {
      const doc = raw as Record<string, unknown>;
      const oid = String(doc.orderId ?? "");
      if (!oid || !ids.has(oid)) continue;
      dispatch({
        type: "SET_TESTING_DETAILS",
        payload: { orderId: oid, record: testingApiDocToRecord(doc) },
      });
    }
  }

  if (shipRes.status === "fulfilled" && Array.isArray(shipRes.value)) {
    const match = shipRes.value.find((s) => ids.has(String(s.orderId ?? "")));
    if (match) {
      const details = shipmentToLogisticsDetails(match);
      dispatch({ type: "SET_LOGISTICS_DETAILS", payload: { ...details, orderId: order.id } });
      if (order.orderId && order.orderId !== order.id) {
        dispatch({
          type: "SET_LOGISTICS_DETAILS",
          payload: { ...details, orderId: order.orderId },
        });
      }
    }
  }
}
