import { useState, useEffect, useCallback, useRef } from "react";
import Cropper, { type Area } from "react-easy-crop";
import {
  Image as ImageIcon,
  Trash2,
  Edit,
  Plus,
  Bell,
  TrendingUp,
  BarChart,
  Calendar,
  Video,
  Clock,
} from "lucide-react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Slider } from "../ui/slider";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { Switch } from "../ui/switch";
import { Label } from "../ui/label";
import { Badge } from "../ui/badge";
import { Textarea } from "../ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { useDashboardStore } from "../../store/dashboardStore";
import {
  fetchBanners,
  createBanner,
  updateBanner,
  deleteBanner,
  fetchVideos,
  createVideo,
  updateVideo,
  deleteVideo,
  fetchMarketInsights,
  createMarketInsight,
  updateMarketInsight,
  deleteMarketInsight,
  sendBroadcastNotification,
  fetchLegalContent,
  updateLegalContent,
  type ApiBanner,
  type ApiVideo,
  type ApiVideoChapter,
  type ApiMarketInsight,
  type ApiLegalContent,
} from "../../lib/dashboardApi";
import { uploadFile } from "../../lib/api";
import { toast } from "sonner";
import { Upload } from "lucide-react";

/**
 * Content & Marketing (spec 7 & 8):
 * - Banners: Splash, Onboarding 1–3, Home (2), Buy (1), Sell (1), Artisanal (2); targetPage + position; content from API.
 *   Design: SPONSORED tag, title, description, background image; image upload from computer (uploadFile); rounded corners.
 * - Videos: Artisanal L1; play in app; chapters (label + startSec) so clicking starts video from that second; category artisanal.
 * - Market insights: Add in dashboard → show in app; remove in dashboard → remove by item (API delete) so it disappears in app.
 * - Video edit dialog: scrollable body (maxHeight 60vh) with visible scrollbar.
 * (Recent activity on app Home is the user's own in-app activity feed, not managed here.)
 */
// Banner placements: app shows content by targetPage + position. Dashboard manages these slots.
const BANNER_PLACEMENTS: { targetPage: string; title: string; slotCount: number }[] = [
  { targetPage: "splash", title: "Splash screen", slotCount: 1 },
  { targetPage: "onboarding_1", title: "Onboarding 1", slotCount: 1 },
  { targetPage: "onboarding_2", title: "Onboarding 2", slotCount: 1 },
  { targetPage: "onboarding_3", title: "Onboarding 3", slotCount: 1 },
  { targetPage: "home", title: "Home", slotCount: 2 },
  { targetPage: "buy", title: "Buy", slotCount: 1 },
  { targetPage: "sell", title: "Sell", slotCount: 1 },
  { targetPage: "artisanal", title: "Artisanal screen", slotCount: 2 },
];

// Onboarding app: top image band = screenWidth × (screenHeight × ratio); bottom = white copy panel.
// These reference dimensions are used only to derive the crop aspect + the "target size"
// shown in the dashboard cropper. Update them to match your current Figma target band.
const ONBOARDING_REF_W = 380;
// With ratio=0.55 => Math.round(905 * 0.55) = 498.
const ONBOARDING_REF_H = 905;
const ONBOARDING_IMAGE_BAND_RATIO = 0.55;
const ONBOARDING_TARGET_WIDTH = ONBOARDING_REF_W;
const ONBOARDING_TARGET_HEIGHT = Math.round(ONBOARDING_REF_H * ONBOARDING_IMAGE_BAND_RATIO);

function getBannerForSlot(banners: ApiBanner[], targetPage: string, position: number): ApiBanner | null {
  return banners.find((b) => b.targetPage === targetPage && b.position === position) ?? null;
}

function getBannerCropAspect(targetPage: string, position: number): number {
  if (targetPage.startsWith("onboarding")) return ONBOARDING_TARGET_WIDTH / ONBOARDING_TARGET_HEIGHT;
  if (targetPage === "splash") return 1;
  // Match current app cards in ArtisanalDashboardScreen:
  // - Top banner card: ~358x195
  // - Bottom banner card: ~358x208 (200 + ~1% viewport adjustment)
  if (targetPage === "artisanal") return position === 0 ? 358 / 195 : 358 / 208;
  // App Home banner 1 (position 0) uses 165px height; Home 2 wide card uses 160px.
  if (targetPage === "home") return position === 0 ? 358 / 165 : 358 / 160;
  if (targetPage === "buy" || targetPage === "sell") return 358 / 150;
  return 358 / 160;
}

function getBannerCropLabel(targetPage: string, position: number): string {
  if (targetPage.startsWith("onboarding")) return `Onboarding ${targetPage.split("_").pop()} band`;
  if (targetPage === "home") return `Home ${position + 1} crop`;
  if (targetPage === "buy") return "Buy banner crop";
  if (targetPage === "sell") return "Sell banner crop";
  if (targetPage === "artisanal") return `Artisanal ${position + 1} crop`;
  if (targetPage === "splash") return "Splash crop";
  return "Banner crop";
}

function getBannerTargetSize(targetPage: string, position: number): { width: number; height: number } {
  if (targetPage.startsWith("onboarding")) return { width: ONBOARDING_TARGET_WIDTH, height: ONBOARDING_TARGET_HEIGHT };
  if (targetPage === "splash") return { width: 1080, height: 1080 };
  if (targetPage === "artisanal") return position === 0 ? { width: 358, height: 195 } : { width: 358, height: 208 };
  if (targetPage === "home") return position === 0 ? { width: 358, height: 165 } : { width: 358, height: 160 };
  if (targetPage === "buy" || targetPage === "sell") return { width: 358, height: 150 };
  return { width: 358, height: 160 };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read image file"));
    reader.readAsDataURL(file);
  });
}

async function readUrlAsDataUrl(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Failed to load current image for cropping");
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read current image"));
    reader.readAsDataURL(blob);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    // Ensures canvas export works when the remote server allows CORS.
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Failed to load image"));
    image.src = src;
  });
}

async function cropImageToFile(src: string, pixelCrop: Area, originalName: string): Promise<File> {
  const image = await loadImage(src);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(pixelCrop.width));
  canvas.height = Math.max(1, Math.round(pixelCrop.height));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not prepare image crop");

  try {
    context.drawImage(
      image,
      pixelCrop.x,
      pixelCrop.y,
      pixelCrop.width,
      pixelCrop.height,
      0,
      0,
      canvas.width,
      canvas.height,
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "drawImage failed";
    throw new Error(`Crop export failed (possibly CORS/tainted canvas). ${msg}`);
  }

  let blob: Blob | null = null;
  try {
    blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, "image/jpeg", 0.92);
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "toBlob failed";
    throw new Error(`Crop export failed (possibly CORS/tainted canvas). ${msg}`);
  }

  if (!blob) {
    throw new Error("Crop export failed (possibly CORS/tainted canvas).");
  }

  const filenameBase = originalName.replace(/\.[^.]+$/, "") || "banner";
  return new File([blob], `${filenameBase}-cropped.jpg`, { type: "image/jpeg" });
}

export function ContentMarketing() {
  const { state } = useDashboardStore();
  const [banners, setBanners] = useState<ApiBanner[]>([]);
  const [bannersLoading, setBannersLoading] = useState(true);
  const [videos, setVideos] = useState<ApiVideo[]>([]);
  const [videosLoading, setVideosLoading] = useState(true);
  const [insights, setInsights] = useState<ApiMarketInsight[]>([]);
  const [insightsLoading, setInsightsLoading] = useState(true);

  const [bannerDialog, setBannerDialog] = useState<{ open: boolean; targetPage: string; position: number; edit: ApiBanner | null }>({ open: false, targetPage: "", position: 0, edit: null });
  const [bannerForm, setBannerForm] = useState({
    title: "",
    sponsoredTag: "",
    description: "",
    imageUrl: "",
    imageKey: "",
    linkUrl: "",
    active: true,
    fitMode: "cover" as "cover" | "contain",
    offsetX: 0,
    offsetY: 0,
    zoom: 1,
  });
  const [bannerUploading, setBannerUploading] = useState(false);
  const [bannerCropPreparing, setBannerCropPreparing] = useState(false);
  const [bannerCropDialogOpen, setBannerCropDialogOpen] = useState(false);
  const [bannerCropImage, setBannerCropImage] = useState("");
  const [bannerCropFilename, setBannerCropFilename] = useState("banner.jpg");
  const [bannerCrop, setBannerCrop] = useState({ x: 0, y: 0 });
  const [bannerZoom, setBannerZoom] = useState(1);
  const [bannerCroppedAreaPixels, setBannerCroppedAreaPixels] = useState<Area | null>(null);
  const [bannerCropFrameScale, setBannerCropFrameScale] = useState(0.95);
  const [bannerCropContainerSize, setBannerCropContainerSize] = useState<{ width: number; height: number } | null>(null);
  const bannerCropContainerRef = useRef<HTMLDivElement | null>(null);
  const bannerImageInputRef = useRef<HTMLInputElement>(null);
  const [videoDialog, setVideoDialog] = useState<{ open: boolean; edit: ApiVideo | null }>({ open: false, edit: null });
  const [videoForm, setVideoForm] = useState({ title: "", url: "", description: "", subtitle: "", duration: "", xpReward: "", chapters: [] as ApiVideoChapter[] });
  const [insightForm, setInsightForm] = useState({ label: "", content: "" });
  const [notificationForm, setNotificationForm] = useState({ title: "", body: "", buyers: false, sellers: false });
  const [notificationSending, setNotificationSending] = useState(false);
  const [legalContent, setLegalContent] = useState<ApiLegalContent>({ termsOfService: "", privacyPolicy: "" });
  const [legalLoading, setLegalLoading] = useState(true);
  const [legalSaving, setLegalSaving] = useState(false);

  const loadBanners = useCallback(() => {
    setBannersLoading(true);
    fetchBanners()
      .then((data) => setBanners(Array.isArray(data) ? data : []))
      .catch(() => setBanners([]))
      .finally(() => setBannersLoading(false));
  }, []);
  const loadVideos = useCallback(() => {
    setVideosLoading(true);
    fetchVideos()
      .then((data) => setVideos(Array.isArray(data) ? data : []))
      .catch(() => setVideos([]))
      .finally(() => setVideosLoading(false));
  }, []);
  const loadInsights = useCallback(() => {
    setInsightsLoading(true);
    fetchMarketInsights()
      .then((data) => setInsights(Array.isArray(data) ? data : []))
      .catch(() => setInsights([]))
      .finally(() => setInsightsLoading(false));
  }, []);

  const loadLegal = useCallback(() => {
    setLegalLoading(true);
    fetchLegalContent()
      .then((data) => setLegalContent({ termsOfService: data?.termsOfService ?? "", privacyPolicy: data?.privacyPolicy ?? "" }))
      .catch(() => setLegalContent({ termsOfService: "", privacyPolicy: "" }))
      .finally(() => setLegalLoading(false));
  }, []);
  useEffect(() => { loadBanners(); }, [loadBanners]);
  useEffect(() => { loadVideos(); }, [loadVideos]);
  useEffect(() => { loadInsights(); }, [loadInsights]);
  useEffect(() => { loadLegal(); }, [loadLegal]);

  useEffect(() => {
    if (!bannerCropDialogOpen) return;
    const el = bannerCropContainerRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      setBannerCropContainerSize({ width: rect.width, height: rect.height });
    };

    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [bannerCropDialogOpen]);

  const openAddBanner = (targetPage: string, position: number) => {
    setBannerForm({
      title: "",
      sponsoredTag: "",
      description: "",
      imageUrl: "",
      imageKey: "",
      linkUrl: "",
      active: true,
      fitMode: "cover",
      offsetX: 0,
      offsetY: 0,
      zoom: 1,
    });
    setBannerDialog({ open: true, targetPage, position, edit: null });
  };
  const openEditBanner = (b: ApiBanner) => {
    setBannerForm({
      title: b.title,
      sponsoredTag: b.sponsoredTag ?? "",
      description: b.description ?? "",
      imageUrl: b.imageUrl ?? "",
      imageKey: b.imageKey ?? "",
      linkUrl: b.linkUrl || "",
      active: b.active,
      fitMode: b.fitMode === "contain" ? "contain" : "cover",
      offsetX: Number.isFinite(Number(b.offsetX)) ? Number(b.offsetX) : 0,
      offsetY: Number.isFinite(Number(b.offsetY)) ? Number(b.offsetY) : 0,
      zoom: Number.isFinite(Number(b.zoom)) ? Number(b.zoom) : 1,
    });
    setBannerDialog({ open: true, targetPage: b.targetPage, position: b.position, edit: b });
  };
  const onBannerImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image file (PNG, JPG, etc.)");
      return;
    }

    // For onboarding slots (onboarding_1/2/3), do not crop in the dashboard.
    // Whatever the admin uploads is used as-is in the app.
    const isOnboardingSlot = bannerDialog.targetPage?.startsWith("onboarding");
    if (isOnboardingSlot) {
      setBannerCropDialogOpen(false);
      setBannerCropImage("");
      setBannerCroppedAreaPixels(null);
      setBannerCropFrameScale(0.95);
      setBannerCropContainerSize(null);
      setBannerCropPreparing(false);
      setBannerUploading(true);
      try {
        const res = await uploadFile(file, {
          module: "admin",
          category: "banners",
          subfolder: bannerDialog.targetPage || "home",
          scope: "admin",
        });
        const rawUrl = typeof res?.url === "string" ? res.url : "";
        const key = typeof res?.key === "string" ? res.key : "";
        if (!rawUrl) {
          toast.error("Upload succeeded but no image URL was returned.");
          return;
        }
        // Cache-bust so after re-upload the new image is shown.
        const url = rawUrl + (rawUrl.includes("?") ? "&" : "?") + "t=" + Date.now();
        setBannerForm((f) => ({ ...f, imageUrl: url, imageKey: key }));
        toast.success("Onboarding image uploaded (no crop). Save banner to apply.");
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Upload failed";
        toast.error(msg);
      } finally {
        setBannerUploading(false);
      }
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      setBannerCropImage(dataUrl);
      setBannerCropFilename(file.name || "banner.jpg");
      setBannerCrop({ x: 0, y: 0 });
      setBannerZoom(1);
      setBannerCroppedAreaPixels(null);
      setBannerCropFrameScale(0.95);
      setBannerCropContainerSize(null);
      setBannerCropDialogOpen(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not prepare image crop";
      toast.error(msg);
    }
  };
  const onBannerCropComplete = useCallback((_croppedArea: Area, croppedAreaPixels: Area) => {
    setBannerCroppedAreaPixels(croppedAreaPixels);
  }, []);
  const reopenBannerCropFromCurrentImage = async () => {
    const imageUrl = bannerForm.imageUrl.trim();
    if (!imageUrl) {
      toast.error("No banner image is available to re-crop.");
      return;
    }

    // Important: don't use fetch() to convert to dataURL.
    // Some presigned/remote URLs block fetch() (CORS/headers), but <img> loading can still work.
    // We'll load the URL directly in the cropper and in the canvas exporter.
    setBannerCropPreparing(true);
    try {
      const urlWithoutQuery = imageUrl.split("?")[0] || imageUrl;
      const filename = urlWithoutQuery.split("/").pop() || "banner.jpg";
      const imageSource = `/api/dashboard/content/banners/proxy-image?url=${encodeURIComponent(imageUrl)}&t=${Date.now()}`;
      setBannerCropImage(imageSource);
      setBannerCropFilename(filename);
      setBannerCrop({ x: 0, y: 0 });
      setBannerZoom(1);
      setBannerCroppedAreaPixels(null);
      setBannerCropFrameScale(0.95);
      setBannerCropContainerSize(null);
      setBannerCropDialogOpen(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not open current image for cropping";
      toast.error(msg);
    } finally {
      setBannerCropPreparing(false);
    }
  };
  const applyBannerCrop = async () => {
    if (!bannerCropImage) {
      toast.error("Please select an image to crop.");
      return;
    }
    if (!bannerCroppedAreaPixels) {
      toast.error("Crop tool is not ready yet. Please adjust crop once and try again.");
      return;
    }
    setBannerUploading(true);
    try {
      const croppedFile = await cropImageToFile(
        bannerCropImage,
        bannerCroppedAreaPixels,
        bannerCropFilename
      );

      const res = await uploadFile(croppedFile, { module: "admin", category: "banners", subfolder: bannerDialog.targetPage || "home", scope: "admin" });
      const rawUrl = typeof res?.url === "string" ? res.url : "";
      const key = typeof res?.key === "string" ? res.key : "";
      if (!rawUrl) {
        toast.error("Upload succeeded but no image URL was returned.");
        return;
      }
      // Cache-bust so after re-upload the new image is shown, not the old cached one
      const url = rawUrl + (rawUrl.includes("?") ? "&" : "?") + "t=" + Date.now();
      setBannerForm((f) => ({ ...f, imageUrl: url, imageKey: key }));
      setBannerCropDialogOpen(false);
      setBannerCropImage("");
      setBannerCropFilename("banner.jpg");
      setBannerCroppedAreaPixels(null);
      toast.success("Cropped image uploaded. You can save the banner.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Upload failed";
      if (/CORS|tainted|SecurityError|possibly/i.test(msg)) {
        toast.error(`${msg} If recrop is from an existing banner image, upload the original image again from computer and crop it there.`);
      } else {
        toast.error(msg);
      }
    } finally {
      setBannerUploading(false);
    }
  };
  const useBannerImageUrlAsIs = () => {
    if (!bannerForm.imageUrl.trim()) {
      toast.error("No image URL found.");
      return;
    }
    setBannerCropDialogOpen(false);
    toast.success("Using current image URL as-is. Save banner to apply.");
  };
  const saveBanner = async () => {
    const { targetPage, position, edit } = bannerDialog;
    try {
      const payload: Record<string, unknown> = {
        targetPage,
        position,
        title: bannerForm.title,
        imageUrl: bannerForm.imageUrl.trim(),
        imageKey: bannerForm.imageKey.trim(),
        linkUrl: bannerForm.linkUrl || undefined,
        active: bannerForm.active,
        sponsoredTag: bannerForm.sponsoredTag.trim(),
        description: bannerForm.description.trim(),
        fitMode: bannerForm.fitMode,
        offsetX: Number(bannerForm.offsetX) || 0,
        offsetY: Number(bannerForm.offsetY) || 0,
        zoom: Number(bannerForm.zoom) || 1,
      };
      if (edit) {
        await updateBanner(edit.id, payload);
        toast.success("Banner updated. App will show updated content.");
      } else {
        await createBanner(payload);
        toast.success("Banner added. It will appear in the app.");
      }
      setBannerDialog((d) => ({ ...d, open: false }));
      loadBanners();
    } catch (e) {
      toast.error("Failed to save banner");
    }
  };
  const removeBanner = async (id: string) => {
    try {
      await deleteBanner(id);
      toast.success("Banner removed. It will no longer show in the app.");
      loadBanners();
    } catch {
      toast.error("Failed to delete banner");
    }
  };
  const clearHomeBanners = async () => {
    const homeBanners = banners.filter((b) => b.targetPage === "home");
    if (homeBanners.length === 0) {
      toast.info("Home already has no banners.");
      return;
    }
    try {
      await Promise.all(homeBanners.map((b) => deleteBanner(b.id)));
      toast.success(`Cleared ${homeBanners.length} Home banner(s). You can add new ones.`);
      loadBanners();
    } catch {
      toast.error("Failed to clear Home banners");
    }
  };

  const openAddVideo = () => {
    setVideoForm({ title: "", url: "", description: "", subtitle: "", duration: "", xpReward: "", chapters: [] });
    setVideoDialog({ open: true, edit: null });
  };
  const openEditVideo = (v: ApiVideo) => {
    setVideoForm({
      title: v.title,
      url: v.url,
      description: v.description || "",
      subtitle: v.subtitle || "",
      duration: v.duration || "",
      xpReward: v.xpReward || "",
      chapters: (v.chapters ?? []).slice(),
    });
    setVideoDialog({ open: true, edit: v });
  };
  const addChapter = () => {
    setVideoForm((f) => ({ ...f, chapters: [...f.chapters, { label: "New chapter", startSec: 0 }] }));
  };
  const updateChapter = (index: number, field: "label" | "startSec", value: string | number) => {
    setVideoForm((f) => ({
      ...f,
      chapters: f.chapters.map((c, i) => (i === index ? { ...c, [field]: value } : c)),
    }));
  };
  const removeChapter = (index: number) => {
    setVideoForm((f) => ({ ...f, chapters: f.chapters.filter((_, i) => i !== index) }));
  };
  const saveVideo = async () => {
    try {
      const body = {
        title: videoForm.title,
        url: videoForm.url,
        description: videoForm.description,
        subtitle: videoForm.subtitle || undefined,
        duration: videoForm.duration || undefined,
        xpReward: videoForm.xpReward || undefined,
        category: "artisanal",
        chapters: videoForm.chapters.length ? videoForm.chapters : undefined,
      };
      if (videoDialog.edit) {
        await updateVideo(videoDialog.edit.id, body);
        toast.success("Video updated. App will show it with chapters (click to start from that second).");
      } else {
        await createVideo(body);
        toast.success("Video added. It will play in the app with timing chapters.");
      }
      setVideoDialog((d) => ({ ...d, open: false }));
      loadVideos();
    } catch {
      toast.error("Failed to save video");
    }
  };
  const removeVideo = async (id: string) => {
    try {
      await deleteVideo(id);
      toast.success("Video removed from app.");
      loadVideos();
    } catch {
      toast.error("Failed to delete video");
    }
  };

  const addInsight = async () => {
    const label = insightForm.label.trim();
    if (!label) return;
    try {
      await createMarketInsight({ label, content: insightForm.content.trim() || undefined });
      setInsightForm({ label: "", content: "" });
      toast.success("Item added. It will show in the app.");
      loadInsights();
    } catch {
      toast.error("Failed to add item");
    }
  };
  const toggleInsight = async (item: ApiMarketInsight) => {
    try {
      await updateMarketInsight(item.id, { enabled: !item.enabled });
      toast.success(item.enabled ? "Hidden from app." : "Shown in app.");
      loadInsights();
    } catch {
      toast.error("Failed to update");
    }
  };
  const removeInsight = async (id: string) => {
    try {
      await deleteMarketInsight(id);
      toast.success("Item removed. It will no longer show in the app.");
      loadInsights();
    } catch {
      toast.error("Failed to remove");
    }
  };

  const sendNotification = async () => {
    const title = notificationForm.title.trim();
    if (!title) {
      toast.error("Enter a notification title.");
      return;
    }
    setNotificationSending(true);
    try {
      const res = await sendBroadcastNotification({
        title,
        body: notificationForm.body.trim() || undefined,
        targetAudience: { buyers: notificationForm.buyers, sellers: notificationForm.sellers },
      });
      const count = (res as { count?: number })?.count ?? 0;
      toast.success(`Notification sent.${count > 0 ? ` Delivered to ${count} user(s).` : ""}`);
      setNotificationForm({ title: "", body: "", buyers: false, sellers: false });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to send notification";
      toast.error(msg);
    } finally {
      setNotificationSending(false);
    }
  };

  const saveLegal = async () => {
    setLegalSaving(true);
    try {
      await updateLegalContent({
        termsOfService: legalContent.termsOfService,
        privacyPolicy: legalContent.privacyPolicy,
      });
      toast.success("Terms & Privacy saved. App login screen links will show this content.");
    } catch {
      toast.error("Failed to save");
    } finally {
      setLegalSaving(false);
    }
  };

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Content & Marketing</h1>
        <p className="text-muted-foreground">Manage banners, videos, market insights, and recent activity. Changes sync to the app.</p>
        <p className="text-xs text-muted-foreground mt-1">Target audience: <span className="font-medium text-emerald-600">{state.registryUsers.length}</span> users</p>
      </div>

      <Tabs defaultValue="banners" className="w-full">
        <TabsList className="h-10 bg-slate-100 dark:bg-slate-800 p-1 gap-1 rounded-lg">
          <TabsTrigger value="banners" className="rounded-md text-sm font-medium data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-emerald-600 dark:data-[state=active]:bg-slate-700 dark:data-[state=active]:text-emerald-400">Banners & Ads</TabsTrigger>
          <TabsTrigger value="videos" className="rounded-md text-sm font-medium data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-emerald-600 dark:data-[state=active]:bg-slate-700 dark:data-[state=active]:text-emerald-400 gap-2">
            <Video className="w-4 h-4" />
            Videos
          </TabsTrigger>
          <TabsTrigger value="notifications" className="rounded-md text-sm font-medium data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-emerald-600 dark:data-[state=active]:bg-slate-700 dark:data-[state=active]:text-emerald-400">Push Notifications</TabsTrigger>
          <TabsTrigger value="insights" className="rounded-md text-sm font-medium data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-emerald-600 dark:data-[state=active]:bg-slate-700 dark:data-[state=active]:text-emerald-400">Market Insights</TabsTrigger>
          <TabsTrigger value="legal" className="rounded-md text-sm font-medium data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-emerald-600 dark:data-[state=active]:bg-slate-700 dark:data-[state=active]:text-emerald-400">Terms & Privacy</TabsTrigger>
        </TabsList>

        {/* Banners: splash, onboarding 1–3, home 2, buy 1, sell 1, artisanal 2 — no main scrollbar */}
        <TabsContent value="banners" className="mt-4 space-y-8">
          {bannersLoading ? (
            <p className="text-sm text-muted-foreground">Loading banners…</p>
          ) : (
            BANNER_PLACEMENTS.map((placement) => (
              <div key={placement.targetPage} className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">{placement.title}</h2>
                  <div className="flex items-center gap-2">
                    {placement.targetPage === "home" && banners.some((b) => b.targetPage === "home") ? (
                      <Button variant="outline" size="sm" className="text-amber-600 border-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30" onClick={clearHomeBanners}>
                        Clear all Home banners
                      </Button>
                    ) : null}
                    <span className="text-xs text-muted-foreground">{placement.slotCount} banner{placement.slotCount !== 1 ? "s" : ""}</span>
                  </div>
                </div>
                <div className={`grid gap-4 ${placement.slotCount === 1 ? "grid-cols-1 max-w-md" : "md:grid-cols-2"}`}>
                  {Array.from({ length: placement.slotCount }, (_, idx) => {
                    const position = idx;
                    const banner = getBannerForSlot(banners, placement.targetPage, position);
                    return (
                      <Card key={`${placement.targetPage}-${position}`} className="border-none shadow-sm overflow-hidden rounded-2xl">
                        {banner ? (
                          <>
                            <div className="h-[16.5rem] w-full relative rounded-t-xl overflow-hidden">
                              <img src={banner.imageUrl} alt={banner.title} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                              <div className="absolute inset-0 p-4 flex flex-col justify-end text-white">
                                <div className="flex justify-between items-end gap-2">
                                  <div className="min-w-0 flex-1 space-y-2">
                                    {banner.sponsoredTag ? (
                                      <Badge className="bg-amber-400 text-slate-900 border-none font-semibold text-xs w-fit">
                                        {banner.sponsoredTag}
                                      </Badge>
                                    ) : null}
                                    <h3 className="font-bold text-lg leading-tight">{banner.title}</h3>
                                    {banner.description ? (
                                      <p className="text-sm text-white/90 line-clamp-2">{banner.description}</p>
                                    ) : null}
                                  </div>
                                  <div className="flex gap-1 shrink-0 pb-0.5">
                                    <Button variant="secondary" size="icon" className="h-8 w-8 bg-white/20 hover:bg-white/30 text-white border-0" onClick={() => openEditBanner(banner)}>
                                      <Edit className="w-4 h-4" />
                                    </Button>
                                    <Button variant="secondary" size="icon" className="h-8 w-8 bg-white/20 hover:bg-red-500/80 text-white border-0" onClick={() => removeBanner(banner.id)}>
                                      <Trash2 className="w-4 h-4" />
                                    </Button>
                                  </div>
                                </div>
                              </div>
                              <Badge className={`absolute top-2 right-2 ${banner.active ? "bg-emerald-600" : "bg-amber-600"}`}>
                                {banner.active ? "Active" : "Inactive"}
                              </Badge>
                            </div>
                            <CardContent className="p-3">
                              <p className="text-xs text-muted-foreground flex items-center gap-1">
                                <BarChart className="w-3 h-3" />
                                {banner.clicks ?? 0} clicks · {placement.title}
                              </p>
                            </CardContent>
                          </>
                        ) : (
                          <>
                            <div className="h-[15rem] w-full flex flex-col items-center justify-center border-2 border-dashed border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 rounded-t-2xl">
                              <ImageIcon className="w-10 h-10 text-slate-400 mb-2" />
                              <p className="text-sm text-muted-foreground">Slot {position + 1}</p>
                            </div>
                            <CardContent className="p-4">
                              <Button variant="outline" className="w-full gap-2" onClick={() => openAddBanner(placement.targetPage, position)}>
                                <Plus className="w-4 h-4" />
                                Add banner (shown in app)
                              </Button>
                            </CardContent>
                          </>
                        )}
                      </Card>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </TabsContent>

        {/* Videos: artisanal L1; chapters = start video from that second in app */}
        <TabsContent value="videos" className="mt-4 space-y-8">
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">Artisanal L1 – Videos</h2>
              <p className="text-sm text-muted-foreground mt-1">Videos play in the app. Add chapters (timing) so users can click to start from that second.</p>
            </div>
            {videosLoading ? (
              <p className="text-sm text-muted-foreground">Loading videos…</p>
            ) : (
              <div className="space-y-6">
                {videos.map((video) => (
                  <Card key={video.id} className="border-none shadow-sm">
                    <CardHeader className="pb-3">
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-base font-semibold">{video.title || "Untitled"}</CardTitle>
                        <div className="flex gap-2">
                          <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => openEditVideo(video)}>
                            <Edit className="w-4 h-4" />
                          </Button>
                          <Button variant="outline" size="icon" className="h-8 w-8 text-red-600 hover:text-red-700" onClick={() => removeVideo(video.id)}>
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                      {video.chapters && video.chapters.length > 0 && (
                        <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                          <Clock className="w-3 h-3" />
                          {video.chapters.length} chapter(s) – tap in app to start from that time
                        </p>
                      )}
                    </CardHeader>
                    <CardContent>
                      {video.url && (
                        <p className="text-xs text-muted-foreground truncate">{video.url}</p>
                      )}
                    </CardContent>
                  </Card>
                ))}
                <Button variant="outline" className="gap-2" onClick={openAddVideo}>
                  <Plus className="w-4 h-4" />
                  Add video (shown in app)
                </Button>
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="notifications" className="mt-4">
          <Card className="max-w-2xl border-none shadow-sm">
            <CardHeader>
              <CardTitle>Send Broadcast Notification</CardTitle>
              <CardDescription>Send alerts to user groups via app or email. Title is required.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Title</Label>
                <Input
                  placeholder="Notification title"
                  value={notificationForm.title}
                  onChange={(e) => setNotificationForm((f) => ({ ...f, title: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label>Message Body</Label>
                <Textarea
                  placeholder="Type your message here..."
                  value={notificationForm.body}
                  onChange={(e) => setNotificationForm((f) => ({ ...f, body: e.target.value }))}
                  rows={4}
                />
              </div>
              <div className="flex gap-4">
                <div className="flex items-center gap-2">
                  <Switch
                    id="buyers"
                    checked={notificationForm.buyers}
                    onCheckedChange={(v) => setNotificationForm((f) => ({ ...f, buyers: v }))}
                  />
                  <Label htmlFor="buyers">Buyers</Label>
                </div>
                <div className="flex items-center gap-2">
                  <Switch
                    id="sellers"
                    checked={notificationForm.sellers}
                    onCheckedChange={(v) => setNotificationForm((f) => ({ ...f, sellers: v }))}
                  />
                  <Label htmlFor="sellers">Sellers</Label>
                </div>
              </div>
              <Button
                className="w-full bg-blue-600 hover:bg-blue-700 text-white gap-2"
                disabled={notificationSending}
                onClick={sendNotification}
              >
                <Bell className="w-4 h-4" />
                {notificationSending ? "Sending…" : "Send Notification"}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Market insights: add/remove here → show/hide in app */}
        <TabsContent value="legal" className="mt-4">
          <Card className="border-slate-200 dark:border-slate-700">
            <CardHeader>
              <CardTitle>Terms of Service & Privacy Policy</CardTitle>
              <CardDescription>Content shown when users tap &quot;Terms of Service&quot; or &quot;Privacy Policy&quot; on the app login screen. Add or edit below; save to update the app.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {legalLoading ? (
                <p className="text-sm text-muted-foreground">Loading…</p>
              ) : (
                <>
                  <div className="space-y-2">
                    <Label>Terms of Service</Label>
                    <Textarea
                      value={legalContent.termsOfService}
                      onChange={(e) => setLegalContent((c) => ({ ...c, termsOfService: e.target.value }))}
                      placeholder="Enter full Terms of Service text. Shown when user taps the link on the login screen."
                      rows={8}
                      className="resize-y min-h-[160px]"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Privacy Policy</Label>
                    <Textarea
                      value={legalContent.privacyPolicy}
                      onChange={(e) => setLegalContent((c) => ({ ...c, privacyPolicy: e.target.value }))}
                      placeholder="Enter full Privacy Policy text. Shown when user taps the link on the login screen."
                      rows={8}
                      className="resize-y min-h-[160px]"
                    />
                  </div>
                  <Button onClick={saveLegal} disabled={legalSaving}>
                    {legalSaving ? "Saving…" : "Save Terms & Privacy"}
                  </Button>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="insights" className="mt-4">
          <Card className="border-none shadow-sm">
            <CardHeader>
              <CardTitle>Market Insights</CardTitle>
              <CardDescription>Items you add here appear in the app. When you remove an item, it is removed from the app.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {insightsLoading ? (
                <p className="text-sm text-muted-foreground">Loading…</p>
              ) : (
                <>
                  <div className="space-y-3">
                    {insights.map((item) => (
                      <div key={item.id} className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-900 rounded-lg">
                        <div className="flex flex-col gap-1 min-w-0 flex-1">
                          <div className="flex items-center gap-3">
                            <TrendingUp className="w-5 h-5 shrink-0 text-emerald-600" />
                            <span className="font-medium">{item.label}</span>
                          </div>
                          {item.content ? <p className="text-sm text-muted-foreground pl-8 line-clamp-2">{item.content}</p> : null}
                        </div>
                        <div className="flex items-center gap-2">
                          <Switch checked={item.enabled !== false} onCheckedChange={() => toggleInsight(item)} />
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-red-600 hover:text-red-700" onClick={() => removeInsight(item.id)} title="Remove from app">
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-2">
                    <Input placeholder="Title (required)" value={insightForm.label} onChange={(e) => setInsightForm((f) => ({ ...f, label: e.target.value }))} onKeyDown={(e) => e.key === "Enter" && addInsight()} />
                    <Textarea placeholder="Content (optional – shown below title in app)" value={insightForm.content} onChange={(e) => setInsightForm((f) => ({ ...f, content: e.target.value }))} rows={2} className="resize-none" />
                    <Button variant="outline" className="gap-2" onClick={addInsight}>
                      <Plus className="w-4 h-4" />
                      Add (shows in app)
                    </Button>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Banner add/edit dialog — scrollable form inside; reduced content height with internal scrollbar */}
      <Dialog open={bannerDialog.open} onOpenChange={(open) => {
        setBannerDialog((d) => ({ ...d, open }));
        if (!open) {
          setBannerCropDialogOpen(false);
          setBannerCropImage("");
          setBannerCroppedAreaPixels(null);
        }
      }}>
        <DialogContent className="max-w-md flex flex-col max-h-[90vh]">
          <DialogHeader className="shrink-0">
            <DialogTitle>{bannerDialog.edit ? "Edit banner" : "Add banner"}</DialogTitle>
            <DialogDescription>Shown in app with rounded corners. Use a tag (e.g. SPONSORED), title, description, and image. Upload from computer or paste image URL.</DialogDescription>
          </DialogHeader>
          <div className="overflow-y-auto overflow-x-hidden min-h-0 shrink py-4 pr-1 -mr-1 space-y-4" style={{ maxHeight: "50vh" }}>
            <div className="space-y-2">
              <Label>Tag (e.g. SPONSORED)</Label>
              <Input value={bannerForm.sponsoredTag} onChange={(e) => setBannerForm((f) => ({ ...f, sponsoredTag: e.target.value }))} placeholder="SPONSORED" />
            </div>
            <div className="space-y-2">
              <Label>Title</Label>
              <Input value={bannerForm.title} onChange={(e) => setBannerForm((f) => ({ ...f, title: e.target.value }))} placeholder="e.g. Global Logistics Summit 2026" />
            </div>
            <div className="space-y-2">
              <Label>Description (subtitle below title)</Label>
              <Textarea value={bannerForm.description} onChange={(e) => setBannerForm((f) => ({ ...f, description: e.target.value }))} placeholder="e.g. Join industry leaders in Dubai. Early bird tickets available." rows={2} className="resize-none" />
            </div>
            <div className="space-y-2">
              <Label>Background image</Label>
              <div className="flex gap-2">
                <Input value={bannerForm.imageUrl} onChange={(e) => setBannerForm((f) => ({ ...f, imageUrl: e.target.value }))} placeholder="Image URL or upload below" />
                <input ref={bannerImageInputRef} type="file" accept="image/*" className="hidden" onChange={onBannerImageFile} />
                <Button type="button" variant="outline" size="icon" className="shrink-0" disabled={bannerUploading} onClick={() => bannerImageInputRef.current?.click()} title="Upload from computer">
                  <Upload className="w-4 h-4" />
                </Button>
              </div>
              {bannerDialog.targetPage?.startsWith("onboarding") ? (
                <p className="text-xs text-muted-foreground">
                  Onboarding slots do not use dashboard cropping. To keep a consistent look in the app, upload images with aspect ratio
                  approximately <span className="font-medium">{ONBOARDING_TARGET_WIDTH}:{ONBOARDING_TARGET_HEIGHT}</span>.
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">Uploading from computer opens a crop tool first, so you can choose exactly what shows in the app.</p>
              )}
              {(bannerUploading || bannerCropPreparing) && (
                <p className="text-xs text-muted-foreground">
                  {bannerCropPreparing ? "Preparing image…" : "Uploading…"}
                </p>
              )}
              {bannerForm.imageUrl ? (() => {
                const previewAspect = getBannerCropAspect(bannerDialog.targetPage, bannerDialog.position);
                const isArtisanal = bannerDialog.targetPage === "artisanal";
                const isHome = bannerDialog.targetPage === "home";
                const isBuySell = bannerDialog.targetPage === "buy" || bannerDialog.targetPage === "sell";
                return (
                  <div className="mt-3 space-y-3">
                    <div
                      className="rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/40"
                      style={{ aspectRatio: String(previewAspect) }}
                    >
                      <img
                        src={bannerForm.imageUrl}
                        alt="Banner preview"
                        className="w-full h-full"
                        style={{
                          objectFit: bannerForm.fitMode,
                          objectPosition: `${50 + (bannerForm.offsetX / 2)}% ${50 + (bannerForm.offsetY / 2)}%`,
                          transform: `scale(${bannerForm.zoom})`,
                        }}
                        referrerPolicy="no-referrer"
                      />
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Preview matches: <span className="font-medium text-slate-700 dark:text-slate-200">{getBannerCropLabel(bannerDialog.targetPage, bannerDialog.position)}</span> (aspect {previewAspect.toFixed(2)}).
                    </p>
                    <div className="space-y-1">
                      <p className="text-[11px] text-muted-foreground">App-like live preview (updates instantly after crop/upload):</p>
                      <div
                        className={`relative overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950 ${isArtisanal ? "rounded-2xl" : "rounded-xl"}`}
                        style={{ aspectRatio: String(previewAspect) }}
                      >
                        <img
                          src={bannerForm.imageUrl}
                          alt="App-style banner preview"
                          className="w-full h-full"
                          style={{
                            objectFit: bannerForm.fitMode,
                            objectPosition: `${50 + (bannerForm.offsetX / 2)}% ${50 + (bannerForm.offsetY / 2)}%`,
                            transform: `scale(${bannerForm.zoom})`,
                          }}
                          referrerPolicy="no-referrer"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
                        <div className={`absolute inset-0 text-white ${isArtisanal ? "p-4" : "p-3"} flex flex-col justify-end`}>
                          {!!bannerForm.sponsoredTag && (
                            <span className="mb-2 inline-flex w-fit rounded-md bg-amber-400 px-2 py-1 text-[10px] font-semibold text-slate-900">
                              {bannerForm.sponsoredTag}
                            </span>
                          )}
                          <h3 className={`${isArtisanal ? "text-xl" : "text-base"} font-bold leading-tight`}>
                            {bannerForm.title || (isBuySell ? "Banner title" : "Preview title")}
                          </h3>
                          {!!bannerForm.description && (
                            <p className={`${isHome ? "text-xs" : "text-sm"} text-white/90 mt-1 line-clamp-2`}>
                              {bannerForm.description}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {bannerDialog.targetPage?.startsWith("onboarding") ? (
                        <span className="text-[11px] text-muted-foreground">Cropping is disabled for onboarding slots.</span>
                      ) : (
                        <>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="gap-2"
                            onClick={reopenBannerCropFromCurrentImage}
                            disabled={bannerUploading || bannerCropPreparing}
                          >
                            {bannerCropPreparing ? "Preparing..." : "Crop current image"}
                          </Button>
                          <span className="text-[11px] text-muted-foreground">
                            Works for AWS/pasted URLs too. Opens crop + zoom tool.
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                );
              })() : null}
            </div>
            <div className="space-y-2">
              <Label>Link URL (optional)</Label>
              <Input value={bannerForm.linkUrl} onChange={(e) => setBannerForm((f) => ({ ...f, linkUrl: e.target.value }))} placeholder="https://..." />
            </div>
            <div className="space-y-3 rounded-lg border border-slate-200 dark:border-slate-700 p-3">
              <Label className="text-sm font-medium">Image position controls</Label>
              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Quick presets</Label>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setBannerForm((f) => ({ ...f, fitMode: "cover", offsetX: 0, offsetY: 0, zoom: 1 }))}
                  >
                    Center
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setBannerForm((f) => ({ ...f, fitMode: "cover", offsetX: 0, offsetY: -70 }))}
                  >
                    Top
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setBannerForm((f) => ({ ...f, fitMode: "cover", offsetX: 0, offsetY: 70 }))}
                  >
                    Bottom
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setBannerForm((f) => ({ ...f, fitMode: "cover", offsetX: -70, offsetY: 0 }))}
                  >
                    Left
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setBannerForm((f) => ({ ...f, fitMode: "cover", offsetX: 70, offsetY: 0 }))}
                  >
                    Right
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setBannerForm((f) => ({ ...f, fitMode: "cover", zoom: 1.2 }))}
                  >
                    Zoom to fill
                  </Button>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant={bannerForm.fitMode === "cover" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setBannerForm((f) => ({ ...f, fitMode: "cover" }))}
                >
                  Cover
                </Button>
                <Button
                  type="button"
                  variant={bannerForm.fitMode === "contain" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setBannerForm((f) => ({ ...f, fitMode: "contain" }))}
                >
                  Contain
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setBannerForm((f) => ({ ...f, offsetX: 0, offsetY: 0, zoom: 1, fitMode: "cover" }))}
                >
                  Reset
                </Button>
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Position X ({Math.round(bannerForm.offsetX)}%)</Label>
                <Slider value={[bannerForm.offsetX]} min={-100} max={100} step={1} onValueChange={(v) => setBannerForm((f) => ({ ...f, offsetX: v[0] ?? 0 }))} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Position Y ({Math.round(bannerForm.offsetY)}%)</Label>
                <Slider value={[bannerForm.offsetY]} min={-100} max={100} step={1} onValueChange={(v) => setBannerForm((f) => ({ ...f, offsetY: v[0] ?? 0 }))} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Zoom ({bannerForm.zoom.toFixed(2)}x)</Label>
                <Slider value={[bannerForm.zoom]} min={0.5} max={3} step={0.01} onValueChange={(v) => setBannerForm((f) => ({ ...f, zoom: v[0] ?? 1 }))} />
              </div>
              <p className="text-[11px] text-muted-foreground">Use these controls to move image left/right/up/down and zoom without re-cropping.</p>
            </div>
            <div className="flex items-center gap-2">
              <Switch id="banner-active" checked={bannerForm.active} onCheckedChange={(v) => setBannerForm((f) => ({ ...f, active: v }))} />
              <Label htmlFor="banner-active">Active (show in app)</Label>
            </div>
          </div>
          <DialogFooter className="shrink-0">
            <Button variant="outline" onClick={() => setBannerDialog((d) => ({ ...d, open: false }))}>Cancel</Button>
            <Button onClick={saveBanner}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={bannerCropDialogOpen} onOpenChange={(open) => {
        setBannerCropDialogOpen(open);
        if (!open) {
          setBannerCropImage("");
          setBannerCroppedAreaPixels(null);
          setBannerCropFrameScale(0.95);
          setBannerCropContainerSize(null);
        }
      }}>
        <DialogContent className="max-w-3xl flex flex-col max-h-[92vh]">
          <DialogHeader>
            <DialogTitle>Crop banner image</DialogTitle>
            <DialogDescription>
              {getBannerCropLabel(bannerDialog.targetPage, bannerDialog.position)}. Adjust the crop and zoom, then upload the cropped image for this app slot.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 overflow-y-auto min-h-0">
            <div
              ref={bannerCropContainerRef}
              className="relative h-[50vh] min-h-[320px] rounded-xl overflow-hidden bg-slate-950"
              style={{ height: "50vh", minHeight: 320 }}
            >
              {bannerCropImage ? (
                <Cropper
                  image={bannerCropImage}
                  crop={bannerCrop}
                  zoom={bannerZoom}
                  onCropChange={setBannerCrop}
                  onZoomChange={setBannerZoom}
                  onCropComplete={onBannerCropComplete}
                  aspectRatio={getBannerCropAspect(bannerDialog.targetPage, bannerDialog.position)}
                  cropShape="rect"
                  showGrid={true}
                  objectFit="contain"
                  restrictPosition={false}
                  minZoom={1}
                  maxZoom={3}
                  mediaProps={{ crossOrigin: "anonymous", referrerPolicy: "no-referrer" }}
                />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center text-center text-sm text-slate-300 px-4">
                  No image loaded for crop preview. Re-open crop from a valid image URL or upload from computer.
                </div>
              )}
            </div>
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground">Zoom</Label>
              <Slider
                value={[bannerZoom]}
                min={0.6}
                max={3}
                step={0.01}
                onValueChange={(v) => setBannerZoom(v[0] ?? 1)}
              />
              <p className="text-[11px] text-muted-foreground">
                Zoom: {bannerZoom.toFixed(2)}x (supports zoom out)
              </p>
            </div>
            <p className="text-xs text-muted-foreground">
              Drag the crop rectangle and resize it from the edges (like phone photo crop). Then click <span className="font-medium">Apply crop & upload</span>.
            </p>
            {(() => {
              const tp = bannerDialog.targetPage;
              const sz = getBannerTargetSize(bannerDialog.targetPage, bannerDialog.position);
              const isOnboarding = tp.startsWith("onboarding");
              const isHome = tp === "home";
              const isBuy = tp === "buy";
              const isSell = tp === "sell";
              const isArtisanal = tp === "artisanal";
              const isSplash = tp === "splash";
              return (
                <div className="space-y-1">
                  <p className="text-[11px] text-muted-foreground">
                    Target app render size for this slot: <span className="font-medium">{sz.width} x {sz.height}</span> (ratio {getBannerCropAspect(bannerDialog.targetPage, bannerDialog.position).toFixed(2)}).
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Reference crop dimensions: <span className="font-medium">{sz.width}px</span> (width) × <span className="font-medium">{sz.height}px</span> (height).
                  </p>
                  {isOnboarding ? (
                    <p className="text-[11px] text-muted-foreground">
                      Onboarding: top band <span className="font-medium">cover</span> (~55% screen height). Reference crop: <span className="font-medium">{ONBOARDING_TARGET_WIDTH} × {ONBOARDING_TARGET_HEIGHT}</span> (match app band aspect).
                    </p>
                  ) : null}
                  {isSplash ? (
                    <p className="text-[11px] text-muted-foreground">
                      Splash formula: <span className="font-medium">full screen (width × height)</span>, image fit <span className="font-medium">cover</span>.
                    </p>
                  ) : null}
                  {isHome ? (
                    <p className="text-[11px] text-muted-foreground">
                      Home formula: card height scales by width ratio. Banner 1 = <span className="font-medium">((screenWidth − 32) × 195) / 358</span>, Banner 2 = <span className="font-medium">((screenWidth − 32) × 160) / 358</span>.
                    </p>
                  ) : null}
                  {isBuy ? (
                    <p className="text-[11px] text-muted-foreground">
                      Buy formula: banner height = <span className="font-medium">((screenWidth − 40) × 145) / 358</span>.
                    </p>
                  ) : null}
                  {isSell ? (
                    <p className="text-[11px] text-muted-foreground">
                      Sell formula: banner height = <span className="font-medium">((screenWidth − 40) × 145) / 358</span>.
                    </p>
                  ) : null}
                  {isArtisanal ? (
                    <p className="text-[11px] text-muted-foreground">
                      Artisanal formula: card width = <span className="font-medium">screenWidth − 42</span>; Banner 1 height = <span className="font-medium">(cardWidth × 195) / 358</span>, Banner 2 height = <span className="font-medium">(cardWidth × 208) / 358</span>.
                    </p>
                  ) : null}
                </div>
              );
            })()}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBannerCropDialogOpen(false)}>Cancel</Button>
            <Button variant="outline" onClick={useBannerImageUrlAsIs} disabled={bannerUploading}>
              Use URL as-is
            </Button>
            <Button onClick={applyBannerCrop} disabled={bannerUploading}>
              {bannerUploading ? "Uploading..." : "Apply crop & upload"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Video add/edit dialog with chapters — scrollable body */}
      <Dialog open={videoDialog.open} onOpenChange={(open) => setVideoDialog((d) => ({ ...d, open }))}>
        <DialogContent className="max-w-lg flex flex-col max-h-[90vh]">
          <DialogHeader>
            <DialogTitle>{videoDialog.edit ? "Edit video" : "Add video"}</DialogTitle>
            <DialogDescription>Video plays in the app. Add chapters so users can tap to start from that second.</DialogDescription>
          </DialogHeader>
          <div className="overflow-y-auto overflow-x-hidden min-h-0 flex-1 py-4 pr-2 -mr-2 space-y-4" style={{ maxHeight: "60vh" }}>
            <div className="space-y-2">
              <Label>Title</Label>
              <Input value={videoForm.title} onChange={(e) => setVideoForm((f) => ({ ...f, title: e.target.value }))} placeholder="e.g. L1 Safety Fundamentals" />
            </div>
            <div className="space-y-2">
              <Label>Video URL</Label>
              <Input value={videoForm.url} onChange={(e) => setVideoForm((f) => ({ ...f, url: e.target.value }))} placeholder="https://..." />
            </div>
            <div className="space-y-2">
              <Label>Description</Label>
              <Textarea value={videoForm.description} onChange={(e) => setVideoForm((f) => ({ ...f, description: e.target.value }))} rows={2} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Subtitle / module</Label>
                <Input value={videoForm.subtitle} onChange={(e) => setVideoForm((f) => ({ ...f, subtitle: e.target.value }))} placeholder="e.g. ASM TRAINING" />
              </div>
              <div className="space-y-2">
                <Label>Duration</Label>
                <Input value={videoForm.duration} onChange={(e) => setVideoForm((f) => ({ ...f, duration: e.target.value }))} placeholder="e.g. 12 Mins" />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Chapters (tap in app to start from this second)</Label>
              {videoForm.chapters.map((ch, idx) => (
                <div key={idx} className="flex gap-2 items-center">
                  <Input placeholder="Label" value={ch.label} onChange={(e) => updateChapter(idx, "label", e.target.value)} className="flex-1" />
                  <Input type="number" min={0} step={0.01} placeholder="Sec" value={ch.startSec} onChange={(e) => { const v = parseFloat(e.target.value); updateChapter(idx, "startSec", Number.isFinite(v) ? v : 0); }} className="w-20" />
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-red-600" onClick={() => removeChapter(idx)}><Trash2 className="w-4 h-4" /></Button>
                </div>
              ))}
              <Button variant="outline" size="sm" className="gap-1" onClick={addChapter}><Plus className="w-3 h-3" /> Add chapter</Button>
            </div>
          </div>
          <DialogFooter className="shrink-0">
            <Button variant="outline" onClick={() => setVideoDialog((d) => ({ ...d, open: false }))}>Cancel</Button>
            <Button onClick={saveVideo}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
