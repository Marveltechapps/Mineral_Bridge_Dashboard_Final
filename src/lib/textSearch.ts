import type { Mineral } from "../components/admin/minerals/types";
import type { Order } from "../store/dashboardStore";
import type { MineralSubmission } from "../types/sellSubmissions";

export function normalizeSearchQuery(query: string): string {
  return query.trim().toLowerCase();
}

/** True when query is empty or any field contains the query (case-insensitive). */
export function matchesSearchQuery(
  query: string,
  ...fields: (string | number | undefined | null)[]
): boolean {
  const term = normalizeSearchQuery(query);
  if (!term) return true;
  return fields.some((field) => {
    if (field == null) return false;
    const s = String(field).trim();
    return s.length > 0 && s.toLowerCase().includes(term);
  });
}

export function mineralMatchesCatalogSearch(mineral: Mineral, query: string): boolean {
  return matchesSearchQuery(
    query,
    mineral.name,
    mineral.id,
    mineral.country,
    mineral.region,
    mineral.category,
    mineral.subCategory,
    mineral.description,
    ...(mineral.tags ?? []),
    ...(mineral.mineralTypes ?? []),
  );
}

export function orderMatchesManagementSearch(
  order: Order,
  query: string,
  registryUserName: string,
): boolean {
  return matchesSearchQuery(
    query,
    order.id,
    order.orderId,
    order.mineral,
    order.description,
    order.status,
    order.qty,
    order.unit,
    order.userId,
    registryUserName,
    order.facility?.name,
    order.facility?.country,
  );
}

export function sellSubmissionMatchesSearch(submission: MineralSubmission, query: string): boolean {
  const loc = submission.location;
  return matchesSearchQuery(
    query,
    submission.id,
    submission.sellerName,
    submission.sellerCompany,
    submission.mineralName,
    submission.mineralType,
    submission.mineralCategory,
    submission.mineralDescription,
    submission.form,
    loc?.city,
    loc?.region,
    loc?.country,
  );
}
