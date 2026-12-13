import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/use-session";
import { isAdmin } from "@/lib/admin";
import {
  syncSessionUserToCloud,
  saveUserToCloud,
  getUserRoleAsync,
  getStoredUsers,
  fetchUsersFromCloud,
} from "@/lib/admin-users";
import { format8DigitUserId } from "@/lib/user-id";
import { ClipboardPaste, Eye, EyeOff, Check } from "lucide-react";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import { PageSkeleton } from "@/components/ui/SiteSkeletons";

const AUTH_HERO_IMAGE = "/auth-hero-clean.webp";

const GoogleColorIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#FFC107" d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s12-5.373 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-2.641-.21-5.236-.611-7.743z" />
    <path fill="#FF3D00" d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z" />
    <path fill="#4CAF50" d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238C29.211 35.091 26.715 36 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z" />
    <path fill="#1976D2" d="M43.611 20.083H42V20H24v8h11.303c-.792 2.237-2.231 4.166-4.087 5.571l6.19 5.238C42.022 35.026 44 30.038 44 24c0-2.641-.21-5.236-.611-7.743z" />
  </svg>
);

const AuthGlassInput = ({ children }: { children: React.ReactNode }) => (
  <div className="rounded-2xl border border-ink/15 bg-ink/[0.03] backdrop-blur-sm transition-colors focus-within:border-blue-500/70 focus-within:bg-blue-500/[0.06]">
    {children}
  </div>
);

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

function PasswordStrengthIndicator({
  rules,
  score,
  value,
}: {
  rules: PasswordRules;
  score: number;
  value: string;
}) {
  const getStrengthLabel = () => {
    if (value.length === 0) return { text: "Required", color: "text-ink-muted", barColor: "bg-ink/10" };
    if (score <= 2) return { text: "Weak", color: "text-red-500", barColor: "bg-red-500" };
    if (score < 5) return { text: "Moderate", color: "text-amber-500", barColor: "bg-amber-500" };
    return { text: "Strong", color: "text-emerald-600", barColor: "bg-emerald-600" };
  };

  const strength = getStrengthLabel();

  return (
    <div className="space-y-2 rounded-lg border border-ink/10 bg-paper-2/60 p-3 text-xs animate-in fade-in duration-200">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-ink-muted">Password Strength</span>
        <span className={`text-[11px] font-semibold ${strength.color}`}>
          {strength.text}
        </span>
      </div>

      {/* 5-segment strength progress bar */}
      <div className="grid grid-cols-5 gap-1.5 h-1.5 w-full">
        {[1, 2, 3, 4, 5].map((seg) => (
          <div
            key={seg}
            className={`h-full rounded-full transition-all duration-300 ${
              value.length > 0 && seg <= score ? strength.barColor : "bg-ink/10"
            }`}
          />
        ))}
      </div>

      {/* Checklist of required items */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1 text-[11px]">
        {[
          { met: rules.minLength, text: "At least 8 characters" },
          { met: rules.hasUpper, text: "At least 1 uppercase (A-Z)" },
          { met: rules.hasLower, text: "At least 1 lowercase (a-z)" },
          { met: rules.hasNumber, text: "At least 1 number (0-9)" },
          { met: rules.hasSpecial, text: "At least 1 symbol (!@#$...)" },
        ].map((req, i) => (
          <div
            key={i}
            className={`flex items-center gap-1.5 transition-colors ${
              req.met ? "text-emerald-600 font-medium" : "text-ink-muted"
            }`}
          >
            <div
              className={`grid h-3.5 w-3.5 shrink-0 place-items-center rounded-full transition-colors ${
                req.met
                  ? "bg-emerald-600 text-white"
                  : "border border-ink/25 text-transparent"
              }`}
            >
              <Check className="h-2 w-2 stroke-[3]" />
            </div>
            <span>{req.text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export const safePath = (p: unknown) =>
  typeof p === "string" &&
  p.startsWith("/") &&
  !p.startsWith("//") &&
  !p.startsWith("/\\") &&
  p !== "/pricing" &&
  p !== "/auth"
    ? p
    : "/services";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>) => ({ redirect: safePath(s["redirect"]) }),
  head: () => ({
    meta: [
      { title: "Sign in — Creare Mind" },
      { name: "description", content: "Sign in or create your Creare Mind account to access digital software and services." },
      { property: "og:title", content: "Sign in — Creare Mind" },
      { property: "og:description", content: "Sign in or create your Creare Mind account to access digital software and services." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AuthPage,
  pendingComponent: PageSkeleton,
});

function AuthPage() {
  const { redirect } = Route.useSearch();
  const navigate = useNavigate();
  const { user, ready } = useSession();
  const [oAuthPending, setOAuthPending] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    const params = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const hasError = params.has("error") || hashParams.has("error");
    if (hasError) return false;
    return (
      params.has("code") ||
      hashParams.has("access_token") ||
      hashParams.has("refresh_token")
    );
  });
  const [mode, setMode] = useState<"in" | "up" | "otp" | "forgot" | "reset">("in");
  const isRecoveryMode = mode === "reset";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockoutUntil, setLockoutUntil] = useState<number>(0);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [showGooglePasswordSetup, setShowGooglePasswordSetup] = useState(false);
  const codeExchangeAttemptedRef = useRef(false);
  const redirectedForEmailRef = useRef<string | null>(null);

  const passwordRules = checkPasswordRules(password);
  const passwordScore = getStrengthScore(passwordRules);
  const isPasswordValid = isPasswordStrong(passwordRules);

  const newPasswordRules = checkPasswordRules(newPassword);
  const newPasswordScore = getStrengthScore(newPasswordRules);
  const isNewPasswordValid = isPasswordStrong(newPasswordRules);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const errDesc =
      params.get("error_description") ||
      hashParams.get("error_description") ||
      params.get("error") ||
      hashParams.get("error");
    if (errDesc) {
      setOAuthPending(false);
      setMsg({ ok: false, t: errDesc });
      return;
    }

    const code = params.get("code");
    if (ready && !user && code && !codeExchangeAttemptedRef.current) {
      codeExchangeAttemptedRef.current = true;
      supabase.auth
        .exchangeCodeForSession(code)
        .then(({ data, error }) => {
          if (error || !data.session) {
            setOAuthPending(false);
            const cleanUrl = `${window.location.pathname}${window.location.hash || ""}`;
            window.history.replaceState({}, "", cleanUrl);
            setMsg({
              ok: false,
              t:
                error?.message ||
                "Google sign-in session could not be completed. Please try signing in again.",
            });
          }
        })
        .catch(() => {
          setOAuthPending(false);
          setMsg({
            ok: false,
            t: "Google sign-in session could not be completed. Please try signing in again.",
          });
        });
    }

    if (!oAuthPending) return;
    const timer = window.setTimeout(() => {
      setOAuthPending(false);
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [oAuthPending, ready, user]);

  const userEmail = user?.email?.trim().toLowerCase() ?? "";

  useEffect(() => {
    if (!user || !userEmail) {
      redirectedForEmailRef.current = null;
      return;
    }
    // OTP verification creates a recovery session before the new password is saved.
    if (isRecoveryMode || redirectedForEmailRef.current === userEmail) return;
    redirectedForEmailRef.current = userEmail;

    // Persist user record to cloud directory in background without blocking redirect
    syncSessionUserToCloud(user).catch((e) => {
      console.warn("Session cloud sync error:", e);
    });

    const p = sessionStorage.getItem("postAuth");
    sessionStorage.removeItem("postAuth");
    const targetDest =
      redirect && redirect !== "/" && redirect !== "/profile" && redirect !== "/services" && redirect !== "/auth"
        ? redirect
        : p && p !== "/" && p !== "/profile" && p !== "/services" && p !== "/auth"
          ? p
          : null;

    if (targetDest) {
      navigate({ to: safePath(targetDest), replace: true });
      return;
    }

    if (isAdmin(user)) {
      navigate({ to: "/admin", replace: true });
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const role = await getUserRoleAsync(userEmail);
        if (cancelled) return;

        if (role === "Intern") {
          navigate({ to: "/intern", replace: true });
        } else if (role === "Super Admin" || role === "Admin") {
          navigate({ to: "/admin", replace: true });
        } else {
          navigate({ to: "/profile", replace: true });
        }
      } catch {
        if (!cancelled) {
          navigate({ to: "/profile", replace: true });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [userEmail, user, redirect, navigate, isRecoveryMode]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;

    if (mode === "in" && lockoutUntil > Date.now()) {
      const secs = Math.ceil((lockoutUntil - Date.now()) / 1000);
      setMsg({
        ok: false,
        t: `Too many failed sign-in attempts. Please wait ${secs}s before trying again.`,
      });
      return;
    }

    if (mode === "up") {
      if (!name.trim()) {
        setMsg({ ok: false, t: "Please enter your full name." });
        return;
      }
      if (!isPasswordValid) {
        setMsg({
          ok: false,
          t: "Please ensure your password meets all strength requirements.",
        });
        return;
      }
      if (password !== confirmPassword) {
        setMsg({
          ok: false,
          t: "Passwords do not match. Please re-enter carefully.",
        });
        return;
      }
    }
    setBusy(true); setMsg(null); setShowGooglePasswordSetup(false);
    if (mode === "up") {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { full_name: name },
        },
      });
      if (error) {
        setMsg({ ok: false, t: error.message });
      } else if (data.user && data.user.identities && data.user.identities.length === 0) {
        // User is already registered in Supabase! Immediately sync to cloud directory
        if (data.user) {
          syncSessionUserToCloud(data.user, name).catch(() => {});
        }
        setMsg({
          ok: false,
          t: "This email is already registered. Please sign in with your password.",
        });
        setMode("in");
      } else {
        if (data.user) {
          syncSessionUserToCloud(data.user, name).catch(() => {});
        }
        if (!data.session) {
          setMode("otp");
          setMsg({ ok: true, t: "We've sent a 6-digit verification code to your email." });
        }
      }
    } else {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        if (error.message?.toLowerCase().includes("email not confirmed")) {
          // Sync existing unconfirmed account into directory preserving any appointed role
          getUserRoleAsync(email.trim().toLowerCase()).then((existingRole) => {
            saveUserToCloud({
              id: format8DigitUserId(email.trim().toLowerCase()),
              name: email.trim().toLowerCase().split("@")[0],
              email: email.trim().toLowerCase(),
              phone: "—",
              provider: "Email / Password",
              role: existingRole || "Customer",
              joinedDate: new Date().toLocaleDateString("en-GB", {
                day: "2-digit",
                month: "short",
                year: "numeric",
              }),
            }).catch(() => {});
          });
          setMsg({
            ok: false,
            t: "Your email has not been verified yet. Please complete verification or sign up first.",
          });
        } else if (error.message?.toLowerCase().includes("invalid login credentials")) {
          const nextAttempts = failedAttempts + 1;
          setFailedAttempts(nextAttempts);
          if (nextAttempts >= 5) {
            setLockoutUntil(Date.now() + 30_000);
            setFailedAttempts(0);
          }

          const cleanEmail = email.trim().toLowerCase();
          let matchedGoogle = getStoredUsers().find(
            (u) => u.email.toLowerCase() === cleanEmail && u.provider?.toLowerCase().includes("google")
          );
          if (!matchedGoogle) {
            try {
              const cloudUsers = await fetchUsersFromCloud();
              matchedGoogle = cloudUsers.find(
                (u) => u.email.toLowerCase() === cleanEmail && u.provider?.toLowerCase().includes("google")
              );
            } catch {
              // Ignore cloud lookup failure
            }
          }

          if (matchedGoogle) {
            setShowGooglePasswordSetup(true);
            setMsg({
              ok: false,
              t: "This account was created with Google Sign-In and does not have a password yet. Click 'Continue with Google' above, or set a password below to also sign in with email & password.",
            });
          } else {
            setMsg({
              ok: false,
              t: "Invalid email or password. Please check your credentials or use Google Sign-in.",
            });
          }
        } else {
          setMsg({ ok: false, t: error.message });
        }
      } else if (data.user) {
        setFailedAttempts(0);
        setLockoutUntil(0);
        syncSessionUserToCloud(data.user).catch(() => {});
      }
    }
    setBusy(false);
  };

  const verifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanOtp = otp.trim().replace(/\D/g, "");
    if (cleanOtp.length < 6) {
      setMsg({ ok: false, t: "Please enter the full 6-digit code." });
      return;
    }
    setBusy(true); setMsg(null); setShowGooglePasswordSetup(false);
    
    const { data, error } = await supabase.auth.verifyOtp({
      email: email.trim(),
      token: cleanOtp,
      type: "signup",
    });

    setBusy(false);
    if (error) {
      setMsg({ ok: false, t: error.message });
    } else if (data.session || data.user) {
      if (data.user) {
        syncSessionUserToCloud(data.user, name).catch(() => {});
      }
      setMsg({ ok: true, t: "Verified! Signing you in…" });
      navigate({ to: redirect, replace: true });
    }
  };

  const resendOtp = async () => {
    setBusy(true); setMsg(null); setShowGooglePasswordSetup(false);
    const { error } = await supabase.auth.resend({
      type: "signup",
      email,
    });
    if (error) setMsg({ ok: false, t: error.message });
    else setMsg({ ok: true, t: "A new 6-digit code has been sent to your email." });
    setBusy(false);
  };

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const digits = text.replace(/\D/g, "").slice(0, 6);
      if (digits) {
        setOtp(digits);
        setMsg(null);
      }
    } catch {
      setMsg({ ok: false, t: "Could not read clipboard. Please paste or type manually." });
    }
  };

  const requestPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setMsg({ ok: false, t: "Please enter a valid email address." });
      return;
    }

    setBusy(true); setMsg(null); setShowGooglePasswordSetup(false);
    let existingUser = getStoredUsers().find((u) => u.email.toLowerCase() === cleanEmail);
    if (!existingUser) {
      try {
        const cloudUsers = await fetchUsersFromCloud();
        existingUser = cloudUsers.find((u) => u.email.toLowerCase() === cleanEmail);
      } catch {
        // Ignore cloud lookup failure
      }
    }

    if (!existingUser) {
      setBusy(false);
      setMsg({
        ok: false,
        t: "No registered account found for this email. Please create an account first.",
      });
      return;
    }

    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: window.location.origin + "/auth",
    });
    setBusy(false);
    if (error) {
      setMsg({ ok: false, t: error.message });
    } else {
      setMode("reset");
      setOtp("");
      setMsg({ ok: true, t: "We've sent a 6-digit password reset code to your email." });
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanOtp = otp.trim().replace(/\D/g, "");
    if (cleanOtp.length < 6) {
      setMsg({ ok: false, t: "Please enter the 6-digit recovery code." });
      return;
    }
    if (!isNewPasswordValid) {
      setMsg({
        ok: false,
        t: "New password must meet all strength requirements (uppercase, lowercase, number, symbol, min 8 chars).",
      });
      return;
    }
    setBusy(true); setMsg(null); setShowGooglePasswordSetup(false);

    const { error: verifyError } = await supabase.auth.verifyOtp({
      email: email.trim(),
      token: cleanOtp,
      type: "recovery",
    });

    if (verifyError) {
      setBusy(false);
      setMsg({ ok: false, t: verifyError.message });
      return;
    }

    const { error: updateError } = await supabase.auth.updateUser({
      password: newPassword,
    });
    setBusy(false);

    if (updateError) {
      setMsg({ ok: false, t: updateError.message });
    } else {
      setMsg({ ok: true, t: "Password updated successfully!" });
      sessionStorage.removeItem("postAuth");
      navigate({ to: "/", replace: true });
    }
  };

  const google = async () => {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    sessionStorage.setItem("postAuth", redirect);
    const resetTimer = window.setTimeout(() => {
      setBusy(false);
      setMsg({
        ok: false,
        t: "Google sign-in is taking longer than expected. The authentication server may be busy — please try again.",
      });
    }, 10000);
    try {
      const { error } = await Promise.race([
        supabase.auth.signInWithOAuth({
          provider: "google",
          options: {
            redirectTo: `${window.location.origin}/auth`,
          },
        }),
        new Promise<{ error: { message: string } }>((resolve) =>
          window.setTimeout(
            () =>
              resolve({
                error: {
                  message:
                    "Authentication server timed out. Please try again in a moment.",
                },
              }),
            9000,
          ),
        ),
      ]);
      if (error) {
        window.clearTimeout(resetTimer);
        setBusy(false);
        setMsg({ ok: false, t: error.message ?? "Google sign-in failed" });
      }
    } catch (err: any) {
      window.clearTimeout(resetTimer);
      setBusy(false);
      setMsg({
        ok: false,
        t: err?.message ?? "Google sign-in failed. Please try again.",
      });
    }
  };

  if (!ready || (!isRecoveryMode && (oAuthPending || (user && user.email)))) {
    return <PageSkeleton />;
  }

  const glassField =
    "w-full bg-transparent text-sm p-4 rounded-2xl text-ink placeholder:text-ink-muted/70 focus:outline-none";

  return (
    <div className="min-h-[100dvh] w-full bg-paper text-ink pt-24 pb-10 px-4 sm:px-8 flex items-center">
      <div className="mx-auto flex w-full max-w-6xl flex-col md:flex-row items-center gap-8 lg:gap-12">
      {/* Left column: auth form */}
      <section className="flex-1 w-full flex items-center justify-center py-4">
        <div className="w-full max-w-md">
          {mode === "otp" ? (
            <div className="flex flex-col gap-6">
              <div>
                <h1 className="animate-element animate-delay-100 text-4xl md:text-5xl font-semibold tracking-tight leading-tight">
                  Verify your email
                </h1>
                <p className="animate-element animate-delay-200 mt-2 text-sm text-ink-muted">
                  Enter the 6-digit code sent to <strong className="text-ink">{email}</strong>.
                </p>
              </div>

              <form onSubmit={verifyOtp} className="space-y-5">
                <div className="animate-element animate-delay-300 flex flex-col items-center gap-3">
                  <InputOTP maxLength={6} value={otp} onChange={(val) => setOtp(val)}>
                    <InputOTPGroup className="gap-2">
                      <InputOTPSlot index={0} className="h-12 w-12 rounded-xl border-ink/20 text-lg text-ink" />
                      <InputOTPSlot index={1} className="h-12 w-12 rounded-xl border-ink/20 text-lg text-ink" />
                      <InputOTPSlot index={2} className="h-12 w-12 rounded-xl border-ink/20 text-lg text-ink" />
                      <InputOTPSlot index={3} className="h-12 w-12 rounded-xl border-ink/20 text-lg text-ink" />
                      <InputOTPSlot index={4} className="h-12 w-12 rounded-xl border-ink/20 text-lg text-ink" />
                      <InputOTPSlot index={5} className="h-12 w-12 rounded-xl border-ink/20 text-lg text-ink" />
                    </InputOTPGroup>
                  </InputOTP>
                  <button
                    type="button"
                    onClick={handlePasteClipboard}
                    className="inline-flex items-center gap-1.5 text-xs text-ink-muted transition-colors hover:text-ink cursor-pointer"
                  >
                    <ClipboardPaste className="h-3.5 w-3.5" />
                    Paste code from clipboard
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={busy || otp.length < 6}
                  className="animate-element animate-delay-400 w-full rounded-2xl bg-ink py-4 font-medium text-paper hover:bg-ink/90 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {busy ? "Verifying…" : "Confirm & Sign In"}
                </button>
              </form>

              {msg && (
                <div className="space-y-2.5">
                  <p role="status" className={`text-sm ${msg.ok ? "text-ink" : "text-destructive"}`}>
                    {msg.t}
                  </p>
                </div>
              )}

              <div className="flex items-center justify-between text-xs text-ink-muted">
                <button
                  type="button"
                  onClick={resendOtp}
                  disabled={busy}
                  className="text-ink underline underline-offset-4 disabled:opacity-50 cursor-pointer"
                >
                  Resend code
                </button>
                <button
                  type="button"
                  onClick={() => { setMode("up"); setMsg(null); }}
                  className="hover:text-ink cursor-pointer"
                >
                  Change email
                </button>
              </div>
            </div>
          ) : mode === "forgot" ? (
            <div className="flex flex-col gap-6">
              <div>
                <h1 className="animate-element animate-delay-100 text-4xl md:text-5xl font-semibold tracking-tight leading-tight">
                  Forgot password?
                </h1>
                <p className="animate-element animate-delay-200 mt-2 text-sm text-ink-muted">
                  Enter your email address and we&apos;ll send you a 6-digit recovery code.
                </p>
              </div>

              <form onSubmit={requestPasswordReset} className="space-y-5">
                <div className="animate-element animate-delay-300">
                  <label className="text-sm font-medium text-ink-muted block mb-1.5">Email Address</label>
                  <AuthGlassInput>
                    <input
                      required
                      type="email"
                      placeholder="Email address"
                      aria-label="Email address"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className={glassField}
                    />
                  </AuthGlassInput>
                </div>
                <button
                  disabled={busy}
                  className="animate-element animate-delay-400 w-full rounded-2xl bg-ink py-4 font-medium text-paper hover:bg-ink/90 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {busy ? "Sending code…" : "Send Recovery Code"}
                </button>
              </form>

              {msg && (
                <div className="space-y-2.5">
                  <p role="status" className={`text-sm ${msg.ok ? "text-ink" : "text-destructive"}`}>
                    {msg.t}
                  </p>
                </div>
              )}

              <p className="text-center text-sm text-ink-muted">
                Remember your password?{" "}
                <button
                  type="button"
                  onClick={() => { setMode("in"); setMsg(null); }}
                  className="text-blue-600 hover:underline transition-colors cursor-pointer font-medium"
                >
                  Sign in
                </button>
              </p>
            </div>
          ) : mode === "reset" ? (
            <div className="flex flex-col gap-6">
              <div>
                <h1 className="animate-element animate-delay-100 text-4xl md:text-5xl font-semibold tracking-tight leading-tight">
                  Reset password
                </h1>
                <p className="animate-element animate-delay-200 mt-2 text-sm text-ink-muted">
                  Enter the 6-digit code sent to <strong className="text-ink">{email}</strong> and pick a new password.
                </p>
              </div>

              <form onSubmit={handlePasswordReset} className="space-y-5">
                <div className="animate-element animate-delay-300 flex flex-col items-center gap-3">
                  <InputOTP maxLength={6} value={otp} onChange={(val) => setOtp(val)}>
                    <InputOTPGroup className="gap-2">
                      <InputOTPSlot index={0} className="h-12 w-12 rounded-xl border-ink/20 text-lg text-ink" />
                      <InputOTPSlot index={1} className="h-12 w-12 rounded-xl border-ink/20 text-lg text-ink" />
                      <InputOTPSlot index={2} className="h-12 w-12 rounded-xl border-ink/20 text-lg text-ink" />
                      <InputOTPSlot index={3} className="h-12 w-12 rounded-xl border-ink/20 text-lg text-ink" />
                      <InputOTPSlot index={4} className="h-12 w-12 rounded-xl border-ink/20 text-lg text-ink" />
                      <InputOTPSlot index={5} className="h-12 w-12 rounded-xl border-ink/20 text-lg text-ink" />
                    </InputOTPGroup>
                  </InputOTP>
                  <button
                    type="button"
                    onClick={handlePasteClipboard}
                    className="inline-flex items-center gap-1.5 text-xs text-ink-muted transition-colors hover:text-ink cursor-pointer"
                  >
                    <ClipboardPaste className="h-3.5 w-3.5" />
                    Paste code from clipboard
                  </button>
                </div>

                <div className="animate-element animate-delay-400">
                  <label className="text-sm font-medium text-ink-muted block mb-1.5">New Password</label>
                  <AuthGlassInput>
                    <div className="relative">
                      <input
                        required
                        type={showNewPassword ? "text" : "password"}
                        placeholder="New password"
                        aria-label="New password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className={`${glassField} pr-12`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((v) => !v)}
                        className="absolute inset-y-0 right-3 flex items-center text-ink-muted hover:text-ink transition-colors cursor-pointer"
                        aria-label={showNewPassword ? "Hide password" : "Show password"}
                      >
                        {showNewPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                      </button>
                    </div>
                  </AuthGlassInput>
                </div>

                <PasswordStrengthIndicator
                  rules={newPasswordRules}
                  score={newPasswordScore}
                  value={newPassword}
                />

                <button
                  type="submit"
                  disabled={busy || otp.length < 6 || !isNewPasswordValid}
                  className="w-full rounded-2xl bg-ink py-4 font-medium text-paper hover:bg-ink/90 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {busy ? "Updating password…" : "Update Password & Sign In"}
                </button>
              </form>

              {msg && (
                <div className="space-y-2.5">
                  <p role="status" className={`text-sm ${msg.ok ? "text-ink" : "text-destructive"}`}>
                    {msg.t}
                  </p>
                </div>
              )}

              <div className="flex items-center justify-between text-xs text-ink-muted">
                <button
                  type="button"
                  onClick={requestPasswordReset}
                  disabled={busy}
                  className="text-ink underline underline-offset-4 disabled:opacity-50 cursor-pointer"
                >
                  Resend code
                </button>
                <button
                  type="button"
                  onClick={() => { setMode("in"); setMsg(null); }}
                  className="hover:text-ink cursor-pointer"
                >
                  Back to sign in
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-6">
              <div>
                <h1 className="animate-element animate-delay-100 text-4xl md:text-5xl font-semibold tracking-tight leading-tight">
                  {mode === "in" ? (
                    <>
                      <span className="font-light tracking-tighter">Welcome</span> back
                    </>
                  ) : (
                    <>
                      <span className="font-light tracking-tighter">Create</span> account
                    </>
                  )}
                </h1>
                <p className="animate-element animate-delay-200 mt-2 text-sm text-ink-muted">
                  {mode === "in"
                    ? "Access your account and continue your journey with Creare Mind"
                    : "Create your account to get started with Creare Mind."}
                </p>
              </div>

              <form onSubmit={submit} className="space-y-5">
                {mode === "up" && (
                  <div className="animate-element animate-delay-200">
                    <label className="text-sm font-medium text-ink-muted block mb-1.5">Full Name</label>
                    <AuthGlassInput>
                      <input
                        required
                        placeholder="Full name"
                        aria-label="Full name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className={glassField}
                      />
                    </AuthGlassInput>
                  </div>
                )}

                <div className="animate-element animate-delay-300">
                  <label className="text-sm font-medium text-ink-muted block mb-1.5">Email Address</label>
                  <AuthGlassInput>
                    <input
                      required
                      type="email"
                      placeholder="Enter your email address"
                      aria-label="Email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className={glassField}
                    />
                  </AuthGlassInput>
                </div>

                <div className="animate-element animate-delay-400">
                  <label className="text-sm font-medium text-ink-muted block mb-1.5">Password</label>
                  <AuthGlassInput>
                    <div className="relative">
                      <input
                        required
                        type={showPassword ? "text" : "password"}
                        placeholder="Enter your password"
                        aria-label="Password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className={`${glassField} pr-12`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute inset-y-0 right-3 flex items-center text-ink-muted hover:text-ink transition-colors cursor-pointer"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        title={showPassword ? "Hide password" : "Show password"}
                      >
                        {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                      </button>
                    </div>
                  </AuthGlassInput>
                </div>

                {mode === "up" && (
                  <>
                    <div>
                      <label className="text-sm font-medium text-ink-muted block mb-1.5">Confirm Password</label>
                      <AuthGlassInput>
                        <input
                          required
                          type={showPassword ? "text" : "password"}
                          placeholder="Confirm password"
                          aria-label="Confirm password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          className={glassField}
                        />
                      </AuthGlassInput>
                    </div>
                    <PasswordStrengthIndicator
                      rules={passwordRules}
                      score={passwordScore}
                      value={password}
                    />
                  </>
                )}

                {mode === "in" && (
                  <div className="animate-element animate-delay-500 flex items-center justify-between text-sm">
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input type="checkbox" name="rememberMe" className="h-4 w-4 rounded border-ink/25 accent-blue-600" />
                      <span className="text-ink/80">Keep me signed in</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => { setMode("forgot"); setMsg(null); }}
                      className="hover:underline text-blue-600 transition-colors cursor-pointer font-medium"
                    >
                      Forgot password?
                    </button>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy || (mode === "up" && (!isPasswordValid || password !== confirmPassword))}
                  className="animate-element animate-delay-600 w-full rounded-2xl bg-ink py-4 font-medium text-paper hover:bg-ink/90 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {busy ? "Please wait…" : mode === "in" ? "Sign in" : "Create account"}
                </button>
              </form>

              {msg && (
                <div className="space-y-2.5">
                  <p role="status" className={`text-sm ${msg.ok ? "text-ink" : "text-destructive"}`}>
                    {msg.t}
                  </p>
                  {showGooglePasswordSetup && mode === "in" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={requestPasswordReset}
                      className="inline-flex items-center justify-center rounded-xl border border-ink/20 bg-paper-2 px-3.5 py-2 text-xs font-semibold text-ink hover:bg-ink hover:text-paper transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {busy ? "Sending code…" : "Set Password via Email Code"}
                    </button>
                  )}
                </div>
              )}

              <div className="animate-element animate-delay-700 relative flex items-center justify-center">
                <span className="w-full border-t border-ink/15" />
                <span className="px-4 text-xs text-ink-muted bg-paper absolute">Or continue with</span>
              </div>

              <button
                type="button"
                onClick={google}
                className="animate-element animate-delay-800 w-full flex items-center justify-center gap-3 border border-ink/15 rounded-2xl py-4 text-sm font-medium hover:bg-paper-2 transition-colors cursor-pointer"
              >
                <GoogleColorIcon />
                Continue with Google
              </button>

              <p className="animate-element animate-delay-900 text-center text-sm text-ink-muted">
                {mode === "in" ? "New to our platform? " : "Already have an account? "}
                <button
                  type="button"
                  onClick={() => {
                    setMode(mode === "in" ? "up" : "in");
                    setMsg(null);
                    setShowPassword(false);
                  }}
                  className="text-blue-600 hover:underline transition-colors cursor-pointer font-medium"
                >
                  {mode === "in" ? "Create an account" : "Sign in"}
                </button>
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Right column: compact hero visual (no overlapping header, no floating feedbacks) */}
      <section className="hidden md:flex flex-1 items-center justify-center">
        <div
          className="animate-slide-right animate-delay-300 relative w-full max-w-lg h-[480px] lg:h-[540px] rounded-3xl bg-cover bg-center overflow-hidden shadow-xl border border-ink/10"
          style={{ backgroundImage: `url(${AUTH_HERO_IMAGE})` }}
        >
          <div className="absolute inset-0 bg-gradient-to-t from-[#03195b]/45 via-transparent to-transparent" />
        </div>
      </section>
      </div>
    </div>
  );
}
