export interface Mineral {
  id: string;
  // 1. Name & Description
  name: string;
  description: string;
  /** Sub product description (shown below mineral name in form). */
  subProductDescription?: string;
  
  // 2. Media
  heroImage: string | null;
  additionalImages: string[];
  
  // 3. Classification & Badges
  tags: string[];
  /** Mineral types (e.g. Lithium, Cobalt). Add, edit, or delete per listing. */
  mineralTypes: string[];
  badges: string[];
  /** Category for buy list grouping (e.g. Precious metals, Base metals, Energy minerals). */
  category?: string;
  /** Sub-category under category (e.g. Gold, Silver under Precious metals). Display: Category → Sub-category → minerals. */
  subCategory?: string;

  // 4. Origin Details
  country: string;
  region: string;
  sourceType: "Artisanal" | "Industrial" | "Cooperative";
  
  // 5. Purity & Quality
  purity: number; // Percentage
  purityCertificationId?: string;
  grade?: string;
  
  // 6. Due Diligence
  blockchainRecordEnabled: boolean;
  blockchainHash?: string;
  verificationStatus: "Verified" | "Pending" | "Rejected";
  marketInsightsEnabled: boolean;
  demandIndicator: "Low" | "Medium" | "High";
  
  // 7. Allocation & Availability
  availableQuantity: number;
  /** Unit for availableQuantity: ct, g, kg, MT */
  availableQuantityUnit?: string;
  minAllocation: number;
  /** Unit for minAllocation: ct, g, kg, MT */
  minAllocationUnit?: string;
  allocationLockDuration: number; // Hours
  instantAllocation: boolean;
  /** Limited availability: when set, show "X g/kg only available". String (legacy) or object for toggle + qty + unit. */
  availability?: { enabled: boolean; quantity?: number; unit?: string } | string;

  // 8. Pricing
  basePrice: number;
  currency: string;
  /** Price per unit (e.g. MT, kg, g, ct). Display as "$X / MT". */
  unit?: string;
  /** Units allowed for this mineral (e.g. ["g", "ct", "kg"]). Empty/missing = all four in app/dashboard. */
  allowedUnits?: string[];
  priceVisibility: boolean;
  /** AI estimate: platform fee % for order summary (e.g. 1 = 1%). Used in app buy flow. */
  platformFeePercent?: number;
  /** AI estimate: default transport amount (fixed, in same currency as basePrice). Used in app buy flow. */
  defaultTransportAmount?: number;

  // 9. Compliance
  kycRequired: boolean;
  regionRestrictions: string[];
  visibleTo: string[];
  /** Target institutional buyer categories for this listing (e.g. Institutional Buyer, Large-Scale Buyer). */
  institutionalBuyerCategories?: string[];
  
  /** When true, mineral appears in app Buy flow (dashboard → app). Managed in Buy Management → Buy catalog. */
  availableForBuy?: boolean;
  /** When true, mineral appears in app Sell flow (dashboard → app). Managed in Sell Management → Sell catalog. */
  availableForSell?: boolean;

  // 10. CTA
  ctaEnabled: boolean;
  ctaLabel: string;
  
  // Metadata
  createdAt: Date;
}

export const initialMineralState: Omit<Mineral, 'createdAt'> = {
  id: "",
  name: "",
  description: "",
  subProductDescription: "",
  heroImage: null,
  additionalImages: [],
  tags: [],
  mineralTypes: [],
  badges: [],
  country: "",
  region: "",
  sourceType: "Industrial",
  purity: 99.9,
  purityCertificationId: "",
  grade: "",
  blockchainRecordEnabled: false,
  verificationStatus: "Verified",
  marketInsightsEnabled: true,
  demandIndicator: "Medium",
  availableQuantity: 0,
  availableQuantityUnit: "MT",
  minAllocation: 10,
  minAllocationUnit: "MT",
  allocationLockDuration: 24,
  instantAllocation: false,
  availability: undefined,
  basePrice: 0,
  unit: "MT",
  currency: "USD",
  priceVisibility: true,
  platformFeePercent: 1,
  defaultTransportAmount: 0,
  kycRequired: true,
  regionRestrictions: [],
  visibleTo: ["Buyers", "Institutions"],
  institutionalBuyerCategories: [],
  ctaEnabled: true,
  ctaLabel: "Proceed to Allocation",
  category: "",
  subCategory: "",
  allowedUnits: undefined,
};

/** Format price with unit for display: "$50,000 / MT" or "—" when no list price (market price hidden). */
export function formatMineralPriceWithUnit(m: { basePrice: number; currency?: string; unit?: string }): string {
  const n = typeof m.basePrice === "number" ? m.basePrice : parseFloat(String(m.basePrice));
  if (m.basePrice == null || Number.isNaN(n) || n <= 0) return "—";
  const cur = m.currency === "USD" ? "$" : m.currency ? `${m.currency} ` : "$";
  const u = (m.unit || "MT").trim();
  return `${cur}${n.toLocaleString()} / ${u}`;
}

/** Format availability for display: "50 kg only available" or return empty string. */
export function formatMineralAvailability(av: Mineral["availability"]): string {
  if (av == null) return "";
  if (typeof av === "string") return av.trim() || "";
  if (!av.enabled) return "";
  const q = av.quantity ?? 0;
  const u = av.unit ?? "kg";
  return `${q} ${u} only available`;
}

/** Format availability for list/detail: uses availability first, then availableQuantity + availableQuantityUnit. */
export function formatMineralAvailabilityDisplay(m: Mineral): string {
  const fromAvailability = formatMineralAvailability(m.availability);
  if (fromAvailability) return fromAvailability;
  const qty = typeof m.availableQuantity === "number" ? m.availableQuantity : parseFloat(String(m.availableQuantity));
  if (typeof qty === "number" && !Number.isNaN(qty) && qty > 0) {
    const u = (m.availableQuantityUnit && String(m.availableQuantityUnit).trim()) || "units";
    return `${qty} ${u} available`;
  }
  return "";
}

const FORM_UNITS = ["ct", "g", "kg", "MT"] as const;
export type FormUnit = typeof FORM_UNITS[number];

/** Return units to show for a mineral: its allowedUnits if set and non-empty, else all four. */
export function getUnitsForMineral(allowedUnits: string[] | undefined): FormUnit[] {
  if (Array.isArray(allowedUnits) && allowedUnits.length > 0) {
    const valid = allowedUnits.map((u) => String(u).trim()).filter((u) => FORM_UNITS.includes(u as FormUnit));
    if (valid.length > 0) return valid as FormUnit[];
  }
  return [...FORM_UNITS];
}

/** Normalize API/import unit to form dropdown value (ct, g, kg, MT). */
export function normalizeUnitForForm(unit: string | undefined): FormUnit {
  if (!unit || typeof unit !== "string") return "MT";
  const t = unit.trim().toLowerCase();
  if (t === "ct" || t === "carat" || t === "carats") return "ct";
  if (t === "g" || t === "gram" || t === "grams") return "g";
  if (t === "kg" || t === "kgs") return "kg";
  if (t === "mt" || t === "metric ton" || t === "metric tons" || t === "tonne" || t === "tonnes") return "MT";
  return "MT";
}

/** Parse "50 kg only available" / "100 g only" into form object so edit form shows Units, Quantity, and toggle correctly. */
export function parseAvailabilityFromString(
  text: string | undefined
): { enabled: boolean; quantity: number; unit: FormUnit } {
  const t = (text ?? "").trim();
  if (!t) return { enabled: false, quantity: 0, unit: "kg" };
  const match = t.match(/^(\d+(?:\.\d+)?)\s*(ct|g|kg|MT|grams?|kgs?|carats?|metric\s*tons?)\s*(?:only\s*available)?$/i);
  if (match) {
    const qty = parseFloat(match[1]);
    const u = normalizeUnitForForm(match[2]);
    return { enabled: true, quantity: qty, unit: u };
  }
  return { enabled: false, quantity: 0, unit: "kg" };
}
