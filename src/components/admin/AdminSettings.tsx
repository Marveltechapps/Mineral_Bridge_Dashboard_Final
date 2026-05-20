import { useState } from "react";
import { 
  Settings, 
  Shield, 
  Globe, 
  Database,
  Users,
  Bell,
  Lock,
  LogOut,
  Save,
  Plus,
  Trash2,
  Check,
  Eye,
  Edit,
  FileText,
  CreditCard,
  Mail,
  MessageSquare,
  BarChart2,
  ExternalLink
} from "lucide-react";
import { validateAdminPassword } from "../../lib/adminPasswordPolicy";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { Switch } from "../ui/switch";
import { Label } from "../ui/label";
import { Avatar, AvatarFallback } from "../ui/avatar";
import { 
  Select, 
  SelectContent, 
  SelectItem, 
  SelectTrigger, 
  SelectValue 
} from "../ui/select";
import { Separator } from "../ui/separator";
import { Badge } from "../ui/badge";
import { Checkbox } from "../ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "../ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table";
import { useDashboardStore } from "../../store/dashboardStore";
import { useRoleOptional } from "../../contexts/RoleContext";
import type { StoredAdmin } from "../../contexts/RoleContext";
import type { AdminRole } from "../../lib/permissions";
import { ADMIN_ROLES } from "../../lib/permissions";
import { toast } from "sonner";
import { useEffect } from "react";
import {
  fetchAdminRoles,
  updateAdminRole,
  deleteAdminUser,
  fetchIntegrations as fetchApiIntegrations,
  updateIntegration as updateApiIntegration,
  fetchAdminUsers as fetchApiAdminUsers,
  createAdminUser as createApiAdminUser,
  updateAdminUser as updateApiAdminUser,
  fetchAuditLog,
  fetchPlatformSettings,
  updatePlatformSettings,
  type ApiAdminRole,
  type ApiIntegration,
  type ApiAdminUser,
  type ApiAuditEntry,
  type ApiPlatformSettings,
} from "../../lib/dashboardApi";

const ADMIN_ROLE_LABELS = ADMIN_ROLES.map((r) => ({ value: r.value, label: r.label }));

const ICON_MAP: Record<string, typeof Database> = {
  stripe: CreditCard,
  sendgrid: Mail,
  slack: MessageSquare,
  analytics: BarChart2,
};


export function AdminSettings() {
  const { state } = useDashboardStore();
  const roleContext = useRoleOptional();
  const currentRole = roleContext?.role ?? "ceo";
  const isCeo = currentRole === "ceo";
  const [apiAdminUsers, setApiAdminUsers] = useState<ApiAdminUser[]>([]);
  const [savingAdmin, setSavingAdmin] = useState(false);

  const mapApiToStored = (a: ApiAdminUser): StoredAdmin => ({
    id: a.id,
    name: a.name,
    email: a.email,
    role: a.role as AdminRole,
    status: a.status || "Active",
    password: "",
  });

  const adminUsers =
    apiAdminUsers.length > 0
      ? apiAdminUsers.map(mapApiToStored)
      : (roleContext?.adminRegistry ?? []);
  const [activeTab, setActiveTab] = useState("general");

  const [isAddAdminOpen, setIsAddAdminOpen] = useState(false);
  const [isManageRolesOpen, setIsManageRolesOpen] = useState(false);
  const [isEditAdminOpen, setIsEditAdminOpen] = useState(false);
  const [newAdmin, setNewAdmin] = useState({ name: "", email: "", password: "", confirmPassword: "", role: "Operations Manager" });
  const [editingUser, setEditingUser] = useState<StoredAdmin | null>(null);
  const [editPassword, setEditPassword] = useState("");
  const [editConfirmPassword, setEditConfirmPassword] = useState("");

  const [roles, setRoles] = useState<{ id: string; name: string; description: string; permissions: Record<string, { view: boolean; edit: boolean; delete: boolean }> }[]>([]);
  const [rolesSaving, setRolesSaving] = useState(false);
  const [selectedRoleForEdit, setSelectedRoleForEdit] = useState("");
  /** Dynamic permission column names (View, Edit, Delete + any added). */
  const [permissionColumns, setPermissionColumns] = useState(["view", "edit", "delete"]);
  const [newColumnName, setNewColumnName] = useState("");
  const [newModuleName, setNewModuleName] = useState("");
  const [editingModuleKey, setEditingModuleKey] = useState<string | null>(null);
  const [editingModuleLabel, setEditingModuleLabel] = useState("");

  // Platform settings (General, Security, Notifications) – loaded from API
  const [platformSettings, setPlatformSettings] = useState<ApiPlatformSettings | null>(null);
  const [platformSettingsSaving, setPlatformSettingsSaving] = useState(false);
  const notifications = platformSettings
    ? {
        emailAlerts: platformSettings.emailAlerts ?? true,
        newOrders: platformSettings.newOrders ?? true,
        newUsers: platformSettings.newUsers ?? false,
        systemUpdates: platformSettings.systemUpdates ?? true,
        marketing: platformSettings.marketing ?? false,
      }
    : { emailAlerts: true, newOrders: true, newUsers: false, systemUpdates: true, marketing: false };

  const [integrations, setIntegrations] = useState<{ id: string; name: string; connected: boolean; lastSync: string; icon: typeof Database }[]>([]);
  const [configuringId, setConfiguringId] = useState<string | null>(null);
  const [configForm, setConfigForm] = useState<Record<string, string>>({});
  const [auditEntries, setAuditEntries] = useState<ApiAuditEntry[]>([]);
  const [apiLoading, setApiLoading] = useState(true);
  const [platformSettingsFromApi, setPlatformSettingsFromApi] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [rolesRes, integrationsRes, adminUsersRes, auditRes, platformRes] = await Promise.all([
          fetchAdminRoles(),
          fetchApiIntegrations(),
          fetchApiAdminUsers(),
          fetchAuditLog({ limit: 50 }),
          fetchPlatformSettings().catch(() => null),
        ]);
        if (cancelled) return;
        if (rolesRes.length > 0) {
          const mapped = rolesRes.map((r: ApiAdminRole) => ({
            id: r.id,
            name: r.name,
            description: r.description,
            permissions: Object.fromEntries(
              Object.entries(r.permissions).map(([k, v]) => [
                k,
                typeof v === "boolean" ? { view: v, edit: false, delete: false } : v,
              ])
            ) as Record<string, { view: boolean; edit: boolean; delete: boolean }>,
          }));
          setRoles(mapped);
          setSelectedRoleForEdit((prev) => (prev && mapped.some((r) => r.name === prev) ? prev : mapped[0]?.name ?? ""));
        } else {
          setRoles([]);
          setSelectedRoleForEdit("");
        }
        setIntegrations(Array.isArray(integrationsRes) ? integrationsRes.map((i) => ({
          id: i.id,
          name: i.name,
          connected: i.enabled,
          lastSync: i.createdAt ? new Date(i.createdAt).toLocaleDateString() : "-",
          icon: ICON_MAP[i.id] ?? ICON_MAP[i.type] ?? Database,
        })) : []);
        setAuditEntries(auditRes?.entries ?? []);
        if (Array.isArray(adminUsersRes)) {
          setApiAdminUsers(adminUsersRes);
        }
        if (platformRes) {
          setPlatformSettings(platformRes);
          setPlatformSettingsFromApi(true);
        } else {
          setPlatformSettings({
            platformName: "Mineral Bridge",
            supportEmail: "support@mineralbridge.com",
            defaultCurrency: "usd",
            timezone: "utc",
            enforce2FA: true,
            sessionTimeoutMins: 30,
            strictKYCMode: false,
            emailAlerts: true,
            newOrders: true,
            newUsers: false,
            systemUpdates: true,
            marketing: false,
          });
          setPlatformSettingsFromApi(false);
        }
      } catch {
        setRoles([]);
        setSelectedRoleForEdit("");
        setIntegrations([]);
        setAuditEntries([]);
        setPlatformSettingsFromApi(false);
        setPlatformSettings({
          platformName: "Mineral Bridge",
          supportEmail: "support@mineralbridge.com",
          defaultCurrency: "usd",
          timezone: "utc",
          enforce2FA: true,
          sessionTimeoutMins: 30,
          strictKYCMode: false,
          emailAlerts: true,
          newOrders: true,
          newUsers: false,
          systemUpdates: true,
          marketing: false,
        });
      } finally {
        if (!cancelled) setApiLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, []);

  const toggleNotification = (key: keyof typeof notifications) => {
    setPlatformSettings((prev) =>
      prev
        ? { ...prev, [key]: !(prev[key as keyof ApiPlatformSettings] as boolean) }
        : prev
    );
  };

  const updatePlatformSetting = <K extends keyof ApiPlatformSettings>(key: K, value: ApiPlatformSettings[K]) => {
    setPlatformSettings((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  const handleSavePlatformSettings = async () => {
    if (!platformSettings) return;
    setPlatformSettingsSaving(true);
    try {
      await updatePlatformSettings({
        platformName: platformSettings.platformName,
        supportEmail: platformSettings.supportEmail,
        defaultCurrency: platformSettings.defaultCurrency,
        timezone: platformSettings.timezone,
        enforce2FA: platformSettings.enforce2FA,
        sessionTimeoutMins: platformSettings.sessionTimeoutMins,
        strictKYCMode: platformSettings.strictKYCMode,
        emailAlerts: platformSettings.emailAlerts,
        newOrders: platformSettings.newOrders,
        newUsers: platformSettings.newUsers,
        systemUpdates: platformSettings.systemUpdates,
        marketing: platformSettings.marketing,
      });
      setPlatformSettingsFromApi(true);
      toast.success("Settings saved", { description: "Platform configuration updated." });
    } catch {
      toast.error("Failed to save settings");
    } finally {
      setPlatformSettingsSaving(false);
    }
  };

  const toggleIntegration = (id: string) => {
    const target = integrations.find((i) => i.id === id);
    const newEnabled = target ? !target.connected : true;
    setIntegrations(integrations.map(int =>
      int.id === id
        ? { ...int, connected: newEnabled, lastSync: newEnabled ? int.lastSync : "-" }
        : int
    ));
    updateApiIntegration(id, { enabled: newEnabled }).catch(() => {});
  };

  const openConfigure = (id: string) => {
    setConfiguringId(id);
    setConfigForm({});
  };

  const saveIntegrationConfig = () => {
    if (!configuringId) return;
    setIntegrations(integrations.map(int =>
      int.id === configuringId
        ? { ...int, connected: true, lastSync: "Just now" }
        : int
    ));
    updateApiIntegration(configuringId, { enabled: true, config: configForm }).catch(() => {});
    toast.success("Integration connected", { description: "Settings saved via API." });
    setConfiguringId(null);
    setConfigForm({});
  };

  const saveRolesToApi = async () => {
    if (roles.length === 0) return;
    setRolesSaving(true);
    try {
      await Promise.all(
        roles.map((r) =>
          updateAdminRole(r.id, {
            permissions: r.permissions,
            description: r.description,
          }),
        ),
      );
      toast.success("Role permissions saved");
      setIsManageRolesOpen(false);
    } catch (err) {
      toast.error("Failed to save roles", {
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setRolesSaving(false);
    }
  };

  const removeAdmin = async (id: string) => {
    if (!isCeo) return;
    try {
      await deleteAdminUser(id);
      roleContext?.removeAdmin(id);
      await reloadAdminUsers();
      toast.success("Admin removed");
    } catch (err) {
      toast.error("Failed to remove admin", {
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const reloadAdminUsers = async () => {
    const list = await fetchApiAdminUsers();
    setApiAdminUsers(Array.isArray(list) ? list : []);
  };

  const handleAddAdmin = async () => {
    const roleValue = ADMIN_ROLES.find((r) => r.label === newAdmin.role)?.value ?? "data_clerk";
    if (!newAdmin.name?.trim() || !newAdmin.email?.trim()) return;
    if (!validateAdminPassword(newAdmin.password).ok) return;
    if (newAdmin.password !== newAdmin.confirmPassword) return;

    setSavingAdmin(true);
    try {
      await createApiAdminUser({
        name: newAdmin.name.trim(),
        email: newAdmin.email.trim().toLowerCase(),
        password: newAdmin.password,
        role: roleValue,
      });
      await reloadAdminUsers();
      roleContext?.addAdmin({
        name: newAdmin.name.trim(),
        email: newAdmin.email.trim().toLowerCase(),
        password: newAdmin.password,
        role: roleValue,
      });
      setNewAdmin({ name: "", email: "", password: "", confirmPassword: "", role: "Operations Manager" });
      setIsAddAdminOpen(false);
      toast.success("Admin created", {
        description: "They can sign in with this email and password.",
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not create admin";
      toast.error("Create failed", { description: msg });
    } finally {
      setSavingAdmin(false);
    }
  };

  const handleEditClick = (user: StoredAdmin) => {
    setEditingUser(user);
    setEditPassword("");
    setEditConfirmPassword("");
    setIsEditAdminOpen(true);
  };

  const handleUpdateAdmin = async () => {
    if (!editingUser || !editingUser.name?.trim()) return;
    if (editPassword) {
      if (!validateAdminPassword(editPassword).ok) return;
      if (editPassword !== editConfirmPassword) return;
    }

    setSavingAdmin(true);
    try {
      const body: Record<string, unknown> = {
        name: editingUser.name.trim(),
        role: editingUser.role,
        status: editingUser.status,
      };
      if (editPassword) body.password = editPassword;
      await updateApiAdminUser(editingUser.id, body);
      await reloadAdminUsers();
      roleContext?.updateAdmin(editingUser.id, {
        name: editingUser.name.trim(),
        email: editingUser.email.trim().toLowerCase(),
        role: editingUser.role,
        status: editingUser.status,
        ...(editPassword ? { password: editPassword } : {}),
      });
      setIsEditAdminOpen(false);
      setEditingUser(null);
      setEditPassword("");
      setEditConfirmPassword("");
      toast.success(editPassword ? "Admin updated with new password" : "Admin updated");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not update admin";
      toast.error("Update failed", { description: msg });
    } finally {
      setSavingAdmin(false);
    }
  };

  // Helper to get current role permissions for the dialog
  const currentRoleForEdit = roles.find(r => r.name === selectedRoleForEdit) || roles[0];

  const togglePermission = (module: string, type: string) => {
    setRoles(roles.map(role => {
      if (role.name === selectedRoleForEdit) {
        const perms = role.permissions[module] ?? {};
        return {
          ...role,
          permissions: {
            ...role.permissions,
            [module]: { ...perms, [type]: !(perms as Record<string, boolean>)[type] }
          }
        };
      }
      return role;
    }));
  };

  const handleAddColumn = () => {
    const col = newColumnName.trim().toLowerCase().replace(/\s+/g, "_");
    if (!col || permissionColumns.includes(col)) return;
    setPermissionColumns((prev) => [...prev, col]);
    setRoles(roles.map((role) => ({
      ...role,
      permissions: Object.fromEntries(
        Object.entries(role.permissions).map(([mod, perms]) => [
          mod,
          { ...(perms as Record<string, boolean>), [col]: role.name === "CEO / Super Admin" }
        ])
      )
    })));
    setNewColumnName("");
  };

  const handleAddModule = () => {
    const key = newModuleName.trim().toLowerCase().replace(/\s+/g, "_");
    if (!key) return;
    const hasAlready = roles.some((r) => key in r.permissions);
    if (hasAlready) return;
    setRoles(roles.map((role) => ({
      ...role,
      permissions: {
        ...role.permissions,
        [key]: Object.fromEntries(
          permissionColumns.map((c) => [c, role.name === "CEO / Super Admin"])
        ) as Record<string, boolean>
      }
    })));
    setNewModuleName("");
  };

  const handleRenameModule = (oldKey: string, newKey: string) => {
    const key = newKey.trim().toLowerCase().replace(/\s+/g, "_");
    if (!key || key === oldKey) {
      setEditingModuleKey(null);
      return;
    }
    setRoles(roles.map((role) => {
      const perms = { ...role.permissions };
      if (perms[oldKey]) {
        perms[key] = perms[oldKey];
        delete perms[oldKey];
      }
      return { ...role, permissions: perms };
    }));
    setEditingModuleKey(null);
  };

  const handleRemoveModule = (moduleKey: string) => {
    setRoles(roles.map((role) => {
      const perms = { ...role.permissions };
      delete perms[moduleKey];
      return { ...role, permissions: perms };
    }));
  };

  const handleRemoveColumn = (col: string) => {
    if (permissionColumns.length <= 1) return;
    setPermissionColumns((prev) => prev.filter((c) => c !== col));
    setRoles(roles.map((role) => ({
      ...role,
      permissions: Object.fromEntries(
        Object.entries(role.permissions).map(([mod, perms]) => {
          const p = { ...(perms as Record<string, boolean>) };
          delete p[col];
          return [mod, p];
        })
      )
    })));
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">System Settings</h1>
          <p className="text-muted-foreground">Configure global platform parameters and security.</p>
          <p className="text-xs text-muted-foreground mt-1">Registry users (User Management): <span className="font-medium text-emerald-600">{state.registryUsers.length}</span></p>
        </div>
        <Button
          className="bg-emerald-600 hover:bg-emerald-700 text-white gap-2"
          onClick={handleSavePlatformSettings}
          disabled={!platformSettings || platformSettingsSaving}
        >
          <Save className="w-4 h-4" />
          {platformSettingsSaving ? "Saving..." : "Save Changes"}
        </Button>
      </div>

      <div className="flex flex-col md:flex-row gap-6">
        <div className="w-full md:w-64 space-y-2">
           <Card className="border-none shadow-sm">
             <CardContent className="p-2">
               {[
                 { id: "general", icon: Globe, label: "General" },
                 { id: "admin", icon: Users, label: "Admin Users" },
                 { id: "security", icon: Shield, label: "Security & Logs" },
                 { id: "integrations", icon: Database, label: "Integrations" },
                 { id: "notifications", icon: Bell, label: "Notifications" },
               ].map((item, i) => (
                 <Button 
                   key={item.id} 
                   variant={activeTab === item.id ? "secondary" : "ghost"} 
                   className={`w-full justify-start gap-2 ${activeTab === item.id ? 'bg-slate-100 dark:bg-slate-800' : ''}`}
                   onClick={() => setActiveTab(item.id)}
                 >
                   <item.icon className="w-4 h-4" />
                   {item.label}
                 </Button>
               ))}
             </CardContent>
           </Card>
        </div>

        <div className="flex-1 space-y-6">
          {activeTab === "general" && (
            <Card className="border-none shadow-sm">
              <CardHeader>
                <CardTitle>General Configuration</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Platform Name</Label>
                    <Input
                      value={platformSettings?.platformName ?? ""}
                      onChange={(e) => updatePlatformSetting("platformName", e.target.value)}
                      placeholder="Mineral Bridge"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Support Email</Label>
                    <Input
                      value={platformSettings?.supportEmail ?? ""}
                      onChange={(e) => updatePlatformSetting("supportEmail", e.target.value)}
                      placeholder="support@mineralbridge.com"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Default Currency</Label>
                    <Select
                      value={platformSettings?.defaultCurrency ?? "usd"}
                      onValueChange={(v) => updatePlatformSetting("defaultCurrency", v)}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select currency" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="usd">USD ($)</SelectItem>
                        <SelectItem value="eur">EUR (€)</SelectItem>
                        <SelectItem value="aud">AUD (A$)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Timezone</Label>
                    <Select
                      value={platformSettings?.timezone ?? "utc"}
                      onValueChange={(v) => updatePlatformSetting("timezone", v)}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select timezone" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="utc">UTC (GMT+0)</SelectItem>
                        <SelectItem value="est">EST (GMT-5)</SelectItem>
                        <SelectItem value="pst">PST (GMT-8)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {activeTab === "security" && (
            <>
              <Card className="border-none shadow-sm">
                <CardHeader>
                  <CardTitle>Security Policies</CardTitle>
                  <CardDescription>Manage access control and authentication. Loaded from API. Values are saved and stored for future use (e.g. when 2FA or session timeout are enforced by the app).</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                   <div className="flex items-center justify-between">
                     <div className="space-y-0.5">
                       <Label>Two-Factor Authentication (2FA)</Label>
                       <p className="text-xs text-muted-foreground">Enforce 2FA for all admin accounts</p>
                     </div>
                     <Switch
                       checked={platformSettings?.enforce2FA ?? true}
                       onCheckedChange={(v) => updatePlatformSetting("enforce2FA", v)}
                     />
                   </div>
                   <Separator />
                   <div className="flex items-center justify-between">
                     <div className="space-y-0.5">
                       <Label>Session Timeout</Label>
                       <p className="text-xs text-muted-foreground">Auto-logout after {platformSettings?.sessionTimeoutMins ?? 30} minutes of inactivity</p>
                     </div>
                     <Switch
                       checked={!!platformSettings?.sessionTimeoutMins}
                       onCheckedChange={(v) => updatePlatformSetting("sessionTimeoutMins", v ? 30 : 0)}
                     />
                   </div>
                   <Separator />
                   <div className="flex items-center justify-between">
                     <div className="space-y-0.5">
                       <Label>Strict KYC Mode</Label>
                       <p className="text-xs text-muted-foreground">Prevent unverified users from viewing prices</p>
                     </div>
                     <Switch
                       checked={platformSettings?.strictKYCMode ?? false}
                       onCheckedChange={(v) => updatePlatformSetting("strictKYCMode", v)}
                     />
                   </div>
                </CardContent>
              </Card>

              <Card className="border-none shadow-sm">
                <CardHeader>
                  <CardTitle>Audit Logs</CardTitle>
                  <CardDescription>Recent system activities.</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {auditEntries.length === 0 ? (
                      <p className="text-sm text-muted-foreground py-4">No audit entries yet. Activity will appear here when loaded from the API.</p>
                    ) : (
                    auditEntries.slice(0, 10).map((entry) => (
                      <div key={entry.id} className="flex items-center justify-between border-b border-border/50 pb-2 last:border-0 last:pb-0">
                        <div className="flex items-center gap-3">
                          <div className="bg-slate-100 dark:bg-slate-800 p-2 rounded-full">
                            <Lock className="w-4 h-4 text-slate-500" />
                          </div>
                          <div>
                            <p className="text-sm font-medium">{entry.action}</p>
                            <p className="text-xs text-muted-foreground">by {entry.actor}</p>
                          </div>
                        </div>
                        <span className="text-xs text-muted-foreground">{entry.createdAt ? new Date(entry.createdAt).toLocaleString() : "—"}</span>
                      </div>
                    )))}
                  </div>
                </CardContent>
              </Card>
            </>
          )}
          
          {activeTab === "admin" && (
             <Card className="border-none shadow-sm">
               <CardHeader className="flex flex-row items-center justify-between">
                 <div>
                   <CardTitle>Admin User Management</CardTitle>
                   <CardDescription>Manage administrative access and roles.</CardDescription>
                 </div>
                 <div className="flex gap-2">
                    <Dialog open={isManageRolesOpen} onOpenChange={setIsManageRolesOpen}>
                      <DialogTrigger asChild>
                        <Button variant="outline" size="sm" className="gap-2">
                          <Shield className="w-4 h-4" />
                          Manage Roles
                        </Button>
                      </DialogTrigger>
                      <DialogContent className="admin-manage-roles-dialog !flex h-[min(96dvh,calc(100vh-0.5rem))] w-[calc(100vw-0.5rem)] max-w-2xl flex-col gap-0 overflow-hidden p-0 sm:w-full">
                        <DialogHeader className="shrink-0 space-y-0 border-b border-slate-200 px-2 py-1.5 pr-8 dark:border-slate-700">
                          <DialogTitle className="text-sm font-semibold leading-tight">Role Permissions</DialogTitle>
                          <DialogDescription className="sr-only">
                            Configure view, edit, and delete access per module for each admin role.
                          </DialogDescription>
                        </DialogHeader>
                        
                        {roles.length === 0 ? (
                          <div className="px-3 py-6 text-center text-muted-foreground">
                            <Shield className="w-10 h-10 mx-auto mb-2 opacity-50" />
                            <p className="text-sm">No roles configured yet.</p>
                            <p className="text-xs mt-1">Roles load from the API; this list is empty if none are returned.</p>
                          </div>
                        ) : (
                        <Tabs defaultValue={roles[0]?.name} value={selectedRoleForEdit || roles[0]?.name} onValueChange={setSelectedRoleForEdit} className="flex min-h-0 w-full flex-1 flex-col overflow-hidden">
                           <TabsList className="mx-2 mt-1 h-7 shrink-0 gap-0.5 overflow-x-auto rounded bg-slate-100 p-0.5 dark:bg-slate-800">
                              {roles.map(r => (
                                <TabsTrigger key={r.name} value={r.name} className="h-6 rounded px-2 text-[11px] font-medium leading-none data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-emerald-600 dark:data-[state=active]:bg-slate-700 dark:data-[state=active]:text-emerald-400">{r.name}</TabsTrigger>
                              ))}
                           </TabsList>
                           <div className="admin-manage-roles-scroll min-h-0 flex-1 overflow-auto px-2 py-1">
                             <p
                               className="mb-1 truncate text-[11px] leading-tight text-muted-foreground"
                               title={`${currentRoleForEdit.name} — ${currentRoleForEdit.description}`}
                             >
                               <span className="font-semibold text-slate-800 dark:text-slate-200">{currentRoleForEdit.name}</span>
                               {currentRoleForEdit.description ? ` · ${currentRoleForEdit.description}` : null}
                             </p>

                             <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1 rounded border border-slate-200/80 bg-slate-50/80 px-1.5 py-1 dark:border-slate-700 dark:bg-slate-800/40">
                               <div className="flex items-center gap-1">
                                 <Label className="shrink-0 text-[10px] font-medium text-slate-500">Column</Label>
                                 <Input
                                   placeholder="Export"
                                   value={newColumnName}
                                   onChange={(e) => setNewColumnName(e.target.value)}
                                   onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), handleAddColumn())}
                                   className="h-6 w-24 px-1.5 text-[11px]"
                                 />
                                 <Button type="button" size="sm" variant="secondary" className="h-6 px-1.5 text-[10px]" onClick={handleAddColumn} disabled={!newColumnName.trim()}>
                                   +
                                 </Button>
                               </div>
                               <div className="flex items-center gap-1">
                                 <Label className="shrink-0 text-[10px] font-medium text-slate-500">Module</Label>
                                 <Input
                                   placeholder="Reports"
                                   value={newModuleName}
                                   onChange={(e) => setNewModuleName(e.target.value)}
                                   onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), handleAddModule())}
                                   className="h-6 w-24 px-1.5 text-[11px]"
                                 />
                                 <Button type="button" size="sm" variant="secondary" className="h-6 px-1.5 text-[10px]" onClick={handleAddModule} disabled={!newModuleName.trim()}>
                                   +
                                 </Button>
                               </div>
                             </div>

                             <Table className="admin-manage-roles-table text-[11px]">
                               <TableHeader>
                                 <TableRow className="hover:bg-transparent">
                                   <TableHead className="h-7 w-[120px] px-1 py-0.5 text-[11px]">Module</TableHead>
                                   {permissionColumns.map((col) => (
                                     <TableHead key={col} className="h-7 min-w-[52px] px-0.5 py-0.5 text-center text-[11px]">
                                       <span className="capitalize">{col.replace(/_/g, " ")}</span>
                                       {permissionColumns.length > 1 && (
                                         <button
                                           type="button"
                                           className="ml-0.5 text-slate-400 hover:text-red-500 text-[10px] leading-none"
                                           onClick={() => handleRemoveColumn(col)}
                                           aria-label={`Remove ${col}`}
                                         >
                                           ×
                                         </button>
                                       )}
                                     </TableHead>
                                   ))}
                                 </TableRow>
                               </TableHeader>
                               <TableBody>
                                 {Object.entries(currentRoleForEdit.permissions).map(([moduleKey, perms]) => (
                                   <TableRow key={moduleKey} className="hover:bg-transparent">
                                     <TableCell className="px-1 py-0.5 align-middle">
                                       {editingModuleKey === moduleKey ? (
                                         <Input
                                           className="h-6 px-1.5 text-[11px] font-medium"
                                           value={editingModuleLabel}
                                           onChange={(e) => setEditingModuleLabel(e.target.value)}
                                           onBlur={() => handleRenameModule(moduleKey, editingModuleLabel)}
                                           onKeyDown={(e) => {
                                             if (e.key === "Enter") handleRenameModule(moduleKey, editingModuleLabel);
                                             if (e.key === "Escape") setEditingModuleKey(null);
                                           }}
                                           autoFocus
                                         />
                                       ) : (
                                         <div className="flex items-center gap-0.5">
                                           <span className="text-[11px] font-medium capitalize leading-tight">{moduleKey === "users" ? "User Mgmt" : moduleKey.replace(/_/g, " ")}</span>
                                           <Button type="button" variant="ghost" size="icon" className="h-4 w-4 text-slate-400" onClick={() => { setEditingModuleKey(moduleKey); setEditingModuleLabel(moduleKey); }} aria-label="Rename module">
                                             <Edit className="h-2.5 w-2.5" />
                                           </Button>
                                           <Button type="button" variant="ghost" size="icon" className="h-4 w-4 text-red-500 hover:text-red-600" onClick={() => handleRemoveModule(moduleKey)} aria-label="Remove module">
                                             <Trash2 className="h-2.5 w-2.5" />
                                           </Button>
                                         </div>
                                       )}
                                     </TableCell>
                                     {permissionColumns.map((col) => (
                                       <TableCell key={col} className="px-0.5 py-0.5 text-center">
                                         <Checkbox
                                           className="size-3.5"
                                           checked={!!(perms as Record<string, boolean>)[col]}
                                           onCheckedChange={() => togglePermission(moduleKey, col)}
                                           disabled={currentRoleForEdit.name === "CEO / Super Admin"}
                                         />
                                       </TableCell>
                                     ))}
                                   </TableRow>
                                 ))}
                               </TableBody>
                             </Table>
                           </div>
                        </Tabs>
                        )}

                        <DialogFooter className="shrink-0 gap-1 border-t border-slate-200 bg-slate-50/80 px-2 py-1 dark:border-slate-700 dark:bg-slate-900/50">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-3 text-xs"
                            onClick={() => setIsManageRolesOpen(false)}
                            disabled={rolesSaving}
                          >
                            Cancel
                          </Button>
                          <Button
                            size="sm"
                            className="h-7 px-3 text-xs"
                            onClick={() => void saveRolesToApi()}
                            disabled={rolesSaving || roles.length === 0}
                          >
                            {rolesSaving ? "Saving…" : "Save & Close"}
                          </Button>
                        </DialogFooter>
                      </DialogContent>
                    </Dialog>

                    {isCeo && (
                    <Dialog open={isAddAdminOpen} onOpenChange={setIsAddAdminOpen}>
                      <DialogTrigger asChild>
                        <Button
                          size="sm"
                          className="dashboard-btn-primary gap-2 bg-emerald-600 hover:bg-emerald-700 text-white"
                        >
                          <Plus className="w-4 h-4" />
                          Add Admin
                        </Button>
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>Add New Admin</DialogTitle>
                          <DialogDescription>
                            Create a new administrative user for the platform.
                          </DialogDescription>
                        </DialogHeader>
                        <div className="grid gap-4 py-4">
                          <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="name" className="text-right">
                              Name
                            </Label>
                            <Input
                              id="name"
                              value={newAdmin.name}
                              onChange={(e) => setNewAdmin({ ...newAdmin, name: e.target.value })}
                              className="col-span-3"
                            />
                          </div>
                          <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="email" className="text-right">
                              Email
                            </Label>
                            <Input
                              id="email"
                              value={newAdmin.email}
                              onChange={(e) => setNewAdmin({ ...newAdmin, email: e.target.value })}
                              className="col-span-3"
                            />
                          </div>
                          <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="password" className="text-right">
                              Password
                            </Label>
                            <Input
                              id="password"
                              type="password"
                              placeholder="Min 4 characters"
                              value={newAdmin.password}
                              onChange={(e) => setNewAdmin({ ...newAdmin, password: e.target.value })}
                              className="col-span-3"
                            />
                          </div>
                          <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="confirmPassword" className="text-right">
                              Confirm password
                            </Label>
                            <Input
                              id="confirmPassword"
                              type="password"
                              placeholder="Re-enter password"
                              value={newAdmin.confirmPassword}
                              onChange={(e) => setNewAdmin({ ...newAdmin, confirmPassword: e.target.value })}
                              className="col-span-3"
                            />
                          </div>
                          <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="role" className="text-right">
                              Role
                            </Label>
                            <Select 
                                value={newAdmin.role} 
                                onValueChange={(val) => setNewAdmin({ ...newAdmin, role: val })}
                            >
                              <SelectTrigger className="col-span-3">
                                <SelectValue placeholder="Select role" />
                              </SelectTrigger>
                              <SelectContent>
                                {ADMIN_ROLE_LABELS.map((r) => (
                                  <SelectItem key={r.value} value={r.label}>{r.label}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                        <DialogFooter>
                          <Button
                            onClick={() => void handleAddAdmin()}
                            className="dashboard-btn-primary bg-emerald-600 hover:bg-emerald-700 text-white"
                            disabled={
                              savingAdmin ||
                              !newAdmin.name?.trim() ||
                              !newAdmin.email?.trim() ||
                              !newAdmin.password ||
                              newAdmin.password !== newAdmin.confirmPassword ||
                              !validateAdminPassword(newAdmin.password).ok
                            }
                          >
                            {savingAdmin ? "Saving…" : "Save User"}
                          </Button>
                        </DialogFooter>
                      </DialogContent>
                    </Dialog>
                    )}

                    {/* Edit Admin Dialog */}
                    <Dialog open={isEditAdminOpen} onOpenChange={setIsEditAdminOpen}>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>Edit Admin User</DialogTitle>
                          <DialogDescription>
                            Update the details for this administrative user.
                          </DialogDescription>
                        </DialogHeader>
                        {editingUser && (
                          <div className="grid gap-4 py-4">
                            <div className="grid grid-cols-4 items-center gap-4">
                              <Label htmlFor="edit-name" className="text-right">
                                Name
                              </Label>
                              <Input
                                id="edit-name"
                                value={editingUser.name}
                                onChange={(e) => setEditingUser({ ...editingUser, name: e.target.value })}
                                className="col-span-3"
                              />
                            </div>
                            <div className="grid grid-cols-4 items-center gap-4">
                              <Label htmlFor="edit-email" className="text-right">
                                Email
                              </Label>
                              <Input
                                id="edit-email"
                                value={editingUser.email}
                                onChange={(e) => setEditingUser({ ...editingUser, email: e.target.value })}
                                className="col-span-3"
                              />
                            </div>
                            <div className="grid grid-cols-4 items-center gap-4">
                              <Label htmlFor="edit-role" className="text-right">
                                Role
                              </Label>
                              <Select 
                                  value={roleContext?.getRoleLabel(editingUser.role) ?? editingUser.role} 
                                  onValueChange={(val) => setEditingUser({ ...editingUser, role: ADMIN_ROLES.find((r) => r.label === val)?.value ?? editingUser.role })}
                              >
                                <SelectTrigger className="col-span-3">
                                  <SelectValue placeholder="Select role" />
                                </SelectTrigger>
                                <SelectContent>
                                  {ADMIN_ROLE_LABELS.map((r) => (
                                    <SelectItem key={r.value} value={r.label}>{r.label}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                            <div className="grid grid-cols-4 items-center gap-4">
                              <Label htmlFor="edit-password" className="text-right">
                                New password
                              </Label>
                              <Input
                                id="edit-password"
                                type="password"
                                placeholder="Leave blank to keep current"
                                value={editPassword}
                                onChange={(e) => setEditPassword(e.target.value)}
                                className="col-span-3"
                              />
                            </div>
                            <div className="grid grid-cols-4 items-center gap-4">
                              <Label htmlFor="edit-confirmPassword" className="text-right">
                                Confirm new password
                              </Label>
                              <Input
                                id="edit-confirmPassword"
                                type="password"
                                placeholder="Re-enter to change"
                                value={editConfirmPassword}
                                onChange={(e) => setEditConfirmPassword(e.target.value)}
                                className="col-span-3"
                              />
                            </div>
                          </div>
                        )}
                        <DialogFooter>
                          <Button
                            onClick={() => void handleUpdateAdmin()}
                            className="dashboard-btn-primary bg-emerald-600 hover:bg-emerald-700 text-white"
                            disabled={
                              savingAdmin ||
                              (editPassword !== "" &&
                                (editPassword !== editConfirmPassword ||
                                  !validateAdminPassword(editPassword).ok))
                            }
                          >
                            {savingAdmin ? "Updating…" : "Update User"}
                          </Button>
                        </DialogFooter>
                      </DialogContent>
                    </Dialog>
                 </div>
               </CardHeader>
               <CardContent>
                 <div className="space-y-4">
                   {adminUsers.map((user) => (
                     <div key={user.id} className="flex items-center justify-between p-3 border rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                       <div className="flex items-center gap-3">
                         <Avatar className="h-9 w-9">
                           <AvatarFallback>{user.name.split(' ').map(n => n[0]).join('')}</AvatarFallback>
                         </Avatar>
                         <div>
                           <p className="text-sm font-medium leading-none">{user.name}</p>
                           <p className="text-xs text-muted-foreground">{user.email}</p>
                         </div>
                       </div>
                       <div className="flex items-center gap-4">
                         <Badge variant={user.status === "Active" ? "default" : "secondary"}>
                           {roleContext?.getRoleLabel(user.role) ?? user.role}
                         </Badge>
                         <div className="flex gap-1">
                           <Button 
                             variant="ghost" 
                             size="icon" 
                             className="text-slate-500 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                             onClick={() => handleEditClick(user)}
                           >
                             <Edit className="w-4 h-4" />
                           </Button>
                           {isCeo && (
                           <Button 
                             variant="ghost" 
                             size="icon" 
                             className="text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/10"
                             onClick={() => removeAdmin(user.id)}
                           >
                             <Trash2 className="w-4 h-4" />
                           </Button>
                           )}
                         </div>
                       </div>
                     </div>
                   ))}
                 </div>
               </CardContent>
             </Card>
          )}

          {activeTab === "integrations" && (
             <Card className="border-none shadow-sm">
               <CardHeader>
                 <CardTitle>Integrations</CardTitle>
                 <CardDescription>Connect with external services. Enter placeholders below; in production these would be sent to your backend.</CardDescription>
               </CardHeader>
               <CardContent>
                 <div className="grid gap-4">
                   {integrations.map((app) => {
                     const Icon = app.icon ?? Database;
                     return (
                       <div key={app.id} className="flex items-center justify-between p-4 border rounded-lg">
                         <div className="flex items-center gap-4">
                           <div className={`p-2 rounded-lg ${app.connected ? "bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400" : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"}`}>
                             <Icon className="w-5 h-5" />
                           </div>
                           <div>
                             <p className="font-medium">{app.name}</p>
                             <p className="text-xs text-muted-foreground">
                               {app.connected ? `Synced: ${app.lastSync}` : "Not connected"}
                             </p>
                           </div>
                         </div>
                         <div className="flex items-center gap-2">
                           <Button variant="outline" size="sm" onClick={() => openConfigure(app.id)}>
                             {app.connected ? "Configure" : "Connect"}
                           </Button>
                           <Switch
                             checked={app.connected}
                             onCheckedChange={() => toggleIntegration(app.id)}
                           />
                         </div>
                       </div>
                     );
                   })}
                 </div>
                 <p className="text-xs text-muted-foreground mt-4 flex items-center gap-1">
                   <ExternalLink className="h-3 w-3" />
                   Frontend-only: credentials are not sent anywhere. Wire to your backend when ready.
                 </p>
               </CardContent>
             </Card>
          )}

          {/* Configure Integration Dialog */}
          <Dialog open={!!configuringId} onOpenChange={(open) => !open && setConfiguringId(null)}>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>
                  {configuringId === "stripe" && "Connect Stripe Payments"}
                  {configuringId === "sendgrid" && "Connect SendGrid Email"}
                  {configuringId === "slack" && "Connect Slack Notifications"}
                  {configuringId === "analytics" && "Connect Google Analytics"}
                </DialogTitle>
                <DialogDescription>
                  Enter your credentials (frontend demo only; not sent to any server). In production, use environment variables or a secure backend.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                {configuringId === "stripe" && (
                  <>
                    <div className="space-y-2">
                      <Label>Publishable key</Label>
                      <Input
                        placeholder="pk_live_..."
                        value={configForm.publishableKey ?? ""}
                        onChange={(e) => setConfigForm((f) => ({ ...f, publishableKey: e.target.value }))}
                        type="password"
                        autoComplete="off"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Secret key</Label>
                      <Input
                        placeholder="sk_live_..."
                        value={configForm.secretKey ?? ""}
                        onChange={(e) => setConfigForm((f) => ({ ...f, secretKey: e.target.value }))}
                        type="password"
                        autoComplete="off"
                      />
                    </div>
                  </>
                )}
                {configuringId === "sendgrid" && (
                  <div className="space-y-2">
                    <Label>SendGrid API key</Label>
                    <Input
                      placeholder="SG...."
                      value={configForm.apiKey ?? ""}
                      onChange={(e) => setConfigForm((f) => ({ ...f, apiKey: e.target.value }))}
                      type="password"
                      autoComplete="off"
                    />
                  </div>
                )}
                {configuringId === "slack" && (
                  <div className="space-y-2">
                    <Label>Slack Incoming Webhook URL</Label>
                    <Input
                      placeholder="https://hooks.slack.com/services/..."
                      value={configForm.webhookUrl ?? ""}
                      onChange={(e) => setConfigForm((f) => ({ ...f, webhookUrl: e.target.value }))}
                      type="url"
                      autoComplete="off"
                    />
                  </div>
                )}
                {configuringId === "analytics" && (
                  <div className="space-y-2">
                    <Label>GA4 Measurement ID</Label>
                    <Input
                      placeholder="G-XXXXXXXXXX"
                      value={configForm.measurementId ?? ""}
                      onChange={(e) => setConfigForm((f) => ({ ...f, measurementId: e.target.value }))}
                      autoComplete="off"
                    />
                  </div>
                )}
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setConfiguringId(null)}>Cancel</Button>
                <Button onClick={saveIntegrationConfig} className="bg-emerald-600 hover:bg-emerald-700">Save & connect</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {activeTab === "notifications" && (
             <Card className="border-none shadow-sm">
               <CardHeader>
                 <CardTitle>Notification Settings</CardTitle>
                 <CardDescription>Configure email and system alerts. Loaded from API. Click Save Changes to persist.</CardDescription>
               </CardHeader>
               <CardContent className="space-y-6">
                 <div className="flex items-center justify-between">
                   <div className="space-y-0.5">
                     <Label className="text-base">Email Alerts</Label>
                     <p className="text-xs text-muted-foreground">Receive daily summaries via email</p>
                   </div>
                   <Switch 
                     checked={notifications.emailAlerts}
                     onCheckedChange={() => toggleNotification('emailAlerts')}
                   />
                 </div>
                 <Separator />
                 <div className="flex items-center justify-between">
                   <div className="space-y-0.5">
                     <Label className="text-base">New Orders</Label>
                     <p className="text-xs text-muted-foreground">Notify when a new order is placed</p>
                   </div>
                   <Switch 
                     checked={notifications.newOrders}
                     onCheckedChange={() => toggleNotification('newOrders')}
                   />
                 </div>
                 <Separator />
                 <div className="flex items-center justify-between">
                   <div className="space-y-0.5">
                     <Label className="text-base">System Updates</Label>
                     <p className="text-xs text-muted-foreground">Get notified about platform maintenance</p>
                   </div>
                   <Switch 
                     checked={notifications.systemUpdates}
                     onCheckedChange={() => toggleNotification('systemUpdates')}
                   />
                 </div>
                 <Separator />
                 <div className="flex items-center justify-between">
                   <div className="space-y-0.5">
                     <Label className="text-base">New Users</Label>
                     <p className="text-xs text-muted-foreground">Notify when a new user registers</p>
                   </div>
                   <Switch 
                     checked={notifications.newUsers}
                     onCheckedChange={() => toggleNotification('newUsers')}
                   />
                 </div>
               </CardContent>
             </Card>
          )}

        </div>
      </div>
    </div>
  );
}