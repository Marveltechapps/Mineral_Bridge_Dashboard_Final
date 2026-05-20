import { Fragment, useState, useMemo, useEffect } from "react";
import { 
  Search, 
  Filter, 
  MoreVertical, 
  Plus,
  CheckCircle2,
  XCircle,
  Gem,
  BarChart,
  Tag,
  CalendarIcon,
  Trash2,
  Eye,
  Pencil,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Check,
  X,
  History,
  MessageSquare,
  Send,
  CreditCard,
  MapPin,
  Ban,
  FileText,
  FileSpreadsheet,
  Download,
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
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { Calendar } from "../ui/calendar";
import { Badge } from "../ui/badge";
import { Card, CardContent, CardHeader, CardFooter, CardTitle, CardDescription } from "../ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Mineral, formatMineralAvailability, formatMineralAvailabilityDisplay } from "./minerals/types";
import { format } from "date-fns";
import { useDashboardStore, getRegistryUserName } from "../../store/dashboardStore";
import type { Order } from "../../store/dashboardStore";
import { Switch } from "../ui/switch";
import {
  updateMineral,
  clearAllMinerals,
  deleteMineral,
  deleteOrder,
  bulkSetMineralVerificationStatus,
  bulkCleanFromAppMinerals,
  getMasterSheetCatalogDownload,
} from "../../lib/dashboardApi";
import { toast } from "sonner";
import { ImportFromMasterSheetDialog } from "./minerals/ImportFromMasterSheetDialog";
import { hidePriceAmounts } from "../../lib/pricingFlags";
import { mineralMatchesCatalogSearch, orderMatchesManagementSearch } from "../../lib/textSearch";

function getOrderStatusColor(status: string) {
  switch (status) {
    case "Completed":
    case "Settled":
      return "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400";
    case "Sample Test Required":
    case "Pending":
      return "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400";
    case "Rejected":
    case "Failed":
      return "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400";
    default:
      return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-400";
  }
}

export interface MineralManagementProps {
  onOpenOrderDetail?: (orderId: string) => void;
  onOpenMineralDetail?: (mineralId: string) => void;
  /** Open add form when called with no arg, or edit form when called with mineralId. */
  onOpenMineralForm?: (mineralId?: string) => void;
  /** Open Enquiry & Support (chat/support) for this user. */
  onNavigateToSupport?: (userId: string) => void;
}

export function MineralManagement({ onOpenOrderDetail, onOpenMineralDetail, onOpenMineralForm, onNavigateToSupport }: MineralManagementProps) {
  const { state, dispatch, refresh } = useDashboardStore();

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const minerals = state.minerals;
  const [importSheetOpen, setImportSheetOpen] = useState(false);
  const buyOrders = state.buyOrders;
  const [activeTab, setActiveTab] = useState<"mineral-catalog" | "buy-orders">("mineral-catalog");
  const [buyCatalogTogglingId, setBuyCatalogTogglingId] = useState<string | null>(null);
  const [orderSearchTerm, setOrderSearchTerm] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [mineralToDelete, setMineralToDelete] = useState<Mineral | null>(null);
  const [orderToDelete, setOrderToDelete] = useState<Order | null>(null);
  const [clearAllConfirmOpen, setClearAllConfirmOpen] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);
  const [bulkVerifyConfirmOpen, setBulkVerifyConfirmOpen] = useState(false);
  const [bulkVerifying, setBulkVerifying] = useState(false);
  
  // Filter states
  const [statusFilter, setStatusFilter] = useState<string[]>([]);
  const [originFilter, setOriginFilter] = useState<string[]>([]);
  const [dateRange, setDateRange] = useState<{ from: Date | undefined; to: Date | undefined }>({ from: undefined, to: undefined });
  const [priceRange, setPriceRange] = useState<{ min: string, max: string }>({ min: "", max: "" });
  const [orderStatusFilter, setOrderStatusFilter] = useState("all");
  const customCategories = state.customCategories ?? [];
  const hiddenMineralCategories = state.hiddenMineralCategories ?? [];
  const [newCategoryInput, setNewCategoryInput] = useState("");

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 50;

  const handleDelete = async () => {
    if (!mineralToDelete) return;
    try {
      await deleteMineral(mineralToDelete.id);
      dispatch({ type: "REMOVE_MINERAL", payload: mineralToDelete.id });
      setMineralToDelete(null);
      toast.success("Mineral deleted from the buy list.");
    } catch (err) {
      toast.error((err as Error).message || "Failed to delete mineral");
    }
  };

  const uniqueOrigins = Array.from(new Set(minerals.map(m => m.country)));

  const EXCLUDED_MINERAL_NAMES = ['priya', 'sangeeth', 'wrrer'];
  const mineralsWithoutExcluded = minerals.filter(m => !EXCLUDED_MINERAL_NAMES.includes((m.name || '').trim().toLowerCase()));
  const filteredMinerals = mineralsWithoutExcluded.filter(m => {
    const nameLower = (m.name || '').trim().toLowerCase();
    if (EXCLUDED_MINERAL_NAMES.includes(nameLower)) return false;
    const matchesSearch = mineralMatchesCatalogSearch(m, searchTerm);
    
    // Status filter
    const matchesStatus = statusFilter.length === 0 || statusFilter.includes(m.verificationStatus);
    
    // Origin filter
    const matchesOrigin = originFilter.length === 0 || originFilter.includes(m.country);
    
    // Price filter
    const minPrice = priceRange.min ? parseFloat(priceRange.min) : 0;
    const maxPrice = priceRange.max ? parseFloat(priceRange.max) : Infinity;
    const matchesPrice = m.basePrice >= minPrice && m.basePrice <= maxPrice;

    // Date filter
    let matchesDate = true;
    if (dateRange.from) {
      if (dateRange.to) {
        matchesDate = m.createdAt >= dateRange.from && m.createdAt <= dateRange.to;
      } else {
        // Just check if it's on the same day or after
        matchesDate = m.createdAt >= dateRange.from;
      }
    }
    
    return matchesSearch && matchesStatus && matchesOrigin && matchesPrice && matchesDate;
  });

  const clearFilters = () => {
    setStatusFilter([]);
    setOriginFilter([]);
    setPriceRange({ min: "", max: "" });
    setDateRange({ from: undefined, to: undefined });
  };

  const activeFiltersCount = 
    statusFilter.length + 
    originFilter.length + 
    (priceRange.min || priceRange.max ? 1 : 0) + 
    (dateRange.from ? 1 : 0);

  // Pagination Logic
  const totalItems = filteredMinerals.length;
  const totalPages = Math.ceil(totalItems / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = Math.min(startIndex + itemsPerPage, totalItems);
  const paginatedMinerals = filteredMinerals.slice(startIndex, endIndex);

  const goToPage = (page: number) => {
    const p = Math.max(1, Math.min(page, totalPages));
    setCurrentPage(p);
  };

  const EXCLUDED_MINERAL_CATEGORIES = ["priya", "other"];
  const customCategoriesFiltered = useMemo(
    () => (customCategories ?? []).filter((c) => !EXCLUDED_MINERAL_CATEGORIES.includes(c.toLowerCase())),
    [customCategories]
  );
  // Category order in Buy Management: 1 Precious metals, 2 Gemstone, 3 Industrial mineral, 4 Critical mineral, 5 Energy mineral, then others.
  const CATEGORY_ORDER_FIXED = ["Precious metals", "Gemstone", "Industrial mineral", "Critical mineral", "Energy mineral"] as const;
  const CATEGORY_ORDER_VARIANTS: readonly string[][] = [
    ["Precious metals", "Precious metal"],
    ["Gemstone", "Gemstones"],
    ["Industrial mineral", "Industrial Mineral", "Industrial minerals"],
    ["Critical mineral", "Critical Mineral", "Critical minerals"],
    ["Energy mineral", "Energy Mineral", "Energy minerals"],
  ];
  const categoryOrderWithCustom = useMemo(() => {
    const fromData = new Set<string>();
    filteredMinerals.forEach((m) => {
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
  }, [filteredMinerals, customCategoriesFiltered]);
  /** Category → sub-category → minerals for "By category" view. */
  const mineralsByCategoryThenSubCategory = useMemo(() => {
    const categoryToSub = new Map<string, Map<string, Mineral[]>>();
    filteredMinerals.forEach((m) => {
      const cat = m.category && m.category.trim() ? m.category : "Other";
      const sub = (m.subCategory && String(m.subCategory).trim()) ? String(m.subCategory).trim() : "General";
      if (!categoryToSub.has(cat)) categoryToSub.set(cat, new Map());
      const subMap = categoryToSub.get(cat)!;
      if (!subMap.has(sub)) subMap.set(sub, []);
      subMap.get(sub)!.push(m);
    });
    const ordered: { category: string; subCategories: { subCategory: string; minerals: Mineral[] }[] }[] = [];
    categoryOrderWithCustom.forEach((cat) => {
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
  }, [filteredMinerals, categoryOrderWithCustom]);

  const handleAddCategory = () => {
    const name = newCategoryInput.trim();
    if (!name) {
      toast.error("Enter a category name");
      return;
    }
    if (EXCLUDED_MINERAL_CATEGORIES.includes(name.toLowerCase())) {
      toast.error("That category name is not allowed");
      return;
    }
    if (categoryOrderWithCustom.some((c) => c.toLowerCase() === name.toLowerCase())) {
      toast.error("Category already exists");
      return;
    }
    dispatch({ type: "ADD_CUSTOM_CATEGORY", payload: name });
    setNewCategoryInput("");
    toast.success(`Category "${name}" added`);
  };

  // Pending Approvals specific logic
  const pendingMinerals = mineralsWithoutExcluded.filter(m => m.verificationStatus === 'Pending');

  const filteredBuyOrders = buyOrders.filter((o) => {
    if (!orderMatchesManagementSearch(o, orderSearchTerm, getRegistryUserName(state.registryUsers, o.userId))) {
      return false;
    }
    if (orderStatusFilter !== "all") {
      return (o.status || "").toLowerCase() === orderStatusFilter;
    }
    return true;
  });

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Buy Management</h1>
          <p className="text-muted-foreground">Buy list from the app and users&apos; buy list. Manage catalog, approvals, and buy orders.</p>
          <p className="text-xs text-muted-foreground mt-1">
            <span className="font-medium text-emerald-600">{mineralsWithoutExcluded.length}</span> mineral(s) in catalog · <span className="font-medium text-emerald-600">{buyOrders.length}</span> buy order(s) from <span className="font-medium text-emerald-600">{new Set(buyOrders.map((o) => o.userId).filter(Boolean)).size}</span> user(s)
          </p>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as "mineral-catalog" | "buy-orders")} className="w-full">
        <TabsList className="h-10 bg-slate-100 dark:bg-slate-800 p-1 gap-1 rounded-lg">
          <TabsTrigger value="mineral-catalog" className="rounded-md text-sm font-medium data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-emerald-600 dark:data-[state=active]:bg-slate-700 dark:data-[state=active]:text-emerald-400 gap-2">
            <Gem className="h-4 w-4" />
            Mineral Catalog
            <Badge variant="secondary" className="h-5 px-1.5">{mineralsWithoutExcluded.length}</Badge>
          </TabsTrigger>
          <TabsTrigger value="buy-orders" className="rounded-md text-sm font-medium data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-emerald-600 dark:data-[state=active]:bg-slate-700 dark:data-[state=active]:text-emerald-400 gap-2">
            Buy Orders
            <Badge variant="secondary" className="h-5 px-1.5">{buyOrders.length}</Badge>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="mineral-catalog" className="mt-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 flex-1">
          <Card className="border-none shadow-sm bg-blue-50 dark:bg-blue-900/10">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-blue-600 dark:text-blue-400">Total Listed</p>
                <h3 className="text-2xl font-bold text-blue-700 dark:text-blue-300">{mineralsWithoutExcluded.length}</h3>
              </div>
              <Gem className="w-8 h-8 text-blue-500/50" />
            </CardContent>
          </Card>
          <Card className="border-none shadow-sm bg-emerald-50 dark:bg-emerald-900/10">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">Verified Minerals</p>
                <h3 className="text-2xl font-bold text-emerald-700 dark:text-emerald-300">
                  {mineralsWithoutExcluded.filter(m => m.verificationStatus === 'Verified').length}
                </h3>
              </div>
              <CheckCircle2 className="w-8 h-8 text-emerald-500/50" />
            </CardContent>
          </Card>
          <Card className="border-none shadow-sm bg-amber-50 dark:bg-amber-900/10">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-amber-600 dark:text-amber-400">Pending Review</p>
                <h3 className="text-2xl font-bold text-amber-700 dark:text-amber-300">
                  {mineralsWithoutExcluded.filter(m => m.verificationStatus === 'Pending').length}
                </h3>
              </div>
              <Tag className="w-8 h-8 text-amber-500/50" />
            </CardContent>
          </Card>
        </div>
        {/* Bulk clean/verify button temporarily removed per request */}
      </div>

        <div className="mt-4 space-y-8">
          {/* Add New Mineral - at top */}
          <div className="pb-6 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-end gap-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white mb-2">Add New Mineral</h3>
              <p className="text-sm text-muted-foreground mb-4">Add a new mineral to the buy list from the app. It will appear under the appropriate category once saved.</p>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="default"
                  className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onOpenMineralForm?.();
                  }}
                >
                  <Plus className="w-4 h-4" />
                  Add New Mineral
                </Button>
                <button
                  type="button"
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setImportSheetOpen(true);
                  }}
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  Import from Master Sheet
                </button>
                <button
                  type="button"
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors"
                  title="Opens the last Excel file archived when you imported (stored on the server — no local copy needed)"
                  onClick={async (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    try {
                      const { url, fileName } = await getMasterSheetCatalogDownload();
                      window.open(url, "_blank", "noopener,noreferrer");
                      toast.success(`Downloading ${fileName}…`);
                    } catch (err) {
                      toast.error(
                        err instanceof Error
                          ? err.message
                          : "No archived master sheet yet. Import from master sheet once to save a copy on the server.",
                      );
                    }
                  }}
                >
                  <Download className="w-4 h-4" />
                  Download last master sheet
                </button>
                <button
                  type="button"
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md bg-red-600 text-white hover:bg-red-700 transition-colors"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setClearAllConfirmOpen(true);
                  }}
                  disabled={minerals.length === 0}
                >
                  <Trash2 className="w-4 h-4" />
                  Clear all minerals
                </button>
              </div>
            </div>
          </div>

          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-2">List of minerals</h2>
            <p className="text-sm text-muted-foreground mb-4">Minerals from the app buy list, grouped by category. Search by name, category, sub-category, country, or ID.</p>
            <div className="flex flex-col sm:flex-row justify-between gap-4 mb-4">
              <div className="relative w-full sm:w-96">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search minerals..."
                  className="pl-9"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
              <div className="flex gap-2">
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className={`gap-2 ${activeFiltersCount > 0 ? 'bg-slate-100 dark:bg-slate-800' : ''}`}>
                      <Filter className="w-4 h-4" />
                      Filter
                      {activeFiltersCount > 0 && (
                        <Badge variant="secondary" className="h-5 px-1.5 ml-1 bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
                          {activeFiltersCount}
                        </Badge>
                      )}
                    </Button>
                  </PopoverTrigger>
                    <PopoverContent className="w-80 p-4" align="end">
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
                            {['Verified', 'Pending', 'Rejected'].map(status => (
                              <Badge 
                                key={status}
                                variant={statusFilter.includes(status) ? 'default' : 'outline'}
                                className="cursor-pointer"
                                onClick={() => {
                                  setStatusFilter(prev => 
                                    prev.includes(status) ? prev.filter(s => s !== status) : [...prev, status]
                                  )
                                }}
                              >
                                {status}
                              </Badge>
                            ))}
                          </div>
                        </div>

                        <div className="space-y-2">
                          <h5 className="text-sm font-medium text-muted-foreground">Origin</h5>
                          <div className="grid grid-cols-2 gap-2">
                            {uniqueOrigins.map(origin => (
                              <div key={origin} className="flex items-center space-x-2">
                                <Checkbox 
                                  id={`filter-origin-${origin}`}
                                  checked={originFilter.includes(origin)}
                                  onCheckedChange={(checked) => {
                                    if (checked) setOriginFilter(prev => [...prev, origin]);
                                    else setOriginFilter(prev => prev.filter(o => o !== origin));
                                  }}
                                />
                                <Label htmlFor={`filter-origin-${origin}`} className="text-sm font-normal cursor-pointer">
                                  {origin}
                                </Label>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="space-y-2">
                          <h5 className="text-sm font-medium text-muted-foreground">Price Range</h5>
                          <div className="flex items-center gap-2">
                            <Input 
                              placeholder="Min" 
                              type="number" 
                              className="h-8" 
                              value={priceRange.min}
                              onChange={(e) => setPriceRange(prev => ({ ...prev, min: e.target.value }))}
                            />
                            <span className="text-muted-foreground">-</span>
                            <Input 
                              placeholder="Max" 
                              type="number" 
                              className="h-8"
                              value={priceRange.max}
                              onChange={(e) => setPriceRange(prev => ({ ...prev, max: e.target.value }))}
                            />
                          </div>
                        </div>

                        <div className="space-y-2">
                          <h5 className="text-sm font-medium text-muted-foreground">Created Date</h5>
                          <Popover>
                            <PopoverTrigger asChild>
                              <Button
                                variant={"outline"}
                                className={`w-full justify-start text-left font-normal h-8 ${!dateRange.from && "text-muted-foreground"}`}
                              >
                                <CalendarIcon className="mr-2 h-4 w-4" />
                                {dateRange.from ? (
                                  dateRange.to ? (
                                    <>
                                      {format(dateRange.from, "LLL dd, y")} -{" "}
                                      {format(dateRange.to, "LLL dd, y")}
                                    </>
                                  ) : (
                                    format(dateRange.from, "LLL dd, y")
                                  )
                                ) : (
                                  <span>Pick a date</span>
                                )}
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0" align="start">
                              <Calendar
                                initialFocus
                                mode="range"
                                defaultMonth={dateRange.from}
                                selected={dateRange as any} // Cast for now as types might mismatch slightly
                                onSelect={(range: any) => setDateRange(range || { from: undefined, to: undefined })}
                                numberOfMonths={2}
                              />
                            </PopoverContent>
                          </Popover>
                        </div>
                      </div>
                    </PopoverContent>
                  </Popover>
                </div>
              </div>

            <Card className="mt-6 mb-4 border-none shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-base font-semibold text-slate-900 dark:text-white">Mineral categories</CardTitle>
                <CardDescription className="text-xs">Categories from your minerals and any you add. Create a new category below to use when adding minerals.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {mineralsByCategoryThenSubCategory.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {mineralsByCategoryThenSubCategory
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
                    value={newCategoryInput}
                    onChange={(e) => setNewCategoryInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), handleAddCategory())}
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="h-9 gap-1.5"
                    onClick={handleAddCategory}
                  >
                    <Plus className="w-4 h-4" />
                    Create category
                  </Button>
                </div>
              </CardContent>
            </Card>
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200 mt-6 mb-3">
              By category → sub-category
            </h3>
            {mineralsByCategoryThenSubCategory.length === 0 ? (
              <Card className="border-none shadow-sm">
                <CardContent className="py-12 text-center">
                  <p className="text-sm text-muted-foreground">
                    No minerals found matching your filters.
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-6">
                {mineralsByCategoryThenSubCategory
                  .filter(({ category }) => category !== "Other")
                  .map(({ category, subCategories }) => {
                    const totalCount = subCategories.reduce(
                      (n, s) => n + s.minerals.length,
                      0
                    );
                    return (
                      <Card key={category} className="border-none shadow-sm">
                        <CardHeader className="pb-2">
                          <CardTitle className="text-base font-semibold text-slate-900 dark:text-white">
                            {category}
                          </CardTitle>
                          <CardDescription className="text-xs">
                            {subCategories.length} sub-category
                            {subCategories.length !== 1 ? "ies" : "y"} ·{" "}
                            {totalCount} mineral{totalCount !== 1 ? "s" : ""}
                          </CardDescription>
                        </CardHeader>
                        <CardContent>
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>ID</TableHead>
                                <TableHead>Mineral Name</TableHead>
                                <TableHead>Category</TableHead>
                                <TableHead>Sub-category</TableHead>
                                <TableHead className="text-right">Price</TableHead>
                                <TableHead>Unit</TableHead>
                                <TableHead className="max-w-[120px]">Availability</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="text-center">Available for buy</TableHead>
                                <TableHead className="text-right">
                                  Actions
                                </TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {subCategories.map(({ subCategory, minerals: categoryMinerals }) => (
                                <Fragment key={`${category}-${subCategory}`}>
                                  <TableRow className="bg-slate-50 dark:bg-slate-800/40">
                                    <TableCell colSpan={10} className="text-xs font-medium text-muted-foreground py-2">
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
                                        onClick={() =>
                                          onOpenMineralDetail?.(mineral.id)
                                        }
                                      >
                                        <TableCell className="font-mono text-xs text-muted-foreground">
                                          {mineral.id}
                                        </TableCell>
                                        <TableCell>
                                          <div className="flex flex-col">
                                            <span className="font-medium text-slate-900 dark:text-slate-100">
                                              {mineral.name}
                                            </span>
                                            <span className="text-xs text-muted-foreground truncate max-w-[200px]">
                                              {mineral.description}
                                            </span>
                                          </div>
                                        </TableCell>
                                        <TableCell className="text-muted-foreground">
                                          {mineral.category || "—"}
                                        </TableCell>
                                        <TableCell className="text-muted-foreground">
                                          {(mineral.subCategory && mineral.subCategory.trim()) ? mineral.subCategory.trim() : "General"}
                                        </TableCell>
                                        <TableCell className="text-right text-muted-foreground whitespace-nowrap">
                                          {mineral.basePrice && mineral.basePrice > 0
                                            ? `$${Number(mineral.basePrice).toLocaleString()}`
                                            : "—"}
                                        </TableCell>
                                        <TableCell className="text-muted-foreground whitespace-nowrap">
                                          {mineral.unit || "—"}
                                        </TableCell>
                                        <TableCell className="text-muted-foreground text-xs max-w-[120px] truncate" title={formatMineralAvailabilityDisplay(mineral)}>
                                          {formatMineralAvailabilityDisplay(mineral) || "—"}
                                        </TableCell>
                                        <TableCell>
                                          <Badge
                                            variant="secondary"
                                            className={`
                                              ${
                                                mineral.verificationStatus ===
                                                "Verified"
                                                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/20"
                                                  : ""
                                              }
                                              ${
                                                mineral.verificationStatus ===
                                                "Pending"
                                                  ? "bg-amber-50 text-amber-700 dark:bg-amber-900/20"
                                                  : ""
                                              }
                                              ${
                                                mineral.verificationStatus ===
                                                "Rejected"
                                                  ? "bg-red-50 text-red-700 dark:bg-red-900/20"
                                                  : ""
                                              }
                                            `}
                                          >
                                            {mineral.verificationStatus}
                                          </Badge>
                                        </TableCell>
                                        <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                                          <Switch
                                            checked={mineral.availableForBuy !== false}
                                            disabled={buyCatalogTogglingId === mineral.id}
                                            onCheckedChange={async (checked) => {
                                              setBuyCatalogTogglingId(mineral.id);
                                              try {
                                                await updateMineral(mineral.id, { availableForBuy: checked });
                                                dispatch({
                                                  type: "UPDATE_MINERAL",
                                                  payload: { ...mineral, availableForBuy: checked },
                                                });
                                                toast.success(checked ? "Mineral enabled for Buy flow" : "Mineral disabled for Buy flow");
                                              } catch (err) {
                                                toast.error((err as Error).message || "Failed to update");
                                              } finally {
                                                setBuyCatalogTogglingId(null);
                                              }
                                            }}
                                          />
                                        </TableCell>
                                        <TableCell className="text-right">
                                          <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                              <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-8 w-8"
                                                onClick={(e) =>
                                                  e.stopPropagation()
                                                }
                                              >
                                                <MoreVertical className="h-4 w-4" />
                                              </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end">
                                              <DropdownMenuItem
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  onOpenMineralDetail?.(
                                                    mineral.id
                                                  );
                                                }}
                                              >
                                                <Eye className="mr-2 h-4 w-4" />
                                                View Details
                                              </DropdownMenuItem>
                                              <DropdownMenuItem
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  onOpenMineralForm?.(mineral.id);
                                                }}
                                              >
                                                <Pencil className="mr-2 h-4 w-4" />
                                                Edit
                                              </DropdownMenuItem>
                                              <DropdownMenuItem
                                                className="text-red-600 focus:text-red-600 focus:bg-red-50 dark:focus:bg-red-900/20"
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  setMineralToDelete(mineral);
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
        </div>

          <Card className="border-none shadow-sm mt-8">
             <CardHeader className="pb-3">
               <div>
                  <h3 className="text-lg font-medium flex items-center gap-2 flex-wrap">
                    Pending Approvals
                    {pendingMinerals.length > 0 && (
                      <Badge variant="secondary" className="h-5 px-1.5 bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
                        {pendingMinerals.length}
                      </Badge>
                    )}
                  </h3>
                  <p className="text-sm text-muted-foreground">Review and verify new mineral listings.</p>
               </div>
             </CardHeader>
             <CardContent>
               <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>ID</TableHead>
                    <TableHead>Submitted</TableHead>
                    <TableHead>Mineral Name</TableHead>
                    <TableHead>Origin</TableHead>
                    <TableHead>Source Type</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pendingMinerals.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-24 text-center">
                        No pending approvals found.
                      </TableCell>
                    </TableRow>
                  ) : (
                    pendingMinerals.map((mineral) => (
                      <TableRow key={mineral.id}>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {mineral.id}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                          {format(mineral.createdAt, "MMM dd, yyyy")}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col">
                            <span className="font-medium text-slate-900 dark:text-slate-100">{mineral.name}</span>
                            <span className="text-xs text-muted-foreground truncate max-w-[200px]">{mineral.description}</span>
                          </div>
                        </TableCell>
                         <TableCell>
                          {mineral.country}
                        </TableCell>
                        <TableCell>
                          <span className="text-xs border px-2 py-0.5 rounded-full bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-400">
                             {mineral.sourceType}
                          </span>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary" className="bg-amber-50 text-amber-700 dark:bg-amber-900/20">
                            {mineral.verificationStatus}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end items-center gap-2">
                            <Button size="sm" variant="outline" className="h-8 gap-1" onClick={() => onOpenMineralDetail?.(mineral.id)}>
                              <Eye className="h-3 w-3" />
                              Review
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
             </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="buy-orders" className="mt-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="border-none shadow-sm bg-blue-50 dark:bg-blue-900/10">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-blue-600 dark:text-blue-400">Total Buy Orders</p>
                  <h3 className="text-2xl font-bold text-blue-700 dark:text-blue-300">{state.buyOrders.length}</h3>
                </div>
                <Gem className="w-8 h-8 text-blue-500/50" />
              </CardContent>
            </Card>
            <Card className="border-none shadow-sm bg-emerald-50 dark:bg-emerald-900/10">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">Active Orders</p>
                  <h3 className="text-2xl font-bold text-emerald-700 dark:text-emerald-300">
                    {state.buyOrders.filter((o) => o.status !== "Completed" && o.status !== "Order Completed" && o.status !== "Cancelled").length}
                  </h3>
                </div>
                <CheckCircle2 className="w-8 h-8 text-emerald-500/50" />
              </CardContent>
            </Card>
            <Card className="border-none shadow-sm bg-amber-50 dark:bg-amber-900/10">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-amber-600 dark:text-amber-400">Completed</p>
                  <h3 className="text-2xl font-bold text-amber-700 dark:text-amber-300">
                    {state.buyOrders.filter((o) => o.status === "Completed" || o.status === "Order Completed").length}
                  </h3>
                </div>
                <Tag className="w-8 h-8 text-amber-500/50" />
              </CardContent>
            </Card>
          </div>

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
                <Select value={orderStatusFilter} onValueChange={(v) => setOrderStatusFilter(v)}>
                  <SelectTrigger className="w-[170px]">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All status</SelectItem>
                    <SelectItem value="submitted">Submitted</SelectItem>
                    <SelectItem value="processing">Processing</SelectItem>
                    <SelectItem value="completed">Completed</SelectItem>
                    <SelectItem value="cancelled">Cancelled</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Order ID</TableHead>
                    <TableHead>User</TableHead>
                    <TableHead>Mineral</TableHead>
                    <TableHead>Qty / Unit</TableHead>
                    {!hidePriceAmounts() && <TableHead>Amount</TableHead>}
                    <TableHead>Status</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredBuyOrders.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="h-24 text-center text-muted-foreground">
                        No buy orders from users.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredBuyOrders.map((order) => {
                      return (
                      <TableRow
                        key={order.id}
                        onClick={() => onOpenOrderDetail?.(order.id)}
                        className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50"
                      >
                        <TableCell className="font-mono text-xs font-medium">{order.id ? `${order.id.slice(0, 8)}...` : "—"}</TableCell>
                        <TableCell>
                          <div className="flex flex-col">
                            <span className="font-medium text-sm">{getRegistryUserName(state.registryUsers, order.userId)}</span>
                            {order.userId && (
                              <span className="text-xs text-muted-foreground">{order.userId}</span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="font-medium text-sm">{order.mineral}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{order.qty} {order.unit}</TableCell>
                        {!hidePriceAmounts() && <TableCell className="font-medium text-emerald-600 dark:text-emerald-400">{order.aiEstimatedAmount}</TableCell>}
                        <TableCell>
                          <Badge variant="secondary" className={getOrderStatusColor(order.status)}>
                            {order.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">{order.createdAt}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-2">
                            {order.userId && onNavigateToSupport && (
                              <button
                                type="button"
                                style={{ background: "transparent", border: "1px solid #d1d5db", color: "#374151", padding: "4px 10px", borderRadius: "6px", cursor: "pointer", fontSize: "13px", marginRight: "6px" }}
                                onClick={(e) => { e.stopPropagation(); onNavigateToSupport(order.userId!); }}
                              >
                                <MessageSquare className="h-3.5 w-3.5" />
                                Support
                              </button>
                            )}
                            <button
                              type="button"
                              style={{ background: "transparent", border: "1px solid #ef4444", color: "#ef4444", padding: "4px 10px", borderRadius: "6px", cursor: "pointer", fontSize: "13px" }}
                              onClick={(e) => { e.stopPropagation(); setOrderToDelete(order); }}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete
                            </button>
                          </div>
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
                Showing {filteredBuyOrders.length} buy order(s)
              </div>
            </CardFooter>
          </Card>
        </TabsContent>
      </Tabs>
      
      <AlertDialog open={!!orderToDelete} onOpenChange={(open) => !open && setOrderToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete buy order?</AlertDialogTitle>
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
                  dispatch({ type: "REMOVE_ORDER", payload: { id: orderToDelete.id, type: "Buy" } });
                  setOrderToDelete(null);
                  toast.success("Buy order deleted.");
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

      <AlertDialog open={bulkVerifyConfirmOpen} onOpenChange={(open) => !bulkVerifying && setBulkVerifyConfirmOpen(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clean sub product descriptions & verify?</AlertDialogTitle>
            <AlertDialogDescription>
              This will clear <strong>Sub product description</strong> text and set verification status to <strong>Verified</strong> for all minerals that are available for Buy (Buy list from app). Labels and fields stay the same; only the description data is removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={bulkVerifying}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={bulkVerifying}
              onClick={async () => {
                setBulkVerifying(true);
                try {
                  const res = await bulkCleanFromAppMinerals();
                  await refresh();
                  setBulkVerifyConfirmOpen(false);
                  toast.success(`Cleaned sub product descriptions and set Verified for ${res.modifiedCount ?? 0} mineral(s) from app.`);
                } catch (err) {
                  toast.error((err as Error).message || "Failed to update verification status");
                } finally {
                  setBulkVerifying(false);
                }
              }}
            >
              {bulkVerifying ? "Updating…" : "Set all to Verified"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!mineralToDelete} onOpenChange={(open) => !open && setMineralToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Listing?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete <span className="font-medium text-foreground">{mineralToDelete?.name}</span>? 
              This action cannot be undone. You can choose to edit the details instead.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col sm:flex-row gap-2">
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button variant="outline" onClick={() => {
              if (mineralToDelete) {
                onOpenMineralForm?.(mineralToDelete.id);
                setMineralToDelete(null);
              }
            }}>
              <Pencil className="w-4 h-4 mr-2" />
              Edit Details
            </Button>
            <AlertDialogAction 
              onClick={handleDelete}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              Confirm Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={clearAllConfirmOpen} onOpenChange={(open) => !clearingAll && setClearAllConfirmOpen(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear all minerals?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove all {minerals.length} mineral(s) from the catalog. You can then import new data from the Master Sheet. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={clearingAll}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                setClearingAll(true);
                try {
                  const res = await clearAllMinerals();
                  dispatch({ type: "SET_MINERALS", payload: [] });
                  await refresh();
                  toast.success(`Cleared ${res.deletedCount ?? minerals.length} mineral(s). You can now import new data.`);
                } catch (err) {
                  toast.error((err as Error).message ?? "Failed to clear minerals");
                } finally {
                  setClearingAll(false);
                  setClearAllConfirmOpen(false);
                }
              }}
              className="bg-red-600 hover:bg-red-700 text-white"
              disabled={clearingAll}
            >
              {clearingAll ? "Clearing…" : "Clear all"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ImportFromMasterSheetDialog
        open={importSheetOpen}
        onOpenChange={setImportSheetOpen}
        existingMineralIds={new Set(minerals.map((m) => m.id))}
        onImportComplete={refresh}
      />
    </div>
  );
}
