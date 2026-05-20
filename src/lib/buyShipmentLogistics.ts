import type { ApiShipment } from "./dashboardApi";
import type { LogisticsDetails } from "../store/dashboardStore";

/** Match LogisticsManagement: shipment.orderId may be Mongo id or human-readable MB-ORDER-*. */
export function findShipmentForOrder(
  shipments: ApiShipment[],
  order: { id: string; orderId?: string }
): ApiShipment | undefined {
  if (!shipments?.length) return undefined;
  const oid = String(order.id);
  const human = order.orderId?.trim();
  const matches = shipments.filter(
    (s) =>
      s &&
      (String(s.orderId) === oid || (!!human && String(s.orderId) === human))
  );
  if (matches.length === 0) return undefined;
  return [...matches].sort((a, b) => {
    const av = Date.parse(String(a.createdAt ?? ""));
    const bv = Date.parse(String(b.createdAt ?? ""));
    if (Number.isNaN(av) && Number.isNaN(bv)) return 0;
    if (Number.isNaN(av)) return 1;
    if (Number.isNaN(bv)) return -1;
    return bv - av;
  })[0];
}

function shipmentToLogisticsBase(shipment: ApiShipment, canonicalOrderId: string): LogisticsDetails {
  return {
    orderId: canonicalOrderId,
    carrierName: shipment.carrierName || shipment.carrier || "",
    trackingNumber: shipment.trackingNumber || "",
    trackingUrl: shipment.trackingUrl || "",
    qrPayload: String(shipment.trackingUrl || shipment.trackingNumber || "").trim(),
    contactPhone: shipment.contactPhone || "",
    contactEmail: shipment.contactEmail || "",
    notes: shipment.notes || "",
    shippingAmount: shipment.shippingAmount || "",
    shippingCurrency: shipment.shippingCurrency || "",
    updatedAt: shipment.createdAt || new Date().toISOString(),
    shipmentId: shipment.id,
  };
}

/** Prefer API shipment fields; fill insurance / sentVia from store or embedded logistics when present. */
export function mergeBuyShipmentWithStoreLogistics(
  shipment: ApiShipment | undefined,
  store: LogisticsDetails | undefined,
  embedded: LogisticsDetails | undefined,
  canonicalOrderId: string
): LogisticsDetails | null {
  const fallback = store ?? embedded;
  if (!shipment && !fallback) return null;

  const fromShip = shipment ? shipmentToLogisticsBase(shipment, canonicalOrderId) : null;
  if (!fromShip) {
    return fallback ? { ...fallback, orderId: canonicalOrderId } : null;
  }

  return {
    orderId: canonicalOrderId,
    carrierName: fromShip.carrierName || fallback?.carrierName || "",
    trackingNumber: fromShip.trackingNumber || fallback?.trackingNumber || "",
    trackingUrl: fromShip.trackingUrl || fallback?.trackingUrl || "",
    qrPayload: fromShip.qrPayload || fallback?.qrPayload || "",
    contactPhone: fromShip.contactPhone || fallback?.contactPhone || "",
    contactEmail: fromShip.contactEmail || fallback?.contactEmail || "",
    notes: fromShip.notes || fallback?.notes || "",
    shippingAmount: fromShip.shippingAmount || fallback?.shippingAmount || "",
    shippingCurrency: fromShip.shippingCurrency || fallback?.shippingCurrency || "",
    updatedAt: fromShip.updatedAt || fallback?.updatedAt || new Date().toISOString(),
    shipmentId: fromShip.shipmentId || fallback?.shipmentId,
    includeInsurance: fallback?.includeInsurance,
    insuranceProvider: fallback?.insuranceProvider,
    insurancePolicyNumber: fallback?.insurancePolicyNumber,
    insuredValue: fallback?.insuredValue,
    sentVia: fallback?.sentVia,
  };
}

export function resolveBuyLogisticsFromShipments(
  shipments: ApiShipment[],
  order: { id: string; orderId?: string },
  storeLogistics: LogisticsDetails | undefined,
  embedded: LogisticsDetails | undefined
): { shipment: ApiShipment | null; logistics: LogisticsDetails | null } {
  const shipment = findShipmentForOrder(shipments, order) ?? null;
  const logistics = mergeBuyShipmentWithStoreLogistics(
    shipment ?? undefined,
    storeLogistics,
    embedded,
    order.id
  );
  return { shipment, logistics };
}
