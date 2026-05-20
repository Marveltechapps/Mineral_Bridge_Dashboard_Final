import { useCallback, useEffect, useMemo, useState } from "react";
import { useRole } from "../../contexts/RoleContext";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui/card";
import { Badge } from "../ui/badge";
import { Avatar, AvatarFallback } from "../ui/avatar";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "../ui/breadcrumb";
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
import { Check, Eye, EyeOff, Info, Loader2, Lock, User, X } from "lucide-react";
import { toast } from "sonner";
import type { DashboardMe } from "../../lib/dashboardApi";
import {
  ADMIN_PASSWORD_MIN_LENGTH,
  getPasswordStrength,
  mapAccountApiError,
  validateAdminPassword,
} from "../../lib/adminPasswordPolicy";

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return "—";
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ProfilePage({
  onBack,
  onForgotPassword,
}: {
  onBack?: () => void;
  onForgotPassword?: () => void;
}) {
  const { user, getRoleLabel, updateCurrentUserProfile, changeCurrentUserPassword, refreshMe } = useRole();

  const [me, setMe] = useState<DashboardMe | null>(null);
  const [loadingMe, setLoadingMe] = useState(true);

  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [nameTouched, setNameTouched] = useState(false);
  const [emailTouched, setEmailTouched] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const [emailConfirmOpen, setEmailConfirmOpen] = useState(false);
  const [emailChangePassword, setEmailChangePassword] = useState("");

  const loadMe = useCallback(async () => {
    setLoadingMe(true);
    try {
      const data = await refreshMe();
      setMe(data);
    } catch {
      if (user) {
        setMe({
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          status: "Active",
        });
      }
    } finally {
      setLoadingMe(false);
    }
  }, [refreshMe, user]);

  useEffect(() => {
    void loadMe();
  }, [loadMe]);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setEmail(user.email);
      setNameTouched(false);
      setEmailTouched(false);
    }
  }, [user?.id, user?.name, user?.email]);

  const baselineName = user?.name ?? "";
  const baselineEmail = (user?.email ?? "").toLowerCase();

  const nameError = useMemo(() => {
    if (!nameTouched && !savingProfile) return "";
    if (!name.trim()) return "Name is required";
    return "";
  }, [name, nameTouched, savingProfile]);

  const emailError = useMemo(() => {
    if (!emailTouched && !savingProfile) return "";
    const em = email.trim().toLowerCase();
    if (!em) return "Email is required";
    if (!EMAIL_RE.test(em)) return "Enter a valid email address";
    return "";
  }, [email, emailTouched, savingProfile]);

  const profileDirty =
    name.trim() !== baselineName.trim() || email.trim().toLowerCase() !== baselineEmail;

  const emailChanging = email.trim().toLowerCase() !== baselineEmail;

  const profileValid = !nameError && !emailError && name.trim().length > 0;

  const passwordStrength = getPasswordStrength(newPassword);
  const newPasswordPolicy = newPassword ? validateAdminPassword(newPassword) : null;
  const passwordsMatch = confirmPassword.length > 0 && newPassword === confirmPassword;
  const passwordsMismatch = confirmPassword.length > 0 && newPassword !== confirmPassword;

  const passwordFormValid =
    currentPassword.trim().length > 0 &&
    newPasswordPolicy?.ok === true &&
    passwordsMatch &&
    newPassword !== currentPassword;

  const strengthBarClass =
    passwordStrength.level === "strong"
      ? "bg-emerald-500"
      : passwordStrength.level === "fair"
        ? "bg-amber-500"
        : "bg-red-500";

  const applyProfileSave = async (currentPasswordForEmail?: string) => {
    if (!user || !profileValid) return;

    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const updates: { name?: string; email?: string; currentPassword?: string } = {};
    if (trimmedName !== user.name) updates.name = trimmedName;
    if (trimmedEmail !== user.email.toLowerCase()) {
      updates.email = trimmedEmail;
      if (currentPasswordForEmail) updates.currentPassword = currentPasswordForEmail;
    }

    if (Object.keys(updates).length === 0) return;

    setSavingProfile(true);
    try {
      const updated = await updateCurrentUserProfile(updates);
      setName(updated.name);
      setEmail(updated.email);
      setNameTouched(false);
      setEmailTouched(false);
      setEmailChangePassword("");
      setEmailConfirmOpen(false);
      await loadMe();
      toast.success("Profile updated", {
        description: emailChanging
          ? "Sign in with your new email next time."
          : "Your profile changes are saved.",
      });
    } catch (err: unknown) {
      toast.error("Update failed", { description: mapAccountApiError(err) });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setNameTouched(true);
    setEmailTouched(true);
    if (!profileValid || !profileDirty) return;

    if (emailChanging) {
      setEmailConfirmOpen(true);
      return;
    }
    await applyProfileSave();
  };

  const handleConfirmEmailChange = async () => {
    if (!emailChangePassword.trim()) {
      toast.error("Enter your current password to change email");
      return;
    }
    await applyProfileSave(emailChangePassword);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !passwordFormValid) return;

    setSavingPassword(true);
    try {
      await changeCurrentUserPassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      await loadMe();
      toast.success("Password updated", {
        description: "Sign out and sign in again with your new password.",
      });
    } catch (err: unknown) {
      toast.error("Password update failed", { description: mapAccountApiError(err) });
    } finally {
      setSavingPassword(false);
    }
  };

  if (!user) return null;

  const displayStatus = me?.status ?? "Active";
  const displayUpdated = me?.updatedAt ?? null;

  return (
    <div className="dashboard-screen p-6 space-y-6 max-w-3xl mx-auto">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink
              className="cursor-pointer"
              onClick={(e) => {
                e.preventDefault();
                onBack?.();
              }}
            >
              Dashboard
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>My account</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">My account</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Manage how you sign in to Mineral Bridge Dashboard
        </p>
      </div>

      <Card className="border border-border bg-card">
        <CardContent className="pt-6">
          <div className="flex flex-col sm:flex-row gap-4 sm:items-center">
            <Avatar className="h-14 w-14 border border-border">
              <AvatarFallback className="bg-emerald-600/10 text-emerald-700 dark:text-emerald-400 text-lg font-semibold">
                {initials(user.name)}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-lg font-semibold text-foreground truncate">{user.name}</p>
                <Badge variant="secondary" className="text-emerald-700 dark:text-emerald-400 shrink-0">
                  {getRoleLabel(user.role)}
                </Badge>
                <Badge
                  variant="outline"
                  className={
                    displayStatus === "Active"
                      ? "border-emerald-200 text-emerald-700 dark:border-emerald-800 dark:text-emerald-400"
                      : ""
                  }
                >
                  {displayStatus}
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground truncate">{user.email}</p>
              <p className="text-xs text-muted-foreground">
                {loadingMe ? "Loading account details…" : `Last updated: ${formatDateTime(displayUpdated)}`}
              </p>
              <p className="text-xs text-muted-foreground flex items-start gap-1.5 pt-1">
                <Info className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                Changes apply immediately to sign-in.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="border border-border bg-card">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <User className="h-4 w-4" />
            Profile
          </CardTitle>
          <CardDescription>Display name and email used to sign in</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveProfile} className="space-y-4" noValidate>
            <div>
              <Label htmlFor="profile-name">Full name</Label>
              <Input
                id="profile-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onBlur={() => setNameTouched(true)}
                className="mt-1"
                placeholder="Your name"
                disabled={savingProfile}
                autoComplete="name"
                aria-invalid={!!nameError}
                aria-describedby={nameError ? "profile-name-error" : undefined}
              />
              {nameError ? (
                <p id="profile-name-error" className="text-sm text-destructive mt-1">
                  {nameError}
                </p>
              ) : null}
            </div>
            <div>
              <Label htmlFor="profile-email">Email</Label>
              <Input
                id="profile-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onBlur={() => setEmailTouched(true)}
                className="mt-1"
                placeholder="admin@mineralbridge.com"
                disabled={savingProfile}
                autoComplete="email"
                aria-invalid={!!emailError}
                aria-describedby="profile-email-hint"
              />
              <p id="profile-email-hint" className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                <Info className="h-3 w-3 shrink-0" />
                Sign-in uses this email
              </p>
              {emailError ? (
                <p className="text-sm text-destructive mt-1" role="alert">
                  {emailError}
                </p>
              ) : null}
            </div>
            <Button
              type="submit"
              className="dashboard-btn-primary bg-emerald-600 hover:bg-emerald-700 text-white"
              disabled={savingProfile || !profileDirty || !profileValid}
            >
              {savingProfile ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Saving…
                </>
              ) : (
                "Save changes"
              )}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="border border-border bg-card">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Lock className="h-4 w-4" />
            Security
          </CardTitle>
          <CardDescription>Update your password. Your current password is required.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleChangePassword} className="space-y-4" noValidate>
            <PasswordField
              id="current-password"
              label="Current password"
              value={currentPassword}
              onChange={setCurrentPassword}
              show={showCurrentPassword}
              onToggleShow={() => setShowCurrentPassword((v) => !v)}
              disabled={savingPassword}
              autoComplete="current-password"
            />
            <PasswordField
              id="new-password"
              label="New password"
              value={newPassword}
              onChange={setNewPassword}
              show={showNewPassword}
              onToggleShow={() => setShowNewPassword((v) => !v)}
              disabled={savingPassword}
              autoComplete="new-password"
              placeholder={`At least ${ADMIN_PASSWORD_MIN_LENGTH} characters, with a letter and number`}
            />
            {newPassword ? (
              <div className="space-y-1.5" aria-live="polite">
                <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                  <div
                    className={`h-full transition-all ${strengthBarClass}`}
                    style={{ width: `${passwordStrength.percent}%` }}
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">{passwordStrength.label || "—"}</span>
                  {" · "}
                  {ADMIN_PASSWORD_MIN_LENGTH}+ chars, letter and number
                </p>
                {newPasswordPolicy && !newPasswordPolicy.ok ? (
                  <p className="text-xs text-destructive">
                    {"error" in newPasswordPolicy ? newPasswordPolicy.error : ""}
                  </p>
                ) : null}
              </div>
            ) : null}
            <PasswordField
              id="confirm-password"
              label="Confirm new password"
              value={confirmPassword}
              onChange={setConfirmPassword}
              show={showConfirmPassword}
              onToggleShow={() => setShowConfirmPassword((v) => !v)}
              disabled={savingPassword}
              autoComplete="new-password"
            />
            {confirmPassword ? (
              <p
                className={`text-xs flex items-center gap-1 ${
                  passwordsMatch ? "text-emerald-600 dark:text-emerald-400" : "text-destructive"
                }`}
              >
                {passwordsMatch ? (
                  <>
                    <Check className="h-3.5 w-3.5" /> Passwords match
                  </>
                ) : passwordsMismatch ? (
                  <>
                    <X className="h-3.5 w-3.5" /> Passwords do not match
                  </>
                ) : null}
              </p>
            ) : null}
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <Button
                type="submit"
                className="dashboard-btn-primary bg-emerald-600 hover:bg-emerald-700 text-white"
                disabled={savingPassword || !passwordFormValid}
              >
                {savingPassword ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Updating…
                  </>
                ) : (
                  "Update password"
                )}
              </Button>
              {onForgotPassword ? (
                <button
                  type="button"
                  onClick={onForgotPassword}
                  className="text-sm text-emerald-600 hover:text-emerald-700 hover:underline text-left"
                >
                  Forgot password?
                </button>
              ) : null}
            </div>
          </form>
        </CardContent>
      </Card>

      {onBack ? (
        <Button variant="ghost" onClick={onBack} className="text-muted-foreground">
          ← Back to dashboard
        </Button>
      ) : null}

      <AlertDialog open={emailConfirmOpen} onOpenChange={setEmailConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Change sign-in email?</AlertDialogTitle>
            <AlertDialogDescription>
              You will sign in with <strong>{email.trim().toLowerCase()}</strong> after saving. Enter your
              current password to confirm.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="py-2">
            <Label htmlFor="email-change-password">Current password</Label>
            <Input
              id="email-change-password"
              type="password"
              value={emailChangePassword}
              onChange={(e) => setEmailChangePassword(e.target.value)}
              className="mt-1"
              autoComplete="current-password"
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={savingProfile}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="dashboard-btn-primary bg-emerald-600 hover:bg-emerald-700 text-white"
              disabled={savingProfile || !emailChangePassword.trim()}
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmEmailChange();
              }}
            >
              {savingProfile ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save email"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function PasswordField({
  id,
  label,
  value,
  onChange,
  show,
  onToggleShow,
  disabled,
  autoComplete,
  placeholder,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  show: boolean;
  onToggleShow: () => void;
  disabled?: boolean;
  autoComplete?: string;
  placeholder?: string;
}) {
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <div className="relative mt-1">
        <Input
          id={id}
          type={show ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder ?? "••••••••"}
          disabled={disabled}
          autoComplete={autoComplete}
        />
        <button
          type="button"
          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
          onClick={onToggleShow}
          tabIndex={-1}
          aria-label={show ? "Hide password" : "Show password"}
        >
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}
