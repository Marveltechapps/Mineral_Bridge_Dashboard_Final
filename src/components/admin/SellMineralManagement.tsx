import { useState, useMemo, Fragment, useEffect } from "react";
import {
  Search,
  Filter,
  MoreVertical,
  Plus,
  Eye,
  Pencil,
  Trash2,
  CheckCircle2,
  Gem,
  Tag,
  X,
} from "lucide-react";
import { GreenButton as Button } from "../ui/GreenButton";
import { Input } from "../ui/input";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "../ui/table";
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuItem, 
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuLabel
} from "../ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../ui/alert-dialog";
import { Checkbox } from "../ui/checkbox";
import { Label } from "../ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { Badge } from "../ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "../ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { Switch } from "../ui/switch";
import { format } from "date-fns";
import { useDashboardStore, getRegistryUserName, getOrderIsInternational } from "../../store/dashboardStore";
import { deleteListing, updateMineral, deleteMineral, deleteOrder } from "../../lib/dashboardApi";
import type { Order } from "../../store/dashboardStore";
import type { MineralSubmission } from "../../types/sellSubmissions";
import type { Mineral } from "./minerals/types";
import { toast } from "sonner";
import { hidePriceAmounts } from "../../lib/pricingFlags";
import { orderDetailRouteId } from "../../lib/resolveOrder";
import {
  mineralMatchesCatalogSearch,
  orderMatchesManagementSearch,
  sellSubmissionMatchesSearch,
} from "../../lib/textSearch";

/** Tab 1 (Mineral Catalog) category filter — matches `Mineral.category` case-insensitively. */
const MINERAL_CATALOG_TAB1_CATEGORY_OPTIONS: { label: string; variants: string[] }[] = [
  { label: "Precious Metal", variants: ["Precious metals", "Precious metal"] },
  { label: "Gemstone", variants: ["Gemstone", "Gemstones"] },
  { label: "Industrial Mineral", variants: ["Industrial mineral", "Industrial Mineral", "Industrial minerals"] },
  { label: "Critical Mineral", variants: ["Critical mineral", "Critical Mineral", "Critical minerals"] },
  { label: "Energy Mineral", variants: ["Energy mineral", "Energy Mineral", "Energy minerals"] },
];

function mineralMatchesTab1CategoryFilters(m: Mineral, selectedLabels: string[]): boolean {
  if (selectedLabels.length === 0) return true;
  const catNorm = ((m.category && m.category.trim()) || "").toLowerCase();
  return selectedLabels.some((label) => {
    const opt = MINERAL_CATALOG_TAB1_CATEGORY_OPTIONS.find((o) => o.label === label);
    if (!opt) return false;
    return opt.variants.some((v) => v.toLowerCase() === catNorm);
  });
}

export interface SellMineralManagementProps {
  onOpenOrderDetail?: (orderId: string) => void;
  /** Open submission detail on a full screen (add or view). */
  onOpenSubmissionDetail?: (submissionId: string) => void;
  /** Open the Add/Edit Sell Mineral form (dashboard → app sell catalog). */
  onOpenSellMineralForm?: (mineralId?: string) => void;
  /** Open full mineral detail page (read-only), same as Buy Management. */
  onOpenMineralDetail?: (mineralId: string) => void;
}

export function SellMineralManagement({ onOpenOrderDetail, onOpenSubmissionDetail, onOpenSellMineralForm, onOpenMineralDetail }: SellMineralManagementProps) {
  const { state, dispatch, refresh } = useDashboardStore();

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const submissions = state.mineralSubmissions;
  const sellOrders = state.sellOrders;
  const [activeTab, setActiveTab] = useState<"mineral-catalog" | "sell-workspace">("sell-workspace");
  const [sellWorkspaceTab, setSellWorkspaceTab] = useState<"submissions" | "orders">("orders");
  const [sellCatalogTogglingId, setSellCatalogTogglingId] = useState<string | null>(null);
  const [sellTab1SearchTerm, setSellTab1SearchTerm] = useState("");
  const [sellTab1CategoryFilter, setSellTab1CategoryFilter] = useState<string[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [orderSearchTerm, setOrderSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string[]>([]);
  const [submissionToDelete, setSubmissionToDelete] = useState<MineralSubmission | null>(null);
  const [orderToDelete, setOrderToDelete] = useState<Order | null>(null);
  const [orderScopeFilter, setOrderScopeFilter] = useState<"all" | "domestic" | "international">("all");
  const customSellCategories = state.customSellCategories ?? [];
  const [newSellCategoryInput, setNewSellCategoryInput] = useState("");

  // Sell catalog tab (minerals list) - state and filters
  const [catalogSearchTerm, setCatalogSearchTerm] = useState("");
  const [catalogStatusFilter, setCatalogStatusFilter] = useState<string[]>([]);
  const [catalogOriginFilter, setCatalogOriginFilter] = useState<string[]>([]);
  const [catalogPriceRange, setCatalogPriceRange] = useState<{ min: string; max: string }>({ min: "", max: "" });
  const customCategories = state.customCategories ?? [];
  const hiddenMineralCategories = state.hiddenMineralCategories ?? [];
  const [newCatalogCategoryInput, setNewCatalogCategoryInput] = useState("");
  const [catalogMineralToDelete, setCatalogMineralToDelete] = useState<Mineral | null>(null);

  const filteredSellOrders = useMemo(() => {
    let list = sellOrders.filter((o) =>
      orderMatchesManagementSearch(o, orderSearchTerm, getRegistryUserName(state.registryUsers, o.userId)),
    );
    if (orderScopeFilter === "domestic") return list.filter((o) => !getOrderIsInternational(o, state.registryUsers));
    if (orderScopeFilter === "international") return list.filter((o) => getOrderIsInternational(o, state.registryUsers));
    return list;
  }, [sellOrders, orderSearchTerm, orderScopeFilter, state.registryUsers]);

  const openSellOrderDetail = (order: (typeof sellOrders)[number]) => {
    const routeId = orderDetailRouteId(order);
    if (!routeId) return;
    onOpenOrderDetail?.(routeId);
  };

  // Filtering
  const filteredSubmissions = submissions.filter((item) => {
    const matchesSearch = sellSubmissionMatchesSearch(item, searchTerm);
    const matchesStatus = statusFilter.length === 0 || statusFilter.includes(item.status);
    return matchesSearch && matchesStatus;
  });

  const clearFilters = () => setStatusFilter([]);
  const activeFiltersCount = statusFilter.length;

  // Group by category for sell list (from app). Order: Raw, Semi-Processed, Processed, custom; hide Other.
  const SELL_CATEGORY_ORDER = ["Raw", "Semi-Processed", "Processed", "Other"] as const;
  const sellCategoryOrderWithCustom = useMemo(
    () => [...SELL_CATEGORY_ORDER, ...customSellCategories],
    [customSellCategories]
  );
  const submissionsByCategory = useMemo(() => {
    const map = new Map<string, MineralSubmission[]>();
    filteredSubmissions.forEach((s) => {
      const cat = (s.mineralCategory && s.mineralCategory.trim()) ? s.mineralCategory : "Other";
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat)!.push(s);
    });
    const ordered: { category: string; submissions: MineralSubmission[] }[] = [];
    sellCategoryOrderWithCustom.forEach((cat) => {
      const list = map.get(cat) ?? [];
      ordered.push({ category: cat, submissions: list });
    });
    map.forEach((list, cat) => {
      if (!sellCategoryOrderWithCustom.includes(cat)) ordered.push({ category: cat, submissions: list });
    });
    return ordered;
  }, [filteredSubmissions, sellCategoryOrderWithCustom]);

  const handleAddSellCategory = () => {
    const name = newSellCategoryInput.trim();
    if (!name) {
      toast.error("Enter a category name");
      return;
    }
    const lower = name.toLowerCase();
    const exists = [...SELL_CATEGORY_ORDER, ...customSellCategories].some((c) => c.toLowerCase() === lower);
    if (exists) {
      toast.error("Category already exists");
      return;
    }
    dispatch({ type: "ADD_CUSTOM_SELL_CATEGORY", payload: name });
    setNewSellCategoryInput("");
    toast.success(`Category "${name}" added`);
  };

  // Catalog tab: filter minerals (same as Buy Management)
  const uniqueCatalogOrigins = useMemo(() => Array.from(new Set(state.minerals.map((m) => m.country).filter(Boolean))), [state.minerals]);
  const EXCLUDED_MINERAL_CATEGORIES = ["priya", "other"];
  const customCategoriesFiltered = useMemo(
    () => (customCategories ?? []).filter((c) => !EXCLUDED_MINERAL_CATEGORIES.includes(c.toLowerCase())),
    [customCategories]
  );
  const EXCLUDED_MINERAL_NAMES = ['priya', 'sangeeth', 'wrrer'];
  const filteredCatalogMinerals = useMemo(() => {
    return state.minerals.filter((m) => {
      const nameLower = (m.name || '').trim().toLowerCase();
      if (EXCLUDED_MINERAL_NAMES.includes(nameLower)) return false;
      const matchesSearch = mineralMatchesCatalogSearch(m, catalogSearchTerm);
      const matchesStatus = catalogStatusFilter.length === 0 || catalogStatusFilter.includes(m.verificationStatus ?? "Pending");
      const matchesOrigin = catalogOriginFilter.length === 0 || (m.country && catalogOriginFilter.includes(m.country));
      const minPrice = catalogPriceRange.min ? parseFloat(catalogPriceRange.min) : 0;
      const maxPrice = catalogPriceRange.max ? parseFloat(catalogPriceRange.max) : Infinity;
      const basePrice = typeof m.basePrice === "number" ? m.basePrice : 0;
      const matchesPrice = basePrice >= minPrice && basePrice <= maxPrice;
      return matchesSearch && matchesStatus && matchesOrigin && matchesPrice;
    });
  }, [state.minerals, catalogSearchTerm, catalogStatusFilter, catalogOriginFilter, catalogPriceRange]);
  const mineralsWithoutExcluded = useMemo(
    () => state.minerals.filter((m) => !EXCLUDED_MINERAL_NAMES.includes((m.name || '').trim().toLowerCase())),
    [state.minerals]
  );
  // Same category order as Buy Management: Precious metals, Gemstone, Industrial mineral, Critical mineral, Energy mineral, then others.
  const CATEGORY_ORDER_FIXED = ["Precious metals", "Gemstone", "Industrial mineral", "Critical mineral", "Energy mineral"] as const;
  const CATEGORY_ORDER_VARIANTS: readonly string[][] = [
    ["Precious metals", "Precious metal"],
    ["Gemstone", "Gemstones"],
    ["Industrial mineral", "Industrial Mineral", "Industrial minerals"],
    ["Critical mineral", "Critical Mineral", "Critical minerals"],
    ["Energy mineral", "Energy Mineral", "Energy minerals"],
  ];
  const catalogCategoryOrderWithCustom = useMemo(() => {
    const fromData = new Set<string>();
    filteredCatalogMinerals.forEach((m) => {
      const cat = m.category && m.category.trim() ? m.category : "Other";
      fromData.add(cat);
    });
    const ordered: string[] = [];
    const fromDataArr = Array.from(fromData);
    CATEGORY_ORDER_VARIANTS.forEach((variants) => {
      const found = fromDataArr.find((c) => variants.some((v) => v.toLowerCase() === c.toLowerCase()) && !ordered.includes(c));
      if (found) ordered.push(found);
    });
    CATEGORY_ORDER_FIXED.forEach((fixed) => {
      const actual = fromDataArr.find((c) => c.toLowerCase() === fixed.toLowerCase() && !ordered.includes(c));
      if (actual) ordered.push(actual);
    });
    const rest = fromDataArr
      .filter((c) => !ordered.includes(c))
      .sort((a, b) => (a === "Other" ? 1 : b === "Other" ? -1 : a.localeCompare(b)));
    ordered.push(...rest);
    customCategoriesFiltered.forEach((c) => {
      if (!fromData.has(c)) ordered.push(c);
    });
    return ordered;
  }, [filteredCatalogMinerals, customCategoriesFiltered]);
  /** Category → sub-category → minerals (same structure as Buy Management). */
  const mineralsByCategoryThenSubCategory = useMemo(() => {
    const categoryToSub = new Map<string, Map<string, Mineral[]>>();
    filteredCatalogMinerals.forEach((m) => {
      const cat = m.category && m.category.trim() ? m.category : "Other";
      const sub = (m.subCategory && String(m.subCategory).trim()) ? String(m.subCategory).trim() : "General";
      if (!categoryToSub.has(cat)) categoryToSub.set(cat, new Map());
      const subMap = categoryToSub.get(cat)!;
      if (!subMap.has(sub)) subMap.set(sub, []);
      subMap.get(sub)!.push(m);
    });
    const ordered: { category: string; subCategories: { subCategory: string; minerals: Mineral[] }[] }[] = [];
    catalogCategoryOrderWithCustom.forEach((cat) => {
      const subMap = categoryToSub.get(cat);
      if (!subMap) return;
      const subNames = Array.from(subMap.keys()).sort((a, b) => {
        if (a === "General") return 1;
        if (b === "General") return -1;
        return a.localeCompare(b);
      });
      ordered.push({
        category: cat,
        subCategories: subNames.map((sub) => ({ subCategory: sub, minerals: subMap.get(sub) ?? [] })),
      });
    });
    categoryToSub.forEach((subMap, cat) => {
      if (ordered.some((o) => o.category === cat)) return;
      const subNames = Array.from(subMap.keys()).sort((a, b) => {
        if (a === "General") return 1;
        if (b === "General") return -1;
        return a.localeCompare(b);
      });
      ordered.push({
        category: cat,
        subCategories: subNames.map((sub) => ({ subCategory: sub, minerals: subMap.get(sub) ?? [] })),
      });
    });
    return ordered;
  }, [filteredCatalogMinerals, catalogCategoryOrderWithCustom]);

  const sellTab1FilteredMinerals = useMemo(() => {
    return state.minerals.filter((m) => {
      const nameLower = (m.name || "").trim().toLowerCase();
      if (EXCLUDED_MINERAL_NAMES.includes(nameLower)) return false;
      if (!mineralMatchesCatalogSearch(m, sellTab1SearchTerm)) {
        return false;
      }
      if (!mineralMatchesTab1CategoryFilters(m, sellTab1CategoryFilter)) return false;
      return true;
    });
  }, [state.minerals, sellTab1SearchTerm, sellTab1CategoryFilter]);

  const tab1CatalogCategoryOrderWithCustom = useMemo(() => {
    const fromData = new Set<string>();
    sellTab1FilteredMinerals.forEach((m) => {
      const cat = m.category && m.category.trim() ? m.category : "Other";
      fromData.add(cat);
    });
    const ordered: string[] = [];
    const fromDataArr = Array.from(fromData);
    CATEGORY_ORDER_VARIANTS.forEach((variants) => {
      const found = fromDataArr.find((c) => variants.some((v) => v.toLowerCase() === c.toLowerCase()) && !ordered.includes(c));
      if (found) ordered.push(found);
    });
    CATEGORY_ORDER_FIXED.forEach((fixed) => {
      const actual = fromDataArr.find((c) => c.toLowerCase() === fixed.toLowerCase() && !ordered.includes(c));
      if (actual) ordered.push(actual);
    });
    const rest = fromDataArr
      .filter((c) => !ordered.includes(c))
      .sort((a, b) => (a === "Other" ? 1 : b === "Other" ? -1 : a.localeCompare(b)));
    ordered.push(...rest);
    customCategoriesFiltered.forEach((c) => {
      if (!fromData.has(c)) ordered.push(c);
    });
    return ordered;
  }, [sellTab1FilteredMinerals, customCategoriesFiltered]);

  const tab1MineralsByCategoryThenSubCategory = useMemo(() => {
    const categoryToSub = new Map<string, Map<string, Mineral[]>>();
    sellTab1FilteredMinerals.forEach((m) => {
      const cat = m.category && m.category.trim() ? m.category : "Other";
      const sub = (m.subCategory && String(m.subCategory).trim()) ? String(m.subCategory).trim() : "General";
      if (!categoryToSub.has(cat)) categoryToSub.set(cat, new Map());
      const subMap = categoryToSub.get(cat)!;
      if (!subMap.has(sub)) subMap.set(sub, []);
      subMap.get(sub)!.push(m);
    });
    const ordered: { category: string; subCategories: { subCategory: string; minerals: Mineral[] }[] }[] = [];
    tab1CatalogCategoryOrderWithCustom.forEach((cat) => {
      const subMap = categoryToSub.get(cat);
      if (!subMap) return;
      const subNames = Array.from(subMap.keys()).sort((a, b) => {
        if (a === "General") return 1;
        if (b === "General") return -1;
        return a.localeCompare(b);
      });
      ordered.push({
        category: cat,
        subCategories: subNames.map((sub) => ({ subCategory: sub, minerals: subMap.get(sub) ?? [] })),
      });
    });
    categoryToSub.forEach((subMap, cat) => {
      if (ordered.some((o) => o.category === cat)) return;
      const subNames = Array.from(subMap.keys()).sort((a, b) => {
        if (a === "General") return 1;
        if (b === "General") return -1;
        return a.localeCompare(b);
      });
      ordered.push({
        category: cat,
        subCategories: subNames.map((sub) => ({ subCategory: sub, minerals: subMap.get(sub) ?? [] })),
      });
    });
    return ordered;
  }, [sellTab1FilteredMinerals, tab1CatalogCategoryOrderWithCustom]);

  const sellTab1AvailableCount = useMemo(
    () => mineralsWithoutExcluded.filter((m) => m.availableForSell !== false).length,
    [mineralsWithoutExcluded],
  );
  const sellTab1NotAvailableCount = useMemo(
    () => mineralsWithoutExcluded.filter((m) => m.availableForSell === false).length,
    [mineralsWithoutExcluded],
  );
  const clearSellTab1Filters = () => setSellTab1CategoryFilter([]);
  const sellTab1ActiveFiltersCount = sellTab1CategoryFilter.length;

  const clearCatalogFilters = () => {
    setCatalogStatusFilter([]);
    setCatalogOriginFilter([]);
    setCatalogPriceRange({ min: "", max: "" });
  };
  const catalogActiveFiltersCount =
    catalogStatusFilter.length + catalogOriginFilter.length + (catalogPriceRange.min || catalogPriceRange.max ? 1 : 0);
  const handleAddCatalogCategory = () => {
    const name = newCatalogCategoryInput.trim();
    if (!name) return;
    if (EXCLUDED_MINERAL_CATEGORIES.includes(name.toLowerCase())) return;
    if (catalogCategoryOrderWithCustom.includes(name)) return;
    dispatch({ type: "ADD_CUSTOM_CATEGORY", payload: name });
    setNewCatalogCategoryInput("");
  };
  const handleDeleteCatalogMineral = async () => {
    if (catalogMineralToDelete) {
      try {
        await deleteMineral(catalogMineralToDelete.id);
        dispatch({ type: "REMOVE_MINERAL", payload: catalogMineralToDelete.id });
        setCatalogMineralToDelete(null);
        toast.success("Mineral removed from catalog");
      } catch (err) {
        toast.error("Failed to delete mineral", { description: (err as Error).message });
      }
    }
  };

  const handleViewDetails = (id: string) => {
    onOpenSubmissionDetail?.(id);
  };

  const handleDeleteSubmission = async () => {
    if (submissionToDelete) {
      try {
        await deleteListing(submissionToDelete.id);
        dispatch({ type: "REMOVE_MINERAL_SUBMISSION", payload: submissionToDelete.id });
        setSubmissionToDelete(null);
        toast.success("Submission deleted from the sell list.");
      } catch (err) {
        toast.error("Failed to delete submission", { description: (err as Error).message });
      }
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "Approved":
      case "Sold":
      case "Settled":
        return "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400";
      case "In Review":
        return "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400";
      case "Submitted":
        return "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400";
      case "Rejected":
        return "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400";
      default:
        return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-400";
    }
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Sell Management</h1>
          <p className="text-muted-foreground">Sell list from the app and users&apos; sell list. Manage submissions, verification, and sell orders.</p>
          <p className="text-xs text-muted-foreground mt-1">
            <span className="font-medium text-emerald-600">{submissions.length}</span> submission(s) from app · <span className="font-medium text-emerald-600">{sellOrders.length}</span> sell order(s) from <span className="font-medium text-emerald-600">{new Set(sellOrders.map((o) => o.userId).filter(Boolean)).size}</span> user(s)
          </p>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as "mineral-catalog" | "sell-workspace")} className="w-full">
        <TabsList className="h-10 bg-slate-100 dark:bg-slate-800 p-1 gap-1 rounded-lg">
          <TabsTrigger value="mineral-catalog" className="rounded-md text-sm font-medium data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-emerald-600 dark:data-[state=active]:bg-slate-700 dark:data-[state=active]:text-emerald-400 gap-2">
            <Gem className="h-4 w-4" />
            Mineral Catalog
            <Badge variant="secondary" className="h-5 px-1.5">{mineralsWithoutExcluded.length}</Badge>
          </TabsTrigger>
          <TabsTrigger value="sell-workspace" className="rounded-md text-sm font-medium data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-emerald-600 dark:data-[state=active]:bg-slate-700 dark:data-[state=active]:text-emerald-400 gap-2">
            Sell list &amp; orders
            <Badge variant="secondary" className="h-5 px-1.5">{submissions.length + sellOrders.length}</Badge>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="mineral-catalog" className="mt-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 flex-1">
              <Card className="border-none shadow-sm bg-blue-50 dark:bg-blue-900/10">
                <CardContent className="p-4 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-blue-600 dark:text-blue-400">Total Minerals</p>
                    <h3 className="text-2xl font-bold text-blue-700 dark:text-blue-300">{mineralsWithoutExcluded.length}</h3>
                  </div>
                  <Gem className="w-8 h-8 text-blue-500/50" />
                </CardContent>
              </Card>
              <Card className="border-none shadow-sm bg-emerald-50 dark:bg-emerald-900/10">
                <CardContent className="p-4 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">Available for Sell</p>
                    <h3 className="text-2xl font-bold text-emerald-700 dark:text-emerald-300">{sellTab1AvailableCount}</h3>
                  </div>
                  <CheckCircle2 className="w-8 h-8 text-emerald-500/50" />
                </CardContent>
              </Card>
              <Card className="border-none shadow-sm bg-amber-50 dark:bg-amber-900/10">
                <CardContent className="p-4 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-amber-600 dark:text-amber-400">Not Available</p>
                    <h3 className="text-2xl font-bold text-amber-700 dark:text-amber-300">{sellTab1NotAvailableCount}</h3>
                  </div>
                  <Tag className="w-8 h-8 text-amber-500/50" />
                </CardContent>
              </Card>
            </div>
          </div>

          <div className="pb-6 border-b border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div className="max-w-xl">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white mb-2">Add New Sell Mineral</h3>
              <p className="text-sm text-muted-foreground">
                Add a new mineral to the sell list from the app. It will appear under the appropriate category once saved. Toggle &quot;Available for sell&quot; per row so the mineral shows in the app Sell flow.
              </p>
            </div>
            {onOpenSellMineralForm && (
              <Button
                type="button"
                className="bg-emerald-600 hover:bg-emerald-700 text-white gap-2 shrink-0 self-start sm:self-center"
                onClick={() => onOpenSellMineralForm()}
              >
                <Plus className="w-4 h-4" />
                Add New Sell Mineral
              </Button>
            )}
          </div>

          <div className="mt-4 space-y-8">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-2">List of minerals</h2>
              <p className="text-sm text-muted-foreground mb-4">Minerals grouped by category → sub-category (same layout as Buy Management). Search by name, category, or sub-category.</p>
              <div className="flex flex-col sm:flex-row justify-between gap-4 mb-4">
                <div className="relative w-full sm:w-96">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search minerals..."
                    className="pl-9"
                    value={sellTab1SearchTerm}
                    onChange={(e) => setSellTab1SearchTerm(e.target.value)}
                  />
                </div>
                <div className="flex gap-2">
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="outline" className={`gap-2 ${sellTab1ActiveFiltersCount > 0 ? "bg-slate-100 dark:bg-slate-800" : ""}`}>
                        <Filter className="w-4 h-4" />
                        Filter
                        {sellTab1ActiveFiltersCount > 0 && (
                          <Badge variant="secondary" className="h-5 px-1.5 ml-1 bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
                            {sellTab1ActiveFiltersCount}
                          </Badge>
                        )}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-80 p-4" align="end">
                      <div className="space-y-4">
                        <div className="flex items-center justify-between">
                          <h4 className="font-medium leading-none">Filters</h4>
                          <Button variant="ghost" size="sm" className="h-auto p-0 text-xs text-muted-foreground" onClick={clearSellTab1Filters}>
                            Clear all
                          </Button>
                        </div>
                        <div className="space-y-2">
                          <h5 className="text-sm font-medium text-muted-foreground">Category</h5>
                          <div className="flex flex-wrap gap-2">
                            {MINERAL_CATALOG_TAB1_CATEGORY_OPTIONS.map(({ label }) => (
                              <Badge
                                key={label}
                                variant={sellTab1CategoryFilter.includes(label) ? "default" : "outline"}
                                className="cursor-pointer"
                                onClick={() =>
                                  setSellTab1CategoryFilter((prev) =>
                                    prev.includes(label) ? prev.filter((x) => x !== label) : [...prev, label],
                                  )
                                }
                              >
                                {label}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      </div>
                    </PopoverContent>
                  </Popover>
                </div>
              </div>
            </div>

            <Card className="mt-6 mb-4 border-none shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-base font-semibold text-slate-900 dark:text-white">Mineral categories</CardTitle>
                <CardDescription className="text-xs">
                  Categories from your minerals and any you add. Create a new category below to use when adding minerals.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {tab1MineralsByCategoryThenSubCategory.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {tab1MineralsByCategoryThenSubCategory
                      .filter(({ category }) => category !== "Other" && !hiddenMineralCategories.includes(category))
                      .map(({ category }) => (
                        <span
                          key={category}
                          className="inline-flex items-center rounded-md bg-slate-100 dark:bg-slate-800 px-3 py-1.5 text-sm font-semibold text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 gap-1"
                        >
                          {category}
                          <button
                            type="button"
                            className="ml-1 rounded p-0.5 text-slate-500 hover:text-red-600 hover:bg-red-50 dark:text-slate-400 dark:hover:text-red-400 dark:hover:bg-red-900/20 focus:outline-none focus:ring-2 focus:ring-red-500/50"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              dispatch({ type: "HIDE_MINERAL_CATEGORY", payload: category });
                            }}
                            aria-label={`Remove category ${category}`}
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </span>
                      ))}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                  <Input
                    placeholder="New category name"
                    className="max-w-[220px] h-9"
                    value={newCatalogCategoryInput}
                    onChange={(e) => setNewCatalogCategoryInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), handleAddCatalogCategory())}
                  />
                  <Button type="button" variant="secondary" size="sm" className="h-9 gap-1.5" onClick={handleAddCatalogCategory}>
                    <Plus className="w-4 h-4" />
                    Create category
                  </Button>
                </div>
              </CardContent>
            </Card>

            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200 mt-6 mb-3">By category → sub-category</h3>
            {mineralsWithoutExcluded.length === 0 ? (
              <Card className="border-none shadow-sm">
                <CardContent className="py-12 text-center">
                  <p className="text-sm text-muted-foreground">No minerals in catalog. Add minerals in Sell list &amp; orders → Sell list (from app) → Mineral Catalog; they will appear here.</p>
                </CardContent>
              </Card>
            ) : tab1MineralsByCategoryThenSubCategory.length === 0 ? (
              <Card className="border-none shadow-sm">
                <CardContent className="py-12 text-center">
                  <p className="text-sm text-muted-foreground">No minerals found matching your search or filters.</p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-6">
                {tab1MineralsByCategoryThenSubCategory
                  .filter(({ category }) => category !== "Other")
                  .map(({ category, subCategories }) => {
                    const totalCount = subCategories.reduce((n, s) => n + s.minerals.length, 0);
                    return (
                      <Card key={category} className="border-none shadow-sm">
                        <CardHeader className="pb-2">
                          <CardTitle className="text-base font-semibold text-slate-900 dark:text-white">{category}</CardTitle>
                          <CardDescription className="text-xs">
                            {subCategories.length} sub-category
                            {subCategories.length !== 1 ? "ies" : "y"} · {totalCount} mineral{totalCount !== 1 ? "s" : ""}
                          </CardDescription>
                        </CardHeader>
                        <CardContent>
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Name</TableHead>
                                <TableHead>Category</TableHead>
                                <TableHead>Sub-category</TableHead>
                                <TableHead className="text-center">Available for sell</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {subCategories.map(({ subCategory, minerals: categoryMinerals }) => (
                                <Fragment key={`${category}-${subCategory}`}>
                                  <TableRow className="bg-slate-50 dark:bg-slate-800/40">
                                    <TableCell colSpan={5} className="text-xs font-medium text-muted-foreground py-2">
                                      {subCategory}
                                    </TableCell>
                                  </TableRow>
                                  {categoryMinerals.map((mineral) => (
                                    <TableRow
                                      key={mineral.id}
                                      className={
                                        onOpenMineralDetail
                                          ? "cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50"
                                          : undefined
                                      }
                                      onClick={() => onOpenMineralDetail?.(mineral.id)}
                                    >
                                      <TableCell>
                                        <div className="flex flex-col">
                                          <span className="font-medium text-slate-900 dark:text-slate-100">{mineral.name}</span>
                                          <span className="text-xs text-muted-foreground truncate max-w-[220px]">{mineral.description || ""}</span>
                                        </div>
                                      </TableCell>
                                      <TableCell className="text-muted-foreground">{mineral.category || "—"}</TableCell>
                                      <TableCell className="text-muted-foreground">
                                        {(mineral.subCategory && mineral.subCategory.trim()) ? mineral.subCategory.trim() : "General"}
                                      </TableCell>
                                      <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                                        <Switch
                                          checked={mineral.availableForSell !== false}
                                          disabled={sellCatalogTogglingId === mineral.id}
                                          onCheckedChange={async (checked) => {
                                            setSellCatalogTogglingId(mineral.id);
                                            try {
                                              await updateMineral(mineral.id, { availableForSell: checked });
                                              dispatch({ type: "UPDATE_MINERAL", payload: { ...mineral, availableForSell: checked } });
                                              toast.success(checked ? "Mineral enabled for Sell flow" : "Mineral disabled for Sell flow");
                                            } catch (err) {
                                              toast.error((err as Error).message || "Failed to update");
                                            } finally {
                                              setSellCatalogTogglingId(null);
                                            }
                                          }}
                                        />
                                      </TableCell>
                                      <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                                        <DropdownMenu>
                                          <DropdownMenuTrigger asChild>
                                            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={(e) => e.stopPropagation()}>
                                              <MoreVertical className="h-4 w-4" />
                                            </Button>
                                          </DropdownMenuTrigger>
                                          <DropdownMenuContent align="end">
                                            <DropdownMenuItem
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                onOpenMineralDetail?.(mineral.id);
                                              }}
                                            >
                                              <Eye className="mr-2 h-4 w-4" />
                                              View Details
                                            </DropdownMenuItem>
                                            <DropdownMenuItem
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                onOpenSellMineralForm?.(mineral.id);
                                              }}
                                            >
                                              <Pencil className="mr-2 h-4 w-4" />
                                              Edit
                                            </DropdownMenuItem>
                                            <DropdownMenuItem
                                              className="text-red-600 focus:text-red-600 focus:bg-red-50 dark:focus:bg-red-900/20"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                setCatalogMineralToDelete(mineral);
                                              }}
                                            >
                                              <Trash2 className="mr-2 h-4 w-4" />
                                              Delete
                                            </DropdownMenuItem>
                                          </DropdownMenuContent>
                                        </DropdownMenu>
                                      </TableCell>
                                    </TableRow>
                                  ))}
                                </Fragment>
                              ))}
                            </TableBody>
                          </Table>
                        </CardContent>
                      </Card>
                    );
                  })}
              </div>
            )}
          </div>

          <AlertDialog open={!!catalogMineralToDelete} onOpenChange={(open) => !open && setCatalogMineralToDelete(null)}>
            <AlertDialogContent>
              <AlertDialogTitle>Delete mineral</AlertDialogTitle>
              <AlertDialogDescription>
                Remove this mineral from the sell catalog? This cannot be undone.
              </AlertDialogDescription>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction className="bg-red-600 hover:bg-red-700" onClick={handleDeleteCatalogMineral}>
                  Delete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </TabsContent>

        <TabsContent value="sell-workspace" className="mt-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="border-none shadow-sm bg-blue-50 dark:bg-blue-900/10">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-blue-600 dark:text-blue-400">Total Submissions</p>
                  <h3 className="text-2xl font-bold text-blue-700 dark:text-blue-300">{submissions.length}</h3>
                </div>
                <Gem className="w-8 h-8 text-blue-500/50" />
              </CardContent>
            </Card>
            <Card className="border-none shadow-sm bg-emerald-50 dark:bg-emerald-900/10">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">Sell Orders</p>
                  <h3 className="text-2xl font-bold text-emerald-700 dark:text-emerald-300">{sellOrders.length}</h3>
                </div>
                <CheckCircle2 className="w-8 h-8 text-emerald-500/50" />
              </CardContent>
            </Card>
            <Card className="border-none shadow-sm bg-amber-50 dark:bg-amber-900/10">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-amber-600 dark:text-amber-400">Pending Review</p>
                  <h3 className="text-2xl font-bold text-amber-700 dark:text-amber-300">
                    {submissions.filter((s) => String(s.status).toLowerCase() === "submitted").length}
                  </h3>
                </div>
                <Tag className="w-8 h-8 text-amber-500/50" />
              </CardContent>
            </Card>
          </div>

          <Tabs value={sellWorkspaceTab} onValueChange={(v) => setSellWorkspaceTab(v as "submissions" | "orders")} className="w-full">
            <TabsList className="h-10 bg-slate-100 dark:bg-slate-800 p-1 gap-1 rounded-lg mb-6">
              <TabsTrigger value="orders" className="rounded-md text-sm font-medium data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-emerald-600 dark:data-[state=active]:bg-slate-700 dark:data-[state=active]:text-emerald-400 gap-2">
                Sell Orders
                <Badge variant="secondary" className="h-5 px-1.5">{sellOrders.length}</Badge>
              </TabsTrigger>
              <TabsTrigger value="submissions" className="rounded-md text-sm font-medium data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-emerald-600 dark:data-[state=active]:bg-slate-700 dark:data-[state=active]:text-emerald-400 gap-2">
                Submissions
                <Badge variant="secondary" className="h-5 px-1.5" title="Number of seller submissions/listings created from the app">
                  {submissions.length}
                </Badge>
              </TabsTrigger>
            </TabsList>

            <TabsContent value="submissions" className="mt-0 space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-2">List of submissions</h2>
        <p className="text-sm text-muted-foreground mb-4">Sell submissions from the app.</p>
        <div className="flex flex-col sm:flex-row justify-between gap-4 mb-4">
          <div className="relative w-full sm:w-96">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search submission ID, seller..."
              className="pl-9"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <div className="flex gap-2">
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className={`gap-2 ${activeFiltersCount > 0 ? "bg-slate-100 dark:bg-slate-800" : ""}`}>
                  <Filter className="w-4 h-4" />
                  Filter
                  {activeFiltersCount > 0 && (
                    <Badge variant="secondary" className="h-5 px-1.5 ml-1 bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
                      {activeFiltersCount}
                    </Badge>
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-72 p-4" align="end">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="font-medium leading-none">Filters</h4>
                    <Button variant="ghost" size="sm" className="h-auto p-0 text-xs text-muted-foreground" onClick={clearFilters}>
                      Clear all
                    </Button>
                  </div>
                  <div className="space-y-2">
                    <h5 className="text-sm font-medium text-muted-foreground">Status</h5>
                    <div className="flex flex-wrap gap-2">
                      {["Submitted", "In Review", "Approved", "Rejected", "Sold", "Settled"].map((status) => (
                        <Badge
                          key={status}
                          variant={statusFilter.includes(status) ? "default" : "outline"}
                          className="cursor-pointer"
                          onClick={() =>
                            setStatusFilter((prev) =>
                              prev.includes(status) ? prev.filter((s) => s !== status) : [...prev, status]
                            )
                          }
                        >
                          {status}
                        </Badge>
                      ))}
                    </div>
                  </div>
                </div>
              </PopoverContent>
            </Popover>
            <Button
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
              onClick={() => {
                const newSub: MineralSubmission = {
                  id: `MIN-SUB-${new Date().getFullYear()}-${String(submissions.length + 1).padStart(3, "0")}`,
                  sellerId: "NEW",
                  sellerName: "New Seller",
                  sellerCompany: "New Company",
                  mineralName: "",
                  mineralCategory: "Raw",
                  mineralDescription: "",
                  mineralType: "Gold",
                  form: "Bar",
                  quantity: 0,
                  unit: "g",
                  extractionYear: new Date().getFullYear(),
                  location: { city: "", region: "", country: "" },
                  photos: [],
                  status: "Submitted",
                  aiConfidenceScore: 0,
                  reviewerNotes: "",
                  blockchainProofEnabled: false,
                  sgsStatus: "Not Sent",
                  grossOfferValue: 0,
                  platformFeePercent: 2.5,
                  logisticsCost: 0,
                  currency: "USD",
                  settlementType: "Standard",
                  escrowStatus: "Pending",
                  paymentMode: "Bank Settlement",
                  auditLog: [],
                  createdAt: new Date(),
                };
                dispatch({ type: "ADD_MINERAL_SUBMISSION", payload: newSub });
                onOpenSubmissionDetail?.(newSub.id);
              }}
            >
              <Plus className="h-4 w-4 mr-2" />
              Add submission
            </Button>
          </div>
        </div>

        {filteredSubmissions.length === 0 ? (
          <Card className="border-none shadow-sm">
            <CardContent className="py-12 text-center">
              <p className="text-sm text-muted-foreground">No submissions found matching your filters.</p>
            </CardContent>
          </Card>
        ) : (
          <Card className="border-none shadow-sm">
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Submission ID</TableHead>
                    <TableHead>Submitted Date</TableHead>
                    <TableHead>Seller Details</TableHead>
                    <TableHead>Mineral</TableHead>
                    <TableHead>Location</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>AI Confidence</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredSubmissions.map((item) => (
                    <TableRow
                      key={item.id}
                      className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50"
                      onClick={() => handleViewDetails(item.id)}
                    >
                      <TableCell className="font-mono text-xs font-medium">{item.id}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{format(item.createdAt, "MMM dd, yyyy")}</TableCell>
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="font-medium text-sm">{item.sellerName}</span>
                          <span className="text-xs text-muted-foreground">{item.sellerCompany}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className="font-medium">{item.mineralName || item.mineralType}</span>
                        <span className="text-xs text-muted-foreground block">{item.mineralCategory ? `${item.mineralCategory} · ` : ""}{item.quantity} {item.unit} • {item.form}</span>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {item.location.city}, {item.location.country}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className={`font-normal ${getStatusColor(item.status)}`}>
                          {item.status}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <div className="w-16 h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                            <div
                              className={`h-full ${item.aiConfidenceScore > 80 ? "bg-emerald-500" : item.aiConfidenceScore > 50 ? "bg-amber-500" : "bg-red-500"}`}
                              style={{ width: `${item.aiConfidenceScore}%` }}
                            />
                          </div>
                          <span className="text-xs font-medium">{item.aiConfidenceScore}%</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => handleViewDetails(item.id)}
                          style={{ background: "transparent", border: "1px solid #d1d5db", color: "#374151", padding: "4px 10px", borderRadius: "6px", cursor: "pointer", fontSize: "13px", marginRight: "6px" }}
                        >
                          View Details
                        </button>
                        <button
                          onClick={() => setSubmissionToDelete(item)}
                          style={{ background: "transparent", border: "1px solid #ef4444", color: "#ef4444", padding: "4px 10px", borderRadius: "6px", cursor: "pointer", fontSize: "13px" }}
                        >
                          Delete
                        </button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}
      </div>
            </TabsContent>

            <TabsContent value="orders" className="mt-0 space-y-6">
          <Card className="border-none shadow-sm">
            <CardHeader className="pb-3">
              <div className="flex flex-col sm:flex-row justify-between gap-4">
                <div className="relative w-full sm:w-96">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search order ID, user, mineral..."
                    className="pl-9"
                    value={orderSearchTerm}
                    onChange={(e) => setOrderSearchTerm(e.target.value)}
                  />
                </div>
                <Select value={orderScopeFilter} onValueChange={(v) => setOrderScopeFilter(v as "all" | "domestic" | "international")}>
                  <SelectTrigger className="w-[150px]">
                    <SelectValue placeholder="Scope" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All orders</SelectItem>
                    <SelectItem value="domestic">Domestic only</SelectItem>
                    <SelectItem value="international">International only</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-100/80 dark:bg-slate-800/80">
                    <TableHead className="font-semibold text-slate-700 dark:text-slate-200">Order ID</TableHead>
                    <TableHead className="font-semibold text-slate-700 dark:text-slate-200">User</TableHead>
                    <TableHead className="font-semibold text-slate-700 dark:text-slate-200">Scope</TableHead>
                    <TableHead className="font-semibold text-slate-700 dark:text-slate-200">Mineral</TableHead>
                    <TableHead className="font-semibold text-slate-700 dark:text-slate-200">Qty / Unit</TableHead>
                    {!hidePriceAmounts() && <TableHead className="font-semibold text-slate-700 dark:text-slate-200">Amount</TableHead>}
                    <TableHead className="font-semibold text-slate-700 dark:text-slate-200">Status</TableHead>
                    <TableHead className="font-semibold text-slate-700 dark:text-slate-200">Created</TableHead>
                    <TableHead className="text-right font-semibold text-slate-700 dark:text-slate-200">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredSellOrders.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={9} className="h-24 text-center text-muted-foreground">
                        No sell orders from users.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredSellOrders.map((order, index) => {
                      const isIntl = getOrderIsInternational(order, state.registryUsers);
                      return (
                      <TableRow
                        key={order.id || (order as { orderId?: string }).orderId}
                        role="button"
                        tabIndex={0}
                        onClick={() => openSellOrderDetail(order)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            openSellOrderDetail(order);
                          }
                        }}
                        className={`${index % 2 === 0 ? "bg-white dark:bg-slate-900" : "bg-slate-50/60 dark:bg-slate-800/30"} cursor-pointer hover:bg-emerald-50/70 dark:hover:bg-emerald-900/10 transition-colors`}
                      >
                        <TableCell className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-100">
                          {(order as any).orderId ?? order.id}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col">
                            <span className="font-medium text-sm">{getRegistryUserName(state.registryUsers, order.userId)}</span>
                            {order.userId && (
                              <span className="text-xs text-muted-foreground">{order.userId}</span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className={isIntl ? "bg-violet-50 text-violet-700 dark:bg-violet-900/20 border-violet-200 text-xs" : "bg-slate-50 text-slate-600 dark:bg-slate-800 text-xs"}>
                            {isIntl ? "International" : "Domestic"}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-medium text-sm text-slate-800 dark:text-slate-200">{order.mineral}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{order.qty} {order.unit}</TableCell>
                        {!hidePriceAmounts() && <TableCell className="font-semibold text-emerald-600 dark:text-emerald-400">{order.aiEstimatedAmount}</TableCell>}
                        <TableCell>
                          <Badge variant="secondary" className={`font-medium ${getStatusColor(order.status)}`}>
                            {order.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">{order.createdAt}</TableCell>
                        <TableCell className="text-right">
                          <button
                            onClick={(e) => { e.stopPropagation(); openSellOrderDetail(order); }}
                            style={{ background: "transparent", border: "1px solid #d1d5db", color: "#374151", padding: "4px 10px", borderRadius: "6px", cursor: "pointer", fontSize: "13px", marginRight: "6px" }}
                          >
                            Details
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); setOrderToDelete(order); }}
                            style={{ background: "transparent", border: "1px solid #ef4444", color: "#ef4444", padding: "4px 10px", borderRadius: "6px", cursor: "pointer", fontSize: "13px" }}
                          >
                            Delete
                          </button>
                        </TableCell>
                      </TableRow>
                    );
                    })
                  )}
                </TableBody>
              </Table>
            </CardContent>
            <CardFooter className="flex items-center justify-between border-t p-4">
              <div className="text-sm text-muted-foreground">
                Showing {filteredSellOrders.length} sell order(s)
              </div>
            </CardFooter>
          </Card>
            </TabsContent>
          </Tabs>
        </TabsContent>

      </Tabs>

      <AlertDialog open={!!orderToDelete} onOpenChange={(open) => !open && setOrderToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete sell order?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove order {orderToDelete?.id} from the list. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700 text-white"
              onClick={async () => {
                if (!orderToDelete) return;
                try {
                  await deleteOrder(orderToDelete.id);
                  dispatch({ type: "REMOVE_ORDER", payload: { id: orderToDelete.id, type: "Sell" } });
                  setOrderToDelete(null);
                  toast.success("Sell order deleted.");
                } catch (err) {
                  toast.error((err as Error).message || "Failed to delete order");
                }
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!submissionToDelete} onOpenChange={(open) => !open && setSubmissionToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete submission?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove submission {submissionToDelete?.id} from the sell list. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-red-600 hover:bg-red-700" onClick={handleDeleteSubmission}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
