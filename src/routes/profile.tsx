import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/use-session";
import { syncSessionUserToCloud, getUserRoleAsync } from "@/lib/admin-users";
import { ProfileSkeleton } from "@/components/ui/SiteSkeletons";
import {
  User,
  Mail,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Check,
  Copy,
  ExternalLink,
  Key,
  Eye,
  EyeOff,
  Sparkles,
  ArrowRight,
  LogOut,
  Calendar,
  AlertCircle,
  CheckCircle2,
  Layers,
  FileCode2,
  Phone,
  Upload,
  Settings,
  Search,
  MoreHorizontal,
  MessageCircle,
  Lock,
} from "lucide-react";
import { isAdmin, PRIMARY_ADMIN_EMAIL } from "@/lib/admin";
import { format8DigitUserId } from "@/lib/user-id";

export const Route = createFileRoute("/profile")({
  head: () => ({
    meta: [
      { title: "My Profile & Account — Creare Mind" },
      {
        name: "description",
        content: "Manage your Creare Mind account profile and security settings.",
      },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: ProfilePage,
  pendingComponent: ProfileSkeleton,
});

interface PasswordRules {
  minLength: boolean;
  hasUpper: boolean;
  hasLower: boolean;
  hasNumber: boolean;
  hasSpecial: boolean;
}

function checkPasswordRules(pass: string): PasswordRules {
  return {
    minLength: pass.length >= 8,
    hasUpper: /[A-Z]/.test(pass),
    hasLower: /[a-z]/.test(pass),
    hasNumber: /[0-9]/.test(pass),
    hasSpecial: /[^A-Za-z0-9]/.test(pass),
  };
}

function isPasswordStrong(rules: PasswordRules): boolean {
  return (
    rules.minLength &&
    rules.hasUpper &&
    rules.hasLower &&
    rules.hasNumber &&
    rules.hasSpecial
  );
}

function getStrengthScore(rules: PasswordRules): number {
  return [
    rules.minLength,
    rules.hasUpper,
    rules.hasLower,
    rules.hasNumber,
    rules.hasSpecial,
  ].filter(Boolean).length;
}

type TabType = "overview" | "edit" | "security" | "workspace" | "admin";

function ProfilePage() {
  const { user, ready, isAdminPreview } = useSession();
  const navigate = useNavigate();
  const userIsAdmin = isAdmin(user);

  const [currentUserRole, setCurrentUserRole] = useState<
    "Super Admin" | "Admin" | "Intern" | "Customer"
  >("Customer");
  const [, setRoleLoading] = useState(true);

  useEffect(() => {
    if (!user?.email) return;
    getUserRoleAsync(user.email).then((role) => {
      setCurrentUserRole(role);
      setRoleLoading(false);
    });
  }, [user?.email]);

  const isIntern = currentUserRole === "Intern";
  const isElevatedAdmin =
    userIsAdmin ||
    currentUserRole === "Super Admin" ||
    currentUserRole === "Admin";

  const [activeTab, setActiveTab] = useState<TabType>("overview");
  const [searchQuery, setSearchQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [, setProfileLoading] = useState(true);

  // Profile fields
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [avatarImgError, setAvatarImgError] = useState(false);

  // Update profile states
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  // Password change states
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  // Copy feedback
  const [copiedId, setCopiedId] = useState(false);

  const passwordRules = checkPasswordRules(newPassword);
  const passwordScore = getStrengthScore(passwordRules);
  const isPassValid = isPasswordStrong(passwordRules);

  // Redirect if unauthenticated
  useEffect(() => {
    if (ready && !user) {
      navigate({
        to: "/auth",
        search: { redirect: "/profile" },
        replace: true,
      });
    }
  }, [ready, user, navigate]);

  // Load profile from Supabase
  useEffect(() => {
    if (!user) return;

    setProfileLoading(true);
    supabase
      .from("profiles")
      .select("full_name")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!error && data) {
          setFullName(data.full_name ?? user.user_metadata?.full_name ?? "");
        } else {
          setFullName(user.user_metadata?.full_name ?? "");
        }
        setPhone(user.user_metadata?.phone ?? user.phone ?? "");
        setProfileLoading(false);
      });
  }, [user]);

  if (!ready || !user) {
    return <ProfileSkeleton />;
  }

  const eightDigitUserId = format8DigitUserId(user.id);
  const isGoogleUser = user.app_metadata?.provider === "google";
  const joinedDate = user.created_at
    ? new Date(user.created_at).toLocaleDateString("en-US", {
        month: "short",
        year: "numeric",
      })
    : "Recently";

  const handleCopyId = () => {
    if (!user?.id) return;
    navigator.clipboard.writeText(eightDigitUserId);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (isAdminPreview) {
      setProfileMsg({
        ok: false,
        text: "Read-only preview mode: profile changes cannot be saved.",
      });
      return;
    }

    setSavingProfile(true);
    setProfileMsg(null);

    try {
      const { error: profileError } = await supabase.from("profiles").upsert({
        id: user.id,
        full_name: fullName.trim(),
        updated_at: new Date().toISOString(),
      });

      if (profileError) throw profileError;

      await supabase.auth.updateUser({
        data: {
          full_name: fullName.trim(),
          phone: phone.trim(),
        },
      });

      syncSessionUserToCloud({
        ...user,
        user_metadata: {
          ...user.user_metadata,
          full_name: fullName.trim(),
          phone: phone.trim(),
        },
      } as any).catch(() => {});

      setProfileMsg({
        ok: true,
        text: "Profile details saved successfully!",
      });
    } catch (err: unknown) {
      const error = err as Error;
      setProfileMsg({
        ok: false,
        text: error.message || "Failed to update profile.",
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    if (!isGoogleUser && !currentPassword) {
      setPasswordMsg({
        ok: false,
        text: "Please enter your current password.",
      });
      return;
    }

    if (!isPassValid) {
      setPasswordMsg({
        ok: false,
        text: "Password must meet all 5 security requirements.",
      });
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordMsg({
        ok: false,
        text: "Passwords do not match. Please re-enter carefully.",
      });
      return;
    }

    if (!isGoogleUser && currentPassword === newPassword) {
      setPasswordMsg({
        ok: false,
        text: "New password cannot be the same as your current password.",
      });
      return;
    }

    if (isAdminPreview) {
      setPasswordMsg({
        ok: false,
        text: "Read-only preview mode: password cannot be changed.",
      });
      return;
    }
    setSavingPassword(true);
    setPasswordMsg(null);

    if (user.email && !isGoogleUser) {
      const { error: verifyError } = await supabase.auth.signInWithPassword({
        email: user.email,
        password: currentPassword,
      });

      if (verifyError) {
        setSavingPassword(false);
        setPasswordMsg({
          ok: false,
          text: "Current password is incorrect. Please verify and try again.",
        });
        return;
      }
    }

    const { error } = await supabase.auth.updateUser({
      password: newPassword,
    });

    setSavingPassword(false);

    if (error) {
      setPasswordMsg({ ok: false, text: error.message });
    } else {
      setPasswordMsg({
        ok: true,
        text: "Your password has been changed successfully!",
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    }
  };

  const handleSignOut = async () => {
    if (isAdminPreview) {
      navigate({ to: "/admin", replace: true });
      return;
    }
    await supabase.auth.signOut();
    navigate({ to: "/", replace: true });
  };

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    const q = value.trim().toLowerCase();
    if (!q) return;
    if (q.includes("pass") || q.includes("sec") || q.includes("cred")) {
      setActiveTab("security");
    } else if (q.includes("edit") || q.includes("name") || q.includes("phone")) {
      setActiveTab("edit");
    } else if (q.includes("serv") || q.includes("pos") || q.includes("app") || q.includes("eco")) {
      setActiveTab("workspace");
    } else if (isElevatedAdmin && q.includes("admin")) {
      setActiveTab("admin");
    } else if (q.includes("over") || q.includes("prof")) {
      setActiveTab("overview");
    }
  };

  const avatarInitial = (() => {
    if (fullName && fullName.trim()) {
      const parts = fullName.trim().split(/\s+/).filter(Boolean);
      if (parts.length >= 2) {
        return (parts[0][0] + parts[1][0]).toUpperCase();
      }
      return parts[0].slice(0, 2).toUpperCase();
    }
    if (user?.email) {
      const namePart = user.email.split("@")[0];
      return namePart.slice(0, 2).toUpperCase();
    }
    return "CM";
  })();

  const avatarUrl = user.user_metadata?.avatar_url;
  const displayName = fullName || "Creare Mind Member";
  const designation = isElevatedAdmin
    ? `${currentUserRole} at Creare Mind`
    : isIntern
    ? "Appointed Intern at Creare Mind"
    : "Member & Client at Creare Mind";

  const inputClass =
    "h-11 w-full rounded-[10px] border border-[#EAEAEA] bg-white px-3.5 text-[14px] text-[#171717] placeholder:text-[#9CA3AF] outline-none transition-colors duration-200 focus:border-[#8B122B]";

  const tabs: Array<{ id: TabType; label: string; icon: typeof User }> = [
    { id: "overview", label: "Overview", icon: Sparkles },
    { id: "edit", label: "Edit Profile", icon: User },
    { id: "security", label: "Security", icon: Key },
    { id: "workspace", label: "Ecosystem", icon: Layers },
    ...(isElevatedAdmin
      ? [{ id: "admin" as const, label: "Admin Portal", icon: ShieldAlert }]
      : []),
  ];

  return (
    <div className="min-h-screen bg-[#F5F5F5] text-[#171717] font-sans antialiased">
      {/* 1. Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-[#EAEAEA] bg-white">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 flex-1 items-center gap-4 sm:gap-6">
            <Link
              to="/"
              className="flex flex-none items-center gap-2 text-[#171717] transition-opacity hover:opacity-80"
            >
              <img
                src="/logo-black.png"
                alt="Creare Mind"
                className="h-7 w-7 object-contain"
              />
              <span className="text-[18px] font-bold tracking-tight text-[#171717]">
                creare<span className="text-[#8B122B]">mind</span>
              </span>
            </Link>

            <div className="hidden h-6 w-px bg-[#EAEAEA] sm:block" />

            <div className="relative hidden max-w-xs flex-1 sm:block">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Search profile, security, services..."
                aria-label="Search profile sections"
                className="h-9 w-full rounded-full bg-transparent pl-9 pr-3 text-[13px] text-[#171717] placeholder:text-[#9CA3AF] outline-none transition-colors focus:bg-[#F5F5F5]"
              />
            </div>
          </div>

          <div className="flex flex-none items-center gap-2 sm:gap-2.5">
            {isElevatedAdmin && (
              <Link
                to="/admin"
                className="hidden md:inline-flex items-center gap-1.5 rounded-[30px] border border-[#EAEAEA] bg-white px-4 py-1.5 text-[13px] font-medium text-[#171717] transition-colors duration-200 hover:border-[#8B122B]/40 hover:text-[#8B122B]"
              >
                <ShieldAlert className="h-3.5 w-3.5 text-[#8B122B]" />
                <span>Admin Console</span>
              </Link>
            )}
            {(isIntern || isElevatedAdmin) && (
              <Link
                to="/intern"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-[30px] border border-[#8B122B]/35 bg-white px-4 py-1.5 text-[13px] font-medium text-[#8B122B] transition-colors duration-200 hover:bg-[#8B122B]/5"
              >
                <span>Intern Portal</span>
              </Link>
            )}
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 rounded-[30px] border border-[#8B122B]/40 bg-white px-4 py-1.5 text-[13px] font-medium text-[#8B122B] transition-colors duration-200 hover:bg-[#8B122B] hover:text-white cursor-pointer"
            >
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </header>

      {/* 2. Full-Width Panoramic Cover Section */}
      <div className="relative h-[140px] w-full overflow-hidden bg-[#DDE5EA] sm:h-[185px] lg:h-[220px]">
        <img
          src="/profile-cover.jpg"
          alt=""
          className="h-full w-full object-cover object-center"
        />
      </div>

      {/* 3. White Profile Information Section with Overlapping Circular Photo */}
      <section className="border-b border-[#EAEAEA] bg-white">
        <div className="mx-auto max-w-[1200px] px-4 pb-6 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:gap-7">
              {/* Overlapping Circular Profile Photo */}
              <div className="relative -mt-14 w-fit flex-none sm:-mt-20">
                {avatarUrl && !avatarImgError ? (
                  <img
                    src={avatarUrl}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    crossOrigin="anonymous"
                    onError={() => setAvatarImgError(true)}
                    className="h-28 w-28 rounded-full border-[5px] border-white bg-white object-cover shadow-[0_6px_22px_rgba(0,0,0,0.12)] sm:h-36 sm:w-36"
                  />
                ) : (
                  <div className="grid h-28 w-28 place-items-center rounded-full border-[5px] border-white bg-[#8B122B] text-3xl font-semibold tracking-wider text-white shadow-[0_6px_22px_rgba(0,0,0,0.12)] sm:h-36 sm:w-36 sm:text-4xl select-none">
                    {avatarInitial}
                  </div>
                )}
                <span
                  title="Verified Account"
                  className="absolute bottom-1.5 right-1.5 grid h-7 w-7 place-items-center rounded-full border-2 border-white bg-[#8B122B] text-white shadow-xs"
                >
                  <Check className="h-3.5 w-3.5 stroke-[3]" />
                </span>
              </div>

              {/* Name, Designation & Metadata */}
              <div className="pt-1 sm:pb-1">
                <h1 className="text-[26px] font-semibold leading-tight tracking-tight text-[#171717] sm:text-[30px]">
                  {displayName}
                </h1>
                <p className="mt-1 text-[14px] font-normal text-[#737373]">
                  {designation}
                </p>

                <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-[#737373]">
                  <button
                    type="button"
                    onClick={handleCopyId}
                    title="Click to copy User ID"
                    className="inline-flex items-center gap-1.5 text-[#737373] transition-colors hover:text-[#171717] cursor-pointer"
                  >
                    <User className="h-3.5 w-3.5 text-[#9CA3AF]" />
                    <span className="font-mono font-medium">
                      ID {eightDigitUserId}
                    </span>
                    {copiedId ? (
                      <Check className="h-3 w-3 text-[#8B122B]" />
                    ) : (
                      <Copy className="h-3 w-3 text-[#9CA3AF]" />
                    )}
                  </button>

                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-[#9CA3AF]" />
                    <span>Joined {joinedDate}</span>
                  </span>

                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#8B122B]" />
                    <span>{currentUserRole}</span>
                  </span>
                </div>
              </div>
            </div>

            {/* Right Three-Dot Action Menu */}
            <div className="relative self-end sm:pb-2">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-label="Profile actions"
                className="grid h-9 w-9 place-items-center rounded-full border border-[#EAEAEA] bg-white text-[#737373] transition-colors duration-200 hover:border-[#8B122B]/40 hover:text-[#171717] cursor-pointer"
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>

              {menuOpen && (
                <div className="absolute right-0 mt-2 w-48 rounded-[10px] border border-[#EAEAEA] bg-white py-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.08)] z-40">
                  {tabs.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(t.id);
                        setMenuOpen(false);
                      }}
                      className={`flex w-full items-center gap-2 px-3.5 py-2 text-left text-[13px] transition-colors cursor-pointer ${
                        activeTab === t.id
                          ? "bg-[#8B122B]/8 font-medium text-[#8B122B]"
                          : "text-[#171717] hover:bg-[#F5F5F5]"
                      }`}
                    >
                      <t.icon className="h-3.5 w-3.5" />
                      <span>{t.label}</span>
                    </button>
                  ))}
                  <div className="my-1 border-t border-[#EAEAEA]" />
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-[13px] text-[#8B122B] hover:bg-[#8B122B]/5 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 4. Main Three-Column Light-Grey Dashboard Area */}
      <main className="mx-auto max-w-[1200px] px-4 py-7 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[23%_50%_24%] lg:justify-between">
          {/* LEFT COLUMN (~23%): Contact, Actions & Account Summary */}
          <aside className="space-y-5">
            <div className="space-y-3 text-[13px]">
              <div className="flex items-start gap-2.5 text-[#737373]">
                <Phone className="mt-0.5 h-4 w-4 flex-none text-[#9CA3AF]" />
                <div className="min-w-0">
                  <p className="truncate font-medium text-[#171717]">
                    {phone || "Not added yet"}
                  </p>
                  <p className="text-[11px] text-[#9CA3AF]">Phone / WhatsApp</p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 text-[#737373]">
                <Mail className="mt-0.5 h-4 w-4 flex-none text-[#9CA3AF]" />
                <div className="min-w-0">
                  <p className="truncate font-medium text-[#8B122B]">
                    {user.email}
                  </p>
                  <p className="text-[11px] text-[#9CA3AF]">
                    Verified credential
                  </p>
                </div>
              </div>
            </div>

            {/* Primary Burgundy Pill Action */}
            <div className="space-y-2.5">
              <a
                href="https://wa.me/916382068495?text=Hello%20Creare%20Mind,%20I'd%20like%20to%20discuss%20my%20account."
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-[30px] bg-[#8B122B] px-5 text-[13px] font-medium text-white shadow-xs transition-colors duration-200 hover:bg-[#720E23]"
              >
                <MessageCircle className="h-4 w-4" />
                <span>Chat with Team</span>
              </a>

              <button
                type="button"
                onClick={() => setActiveTab("edit")}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-[30px] border border-[#EAEAEA] bg-white px-4 text-[13px] font-medium text-[#171717] transition-colors duration-200 hover:border-[#8B122B]/40 hover:text-[#8B122B] cursor-pointer"
              >
                <span>Edit Profile</span>
              </button>
            </div>

            {/* Status Summary (Ref matching left-bottom rating/status block) */}
            <div className="border-t border-[#EAEAEA] pt-4">
              <div className="flex items-baseline gap-2.5">
                <span className="text-[26px] font-semibold tracking-tight text-[#171717]">
                  100%
                </span>
                <div>
                  <div className="flex items-center gap-1 text-[#8B122B]">
                    <ShieldCheck className="h-4 w-4" />
                    <span className="text-[12px] font-semibold">Verified</span>
                  </div>
                  <p className="text-[11px] text-[#9CA3AF]">
                    256-bit SSL · {isGoogleUser ? "Google OAuth" : "Email Auth"}
                  </p>
                </div>
              </div>
            </div>
          </aside>

          {/* CENTRE COLUMN (~50%): Primary Dashboard Content */}
          <section className="space-y-4">
            {/* Compact Tab Pill Bar */}
            <div className="flex flex-wrap items-center gap-1.5 rounded-[10px] border border-[#EAEAEA] bg-white p-1.5">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-[30px] px-3.5 py-1.5 text-[13px] font-medium transition-colors duration-200 cursor-pointer ${
                      active
                        ? "bg-[#8B122B] text-white"
                        : "text-[#737373] hover:bg-[#F5F5F5] hover:text-[#171717]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Tab 1: Overview */}
            {activeTab === "overview" && (
              <div className="space-y-4">
                {/* Primary Overview Card (matching reference center card proportions) */}
                <div className="rounded-[10px] border border-[#EAEAEA] bg-white p-6 shadow-[0_2px_8px_rgba(0,0,0,0.03)]">
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EAEAEA] pb-5">
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8B122B]">
                        Account Overview
                      </span>
                      <h2 className="mt-1 text-[22px] font-semibold tracking-tight text-[#171717]">
                        {displayName}
                      </h2>
                      <p className="mt-1 text-[13px] text-[#737373]">
                        Authenticated Creare Mind account for software
                        development, internship workspace, and client services.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab("edit")}
                      className="inline-flex items-center gap-1.5 rounded-[30px] border border-[#EAEAEA] bg-white px-4 py-1.5 text-[13px] font-medium text-[#171717] transition-colors hover:border-[#8B122B]/40 hover:text-[#8B122B] cursor-pointer"
                    >
                      <span>Update</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                    <div className="rounded-[10px] border border-[#EAEAEA] bg-[#F5F5F5]/60 p-3.5">
                      <p className="text-[11px] font-medium text-[#737373]">
                        Role
                      </p>
                      <p className="mt-1 text-[14px] font-semibold text-[#171717]">
                        {currentUserRole}
                      </p>
                    </div>
                    <div className="rounded-[10px] border border-[#EAEAEA] bg-[#F5F5F5]/60 p-3.5">
                      <p className="text-[11px] font-medium text-[#737373]">
                        Member ID
                      </p>
                      <p className="mt-1 font-mono text-[14px] font-semibold text-[#171717]">
                        {eightDigitUserId}
                      </p>
                    </div>
                    <div className="rounded-[10px] border border-[#EAEAEA] bg-[#F5F5F5]/60 p-3.5">
                      <p className="text-[11px] font-medium text-[#737373]">
                        Security
                      </p>
                      <p className="mt-1 text-[14px] font-semibold text-[#8B122B]">
                        Protected
                      </p>
                    </div>
                  </div>
                </div>

                {/* Intern / Admin Workspace Highlight */}
                {(isIntern || isElevatedAdmin) && (
                  <div className="rounded-[10px] border border-[#8B122B]/20 bg-white p-5 shadow-[0_2px_8px_rgba(0,0,0,0.03)]">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <span className="inline-flex items-center gap-1 rounded-[30px] bg-[#8B122B]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#8B122B]">
                          <Sparkles className="h-3 w-3" />
                          {isIntern
                            ? "Active Internship Access"
                            : "Workspace Oversight"}
                        </span>
                        <h3 className="mt-1.5 text-[16px] font-semibold text-[#171717]">
                          Creare Mind Intern Workspace
                        </h3>
                        <p className="mt-0.5 text-[13px] text-[#737373]">
                          Access assigned tasks, attendance check-in, and
                          announcements.
                        </p>
                      </div>
                      <Link
                        to="/intern"
                        className="inline-flex flex-none items-center justify-center gap-1.5 rounded-[30px] bg-[#8B122B] px-5 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#720E23]"
                      >
                        <span>Open Workspace</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                )}

                {/* Quick Access Services */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Link
                    to="/services"
                    className="group rounded-[10px] border border-[#EAEAEA] bg-white p-5 transition-colors duration-200 hover:border-[#8B122B]/40"
                  >
                    <Layers className="h-5 w-5 text-[#8B122B]" />
                    <h3 className="mt-3 text-[15px] font-semibold text-[#171717]">
                      Development Services
                    </h3>
                    <p className="mt-1 text-[12px] text-[#737373]">
                      Mobile apps, shop billing POS, and custom web software.
                    </p>
                  </Link>

                  <Link
                    to="/templates"
                    className="group rounded-[10px] border border-[#EAEAEA] bg-white p-5 transition-colors duration-200 hover:border-[#8B122B]/40"
                  >
                    <FileCode2 className="h-5 w-5 text-[#8B122B]" />
                    <h3 className="mt-3 text-[15px] font-semibold text-[#171717]">
                      Design Templates
                    </h3>
                    <p className="mt-1 text-[12px] text-[#737373]">
                      Browse production templates for clinics, retail, and SaaS.
                    </p>
                  </Link>
                </div>
              </div>
            )}

            {/* Tab 2: Edit Profile */}
            {activeTab === "edit" && (
              <div className="rounded-[10px] border border-[#EAEAEA] bg-white p-6 shadow-[0_2px_8px_rgba(0,0,0,0.03)]">
                <div className="mb-5 border-b border-[#EAEAEA] pb-4">
                  <h2 className="text-[18px] font-semibold text-[#171717]">
                    Personal Information
                  </h2>
                  <p className="mt-1 text-[12px] text-[#737373]">
                    Update your display name and WhatsApp contact details.
                  </p>
                </div>

                <form onSubmit={handleSaveProfile} className="space-y-4">
                  <div>
                    <label className="mb-1.5 block text-[12px] font-medium text-[#737373]">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. John Doe"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[12px] font-medium text-[#737373]">
                      Email Address
                    </label>
                    <div className="relative">
                      <input
                        type="email"
                        disabled
                        value={user.email}
                        className={`${inputClass} cursor-not-allowed bg-[#F5F5F5] pr-24 text-[#737373]`}
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 rounded-[30px] bg-[#8B122B]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#8B122B]">
                        Verified
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[12px] font-medium text-[#737373]">
                      Phone / WhatsApp Number (Optional)
                    </label>
                    <input
                      type="tel"
                      placeholder="+91 63820 68495"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className={inputClass}
                    />
                  </div>

                  {profileMsg && (
                    <div
                      className={`flex items-center gap-2 rounded-[10px] p-3 text-[12px] ${
                        profileMsg.ok
                          ? "border border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border border-red-200 bg-red-50 text-red-700"
                      }`}
                    >
                      {profileMsg.ok ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                      ) : (
                        <AlertCircle className="h-4 w-4 shrink-0" />
                      )}
                      <span>{profileMsg.text}</span>
                    </div>
                  )}

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="inline-flex h-10 items-center justify-center rounded-[30px] bg-[#8B122B] px-6 text-[13px] font-medium text-white transition-colors duration-200 hover:bg-[#720E23] disabled:opacity-50 cursor-pointer"
                    >
                      {savingProfile ? "Saving changes…" : "Save Profile Details"}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* Tab 3: Security & Credentials */}
            {activeTab === "security" && (
              <div className="rounded-[10px] border border-[#EAEAEA] bg-white p-6 shadow-[0_2px_8px_rgba(0,0,0,0.03)]">
                <div className="mb-5 border-b border-[#EAEAEA] pb-4">
                  <h2 className="text-[18px] font-semibold text-[#171717]">
                    {isGoogleUser ? "Set / Update Password" : "Change Password"}
                  </h2>
                  <p className="mt-1 text-[12px] text-[#737373]">
                    {isGoogleUser
                      ? "Your account uses Google Sign-In. Set a strong password below so you can also sign in with email and password."
                      : "Set a new strong password requiring uppercase, lowercase, numbers, and symbols."}
                  </p>
                </div>

                <form onSubmit={handleChangePassword} className="space-y-4">
                  {!isGoogleUser && (
                    <div>
                      <label className="mb-1.5 block text-[12px] font-medium text-[#737373]">
                        Current Password
                      </label>
                      <div className="relative">
                        <input
                          required
                          type={showCurrentPassword ? "text" : "password"}
                          placeholder="Enter current password"
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                          className={`${inputClass} pr-10`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowCurrentPassword((v) => !v)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-[#171717] cursor-pointer"
                          aria-label={
                            showCurrentPassword ? "Hide password" : "Show password"
                          }
                        >
                          {showCurrentPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="mb-1.5 block text-[12px] font-medium text-[#737373]">
                      New Password
                    </label>
                    <div className="relative">
                      <input
                        required
                        type={showNewPassword ? "text" : "password"}
                        placeholder="Enter new password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className={`${inputClass} pr-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-[#171717] cursor-pointer"
                        aria-label={
                          showNewPassword ? "Hide password" : "Show password"
                        }
                      >
                        {showNewPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {newPassword.length > 0 && (
                    <div className="space-y-2 rounded-[10px] border border-[#EAEAEA] bg-[#F5F5F5]/70 p-3 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-medium text-[#737373]">
                          Password Strength
                        </span>
                        <span
                          className={`text-[11px] font-semibold ${
                            passwordScore <= 2
                              ? "text-red-500"
                              : passwordScore < 5
                              ? "text-amber-500"
                              : "text-emerald-600"
                          }`}
                        >
                          {passwordScore <= 2
                            ? "Weak"
                            : passwordScore < 5
                            ? "Moderate"
                            : "Strong"}
                        </span>
                      </div>

                      <div className="grid h-1.5 w-full grid-cols-5 gap-1.5">
                        {[1, 2, 3, 4, 5].map((seg) => (
                          <div
                            key={seg}
                            className={`h-full rounded-full transition-all duration-200 ${
                              seg <= passwordScore
                                ? passwordScore <= 2
                                  ? "bg-red-500"
                                  : passwordScore < 5
                                  ? "bg-amber-500"
                                  : "bg-emerald-600"
                                : "bg-[#EAEAEA]"
                            }`}
                          />
                        ))}
                      </div>

                      <div className="grid grid-cols-1 gap-1.5 pt-1 text-[11px] sm:grid-cols-2">
                        {[
                          { met: passwordRules.minLength, text: "At least 8 characters" },
                          { met: passwordRules.hasUpper, text: "1 uppercase (A-Z)" },
                          { met: passwordRules.hasLower, text: "1 lowercase (a-z)" },
                          { met: passwordRules.hasNumber, text: "1 number (0-9)" },
                          { met: passwordRules.hasSpecial, text: "1 symbol (!@#$...)" },
                        ].map((req, i) => (
                          <div
                            key={i}
                            className={`flex items-center gap-1.5 ${
                              req.met ? "font-medium text-emerald-600" : "text-[#737373]"
                            }`}
                          >
                            <Check className="h-3 w-3" />
                            <span>{req.text}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="mb-1.5 block text-[12px] font-medium text-[#737373]">
                      Confirm New Password
                    </label>
                    <div className="relative">
                      <input
                        required
                        type={showConfirmPassword ? "text" : "password"}
                        placeholder="Re-enter new password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className={`${inputClass} pr-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-[#171717] cursor-pointer"
                        aria-label={
                          showConfirmPassword ? "Hide password" : "Show password"
                        }
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {passwordMsg && (
                    <div
                      className={`flex items-center gap-2 rounded-[10px] p-3 text-[12px] ${
                        passwordMsg.ok
                          ? "border border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border border-red-200 bg-red-50 text-red-700"
                      }`}
                    >
                      {passwordMsg.ok ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                      ) : (
                        <AlertCircle className="h-4 w-4 shrink-0" />
                      )}
                      <span>{passwordMsg.text}</span>
                    </div>
                  )}

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={
                        savingPassword ||
                        !isPassValid ||
                        newPassword !== confirmPassword
                      }
                      className="inline-flex h-10 items-center justify-center rounded-[30px] bg-[#8B122B] px-6 text-[13px] font-medium text-white transition-colors duration-200 hover:bg-[#720E23] disabled:opacity-50 cursor-pointer"
                    >
                      {savingPassword ? "Updating password…" : "Update Password"}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* Tab 4: Services & Ecosystem */}
            {activeTab === "workspace" && (
              <div className="rounded-[10px] border border-[#EAEAEA] bg-white p-6 shadow-[0_2px_8px_rgba(0,0,0,0.03)]">
                <h2 className="text-[18px] font-semibold text-[#171717]">
                  Creare Mind Ecosystem
                </h2>
                <p className="mt-1 mb-5 text-[12px] text-[#737373]">
                  Quick access to product suites and direct engineering support.
                </p>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-[10px] border border-[#EAEAEA] bg-[#F5F5F5]/60 p-4">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8B122B]">
                      Software Suite
                    </span>
                    <h3 className="mt-1.5 text-[15px] font-semibold text-[#171717]">
                      Retail &amp; Shop POS Billing
                    </h3>
                    <p className="mt-1 text-[12px] text-[#737373]">
                      Fast barcode scanning, GST receipt printing, and inventory.
                    </p>
                    <Link
                      to="/services"
                      className="mt-3 inline-flex items-center gap-1 text-[12px] font-medium text-[#8B122B] hover:underline"
                    >
                      <span>View details</span>
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>

                  <div className="rounded-[10px] border border-[#EAEAEA] bg-[#F5F5F5]/60 p-4">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8B122B]">
                      Mobile Suite
                    </span>
                    <h3 className="mt-1.5 text-[15px] font-semibold text-[#171717]">
                      Native iOS &amp; Android Apps
                    </h3>
                    <p className="mt-1 text-[12px] text-[#737373]">
                      Full lifecycle development from UI prototypes to store launch.
                    </p>
                    <Link
                      to="/services"
                      className="mt-3 inline-flex items-center gap-1 text-[12px] font-medium text-[#8B122B] hover:underline"
                    >
                      <span>Explore apps</span>
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 5: Admin Portal */}
            {activeTab === "admin" && isElevatedAdmin && (
              <div className="rounded-[10px] border border-[#EAEAEA] bg-white p-6 shadow-[0_2px_8px_rgba(0,0,0,0.03)] space-y-5">
                <div className="flex flex-col gap-3 border-b border-[#EAEAEA] pb-5 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8B122B]">
                      Master Admin · {PRIMARY_ADMIN_EMAIL}
                    </span>
                    <h2 className="mt-1 text-[20px] font-semibold text-[#171717]">
                      Creare Mind Admin Console
                    </h2>
                    <p className="mt-1 text-[12px] text-[#737373]">
                      Manage interns, offer letters, media, templates, and site config.
                    </p>
                  </div>
                  <Link
                    to="/admin"
                    className="inline-flex items-center justify-center gap-1.5 rounded-[30px] bg-[#8B122B] px-5 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#720E23]"
                  >
                    <span>Launch Console</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                  {[
                    { icon: Upload, title: "Media & Videos", desc: "Cloudinary CDN assets" },
                    { icon: Layers, title: "Templates", desc: "Portfolio & showcase" },
                    { icon: Settings, title: "Site Settings", desc: "Global config & SEO" },
                  ].map((card) => (
                    <Link
                      key={card.title}
                      to="/admin"
                      className="rounded-[10px] border border-[#EAEAEA] bg-[#F5F5F5]/60 p-4 transition-colors hover:border-[#8B122B]/40"
                    >
                      <card.icon className="h-4 w-4 text-[#8B122B]" />
                      <h3 className="mt-2 text-[14px] font-semibold text-[#171717]">
                        {card.title}
                      </h3>
                      <p className="mt-0.5 text-[11px] text-[#737373]">{card.desc}</p>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* RIGHT COLUMN (~24%): Compact Secondary Actions & Summary */}
          <aside className="rounded-[10px] border border-[#EAEAEA] bg-white p-5 shadow-[0_2px_8px_rgba(0,0,0,0.03)] text-center">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#737373]">
              QUICK PORTAL
            </span>

            <div className="mx-auto my-4 grid h-16 w-16 place-items-center rounded-2xl bg-[#8B122B]/10 text-[#8B122B]">
              <Lock className="h-7 w-7" />
            </div>

            <h3 className="text-[15px] font-semibold text-[#171717]">
              Account &amp; Access Hub
            </h3>
            <p className="mt-1.5 text-[12px] leading-relaxed text-[#737373]">
              Jump directly to security settings, internship portal, or legal policies.
            </p>

            <div className="mt-4 space-y-2 text-left">
              <button
                type="button"
                onClick={() => setActiveTab("security")}
                className="flex w-full items-center justify-between rounded-[10px] border border-[#EAEAEA] px-3 py-2 text-[12px] font-medium text-[#171717] transition-colors hover:border-[#8B122B]/40 hover:text-[#8B122B] cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <Shield className="h-3.5 w-3.5 text-[#8B122B]" />
                  Security &amp; Password
                </span>
                <ArrowRight className="h-3 w-3 text-[#9CA3AF]" />
              </button>

              <Link
                to="/internship-apply"
                className="flex w-full items-center justify-between rounded-[10px] border border-[#EAEAEA] px-3 py-2 text-[12px] font-medium text-[#171717] transition-colors hover:border-[#8B122B]/40 hover:text-[#8B122B]"
              >
                <span className="inline-flex items-center gap-2">
                  <ExternalLink className="h-3.5 w-3.5 text-[#8B122B]" />
                  Internship Program
                </span>
                <ArrowRight className="h-3 w-3 text-[#9CA3AF]" />
              </Link>
            </div>

            <div className="mt-5">
              <Link
                to="/"
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-[30px] border border-[#171717] bg-white px-4 text-[13px] font-medium text-[#171717] transition-colors duration-200 hover:bg-[#171717] hover:text-white"
              >
                <span>Back to Home</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="mt-4 flex items-center justify-center gap-3 text-[11px] text-[#9CA3AF]">
              <Link to="/privacy" className="hover:text-[#171717]">
                Privacy
              </Link>
              <span>·</span>
              <Link to="/terms" className="hover:text-[#171717]">
                Terms
              </Link>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
