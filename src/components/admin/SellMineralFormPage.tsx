import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "../ui/breadcrumb";
import { Card, CardContent } from "../ui/card";
import { MineralForm } from "./minerals/MineralForm";
import { Mineral } from "./minerals/types";
import { useDashboardStore } from "../../store/dashboardStore";
import { createMineral, updateMineral, fetchBuyContent, updateBuyContent } from "../../lib/dashboardApi";
import { toast } from "sonner";
import { useEffect, useState } from "react";

export interface SellMineralFormPageProps {
  /** When set, edit this mineral; when undefined, add new. */
  mineralId?: string;
  onBack: () => void;
  /** Called after successful create or update. */
  onSuccess: () => void;
}

const PRODUCT_CATEGORY_ORDER = ["Precious metals", "Base metals", "Energy minerals"] as const;
const EXCLUDED_CATEGORIES = ["priya", "other"];
/** Always include these three in mineral types; custom types are added alongside them. */
const DEFAULT_MINERAL_TYPES = ["Raw", "Semi Finished", "Finished"] as const;
const DEFAULT_MINERAL_TYPE_OPTIONS = ["Raw", "Semi Finished", "Finished"] as const;
const DEFAULT_BUYER_CATEGORY_OPTIONS = ["Legitimate B2B mineral suppliers", "Mining companies", "Traders", "Refineries", "Others"] as const;

export function SellMineralFormPage({ mineralId, onBack, onSuccess }: SellMineralFormPageProps) {
  const { state, dispatch, refresh } = useDashboardStore();
  const mineral = mineralId ? state.minerals.find((m) => m.id === mineralId) : undefined;
  const isEdit = !!mineral;
  const [mineralTypeOptions, setMineralTypeOptions] = useState<string[]>([]);
  const [buyerCategoryOptions, setBuyerCategoryOptions] = useState<string[]>([]);

  const orderMineralTypes = (list: string[]) => {
    const custom = list.filter((x) => !DEFAULT_MINERAL_TYPE_OPTIONS.includes(x));
    return [...DEFAULT_MINERAL_TYPE_OPTIONS, ...custom];
  };
  const orderBuyerCategories = (list: string[]) => {
    const custom = list.filter((x) => !DEFAULT_BUYER_CATEGORY_OPTIONS.includes(x));
    return [...DEFAULT_BUYER_CATEGORY_OPTIONS, ...custom];
  };

  useEffect(() => {
    let cancelled = false;
    fetchBuyContent()
      .then((content) => {
        if (cancelled) return;
        // API returns the content object directly (no .data wrapper)
        const q = (content as { quantityStep?: { mineralTypeOptions?: string[]; buyerCategoryOptions?: string[] } })?.quantityStep;
        const mineralList = Array.isArray(q?.mineralTypeOptions) && q.mineralTypeOptions.length > 0 ? q.mineralTypeOptions : [...DEFAULT_MINERAL_TYPE_OPTIONS];
        const buyerList = Array.isArray(q?.buyerCategoryOptions) && q.buyerCategoryOptions.length > 0 ? q.buyerCategoryOptions : [...DEFAULT_BUYER_CATEGORY_OPTIONS];
        setMineralTypeOptions(orderMineralTypes(mineralList));
        setBuyerCategoryOptions(orderBuyerCategories(buyerList));
      })
      .catch(() => {
        if (!cancelled) {
          setMineralTypeOptions([...DEFAULT_MINERAL_TYPE_OPTIONS]);
          setBuyerCategoryOptions([...DEFAULT_BUYER_CATEGORY_OPTIONS]);
        }
      });
    return () => { cancelled = true; };
  }, []);

  const handleAddCustomMineralType = async (newType: string) => {
    if (mineralTypeOptions.includes(newType)) return;
    const next = orderMineralTypes([...mineralTypeOptions, newType]);
    await updateBuyContent({ quantityStep: { mineralTypeOptions: next } });
    setMineralTypeOptions(next);
  };

  const handleAddCustomBuyerCategory = async (newCategory: string) => {
    if (buyerCategoryOptions.includes(newCategory)) return;
    const next = orderBuyerCategories([...buyerCategoryOptions, newCategory]);
    await updateBuyContent({ quantityStep: { buyerCategoryOptions: next } });
    setBuyerCategoryOptions(next);
  };

  const handleRemoveCustomMineralType = async (type: string) => {
    const next = orderMineralTypes(mineralTypeOptions.filter((x) => x !== type));
    await updateBuyContent({ quantityStep: { mineralTypeOptions: next } });
    setMineralTypeOptions(next);
  };

  const handleRemoveCustomBuyerCategory = async (category: string) => {
    const next = orderBuyerCategories(buyerCategoryOptions.filter((x) => x !== category));
    await updateBuyContent({ quantityStep: { buyerCategoryOptions: next } });
    setBuyerCategoryOptions(next);
  };

  const existingCategories = Array.from(
    new Set(
      state.minerals
        .map((m) => (m.category || "").trim())
        .filter((cat) => cat.length > 0)
    )
  );
  const customFiltered = (state.customCategories ?? []).filter(
    (c) => !EXCLUDED_CATEGORIES.includes(c.toLowerCase())
  );
  const baseCategoryOrder = [...PRODUCT_CATEGORY_ORDER, ...customFiltered];
  const categoryOptions = [
    ...baseCategoryOrder,
    ...existingCategories.filter(
      (cat) => !baseCategoryOrder.includes(cat) && !EXCLUDED_CATEGORIES.includes(cat.toLowerCase())
    ),
  ];
  const handleSubmit = async (data: Omit<Mineral, "id" | "createdAt">) => {
    const sanitized = { ...data } as Omit<Mineral, "id" | "createdAt">;
    if (typeof sanitized.platformFeePercent !== "number" || Number.isNaN(sanitized.platformFeePercent)) {
      sanitized.platformFeePercent = 1;
    }
    if (typeof sanitized.defaultTransportAmount !== "number" || Number.isNaN(sanitized.defaultTransportAmount)) {
      sanitized.defaultTransportAmount = 0;
    }
    /** Coerce number inputs (form may submit strings); backend only persists when typeof === 'number'. */
    const availQty = typeof sanitized.availableQuantity === "number" && !Number.isNaN(sanitized.availableQuantity)
      ? sanitized.availableQuantity
      : (parseFloat(String(sanitized.availableQuantity)) || 0);
    const minAlloc = typeof sanitized.minAllocation === "number" && !Number.isNaN(sanitized.minAllocation)
      ? sanitized.minAllocation
      : (parseFloat(String(sanitized.minAllocation)) || 10);
    sanitized.availableQuantity = availQty;
    sanitized.minAllocation = minAlloc;
    /** Always send Raw, Semi Finished, Finished plus any custom types added by user. */
    const mineralTypes = Array.from(
      new Set([...DEFAULT_MINERAL_TYPES, ...(sanitized.mineralTypes || [])])
    );
    /** When limited availability is ON but limited qty is still 0, mirror Available Quantity for app display. */
    let availabilityForApi = sanitized.availability;
    if (
      availabilityForApi &&
      typeof availabilityForApi === "object" &&
      "enabled" in availabilityForApi &&
      (availabilityForApi as { enabled?: boolean }).enabled
    ) {
      const limRaw = (availabilityForApi as { quantity?: unknown }).quantity;
      const limQ =
        typeof limRaw === "number" && !Number.isNaN(limRaw)
          ? limRaw
          : parseFloat(String(limRaw ?? ""));
      if (availQty > 0 && (!Number.isFinite(limQ) || limQ <= 0)) {
        availabilityForApi = {
          ...availabilityForApi,
          quantity: availQty,
          unit:
            (availabilityForApi as { unit?: string }).unit ||
            sanitized.availableQuantityUnit ||
            "MT",
        };
      }
    }
    sanitized.availability = availabilityForApi as typeof sanitized.availability;
    try {
      if (isEdit && mineral) {
        const res = await updateMineral(mineral.id, {
          id: sanitized.id?.trim() || undefined,
          name: sanitized.name,
          category: sanitized.category ?? "",
          subCategory: sanitized.subCategory ?? "",
          imageUrl: sanitized.heroImage ?? "",
          priceDisplay: sanitized.basePrice ? `$${sanitized.basePrice}` : "",
          description: sanitized.description ?? "",
          subProductDescription: sanitized.subProductDescription ?? "",
          origin: sanitized.country ?? "",
          purity: sanitized.purity ? `${sanitized.purity}%` : "",
          mineralTypes,
          institutionalBuyerCategories: sanitized.institutionalBuyerCategories,
          verificationStatus: sanitized.verificationStatus,
          availability: sanitized.availability,
          unit: sanitized.unit || undefined,
          availableQuantity: availQty,
          availableQuantityUnit: sanitized.availableQuantityUnit || undefined,
          minAllocation: minAlloc,
          minAllocationUnit: sanitized.minAllocationUnit || undefined,
          allowedUnits: sanitized.allowedUnits?.length ? sanitized.allowedUnits : undefined,
          availableForSell: true,
        });
        const updatedId = (res as { id?: string }).id ?? mineral.id;
        dispatch({
          type: "UPDATE_MINERAL",
          payload: { ...mineral, ...sanitized, mineralTypes, id: updatedId },
          previousCatalogId: mineral.id,
        });
        await refresh();
      } else {
        const res = await createMineral({
          name: sanitized.name,
          id: sanitized.id?.trim() || undefined,
          category: sanitized.category,
          subCategory: sanitized.subCategory || undefined,
          imageUrl: sanitized.heroImage ?? undefined,
          priceDisplay: sanitized.basePrice ? `$${sanitized.basePrice}` : undefined,
          description: sanitized.description,
          subProductDescription: sanitized.subProductDescription ?? "",
          origin: sanitized.country,
          purity: sanitized.purity ? `${sanitized.purity}%` : undefined,
          mineralTypes,
          institutionalBuyerCategories: sanitized.institutionalBuyerCategories,
          verificationStatus: sanitized.verificationStatus,
          availability: sanitized.availability,
          unit: sanitized.unit || undefined,
          availableQuantity: availQty,
          availableQuantityUnit: sanitized.availableQuantityUnit || undefined,
          minAllocation: minAlloc,
          minAllocationUnit: sanitized.minAllocationUnit || undefined,
          allowedUnits: sanitized.allowedUnits?.length ? sanitized.allowedUnits : undefined,
          availableForSell: true,
          availableForBuy: false,
        });
        const imageFromApi = (res as { image?: string; imageUrl?: string }).image ?? (res as { imageUrl?: string }).imageUrl;
        const createdId = (res as { id?: string }).id ?? '';
        const newMineral: Mineral = {
          ...sanitized,
          mineralTypes,
          id: createdId,
          heroImage: sanitized.heroImage ?? imageFromApi ?? null,
          availableForSell: true,
          availableForBuy: false,
          createdAt: new Date(),
        };
        dispatch({ type: "ADD_MINERAL", payload: newMineral });
        await refresh();
      }
      onSuccess();
    } catch (err) {
      toast.error("Failed to save mineral", { description: (err as Error).message });
    }
  };

  return (
    <div style={{ maxWidth: "912px", margin: "0 auto", padding: "24px" }} className="space-y-6">
      <Breadcrumb className="mb-2">
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <button
                type="button"
                onClick={onBack}
                className="text-xs font-medium text-muted-foreground hover:text-emerald-600 transition-colors"
              >
                Sell Management
              </button>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage className="text-xs font-medium text-slate-900 dark:text-white">
              {isEdit ? `Edit: ${mineral?.name ?? mineralId}` : "Add New Sell Mineral"}
            </BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-6 py-6">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">
          {isEdit ? "Edit Sell Mineral" : "Add New Sell Mineral"}
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          {isEdit && mineral
            ? `${mineral.id} · Update listing details below`
            : "Complete the details below to list a new mineral in the sell catalog."}
        </p>
      </div>

      <Card className="border-none shadow-sm overflow-hidden min-h-0">
        <CardContent className="p-0 min-h-[70vh] flex flex-col">
          <MineralForm
            initialData={mineral}
            onSubmit={handleSubmit}
            onCancel={onBack}
            categoryOptions={categoryOptions}
            formContext="sell"
            mineralTypeOptions={mineralTypeOptions.length > 0 ? mineralTypeOptions : undefined}
            onAddCustomMineralType={handleAddCustomMineralType}
            onRemoveCustomMineralType={handleRemoveCustomMineralType}
            buyerCategoryOptions={buyerCategoryOptions.length > 0 ? buyerCategoryOptions : undefined}
            onAddCustomBuyerCategory={handleAddCustomBuyerCategory}
            onRemoveCustomBuyerCategory={handleRemoveCustomBuyerCategory}
          />
        </CardContent>
      </Card>
    </div>
  );
}
