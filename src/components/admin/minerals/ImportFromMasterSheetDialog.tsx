import { useState, useCallback } from "react";
import * as XLSX from "xlsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../ui/dialog";
import { Button } from "../../ui/button";
import { Checkbox } from "../../ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../ui/table";
import { Upload, FileSpreadsheet, Loader2 } from "lucide-react";
import {
  createMineral,
  updateMineral,
  bulkNormalizeMineralStock,
  bulkSetMineralVerificationStatus,
  saveMasterSheetCatalogMeta,
  updateBuyContent,
} from "../../../lib/dashboardApi";
import { uploadFile } from "../../../lib/api";
import { toast } from "sonner";

/** Parsed availability: object for UI or string from sheet. */
export type SkuAvailability = { enabled: boolean; quantity?: number; unit?: string } | string;

export interface SkuMineralRow {
  id: string;
  name: string;
  category: string;
  subCategory: string;
  origin: string;
  description: string;
  /** SKU Name from Master Sheet → mineral sub product description */
  subProductDescription: string;
  imageUrl: string;
  /** Price from sheet → priceDisplay (e.g. "$50,000" or "50000") */
  priceDisplay?: string;
  /** Price per unit from sheet (e.g. MT, kg, g, ct). */
  priceUnit?: string;
  /** Limited availability from sheet: object { enabled, quantity, unit } or string. */
  availability?: SkuAvailability;
  /** Allowed units for this mineral (e.g. ["g", "ct", "kg"]). From "Allowed Units" / "Units" column. */
  allowedUnits?: string[];
  /** Master Sheet row index → preserves order (Lithium first, etc.) */
  sortOrder: number;
  selected: boolean;
}

/** Possible column titles per field (uploaded sheet may use any of these). New titles first. */
const POSSIBLE_HEADERS: Record<string, string[]> = {
  id: ["Mineral ID", "SKU Code", "SKU code", "Code", "SKU", "Product Code", "ID"],
  name: ["Mineral Name", "Sub Category Name", "SKU Classification", "SKU Name", "Name", "Sub Category Name (SKU Classification)"],
  category: ["Category", "Strategic Category", "SKU Classification_1", "Strategic Category (SKU Classification_1)"],
  /** Master Bridge sheet: combined column often holds sub-type only; may also contain "Category / Sub" when Category cell is empty. */
  subCategory: [
    "category & Sub Category Name",
    "Category & Sub Category Name",
    "category and Sub Category Name",
    "Sub Category Name",
    "Sub Category Name (SKU Classification)",
    "Sub Category",
    "Sub category",
    "Subcategory",
    "Subcategory Name",
    "Metal",
    "Type",
    "Metal Type",
    "SubCategory",
    "Sub-category",
    "SKU Classification_2",
    "Classification 2",
  ],
  origin: ["Country Of Origin", "Country of Origin", "Origin"],
  description: ["Product Description", "Description", "Product description"],
  subProductDescription: ["Mineral Name", "Name", "Sub Category Name", "SKU Name", "Sub product description", "Sub Product Description"],
  imageUrl: ["Primary Image", "Primary image", "SKU img URL", "SKUimgURL", "Image", "Image URL"],
  price: ["Price", "Unit Price", "Base Price", "Price per unit", "Price (USD)", "price"],
  priceUnit: ["Price Unit", "Unit", "Price unit", "Per Unit", "Unit (price)", "Per"],
  availability: ["Availability", "Available", "Availability text", "Stock note", "Limited availability"],
  availabilityQty: ["Availability Qty", "Available Qty", "Available Quantity", "Availability Quantity"],
  availabilityUnit: ["Availability Unit", "Available Unit", "Unit", "Availability unit"],
  allowedUnits: ["Allowed Units", "Units", "Unit list", "Units for mineral", "Units (ct,g,kg,MT)"],
};

/** Sheet must contain these mapped columns or parsing fails (Price, Unit, Availability optional). */
const REQUIRED_IMPORT_HEADER_KEYS = [
  "id",
  "subCategory",
  "name",
  "category",
  "description",
  "imageUrl",
] as const;

const REQUIRED_HEADER_HUMAN: Record<(typeof REQUIRED_IMPORT_HEADER_KEYS)[number], string> = {
  id: "Mineral ID",
  subCategory: "category & Sub Category Name",
  name: "Mineral Name",
  category: "Category",
  description: "Product Description",
  imageUrl: "Primary Image",
};

function optionalTrim(v: unknown): string | undefined {
  const s = v == null ? "" : String(v).trim();
  return s !== "" ? s : undefined;
}

/** Mandatory row values for dashboard + app (Price, Unit, Availability optional). */
function masterRowQualified(row: SkuMineralRow): boolean {
  const img = optionalTrim(row.imageUrl);
  const imgOk = !!img && /^https?:\/\//i.test(img);
  return !!(
    optionalTrim(row.id) &&
    optionalTrim(row.subCategory) &&
    optionalTrim(row.name) &&
    optionalTrim(row.category) &&
    optionalTrim(row.description) &&
    imgOk
  );
}

function findHeaderKey(sheetHeaders: string[], possibleNames: string[]): string | null {
  const normalized = (s: string) => s.trim().toLowerCase();
  for (const name of possibleNames) {
    const n = normalized(name);
    const found = sheetHeaders.find((h) => normalized(h) === n);
    if (found !== undefined) return found;
  }
  return null;
}

/** Find a header that contains both "sub" and "category" (for Sub Category / Sub Category Name variants). */
function findSubCategoryHeader(sheetHeaders: string[]): string | null {
  const lower = (s: string) => s.trim().toLowerCase();
  const found = sheetHeaders.find((h) => {
    const l = lower(h);
    return l.includes("sub") && l.includes("category");
  });
  return found ?? null;
}

function getCell(row: Record<string, unknown>, headerKey: string | null): string {
  if (!headerKey) return "";
  return String(row[headerKey] ?? "").trim();
}

/** CDN resize params for catalog images (matches master-sheet convention). Idempotent. */
function appendMasterSheetImageParams(url: string): string {
  const trimmed = url.trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.includes("w=400&q=60")) return trimmed;
  // Avoid breaking signed URLs (S3/Firebase/GCS/CloudFront tokens etc.).
  // Adding query params can invalidate the signature and make images disappear.
  const lower = trimmed.toLowerCase();
  const looksSigned =
    lower.includes("x-amz-signature=") ||
    lower.includes("x-amz-credential=") ||
    lower.includes("x-amz-algorithm=") ||
    lower.includes("x-amz-date=") ||
    lower.includes("x-amz-security-token=") ||
    lower.includes("signature=") ||
    lower.includes("googleaccessid=") ||
    lower.includes("expires=") ||
    lower.includes("token=");
  if (looksSigned) return trimmed;
  const hashIdx = trimmed.indexOf("#");
  const base = hashIdx >= 0 ? trimmed.slice(0, hashIdx) : trimmed;
  const hash = hashIdx >= 0 ? trimmed.slice(hashIdx) : "";
  const joiner = base.includes("?") ? "&" : "?";
  return `${base}${joiner}w=400&q=60${hash}`;
}

function appendCacheBust(url: string, version: string): string {
  // IMPORTANT: Do NOT append cache-buster params (like v=...) to master sheet image URLs.
  // Some CloudFront distributions reject unknown params which breaks mobile image rendering.
  // We keep this function for backward compatibility, but it is intentionally a no-op now.
  void version;
  return String(url || "").trim();
}

type BuyCategoryImages = Record<string, string>;
type BuySubCategoryImages = Record<string, Record<string, string>>;

function normalizeCategoryKeyFromUrl(url: string): string | null {
  const u = url.toLowerCase();
  if (u.includes("/precious%20metal%20sub%20cat/") || u.includes("precious%20metal")) return "Precious Metal";
  if (u.includes("/critical%20mineral/") || u.includes("critical%20mineral")) return "Critical Mineral";
  if (u.includes("/industrial%20mineral/") || u.includes("industrial%20mineral")) return "Industrial Mineral";
  if (u.includes("/energy%20mineral/") || u.includes("energy%20mineral")) return "Energy Mineral";
  if (u.includes("/gemstone/") || u.includes("gemstone")) return "Gemstone";
  return null;
}

function pickCategoryDisplayImageSheetName(sheetNames: string[]): string {
  const entries = sheetNames.map((raw) => ({ raw, lower: String(raw).trim().toLowerCase() }));
  const exact = entries.find((x) => x.lower === "category display image");
  if (exact) return exact.raw;
  const contains = entries.find((x) => x.lower.includes("category") && x.lower.includes("display") && x.lower.includes("image"));
  if (contains) return contains.raw;
  const alt = entries.find((x) => x.lower.includes("category") && x.lower.includes("image") && !x.lower.includes("sku"));
  return alt?.raw || "";
}

function normalizeMainCategoryKey(name: string): string {
  const n = String(name || "").trim();
  const lower = n.toLowerCase();
  if (lower === "precious metals" || lower === "precious metal") return "Precious Metal";
  if (lower === "critical mineral" || lower === "critical minerals") return "Critical Mineral";
  if (lower === "gemstone" || lower === "gemstones") return "Gemstone";
  if (lower === "industrial mineral" || lower === "industrial minerals") return "Industrial Mineral";
  if (lower === "energy mineral" || lower === "energy minerals") return "Energy Mineral";
  return n;
}

function parseCategoryDisplayImageSheet(workbook: XLSX.WorkBook): {
  buyCategoryImages: BuyCategoryImages;
  buySubCategoryImages: BuySubCategoryImages;
} {
  const sheetNames = workbook.SheetNames || [];
  const preferred = pickCategoryDisplayImageSheetName(sheetNames);
  const tryNames = preferred ? [preferred, ...sheetNames.filter((n) => n !== preferred)] : [...sheetNames];

  // Find sheet by headers if name doesn't match (Excel exports often rename tabs).
  let sheet: XLSX.WorkSheet | null = null;
  for (const n of tryNames) {
    const s = workbook.Sheets[n];
    if (!s) continue;
    const table = XLSX.utils.sheet_to_json<unknown[]>(s, { header: 1, defval: "", raw: false });
    const headerRow = (table[0] as unknown[]) || [];
    const norm = (v: unknown) => String(v ?? "").trim().toLowerCase();
    const hasCategory = headerRow.some((h) => norm(h) === "category" || norm(h) === "type");
    const hasName = headerRow.some((h) => norm(h) === "category name" || norm(h) === "name" || norm(h) === "title");
    const hasUrl = headerRow.some((h) => ["category url", "url", "image url", "image", "link"].includes(norm(h)));
    if (hasCategory && hasName && hasUrl) {
      sheet = s;
      break;
    }
  }
  if (!sheet) return { buyCategoryImages: {}, buySubCategoryImages: {} };
  // Prefer array-of-arrays parsing so we can handle messy/merged headers from Excel exports.
  const table = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: "", raw: false });
  const headerRow = (table[0] as unknown[]) || [];
  const dataRows = table.slice(1) as unknown[][];
  if (!dataRows.length) return { buyCategoryImages: {}, buySubCategoryImages: {} };

  const norm = (v: unknown) => String(v ?? "").trim().toLowerCase();
  const headerIndex = (names: string[], fallbackIdx: number) => {
    const idx = headerRow.findIndex((h) => names.some((n) => norm(h) === norm(n)));
    return idx >= 0 ? idx : fallbackIdx;
  };

  // Default columns: A=Category, B=Category Name, C=Category URL (your sheet screenshot).
  const idxType = headerIndex(["Category", "Type"], 0);
  const idxName = headerIndex(["Category Name", "Name", "Title"], 1);
  const idxUrl = headerIndex(["Category URL", "URL", "Image URL", "Image", "Link"], 2);

  const buyCategoryImages: BuyCategoryImages = {};
  const buySubCategoryImages: BuySubCategoryImages = {};

  let mode: "main" | "sub" | null = null;
  for (const r of dataRows) {
    const typeCell = String(r[idxType] ?? "").trim();
    const name = String(r[idxName] ?? "").trim();
    const urlRaw = String(r[idxUrl] ?? "").trim();
    const url = urlRaw && /^https?:\/\//i.test(urlRaw) ? urlRaw : "";

    if (/^main\s*category$/i.test(typeCell)) mode = "main";
    else if (/^sub\s*category$/i.test(typeCell)) mode = "sub";
    if (!name || !url) continue;

    if (mode === "main") {
      buyCategoryImages[normalizeMainCategoryKey(name)] = url;
    } else if (mode === "sub") {
      const canon = normalizeCategoryKeyFromUrl(url);
      if (!canon) continue;
      if (!buySubCategoryImages[canon]) buySubCategoryImages[canon] = {};
      buySubCategoryImages[canon]![name] = url;
    }
  }
  return { buyCategoryImages, buySubCategoryImages };
}

/** Normalize unit token to ct | g | kg | MT. */
function normalizePriceUnit(u: string): string | undefined {
  const t = u.trim().toLowerCase();
  if (t === "ct" || t === "carat" || t === "carats") return "ct";
  if (t === "g" || t === "gram" || t === "grams") return "g";
  if (t === "kg" || t === "kgs") return "kg";
  if (t === "mt" || t === "metric ton" || t === "metric tons" || t === "tonne" || t === "tonnes") return "MT";
  return undefined;
}

/**
 * Parse Price cell that may contain both amount and unit (e.g. "50000 MT", "$50,000/MT", "50,000 per kg", "100 kg").
 * Returns { priceDisplay, unit } so the exact unit from the sheet is saved in the dashboard (no default to MT).
 */
function parsePriceAndUnit(priceCell: string): { priceDisplay: string; unit?: string } {
  const raw = priceCell.trim();
  if (!raw) return { priceDisplay: "" };

  const numPart = raw.replace(/[^0-9.]/g, "").replace(/,/g, "");
  const num = parseFloat(numPart);
  const hasNumber = /\d/.test(raw) && Number.isFinite(num);

  let unit: string | undefined;
  const unitRegex = /\b(MT|KG|G|CT|metric\s*ton[s]?|tonne[s]?|gram[s]?|carat[s]?)\b/gi;
  let match: RegExpExecArray | null;
  while ((match = unitRegex.exec(raw)) !== null) {
    const token = match[1];
    const normalized = normalizePriceUnit(token);
    if (normalized) {
      unit = normalized;
      break;
    }
  }
  if (!unit && /(\s|\/|-)(MT|KG|G|CT)\s*$/i.test(raw)) {
    const m = raw.match(/(MT|KG|G|CT)\s*$/i);
    if (m) unit = normalizePriceUnit(m[1]) ?? undefined;
  }

  const priceDisplay = hasNumber ? `$${numPart}` : "";
  return { priceDisplay, unit };
}

/** Parse "50 kg only available" or "100 g only" into { enabled: true, quantity, unit }. Returns undefined if empty. */
function parseAvailabilityText(text: string): SkuAvailability | undefined {
  const t = text.trim();
  if (!t) return undefined;
  const match = t.match(/^(\d+(?:\.\d+)?)\s*(ct|g|kg|MT|grams?|kgs?|carats?|metric\s*tons?)\s*(?:only\s*available)?$/i);
  if (match) {
    const qty = parseFloat(match[1]);
    let unit = match[2].toLowerCase();
    if (unit === "grams" || unit === "gram") unit = "g";
    else if (unit === "kgs" || unit === "kg") unit = "kg";
    else if (unit === "carats" || unit === "carat") unit = "ct";
    else if (/metric\s*tons?/.test(unit)) unit = "MT";
    return { enabled: true, quantity: qty, unit: unit === "g" || unit === "kg" || unit === "ct" || unit === "MT" ? unit : "kg" };
  }
  return t;
}

function isDataRow(row: Record<string, unknown>, idKey: string | null): boolean {
  const code = idKey ? getCell(row, idKey) : "";
  if (!code) return false;
  if (code === "SKU Code" || code === "Mandatory" || code === "Not Null") return false;
  if (/^varchar\s*\(|^decimal\s*\(|^Decimal\s*\(/i.test(code)) return false;
  return true;
}

/**
 * Pick the worksheet that holds SKU rows. Must NOT match "Master Data" before "SKU" — that caused
 * "No ID column found" when SheetNames order is [Master Data, SKU, ...] and "master" matched first.
 */
function pickImportSheetName(sheetNames: string[]): string {
  if (!sheetNames.length) return "";
  const entries = sheetNames.map((raw) => ({
    raw,
    lower: String(raw).trim().toLowerCase(),
  }));
  const exactSku = entries.find((x) => x.lower === "sku");
  if (exactSku) return exactSku.raw;
  const skuWord = entries.find((x) => /\bsku\b/.test(x.lower));
  if (skuWord) return skuWord.raw;
  const includesSku = entries.find((x) => x.lower.includes("sku"));
  if (includesSku) return includesSku.raw;
  const catalog = entries.find((x) => x.lower.includes("catalog") && !/^master\s*data$/i.test(x.raw.trim()));
  if (catalog) return catalog.raw;
  const mineralTab = entries.find(
    (x) => x.lower.includes("mineral") && !x.lower.includes("master data") && !x.lower.includes("credentials"),
  );
  if (mineralTab) return mineralTab.raw;
  return sheetNames[0];
}

function parseSkuSheet(file: File): Promise<{
  rows: SkuMineralRow[];
  duplicateIds: string[];
  sheetHeaders: string[];
  headerMap: Record<string, string | null>;
  buyCategoryImages: BuyCategoryImages;
  buySubCategoryImages: BuySubCategoryImages;
  cacheBustVersion: string;
}> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = e.target?.result;
        if (!data || typeof data !== "object" || !(data instanceof ArrayBuffer)) {
          reject(new Error("Could not read file"));
          return;
        }
        const workbook = XLSX.read(data, { type: "array" });
        const cacheBustVersion = String(Date.now());
        const categoryImages = parseCategoryDisplayImageSheet(workbook);
        const skuSheetName = pickImportSheetName(workbook.SheetNames);
        const sheet = workbook.Sheets[skuSheetName];
        if (!sheet) {
          reject(new Error("SKU sheet not found"));
          return;
        }
        const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
          defval: "",
          raw: false,
        });
        if (rows.length === 0) {
          resolve({
            rows: [],
            duplicateIds: [],
            sheetHeaders: [],
            headerMap: {},
            buyCategoryImages: categoryImages.buyCategoryImages,
            buySubCategoryImages: categoryImages.buySubCategoryImages,
            cacheBustVersion,
          });
          return;
        }
        const sheetHeaders = Object.keys(rows[0] as Record<string, unknown>);
        const headerMap: Record<string, string | null> = {
          id: findHeaderKey(sheetHeaders, POSSIBLE_HEADERS.id),
          name: findHeaderKey(sheetHeaders, POSSIBLE_HEADERS.name),
          category: findHeaderKey(sheetHeaders, POSSIBLE_HEADERS.category),
          subCategory: findHeaderKey(sheetHeaders, POSSIBLE_HEADERS.subCategory) || findSubCategoryHeader(sheetHeaders),
          origin: findHeaderKey(sheetHeaders, POSSIBLE_HEADERS.origin),
          description: findHeaderKey(sheetHeaders, POSSIBLE_HEADERS.description),
          subProductDescription: findHeaderKey(sheetHeaders, POSSIBLE_HEADERS.subProductDescription),
          imageUrl: findHeaderKey(sheetHeaders, POSSIBLE_HEADERS.imageUrl),
          price: findHeaderKey(sheetHeaders, POSSIBLE_HEADERS.price),
          priceUnit: findHeaderKey(sheetHeaders, POSSIBLE_HEADERS.priceUnit),
          availability: findHeaderKey(sheetHeaders, POSSIBLE_HEADERS.availability),
          availabilityQty: findHeaderKey(sheetHeaders, POSSIBLE_HEADERS.availabilityQty),
          availabilityUnit: findHeaderKey(sheetHeaders, POSSIBLE_HEADERS.availabilityUnit),
          allowedUnits: findHeaderKey(sheetHeaders, POSSIBLE_HEADERS.allowedUnits),
        };
        if (!headerMap.id) {
          reject(new Error("No ID column found. Expected one of: " + POSSIBLE_HEADERS.id.join(", ")));
          return;
        }
        const missingHeaders = REQUIRED_IMPORT_HEADER_KEYS.filter((k) => !headerMap[k]);
        if (missingHeaders.length > 0) {
          reject(
            new Error(
              `Sheet must include these columns: ${missingHeaders.map((k) => REQUIRED_HEADER_HUMAN[k]).join(", ")}. ` +
                `Add the missing column(s) or fix the header spelling. Detected headers: ${sheetHeaders.join(" | ")}`,
            ),
          );
          return;
        }
        const filtered = rows.filter((r) => isDataRow(r, headerMap.id));
        const seenIds = new Set<string>();
        const duplicateIds: string[] = [];
        const out: SkuMineralRow[] = filtered.map((r, index) => {
          const id = getCell(r, headerMap.id);
          if (seenIds.has(id)) duplicateIds.push(id);
          else seenIds.add(id);
          const name = getCell(r, headerMap.name) || "—";
          const subProductDescription = getCell(r, headerMap.subProductDescription) || name;
          let categoryVal = getCell(r, headerMap.category);
          let subCategoryCell = getCell(r, headerMap.subCategory);
          /** e.g. "Precious Metal / Gold" when Category column is blank */
          if (!categoryVal.trim() && subCategoryCell.trim() && /[/|&]/.test(subCategoryCell)) {
            const parts = subCategoryCell.split(/\s*[\/|&]\s*/).map((s) => s.trim()).filter(Boolean);
            if (parts.length >= 2) {
              categoryVal = parts[0];
              subCategoryCell = parts.slice(1).join(" / ");
            }
          }
          const priceCell = getCell(r, headerMap.price);
          const { priceDisplay: parsedPrice, unit: unitFromPriceCell } = parsePriceAndUnit(priceCell);
          const priceDisplay = parsedPrice || undefined;
          const priceUnitCell = getCell(r, headerMap.priceUnit);
          const priceUnit = (() => {
            if (priceUnitCell) {
              const u = priceUnitCell.trim().toLowerCase();
              if (u === "ct") return "ct";
              if (u === "g") return "g";
              if (u === "kg") return "kg";
              if (u === "mt" || /metric\s*ton|tonne/.test(u)) return "MT";
              return priceUnitCell.trim() || undefined;
            }
            return unitFromPriceCell ?? undefined;
          })();
          const availText = getCell(r, headerMap.availability);
          const availQty = getCell(r, headerMap.availabilityQty);
          const availUnit = getCell(r, headerMap.availabilityUnit);
          let availability: SkuAvailability | undefined;
          if (availQty && availUnit) {
            const qty = parseFloat(availQty.replace(/[^0-9.]/g, "")) || 0;
            const u = availUnit.trim().toLowerCase();
            const unit = u === "ct" || u === "g" || u === "kg" || u === "mt" ? (u === "mt" ? "MT" : u) : "kg";
            availability = { enabled: true, quantity: qty, unit };
          } else if (availText) {
            availability = parseAvailabilityText(availText) ?? availText;
          }
          const allowedUnitsCell = getCell(r, headerMap.allowedUnits);
          const allowedUnits = (() => {
            if (!allowedUnitsCell) return undefined;
            const valid = ["ct", "g", "kg", "MT"];
            const parts = allowedUnitsCell.split(/[,;|\/]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
            const out = parts
              .map((p) => {
                if (p === "ct" || p === "carat" || p === "carats") return "ct";
                if (p === "g" || p === "gram" || p === "grams") return "g";
                if (p === "kg" || p === "kgs") return "kg";
                if (p === "mt" || /metric\s*ton|tonne/.test(p)) return "MT";
                return null;
              })
              .filter((x): x is string => x != null);
            return [...new Set(out)].length > 0 ? [...new Set(out)] : undefined;
          })();
          return {
            id,
            name,
            category: categoryVal,
            subCategory: subCategoryCell.trim() ? subCategoryCell : name,
            origin: getCell(r, headerMap.origin),
            description: getCell(r, headerMap.description),
            subProductDescription,
            imageUrl: appendMasterSheetImageParams(getCell(r, headerMap.imageUrl)),
            priceDisplay: priceDisplay || undefined,
            priceUnit: priceUnit || undefined,
            availability,
            allowedUnits,
            sortOrder: index,
            selected: true,
          };
        });
        const uniqueDupes = [...new Set(duplicateIds)];
        resolve({
          rows: out,
          duplicateIds: uniqueDupes,
          sheetHeaders,
          headerMap,
          buyCategoryImages: categoryImages.buyCategoryImages,
          buySubCategoryImages: categoryImages.buySubCategoryImages,
          cacheBustVersion,
        });
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsArrayBuffer(file);
  });
}

const DASHBOARD_FIELD_LABELS: Record<string, string> = {
  id: "Mineral ID",
  name: "Name",
  category: "Category",
  subCategory: "Sub-category",
  origin: "Origin",
  description: "Product description",
  subProductDescription: "Sub product description",
  imageUrl: "Primary image",
  priceDisplay: "Price",
  priceUnit: "Price unit",
  availability: "Availability",
};

function formatAvailabilityForDisplay(av: SkuAvailability | undefined): string {
  if (av == null) return "—";
  if (typeof av === "string") return av;
  if (!av.enabled) return "—";
  const q = av.quantity ?? 0;
  const u = av.unit ?? "kg";
  return `${q} ${u} only available`;
}

export interface ImportFromMasterSheetDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existingMineralIds: Set<string>;
  onImportComplete: () => void;
}

export function ImportFromMasterSheetDialog({
  open,
  onOpenChange,
  existingMineralIds,
  onImportComplete,
}: ImportFromMasterSheetDialogProps) {
  const [rows, setRows] = useState<SkuMineralRow[]>([]);
  const [duplicateIds, setDuplicateIds] = useState<string[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [sheetHeaders, setSheetHeaders] = useState<string[]>([]);
  const [headerMap, setHeaderMap] = useState<Record<string, string | null> | null>(null);
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState({ done: 0, total: 0, skipped: 0, skippedIds: [] as string[] });
  const [buyImagesPatch, setBuyImagesPatch] = useState<{
    buyCategoryImages: BuyCategoryImages;
    buySubCategoryImages: BuySubCategoryImages;
    cacheBustVersion: string;
  } | null>(null);

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const f = e.target.files?.[0];
      if (!f) return;
      if (!f.name.endsWith(".xlsx") && !f.name.endsWith(".xls")) {
        toast.error("Please select an Excel file (.xlsx or .xls)");
        return;
      }
      setFile(f);
      setRows([]);
      setDuplicateIds([]);
      setHeaderMap(null);
      setSheetHeaders([]);
      setBuyImagesPatch(null);
      setParsing(true);
      parseSkuSheet(f)
        .then(({ rows: parsedRows, duplicateIds: dupes, sheetHeaders: headers, headerMap: map, buyCategoryImages, buySubCategoryImages, cacheBustVersion }) => {
          setRows(parsedRows.map((r) => ({ ...r, selected: true })));
          setDuplicateIds(dupes);
          setSheetHeaders(headers);
          setHeaderMap(map);
          setBuyImagesPatch({
            buyCategoryImages,
            buySubCategoryImages,
            cacheBustVersion,
          });
          const catCount = Object.keys(buyCategoryImages || {}).length;
          const subCount = Object.values(buySubCategoryImages || {}).reduce((acc, g) => acc + Object.keys(g || {}).length, 0);
          if (catCount === 0 && subCount === 0) {
            toast.message(
              "Imported SKU sheet, but no 'Category display Image' data was detected (tile images will not change). Check the tab name and headers: Category | Category Name | Category URL.",
              { duration: 12000 },
            );
          } else {
            toast.message(`Detected tile images from master sheet: ${catCount} main categories, ${subCount} sub-categories.`, { duration: 7000 });
          }
          if (dupes.length > 0) {
            toast.success(`Found ${parsedRows.length} rows, ${parsedRows.length - dupes.length} unique minerals. ${dupes.length} duplicate ID(s): ${dupes.join(", ")}`);
          } else {
            toast.success(`Found ${parsedRows.length} minerals from SKU sheet`);
          }
        })
        .catch((err) => {
          toast.error(err instanceof Error ? err.message : "Failed to parse file");
        })
        .finally(() => setParsing(false));
    },
    []
  );

  const selectedRows = rows.filter((r) => r.selected);
  const toggleSelectAll = (checked: boolean) => {
    setRows((prev) => prev.map((r) => ({ ...r, selected: checked })));
  };
  const toggleRow = (index: number) => {
    setRows((prev) =>
      prev.map((r, i) => (i === index ? { ...r, selected: !r.selected } : r))
    );
  };

  const isDuplicateOccurrence = (rowId: string, rowIndex: number) => {
    if (!duplicateIds.includes(rowId)) return false;
    const firstIndex = rows.findIndex((r) => r.id === rowId);
    return firstIndex !== rowIndex;
  };

  const toOptional = (v: unknown) => {
    const s = v == null ? "" : String(v).trim();
    return s ? s : undefined;
  };

  /** Same as masterRowQualified — Verified + visible in app when the six core fields + https image are filled. */
  const isCompleteForApp = (row: SkuMineralRow) => masterRowQualified(row);

  const handleImport = async () => {
    if (selectedRows.length === 0) {
      toast.error("Select at least one row to import");
      return;
    }
    const qualifiedRows = selectedRows.filter(masterRowQualified);
    const skippedIncomplete = selectedRows.length - qualifiedRows.length;
    if (qualifiedRows.length === 0) {
      toast.error(
        "None of the selected rows qualify. Each row needs: Mineral ID, category & Sub Category Name, Mineral Name, Category, Product Description, and Primary Image (https URL). Price is optional.",
        { duration: 12000 },
      );
      return;
    }
    if (skippedIncomplete > 0) {
      toast.message(
        `${skippedIncomplete} row(s) skipped — missing one or more required fields (see Qualified column).`,
        { duration: 10000 },
      );
    }
    setImporting(true);
    let done = 0;
    const total = qualifiedRows.length;
    const usedIds = new Set(existingMineralIds);
    const alreadyInCatalogBaseIds: string[] = [];
    const duplicateInSheetBaseIds = [...new Set(
      qualifiedRows.map((r) => r.id).filter((id) => qualifiedRows.filter((r) => r.id === id).length > 1),
    )];
    const getNextAvailableId = (baseId: string): string => {
      let id = baseId;
      let n = 2;
      while (usedIds.has(id)) {
        id = `${baseId}_${n}`;
        n += 1;
      }
      return id;
    };
    setImportProgress({ done: 0, total, skipped: 0, skippedIds: [] });
    const failedRows: { id: string; name: string; message: string }[] = [];
    for (const row of qualifiedRows) {
      const baseId = row.id;
      const idToUse = getNextAvailableId(baseId);
      const baseName = toOptional(row.name) || baseId;
      const nameToUse = idToUse === baseId ? baseName : `${baseName} (${idToUse.replace(`${baseId}_`, "")})`;
      const complete = isCompleteForApp(row);
      const availableForBuy = complete;
      const availableForSell = complete;
      const verificationStatus = complete ? "Verified" : "Pending";
      if (idToUse !== baseId && existingMineralIds.has(baseId) && !alreadyInCatalogBaseIds.includes(baseId)) {
        alreadyInCatalogBaseIds.push(baseId);
      }
      usedIds.add(idToUse);
      try {
        await createMineral({
          id: idToUse,
          name: nameToUse,
          category: toOptional(row.category),
          subCategory: toOptional(row.subCategory),
          origin: toOptional(row.origin),
          description: toOptional(row.description),
          subProductDescription: toOptional(row.subProductDescription),
          imageUrl: toOptional(row.imageUrl),
          priceDisplay: toOptional(row.priceDisplay),
          unit: toOptional(row.priceUnit),
          availability: row.availability as import("../../../lib/dashboardApi").ApiAvailability | undefined,
          allowedUnits: row.allowedUnits?.length ? row.allowedUnits : undefined,
          sortOrder: row.sortOrder,
          verificationStatus,
          availableForBuy,
          availableForSell,
        });
        done += 1;
        setImportProgress((p) => ({ ...p, done, skipped: 0, skippedIds: [] }));
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        const is409 = message.includes("already exists") || (err as { response?: { status?: number } })?.response?.status === 409;
        if (is409) {
          try {
            await updateMineral(baseId, {
              ...(toOptional(row.name) ? { name: row.name } : {}),
              ...(toOptional(row.category) ? { category: row.category } : {}),
              ...(toOptional(row.subCategory) ? { subCategory: row.subCategory } : {}),
              ...(toOptional(row.origin) ? { origin: row.origin } : {}),
              ...(toOptional(row.description) ? { description: row.description } : {}),
              ...(toOptional(row.subProductDescription) ? { subProductDescription: row.subProductDescription } : {}),
              ...(toOptional(row.imageUrl) ? { imageUrl: row.imageUrl } : {}),
              ...(toOptional(row.priceDisplay) ? { priceDisplay: row.priceDisplay } : {}),
              ...(toOptional(row.priceUnit) ? { unit: row.priceUnit } : {}),
              availability: row.availability as import("../../../lib/dashboardApi").ApiAvailability | undefined,
              allowedUnits: row.allowedUnits?.length ? row.allowedUnits : undefined,
              sortOrder: row.sortOrder,
              verificationStatus,
              availableForBuy,
              availableForSell,
            });
            done += 1;
            if (existingMineralIds.has(baseId) && !alreadyInCatalogBaseIds.includes(baseId)) {
              alreadyInCatalogBaseIds.push(baseId);
            }
          } catch (updateErr) {
            usedIds.delete(idToUse);
            const nextId = getNextAvailableId(baseId);
            usedIds.add(nextId);
            const retryName = nextId === baseId ? baseName : `${baseName} (${nextId.replace(`${baseId}_`, "")})`;
              try {
                await createMineral({
                id: nextId,
                name: retryName,
                category: toOptional(row.category),
                subCategory: toOptional(row.subCategory),
                origin: toOptional(row.origin),
                description: toOptional(row.description),
                subProductDescription: toOptional(row.subProductDescription),
                imageUrl: toOptional(row.imageUrl),
                priceDisplay: toOptional(row.priceDisplay),
                unit: toOptional(row.priceUnit),
                availability: row.availability as import("../../../lib/dashboardApi").ApiAvailability | undefined,
                allowedUnits: row.allowedUnits?.length ? row.allowedUnits : undefined,
                sortOrder: row.sortOrder,
                verificationStatus,
                availableForBuy,
                availableForSell,
              });
              done += 1;
              if (nextId !== baseId && existingMineralIds.has(baseId) && !alreadyInCatalogBaseIds.includes(baseId)) {
                alreadyInCatalogBaseIds.push(baseId);
              }
            } catch (retryErr) {
              const retryMsg = retryErr instanceof Error ? retryErr.message : String(retryErr);
              failedRows.push({ id: row.id, name: row.name, message: retryMsg });
            }
          }
        } else {
          failedRows.push({ id: idToUse, name: row.name, message });
        }
        setImportProgress((p) => ({ ...p, done, skipped: 0, skippedIds: [] }));
      }
    }
    setImporting(false);
    const a = [...new Set(alreadyInCatalogBaseIds)];
    const d = duplicateInSheetBaseIds;
    if (done === 0) {
      const missingList = failedRows.length > 0
        ? failedRows.map((f) => `${f.id} (${f.name}): ${f.message}`).join(" | ")
        : "";
      toast.error(`Import failed. None of the ${total} row(s) could be imported. ${missingList}`, { duration: 12000 });
      return;
    }
    let reportMsg = ` Imported ${done} of ${total}.`;
    if (a.length > 0) reportMsg += ` Already in catalog (suffix used): ${a.join(", ")}.`;
    if (d.length > 0) reportMsg += ` Duplicate in sheet (suffix used): ${d.join(", ")}.`;
    if (failedRows.length > 0) {
      const reasonList = failedRows.map((f) => `${f.id} (${f.name}) — ${f.message}`).join(" | ");
      reportMsg += ` Failed: ${reasonList}`;
      toast.success(`Import complete.${reportMsg}`, { duration: 12000 });
    } else {
      toast.success(`Import complete.${reportMsg}`);
    }
    if (done > 0 && file) {
      try {
        const up = await uploadFile(file, {
          module: "admin",
          category: "master-sheets",
          subfolder: "catalog",
          scope: "admin",
          title: file.name,
        });
        await saveMasterSheetCatalogMeta({ s3Key: up.key, fileName: file.name });
        toast.message(
          "Original Excel file archived on the server. Use Download last master sheet in Mineral Catalog to retrieve it anytime.",
          { duration: 8000 },
        );
      } catch (archErr) {
        console.warn(archErr);
        toast.message(
          "Catalog rows imported; saving a copy of the Excel file failed (check upload/S3). You can re-import anytime.",
          { duration: 9000 },
        );
      }
    }
    try {
      const norm = await bulkNormalizeMineralStock();
      if (norm.modifiedCount > 0) {
        toast.message(`App stock fields synced for ${norm.modifiedCount} mineral(s).`, { duration: 6000 });
      }
    } catch {
      /* non-fatal */
    }
    try {
      const ver = await bulkSetMineralVerificationStatus("Verified", { onlyPending: true });
      if (ver.modifiedCount > 0) {
        toast.message(`Marked ${ver.modifiedCount} pending mineral(s) as Verified.`, { duration: 5000 });
      }
    } catch {
      /* non-fatal */
    }
    // Sync subcategory tile images (Buy + Sell grids) from "Category display Image" sheet tab, if present.
    if (buyImagesPatch) {
      try {
        const v = buyImagesPatch.cacheBustVersion;
        const catImgs = Object.fromEntries(
          Object.entries(buyImagesPatch.buyCategoryImages || {}).map(([k, u]) => [k, appendCacheBust(appendMasterSheetImageParams(String(u)), v)]),
        );
        const subImgs = Object.fromEntries(
          Object.entries(buyImagesPatch.buySubCategoryImages || {}).map(([canon, group]) => [
            canon,
            Object.fromEntries(Object.entries(group || {}).map(([k, u]) => [k, appendCacheBust(appendMasterSheetImageParams(String(u)), v)])),
          ]),
        );
        const anyCats = Object.keys(catImgs).length > 0;
        const anySubs = Object.keys(subImgs).length > 0;
        if (anyCats || anySubs) {
          await updateBuyContent({
            ...(anyCats ? { buyCategoryImages: catImgs } : {}),
            ...(anySubs ? { buySubCategoryImages: subImgs } : {}),
          });
          const example =
            (subImgs?.Gemstone && (subImgs.Gemstone.Diamond || subImgs.Gemstone.Emerald)) ||
            (subImgs?.["Precious Metal"] && (subImgs["Precious Metal"].Gold || subImgs["Precious Metal"].Silver)) ||
            "";
          toast.success(
            `Tile images synced to app. Cache-bust version=${v}${example ? ` (example: ${String(example).slice(0, 60)}…)` : ""}`,
            { duration: 12000 },
          );
        }
      } catch (err) {
        console.warn(err);
        toast.message(
          "Minerals imported, but syncing category/sub-category tile images failed. (Check dashboard auth or sheet tab name/headers.)",
          { duration: 9000 },
        );
      }
    }
    onImportComplete();
    onOpenChange(false);
    setRows([]);
    setDuplicateIds([]);
    setFile(null);
    setSheetHeaders([]);
    setHeaderMap(null);
    setBuyImagesPatch(null);
    setImportProgress({ done: 0, total: 0, skipped: 0, skippedIds: [] });
  };

  const handleClose = () => {
    if (!importing) {
      onOpenChange(false);
      setRows([]);
      setDuplicateIds([]);
      setFile(null);
      setSheetHeaders([]);
      setHeaderMap(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <style>{`
        .import-master-sheet-table-scroll {
          overflow-y: scroll;
          overflow-x: auto;
          height: 360px;
          max-height: 50vh;
          scrollbar-gutter: stable;
          scrollbar-width: auto;
          scrollbar-color: #334155 #e2e8f0;
        }
        .dark .import-master-sheet-table-scroll { scrollbar-color: #64748b #1e293b; }
        .import-master-sheet-table-scroll::-webkit-scrollbar { width: 16px; height: 14px; }
        .import-master-sheet-table-scroll::-webkit-scrollbar-track { background: #e2e8f0; border-radius: 8px; }
        .import-master-sheet-table-scroll::-webkit-scrollbar-thumb { background: #334155; border-radius: 8px; border: 3px solid #e2e8f0; min-height: 48px; }
        .import-master-sheet-table-scroll::-webkit-scrollbar-thumb:hover { background: #1e293b; }
        .import-master-sheet-table-scroll::-webkit-scrollbar-corner { background: #e2e8f0; }
        .dark .import-master-sheet-table-scroll::-webkit-scrollbar-track { background: #1e293b; }
        .dark .import-master-sheet-table-scroll::-webkit-scrollbar-thumb { background: #64748b; border-color: #1e293b; }
        .dark .import-master-sheet-table-scroll::-webkit-scrollbar-thumb:hover { background: #94a3b8; }
      `}</style>
      <DialogContent className="!flex !flex-col !p-4 !gap-3 !max-w-3xl !w-[min(92vw,48rem)] !max-h-[88vh] !h-auto !overflow-hidden">
        <DialogHeader className="pr-8 shrink-0">
          <DialogTitle className="flex items-center gap-2 text-lg">
            <FileSpreadsheet className="h-5 w-5 shrink-0" />
            Import from Master Sheet
          </DialogTitle>
          {rows.length === 0 && (
            <DialogDescription className="text-sm">
              Upload the Master Sheet (.xlsx). The SKU tab must include columns: Mineral ID, category & Sub Category Name,
              Mineral Name, Category, Product Description, and Primary Image (https URL). Price, Unit, and Availability are optional.
              Rows missing any required field are not imported to the dashboard or app.
            </DialogDescription>
          )}
        </DialogHeader>

        {rows.length === 0 ? (
          <div className="flex-1 flex items-center justify-center min-h-0">
            <label className="flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-slate-300 dark:border-slate-600 p-8 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-900/50 transition-colors">
              <input
                type="file"
                accept=".xlsx,.xls"
                className="hidden"
                onChange={handleFileChange}
                disabled={parsing}
              />
              {parsing ? (
                <Loader2 className="h-10 w-10 animate-spin text-slate-400" />
              ) : (
                <Upload className="h-10 w-10 text-slate-400" />
              )}
              <span className="text-sm font-medium text-slate-600 dark:text-slate-400">
                {parsing ? "Parsing…" : "Choose Mineral Bridge Master Sheet.xlsx"}
              </span>
              {file && !parsing && (
                <span className="text-xs text-muted-foreground">{file.name}</span>
              )}
            </label>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2 py-1 shrink-0">
              <span className="text-xs text-muted-foreground">{rows.length} rows — select which to import</span>
              <div className="flex gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => toggleSelectAll(true)}>Select all</Button>
                <Button type="button" variant="outline" size="sm" onClick={() => toggleSelectAll(false)}>Deselect all</Button>
              </div>
            </div>
            <div className="import-master-sheet-table-scroll border rounded-md w-full">
                <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-10">Import</TableHead>
                        <TableHead>ID</TableHead>
                        <TableHead>Name</TableHead>
                        <TableHead>Category</TableHead>
                        <TableHead>Sub-category</TableHead>
                        <TableHead>Origin</TableHead>
                        <TableHead className="max-w-[180px]">Description</TableHead>
                        <TableHead className="max-w-[120px]">Image</TableHead>
                        <TableHead className="max-w-[100px]">Price</TableHead>
                        <TableHead className="max-w-[70px]">Unit</TableHead>
                        <TableHead className="max-w-[140px]">Availability</TableHead>
                        <TableHead className="max-w-[90px]">Allowed Units</TableHead>
                        <TableHead className="max-w-[88px] text-center">Qualified</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.map((row, i) => (
                        <TableRow key={`${row.id}-${i}`}>
                          <TableCell>
                            <Checkbox
                              checked={row.selected}
                              onCheckedChange={() => toggleRow(i)}
                            />
                          </TableCell>
                          <TableCell className="font-mono text-xs">
                            {row.id}
                            {existingMineralIds.has(row.id) && (
                              <span className="block text-amber-600 dark:text-amber-400 text-[10px]">exists</span>
                            )}
                            {isDuplicateOccurrence(row.id, i) && (
                              <span className="block text-red-600 dark:text-red-400 text-[10px] font-medium">duplicate</span>
                            )}
                          </TableCell>
                          <TableCell className="font-medium">{row.name}</TableCell>
                          <TableCell className="text-muted-foreground">{row.category || "—"}</TableCell>
                          <TableCell className="text-muted-foreground text-xs max-w-[110px] truncate" title={row.subCategory}>
                            {row.subCategory || "—"}
                          </TableCell>
                          <TableCell className="text-muted-foreground text-xs max-w-[120px] truncate" title={row.origin}>
                            {row.origin ? `${row.origin.slice(0, 40)}${row.origin.length > 40 ? "…" : ""}` : "—"}
                          </TableCell>
                          <TableCell className="text-muted-foreground text-xs max-w-[180px] truncate" title={row.description}>
                            {row.description ? `${row.description.slice(0, 60)}…` : "—"}
                          </TableCell>
                          <TableCell className="max-w-[120px]">
                            {row.imageUrl ? (
                              <a
                                href={row.imageUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-xs text-blue-600 dark:text-blue-400 truncate block"
                              >
                                Link
                              </a>
                            ) : (
                              "—"
                            )}
                          </TableCell>
                          <TableCell className="text-muted-foreground text-xs max-w-[100px]">{row.priceDisplay ?? "—"}</TableCell>
                          <TableCell className="text-muted-foreground text-xs max-w-[70px]">{row.priceUnit ?? "—"}</TableCell>
                          <TableCell className="text-muted-foreground text-xs max-w-[140px]">{formatAvailabilityForDisplay(row.availability)}</TableCell>
                          <TableCell className="text-muted-foreground text-xs max-w-[90px]">{row.allowedUnits?.length ? row.allowedUnits.join(", ") : "—"}</TableCell>
                          <TableCell className="text-center text-xs">
                            {masterRowQualified(row) ? (
                              <span className="text-emerald-600 dark:text-emerald-400 font-medium">Yes</span>
                            ) : (
                              <span className="text-amber-700 dark:text-amber-400" title="Missing required field — will not import">
                                No
                              </span>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
            </div>
          </>
        )}

        <DialogFooter className="shrink-0 border-t pt-4">
          <Button type="button" variant="outline" onClick={handleClose} disabled={importing}>
            Cancel
          </Button>
          {rows.length > 0 && (
            <Button
              type="button"
              onClick={handleImport}
              disabled={importing || selectedRows.length === 0}
              className="gap-2"
            >
              {importing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Importing {importProgress.done} / {importProgress.total}…
                </>
              ) : (
                `Import selected (${selectedRows.length})`
              )}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
